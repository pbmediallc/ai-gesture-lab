// AI GESTURE LAB · src/studio/sensor.js — Browser-Webcam-Handsensor (MediaPipe HandLandmarker, lazy-loaded).
//
// Ermoeglicht volle G.R.A.S.P. 2.0 Steuerung direkt im Chrome/Arc/Safari — ohne native App.
// Meldet Gesten als Ereignisse (hover, grab, release, cam, scale, rotate, swipe, burst, cancel) an `emit`.
//
// ZERO-COST IM RUHEZUSTAND:
//   - Solange nicht aktiviert, wird weder Kamera geoeffnet noch MediaPipe geladen (0 KB, 0 CPU).
//   - Beim ersten Einschalten wird @mediapipe/tasks-vision lazy geladen und lokal im Browser gecacht.

import { PunktGlaettung, REACH_PROFILES, berechneHandMetriken, clamp, dehneReichweite } from "./filter.js";
import { ladeVision, modellUrl } from "./mediapipe.js";


// Gesten-Schwellen (mit Hysterese gegen Flackern)
const PINCH_DOWN = 0.36;
const PINCH_UP = 0.48;
const FIST_HOLD_MS = 340;
const PEACE_HOLD_MS = 380;
const SWIPE_WINDOW_MS = 400;
const SWIPE_MIN_DX = 0.135;
const SWIPE_RATIO = 1.55;
const SWIPE_COOLDOWN_MS = 440;
const BURST_WINDOW_MS = 280;

let _landmarkerPromise = null;

async function ladeHandLandmarker() {
  if (_landmarkerPromise) return _landmarkerPromise;
  _landmarkerPromise = (async () => {
    const { vision, fileset } = await ladeVision();
    const HAND_MODEL_URL = await modellUrl("hand_landmarker");
    const opts = (delegate) => ({
      baseOptions: {
        modelAssetPath: HAND_MODEL_URL,
        delegate,
      },
      runningMode: "VIDEO",
      numHands: 2,
      minHandDetectionConfidence: 0.45,
      minHandPresenceConfidence: 0.42,
      minTrackingConfidence: 0.42,
    });
    try {
      return await vision.HandLandmarker.createFromOptions(fileset, opts("GPU"));
    } catch {
      // Fail-soft: wenn WebGL/GPU-Delegate im Browser blockiert ist, sauber auf CPU ausweichen
      return await vision.HandLandmarker.createFromOptions(fileset, opts("CPU"));
    }
  })().catch((err) => {
    _landmarkerPromise = null;
    throw err;
  });
  return _landmarkerPromise;
}

export class GraspBrowserSensor {
  constructor({ onState, onFrame, emit } = {}) {
    this.onState = onState || (() => {});
    this.onFrame = onFrame || (() => {});
    this.emit = emit || (() => {});

    this._running = false;
    this._starting = false;
    this._stream = null;
    this._video = null;
    this._landmarker = null;
    this._raf = 0;
    this._lastVideoTime = -1;
    this._lastDetectTs = 0;
    this.lastState = { zustand: "aus", meldung: "" };

    this._smooth1 = new PunktGlaettung(0.45, 0.09, 0.0018);
    this._smooth2 = new PunktGlaettung(0.45, 0.09, 0.0018);
    this._reachKey = "normal";
    try {
      const saved = localStorage.getItem("grasp.reach");
      if (saved && REACH_PROFILES[saved]) this._reachKey = saved;
    } catch {}

    this._handPresent = false;
    this._pinched = false;
    this._pinchStart = null;
    this._lastPos = null;

    this._twoHand = null; // { dist, angle }
    this._wasTwoHandUntil = 0; // Sperre nach Zwei-Hand-Zoom, damit Loslassen keinen Fehlklick ausloest
    this._lastGestureEndAt = 0; // Cooldown nach Drag/Zoom, damit Faust danach nicht versehentlich schliesst
    this._fistSince = 0;
    this._fistFired = false;
    this._trail = []; // [{ x, y, t }]
    this._lastSwipeAt = 0;
    this._lowSpreadAt = 0;
    this._lastBurstAt = 0;
  }

  get reachProfile() {
    return this._reachKey;
  }

  setReachProfile(key) {
    if (!REACH_PROFILES[key]) return;
    this._reachKey = key;
    try { localStorage.setItem("grasp.reach", key); } catch {}
  }

  get active() {
    return this._running;
  }

  get videoElement() {
    return this._video;
  }

  _emitState(st) {
    this.lastState = st;
    this.onState(st);
  }

  async start() {
    if (this._running || this._starting) return true;
    if (!navigator.mediaDevices?.getUserMedia) {
      this._emitState({ zustand: "fehler", meldung: "Kamera in diesem Browser nicht verfügbar" });
      return false;
    }
    this._starting = true;
    this._emitState({ zustand: "startet", meldung: "Lade Hand-Sensor & Kamera …" });

    try {
      const [stream, landmarker] = await Promise.all([
        navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user", frameRate: { ideal: 30 } },
          audio: false,
        }),
        ladeHandLandmarker(),
      ]);

      const video = document.createElement("video");
      video.playsInline = true;
      video.muted = true;
      video.srcObject = stream;
      await video.play();

      this._stream = stream;
      this._video = video;
      this._landmarker = landmarker;
      this._running = true;
      this._starting = false;
      this._resetTracking();

      this._emitState({ zustand: "an", meldung: "Kamera läuft" });
      this._loop();
      return true;
    } catch (err) {
      this._starting = false;
      this.stop(true);
      const denied = err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError";
      this._emitState({
        zustand: denied ? "verweigert" : "fehler",
        meldung: denied ? "Kamera-Zugriff blockiert. Bitte erlauben." : String(err?.message || "Sensor-Fehler"),
      });
      return false;
    }
  }

  stop(silent = false) {
    this._running = false;
    this._starting = false;
    if (this._raf) {
      cancelAnimationFrame(this._raf);
      this._raf = 0;
    }
    if (this._stream) {
      try {
        for (const t of this._stream.getTracks()) t.stop();
      } catch {}
      this._stream = null;
    }
    if (this._video) {
      try {
        this._video.pause();
        this._video.srcObject = null;
      } catch {}
      this._video = null;
    }
    if (this._handPresent) {
      this._handPresent = false;
      try { this.emit({ ev: "hover", hand: false }); } catch {}
    }
    this._resetTracking();
    if (!silent) this._emitState({ zustand: "aus", meldung: "Kamera aus" });
    else this.lastState = { zustand: "aus", meldung: "" };
  }

  _resetTracking() {
    this._smooth1.reset();
    this._smooth2.reset();
    this._pinched = false;
    this._pinchStart = null;
    this._lastPos = null;
    this._twoHand = null;
    this._fistSince = 0;
    this._fistFired = false;
    this._trail = [];
  }

  _loop = () => {
    if (!this._running || !this._video || !this._landmarker) return;
    this._raf = requestAnimationFrame(this._loop);

    if (document.hidden || this._video.readyState < 2) return;
    const vt = this._video.currentTime;
    if (vt === this._lastVideoTime) return;
    this._lastVideoTime = vt;

    const now = performance.now();
    const ts = Math.max(this._lastDetectTs + 1, Math.floor(now));
    this._lastDetectTs = ts;
    let res = null;
    try {
      res = this._landmarker.detectForVideo(this._video, ts);
    } catch {
      return;
    }

    const hands = res?.landmarks || [];
    if (!hands.length) {
      if (this._handPresent) {
        this._handPresent = false;
        if (this._pinched) {
          this._pinched = false;
          this.emit({ ev: "cancel", reason: "imageLost" });
        }
        this.emit({ ev: "hover", hand: false });
        this._resetTracking();
      }
      this.onFrame({ hands: [], metrics: null, video: this._video });
      return;
    }

    const m1 = berechneHandMetriken(hands[0], true);
    if (!m1) return;
    const m2 = hands.length >= 2 ? berechneHandMetriken(hands[1], true) : null;

    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;
    const tSek = now / 1000;

    // 1. Geglaettete & gedehnte Screen-Koordinaten (Hand 1)
    const reach = REACH_PROFILES[this._reachKey] || REACH_PROFILES.normal;
    const s1 = this._smooth1.filter(m1.pointer.x, m1.pointer.y, tSek);
    const nx1 = dehneReichweite(s1.x, reach.xMin, reach.xMax);
    const ny1 = dehneReichweite(s1.y, reach.yMin, reach.yMax);
    const px1 = nx1 * vw;
    const py1 = ny1 * vh;

    this._handPresent = true;

    // Live-Telemetrie fuer das optionale Skelett-HUD
    this.onFrame({
      hands,
      metrics: m1,
      secondary: m2,
      point: { x: px1, y: py1 },
      video: this._video,
    });

    // 2. Kontinuierlicher Hover (inkl. Halte-Fortschritt fuer Faust + 2. Hand fuer Masslinie)
    let hold = 0;
    if (m1.isFist && this._fistSince && !this._fistFired) {
      hold = clamp((now - this._fistSince) / FIST_HOLD_MS, 0, 1);
    }
    let p2 = null;
    let pinch2 = false;
    if (m2) {
      const s2h = this._smooth2.filter(m2.pointer.x, m2.pointer.y, tSek);
      p2 = {
        x: dehneReichweite(s2h.x, reach.xMin, reach.xMax) * vw,
        y: dehneReichweite(s2h.y, reach.yMin, reach.yMax) * vh,
      };
      pinch2 = m2.pinch < 0.48;
    }
    this.emit({
      ev: "hover",
      hand: true,
      p: { x: px1, y: py1 },
      p2,
      pinch2,
      hold,
      pinch: m1.pinch,
      palm: m1.palmSpan,
      spread: m1.spread,
      fingers: m1.fingers,
      fist: m1.isFist,
      pose: m1.pose,
      hands: m2 ? 2 : 1,
    });

    // 3. ZWEI-HAND-PINCH -> ZOOM & ROTATE (wie visionOS)
    if (m2 && m1.pinch < 0.48 && m2.pinch < 0.48) {
      const s2 = this._smooth2.filter(m2.pointer.x, m2.pointer.y, tSek);
      const px2 = dehneReichweite(s2.x, reach.xMin, reach.xMax) * vw;
      const py2 = dehneReichweite(s2.y, reach.yMin, reach.yMax) * vh;
      const dist = Math.max(20, Math.hypot(px2 - px1, py2 - py1));
      const angle = Math.atan2(py2 - py1, px2 - px1);
      const mid = { x: (px1 + px2) * 0.5, y: (py1 + py2) * 0.5 };

      if (this._pinched) {
        // Laufenden Ein-Hand-Pinch sauber beenden, bevor Zwei-Hand-Zoom uebernimmt
        this._pinched = false;
        this._pinchStart = null;
        this._lastPos = null;
        this.emit({ ev: "cancel", reason: "twoHand" });
      }

      if (this._twoHand) {
        const factor = clamp(dist / this._twoHand.dist, 0.88, 1.14);
        if (Math.abs(factor - 1) > 0.008) {
          this.emit({ ev: "scale", f: factor, p: mid });
        }
        let dAng = angle - this._twoHand.angle;
        if (dAng > Math.PI) dAng -= 2 * Math.PI;
        if (dAng < -Math.PI) dAng += 2 * Math.PI;
        if (Math.abs(dAng) > 0.015 && Math.abs(dAng) < 0.5) {
          this.emit({ ev: "rotate", r: dAng, p: mid });
        }
      }
      this._twoHand = { dist, angle };
      this._wasTwoHandUntil = now + 380;
      this._lastGestureEndAt = now;
      this._trail = [];
      return;
    } else {
      this._twoHand = null;
    }

    // Kurz nach Zwei-Hand-Zoom keinen versehentlichen Einzel-Klick ausloesen
    if (now < this._wasTwoHandUntil) {
      return;
    }

    // 4. BURST (geschlossene Hand -> schnelles Aufreissen)
    if (m1.spread < 0.35 || m1.isFist) {
      this._lowSpreadAt = now;
    } else if (m1.spread > 0.92 && m1.fingers >= 5 && this._lowSpreadAt && now - this._lowSpreadAt < BURST_WINDOW_MS) {
      if (now - this._lastBurstAt > 1600) {
        this._lastBurstAt = now;
        this._lowSpreadAt = 0;
        this._fistSince = 0;
        this._trail = [];
        this.emit({ ev: "burst", p: { x: px1, y: py1 }, spread: m1.spread });
        return;
      }
    }

    // 5. FAUST (kurz halten -> Zurueck / Overlay schliessen / Abbrechen)
    // Cooldown nach Drag/Zoom (650 ms), damit eine entspannte Hand nach dem Drehen nicht versehentlich schliesst
    if (m1.isFist && !this._pinched && now - this._lastGestureEndAt > 650) {
      if (!this._fistSince) this._fistSince = now;
      else if (!this._fistFired && now - this._fistSince >= FIST_HOLD_MS) {
        this._fistFired = true;
        this._trail = [];
        this.emit({ ev: "cancel", reason: "fist" });
      }
      return;
    } else {
      this._fistSince = 0;
      this._fistFired = false;
    }

    // 6. PEACE -> Stimme (11.12.2026 deaktiviert): eine zufaellige Fingerpose vor der Webcam loeste
    // synthetisch #knMic / Push-to-Talk aus und umging damit das Stimm-Tor fuer andere Stimmen im Raum.

    // 7. PINCH (Tap = Klick, Hold + Ziehen = Grab/Cam/Release)
    if (!this._pinched && m1.pinch < PINCH_DOWN) {
      this._pinched = true;
      this._pinchStart = { x: px1, y: py1, t: now };
      this._lastPos = { x: px1, y: py1, t: now };
      this._trail = [];
      this.emit({ ev: "grab", p: { x: px1, y: py1 } });
      return;
    }

    if (this._pinched) {
      if (m1.pinch > PINCH_UP) {
        const dt = Math.max(16, now - (this._lastPos?.t || now));
        const vx = ((px1 - (this._lastPos?.x ?? px1)) / dt) * 1000;
        const vy = ((py1 - (this._lastPos?.y ?? py1)) / dt) * 1000;
        this._pinched = false;
        this._pinchStart = null;
        this._lastPos = null;
        this._lastGestureEndAt = now;
        this.emit({ ev: "release", p: { x: px1, y: py1 }, v: { x: vx, y: vy } });
        return;
      }
      const dx = px1 - (this._lastPos?.x ?? px1);
      const dy = py1 - (this._lastPos?.y ?? py1);
      if (Math.hypot(dx, dy) > 1.2) {
        this._lastPos = { x: px1, y: py1, t: now };
        this.emit({ ev: "cam", d: { x: dx, y: dy }, p: { x: px1, y: py1 } });
      }
      return;
    }

    // 8. ENTSPANNTE OFFENE/FLACHE HAND -> HORIZONTALER WISCH (kein Gorilla-Spreizen, kein blindes Scrollen beim Hand-Heben!)
    const swipeHandReady = m1.isOpen || (!m1.isFist && m1.fingers >= 3 && m1.pinch > 0.42);
    if (swipeHandReady) {
      this._trail.push({ x: nx1, y: ny1, t: now });
      while (this._trail.length && now - this._trail[0].t > SWIPE_WINDOW_MS) {
        this._trail.shift();
      }

      if (now - this._lastSwipeAt > SWIPE_COOLDOWN_MS && this._trail.length >= 4) {
        const first = this._trail[0];
        const dx = nx1 - first.x;
        const dy = ny1 - first.y;
        if (Math.abs(dx) > SWIPE_MIN_DX && Math.abs(dx) > Math.abs(dy) * SWIPE_RATIO) {
          const dur = Math.max(0.05, (now - first.t) / 1000);
          const speed = Math.abs(dx) / dur;
          const pages = speed > 2.2 ? 3 : speed > 1.3 ? 2 : 1;
          this._lastSwipeAt = now;
          this._trail = [];
          this.emit({ ev: "swipe", dir: dx < 0 ? "left" : "right", pages, p: { x: px1, y: py1 } });
        }
      }
    } else {
      this._trail = [];
    }
  };
}
