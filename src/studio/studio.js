// AI GESTURE LAB · src/studio/studio.js — das Spatial Studio (Vollbild-AR-Labor im Browser).
//
// Ein vollstaendiges Stark-Industries-Labor direkt ueber der Live-Webcam im Browser:
//   · 5 Bereiche: MARVEL AR (Runen, Hand-Fenster, Masken, Portal-Optiken), ÜBEN (Tap-Targets, Pinch-Slider, Wisch-Karussell),
//             ARC CORE 3D (Plasma-Reaktor greifen, bewegen, 2-Hand-Zoom/Rotate, Burst-Schockwelle),
//             KALIBRIERUNG (Live-Reach-Box auf der Kamera + 4-Ecken-Check + FEIN/NORM/WEIT).
//   · Vollbild-21-Punkt-Hologramm-Skelett direkt auf deinen echten Haenden + Pinch-Lichtbogen + 2-Hand-Masslinie.
//   · Live-Pinch-Oszilloskop (Sparkline mit Klick-Schwelle), Live-FPS, Gesten-Event-Feed & 6 Live-Gesten-Kacheln.
//   · 100 % Theme-synchron (Cyan-Blau & Gold via --rx-rgb / --rx-hi-rgb / --sig-green-rgb).

import { REACH_PROFILES, clamp, dehneReichweite } from "./filter.js";
import { drawHologramHand } from "./handRenderer.js";
import { erkenneLuftSigil } from "./sigil.js";
import { GraspFaceTracker, berechneCoverRect } from "./face.js";
import {
  GraspMarvelFx,
  MASK_MODES,
  handOffenheit,
  MASK_ZONES,
  PORTAL_SHADERS,
  POWER_MODES,
  WELT_SPECS,
} from "./marvelFx.js";
import { GraspTerminal } from "./terminal.js";

const HAND_BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];
const PALM_POLY = [0, 1, 5, 9, 13, 17];
const ARENA_TILES = [
  { id: "portal", label: "PORTAL", sub: "PINCH-TAP", x: 0.22, y: 0.36 },
  { id: "siegel", label: "SIEGEL", sub: "PINCH-TAP", x: 0.78, y: 0.36 },
  { id: "core", label: "ARC CORE", sub: "PLASMA", x: 0.22, y: 0.63 },
  { id: "optik", label: "OPTIK", sub: "8 LOOKS", x: 0.78, y: 0.63 },
];
const ARENA_CARDS = ["SIGNAL · LIVE", "REAKTOR", "ARCHIV", "FUNK"];

function rgbVar(name, fallback) {
  return getComputedStyle(document.body).getPropertyValue(name).trim() || fallback;
}

export class GraspStudio {
  constructor({ sensor, onClose, onGuide, onTheme } = {}) {
    this.sensor = sensor;
    this.onClose = onClose || (() => {});
    this.onGuide = onGuide || (() => {});
    this.onTheme = onTheme || (() => {});
    this._root = null;
    this._cv = null;
    this._ctx = null;
    this._scopeCv = null;
    this._scopeCtx = null;
    this._open = false;
    this._mode = "marvel"; // "marvel" | "arena" | "core" | "sigil" | "calibrate"
    this._raf = 0;

    // Marvel AR · Film-Masken & Heat-Frame Portal-Engine
    this._faceTracker = new GraspFaceTracker();
    this._marvelFx = new GraspMarvelFx();
    try {
      const f = JSON.parse(localStorage.getItem("gesturelab.figur") || "null");
      if (f && Number.isFinite(f.mass) && Number.isFinite(f.versatz)) { this._marvelFx.figurMass = f.mass; this._marvelFx.figurVersatz = f.versatz; }
    } catch {}
    // Code-Terminal fuers Reel (Taste T): der Kern schreibt sich selbst, die Hand-Werte laufen live mit
    this._terminal = new GraspTerminal();
    // es war gebaut,
    // stand aber auf AUS und wartete auf die Taste T. Jetzt ist es an, sobald das Lab aufgeht; T blendet es aus.
    this._terminalAn = true;
    this._maskMode = "doom"; // "ironman" | "doom" | "ironman-hud" | "doom-hud" | "off"
    this._maskZone = "portal"; // "portal" | "full" | "split"
    this._portalShader = "marvel"; // "marvel" | "heat" | "plasma" | "xray" | "stark" | "doom" | "matrix" | "camera"
    this._powerMode = "all"; // "all" | "portal" | "boxes" | "repulsor" | "mandala" | "lightning"
    this._handStyle = "holo"; // "holo" | "vektor" | "off"
    this._glowEdge = true;
    this._uiHidden = false;
    this._visorTarget = 1;
    this._visorProgress = 1;
    this._portalBoxes = []; // [{ id, x, y, w, h, shader, maskMode }]
    this._portalDrawStart = null;
    this._portalDrawNow = null;
    this._lastFacePose = null;
    this._mockFacePose = null;
    this._recorder = null;
    this._recordChunks = [];
    this._recording = false;

    // Live-Telemetrie
    this._lastFrame = null;
    this._lastFrameAt = 0;
    this._lastHandsCache = null;
    this._lastHandsAt = 0;
    this._lastTwoHandsCache = null;
    this._lastTwoHandsAt = 0;
    this._fps = 0;
    this._pinchHist = [];
    this._trail = [];
    this._feed = [];
    this._shocks = []; // [{ x, y, t0, color }]

    // Arena-Zustand
    this._hoveredTile = -1;
    this._activeTile = 0;
    this._hits = 0;
    this._sliderVal = 0.64;
    this._cardIdx = 0;
    this._voiceCount = 0;
    this._pinchWasDown = false;
    this._peaceSince = 0;
    this._peaceFired = false;
    this._swipeTrail = [];
    this._lastSwipeAt = 0;

    // Arc-Core 3D-Zustand
    this._core = { x: 0.5, y: 0.48, scale: 1, rot: 0, grabbed: false, grabOffX: 0, grabOffY: 0 };
    this._twoHandPrev = null;

    // 4-Ecken-Kalibrierungs-Status
    this._cornersHit = [false, false, false, false]; // TL, TR, BL, BR

    // Sigil & Plasma-Labor-Zustand (Reels 3 & 4: Luft-Sigille, Pinch-Spawn-Karten, Bring-It-Here)
    this._sigilStroke = [];
    this._sigilMatched = null;
    this._sigilBadgeUntil = 0;
    this._spatialBoxes = [
      { id: 1, x: 0.24, y: 0.36, w: 0.16, h: 0.11, label: "INCOMING.MSG", focused: false },
      { id: 2, x: 0.76, y: 0.38, w: 0.16, h: 0.11, label: "PLASMA.LINK", focused: false },
    ];
    this._grabbedBoxId = null;
    this._boxGrabStart = null;
    this._boxLastTap = { t: 0, id: null };
    this._spawnRect = null;
  }

  get isOpen() {
    return this._open;
  }

  _ensureDom() {
    if (this._root) return;
    const el = document.createElement("div");
    el.id = "graspStudioOverlay";
    el.className = "grasp-studio";
    el.setAttribute("aria-hidden", "true");
    el.innerHTML =
      '<canvas class="gs-canvas" id="gsCanvas"></canvas>' +
      '<div class="gs-chrome">' +
        '<header class="gs-header">' +
          '<div class="gs-brand">' +
            '<div class="gs-brand-row"><span class="gs-brand-name" id="gsBrandName">AI GESTURE LAB</span><span class="gs-tag">SPATIAL STUDIO</span></div>' +
            '<div class="gs-brand-sub">LIVE KINEMATICS · PINCH-FREEZE · REACH CALIBRATION · AR ARENA</div>' +
          '</div>' +
          '<div class="gs-chips">' +
            '<span class="gs-chip"><i class="gs-dot" id="gsCamDot"></i>CAM <b id="gsCamTxt">LÄDT …</b></span>' +
            '<span class="gs-chip">TRACKING <b id="gsVisTxt">SEARCH</b></span>' +
            '<span class="gs-chip">FPS <b id="gsFpsTxt">--</b></span>' +
            '<button type="button" class="gs-btn" id="gsGuideBtn" title="Start-Assistent öffnen">ASSISTENT</button>' +
            '<button type="button" class="gs-btn" id="gsThemeBtn" title="Farbwelt Cyan oder Gold">FARBE</button>' +
            '</div>' +
        '</header>' +
        '<nav class="gs-rail">' +
          '<div class="gs-modes">' +
            '<button type="button" class="gs-mode is-on" data-gs-mode="marvel"><b>MARVEL AR · PORTAL</b><span>IRON MAN · DOOM · OPTIK · FX</span></button>' +
            '<button type="button" class="gs-mode" data-gs-mode="arena"><b>ÜBEN</b><span>TREFFEN · REGLER · WISCHEN</span></button>' +
            '<button type="button" class="gs-mode" data-gs-mode="core"><b>ARC CORE 3D</b><span>GRAB · 2×ZOOM · BURST</span></button>' +
            '<button type="button" class="gs-mode" data-gs-mode="sigil"><b>SIGIL &amp; PLASMA</b><span>RUNEN · BAND · KARTEN</span></button>' +
            '<button type="button" class="gs-mode" data-gs-mode="calibrate"><b>KALIBRIERUNG</b><span>REACH · 4-ECKEN</span></button>' +
          '</div>' +
          '<div class="gs-rail-right">' +
            '<button type="button" class="gs-btn" id="gsReachBtn">REACH · NORM</button>' +
            '<button type="button" class="gs-btn" id="gsResetBtn">RESET</button>' +
          '</div>' +
        '</nav>' +
        '<div class="gs-marvel-bar" id="gsMarvelBar">' +
          '<div class="gs-mb-group">' +
            '<span class="gs-mb-lbl">MASKE [1-5]</span>' +
            MASK_MODES.map((m, i) => `<button type="button" class="gs-mbtn${m.id === this._maskMode ? " is-on" : ""}" data-gs-mask="${m.id}" title="${m.sub}">${i + 1} · ${m.label}</button>`).join("") +
          '</div>' +
          '<div class="gs-mb-group">' +
            '<button type="button" class="gs-mbtn is-acc" id="gsZoneBtn" title="Masken-Bereich wechseln [F]">ZONE: NUR AUSSCHNITT</button>' +
            '<button type="button" class="gs-mbtn" id="gsShaderBtn" title="Portal-Look wechseln [ / ]">INSIDE: MARVEL PORTAL</button>' +
            '<button type="button" class="gs-mbtn" id="gsPowerBtn" title="Hand-Superkräfte wechseln [P]">FX: ALLE GIMMICKS</button>' +
            '<button type="button" class="gs-mbtn" id="gsVisorBtn" title="Visier auf/zu klappen [V]">VISIER [V]</button>' +
            '<button type="button" class="gs-mbtn" id="gsHandBtn" title="Hand-Skelett Stil [S]">HAND: HOLO</button>' +
            '<button type="button" class="gs-mbtn is-on" id="gsGlowBtn" title="Leuchtender Portal-Rand [G]">GLOW</button>' +
            '<button type="button" class="gs-mbtn" id="gsUndoBtn" title="Letzte Box entfernen [Z]">UNDO</button>' +
            '<button type="button" class="gs-mbtn" id="gsClearBtn" title="Alle Boxen leeren [C]">CLEAR</button>' +
            '<button type="button" class="gs-mbtn is-on" id="gsSfxBtn" title="Film-Soundeffekte [A]">SFX</button>' +
            '<button type="button" class="gs-mbtn gs-rec-btn" id="gsRecBtn" title="Live-Video aufnehmen [R]">● REC</button>' +
            '<button type="button" class="gs-mbtn is-on" id="gsTermBtn" title="Code-Terminal ein/aus [T]">CODE [T]</button>' +
            '<button type="button" class="gs-mbtn" id="gsHideBtn" title="Menü ausblenden [H]">HIDE [H]</button>' +
          '</div>' +
        '</div>' +
        '<button type="button" class="gs-unhide-pill" id="gsUnhideBtn">MENÜ ZEIGEN [H]</button>' +
        '<div class="gs-spacer"></div>' +
        '<footer class="gs-footer">' +
          '<div class="gs-foot-top">' +
            '<div class="gs-pose-wrap">' +
              '<div class="gs-pose" id="gsPoseTxt">BEREIT · HAND ZEIGEN</div>' +
              '<div class="gs-event" id="gsEventTxt">AR-LABOR AKTIV — BEWEGE DEINE HAND VOR DIE KAMERA</div>' +
            '</div>' +
            '<canvas class="gs-scope" id="gsScope" width="210" height="44"></canvas>' +
            '<div class="gs-feed" id="gsFeed"></div>' +
            '<div class="gs-metrics">' +
              '<div><span>FINGER</span><b id="gsMFinger">–</b></div>' +
              '<div><span>PINCH</span><b id="gsMPinch">–</b></div>' +
              '<div><span>SPREAD</span><b id="gsMSpread">–</b></div>' +
            '</div>' +
          '</div>' +
          '<div class="gs-steps">' +
            '<div class="gs-step" data-gs-step="1"><i>01</i><b>ZEIGEN</b><span>MAGNET-FOKUS</span></div>' +
            '<div class="gs-step" data-gs-step="2"><i>02</i><b>PINCH-TAP</b><span>KLICK · FREEZE</span></div>' +
            '<div class="gs-step" data-gs-step="3"><i>03</i><b>HOLD + ZUG</b><span>SLIDER · MOVE</span></div>' +
            '<div class="gs-step" data-gs-step="4"><i>04</i><b>2× PINCH</b><span>ZOOM · ROTATE</span></div>' +
            '<div class="gs-step" data-gs-step="5"><i>05</i><b>PEACE</b><span>IMPULS</span></div>' +
            '<div class="gs-step" data-gs-step="6"><i>06</i><b>FAUST</b><span>ZURÜCK · RESET</span></div>' +
          '</div>' +
        '</footer>' +
      '</div>';
    document.body.appendChild(el);
    this._root = el;
    this._cv = el.querySelector("#gsCanvas");
    this._ctx = this._cv.getContext("2d");
    this._scopeCv = el.querySelector("#gsScope");
    this._scopeCtx = this._scopeCv.getContext("2d");

    // Modus-Buttons & Marvel AR Gimmick-Steuerung
    el.querySelectorAll("[data-gs-mode]").forEach((btn) => {
      btn.addEventListener("click", () => this.setMode(btn.dataset.gsMode));
    });
    el.querySelectorAll("[data-gs-mask]").forEach((btn) => {
      btn.addEventListener("click", () => this.setMaskMode(btn.dataset.gsMask));
    });
    el.querySelector("#gsZoneBtn")?.addEventListener("click", () => this.cycleMaskZone());
    el.querySelector("#gsShaderBtn")?.addEventListener("click", () => this.cyclePortalShader(1));
    el.querySelector("#gsPowerBtn")?.addEventListener("click", () => this.cyclePowerMode());
    el.querySelector("#gsVisorBtn")?.addEventListener("click", () => this.toggleVisor());
    el.querySelector("#gsHandBtn")?.addEventListener("click", () => this.cycleHandStyle());
    el.querySelector("#gsGlowBtn")?.addEventListener("click", () => {
      this._glowEdge = !this._glowEdge;
      this._syncMarvelUi();
    });
    el.querySelector("#gsUndoBtn")?.addEventListener("click", () => {
      if (this._portalBoxes.length) {
        this._portalBoxes.pop();
        this._pushFeed("BOX ENTFERNT");
      }
    });
    el.querySelector("#gsClearBtn")?.addEventListener("click", () => {
      this._portalBoxes = [];
      this._pushFeed("PORTAL-BOXEN GELEERT");
    });
    el.querySelector("#gsSfxBtn")?.addEventListener("click", () => {
      this._marvelFx.sfx.enabled = !this._marvelFx.sfx.enabled;
      this._syncMarvelUi();
    });
    el.querySelector("#gsRecBtn")?.addEventListener("click", () => this.toggleRecording());
    el.querySelector("#gsHideBtn")?.addEventListener("click", () => this.setUiHidden(true));
    el.querySelector("#gsTermBtn")?.addEventListener("click", () => this.toggleTerminal());
    el.querySelector("#gsUnhideBtn")?.addEventListener("click", () => this.setUiHidden(false));

    el.querySelector("#gsGuideBtn")?.addEventListener("click", () => {
      this.onGuide();
    });
    el.querySelector("#gsThemeBtn")?.addEventListener("click", () => {
      this.onTheme();
      this._syncThemeLabel();
    });
    el.querySelector("#gsResetBtn")?.addEventListener("click", () => this.reset());
    el.querySelector("#gsReachBtn")?.addEventListener("click", () => {
      const order = ["fein", "normal", "weit"];
      const cur = this.sensor?.reachProfile || "normal";
      const next = order[(order.indexOf(cur) + 1) % order.length];
      this.sensor?.setReachProfile?.(next);
      this._syncReachLabel();
      this._pushFeed(`REACH · ${next.toUpperCase()}`);
    });

    this._onKey = (e) => {
      if (!this._open) return;
      if (e.key === "Escape") {
        e.stopPropagation();
        if (this._uiHidden) this.setUiHidden(false);
        return;
      }
      if (this._mode !== "marvel") return;
      // Tastenkürzel des Systems (Cmd, Ctrl, Alt + Taste: Vollbild, Bildschirmfoto, Neu laden …) schalten im Lab nichts um
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k >= "1" && k <= "5") {
        const m = MASK_MODES[Number(k) - 1];
        if (m) this.setMaskMode(m.id);
      } else if (k === "f") this.cycleMaskZone();
      // Optik nur mit Q / E (oder [ ]): die Pfeiltasten gehören der Figur (hoch / runter), links / rechts tun nichts
      else if (k === "]" || k === "e") this.cyclePortalShader(1);
      else if (k === "[" || k === "q") this.cyclePortalShader(-1);
      else if (k === "p") this.cyclePowerMode();
      else if (k === "v") this.toggleVisor();
      else if (k === "s") this.cycleHandStyle();
      else if (k === "g") { this._glowEdge = !this._glowEdge; this._syncMarvelUi(); }
      else if (k === "z") { if (this._portalBoxes.length) this._portalBoxes.pop(); }
      else if (k === "c") { this._portalBoxes = []; }
      else if (k === "a") { this._marvelFx.sfx.enabled = !this._marvelFx.sfx.enabled; this._syncMarvelUi(); }
      else if (k === "r") this.toggleRecording();
      else if (k === "h") this.setUiHidden(!this._uiHidden);
      else if (k === "t") this.toggleTerminal();
      else if (k === "+" || k === "=" || k === "-" || k === "arrowup" || k === "arrowdown") this.stelleFigur(k);
    };
    window.addEventListener("keydown", this._onKey, true);
    this._syncMarvelUi();
  }

  setMaskMode(id) {
    this._maskMode = id;
    if (id !== "off") {
      this._faceTracker.ensureLoaded();
      this._marvelFx.preload();
      this._visorTarget = 1;
      this._visorProgress = 0.04;
      this._marvelFx.sfx.playVisorSlam(true);
    }
    this._syncMarvelUi();
    this._pushFeed(`MASKE · ${id.toUpperCase()}`);
  }

  cycleMaskZone() {
    const idx = MASK_ZONES.findIndex((z) => z.id === this._maskZone);
    this._maskZone = MASK_ZONES[(idx + 1) % MASK_ZONES.length].id;
    this._syncMarvelUi();
    this._pushFeed(`ZONE · ${this._maskZone.toUpperCase()}`);
  }

  cyclePortalShader(delta = 1) {
    const idx = PORTAL_SHADERS.findIndex((s) => s.id === this._portalShader);
    const next = (idx + delta + PORTAL_SHADERS.length) % PORTAL_SHADERS.length;
    this._portalShader = PORTAL_SHADERS[next].id;
    this._syncMarvelUi();
    this._pushFeed(`INSIDE · ${PORTAL_SHADERS[next].label}`);
  }

  cyclePowerMode() {
    const idx = POWER_MODES.findIndex((p) => p.id === this._powerMode);
    const next = (idx + 1) % POWER_MODES.length;
    this._powerMode = POWER_MODES[next].id;
    this._syncMarvelUi();
    this._pushFeed(`FX · ${POWER_MODES[next].label}`);
  }

  cycleHandStyle() {
    const order = ["holo", "vektor", "off"];
    this._handStyle = order[(order.indexOf(this._handStyle) + 1) % order.length];
    this._syncMarvelUi();
  }

  toggleVisor() {
    this._visorTarget = this._visorTarget > 0.5 ? 0 : 1;
    this._marvelFx.sfx.playVisorSlam(this._visorTarget > 0.5);
    this._pushFeed(this._visorTarget > 0.5 ? "VISIER · ZU" : "VISIER · AUF");
  }

  /** Figur im Fenster nachstellen: + / - Groesse, Pfeil hoch / runter Hoehe. Wird gemerkt. */
  stelleFigur(k) {
    const fx = this._marvelFx;
    const spec = WELT_SPECS.doom;
    let mass = fx.figurMass ?? spec.kopfMass, versatz = fx.figurVersatz ?? spec.versatzY;
    if (k === "+" || k === "=") mass *= 1.04;
    else if (k === "-") mass /= 1.04;
    else if (k === "arrowup") versatz -= 0.03;
    else if (k === "arrowdown") versatz += 0.03;
    fx.figurMass = clamp(mass, 0.4, 1.6);
    fx.figurVersatz = clamp(versatz, -0.5, 0.9);
    try { localStorage.setItem("gesturelab.figur", JSON.stringify({ mass: fx.figurMass, versatz: fx.figurVersatz })); } catch {}
    this._pushFeed(`FIGUR · GRÖSSE ${Math.round(fx.figurMass * 100)} % · HÖHE ${Math.round(fx.figurVersatz * 100)}`);
  }

  toggleTerminal() {
    this._terminalAn = !this._terminalAn;
    this._root?.querySelector("#gsTermBtn")?.classList.toggle("is-on", this._terminalAn);
    this._pushFeed(this._terminalAn ? "CODE-TERMINAL · AN" : "CODE-TERMINAL · AUS");
  }

  setUiHidden(hidden) {
    this._uiHidden = !!hidden;
    this._root?.classList.toggle("is-ui-hidden", this._uiHidden);
  }

  toggleRecording() {
    if (this._recording) {
      try { this._recorder?.stop(); } catch {}
      this._recording = false;
      this._syncMarvelUi();
      return;
    }
    if (!this._cv || typeof MediaRecorder === "undefined") return;
    try {
      const stream = this._cv.captureStream(30);
      // MP4, wo der Browser es kann (Safari, die Mac-App, neues Chrome), sonst WebM
      const mime = ["video/mp4;codecs=avc1.640028", "video/mp4", "video/webm;codecs=vp9", "video/webm"]
        .find((m) => MediaRecorder.isTypeSupported(m)) || "";
      const endung = mime.startsWith("video/mp4") ? "mp4" : "webm";
      this._recordChunks = [];
      const rec = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: 12_000_000 });
      rec.ondataavailable = (ev) => { if (ev.data && ev.data.size) this._recordChunks.push(ev.data); };
      rec.onstop = () => {
        const blob = new Blob(this._recordChunks, { type: mime.split(";")[0] || "video/webm" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `ai-gesture-lab-${Date.now()}.${endung}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 3000);
        this._pushFeed(`VIDEO GESPEICHERT (.${endung.toUpperCase()})`);
      };
      rec.start();
      this._recorder = rec;
      this._recording = true;
      this._pushFeed("● AUFNAHME LÄUFT");
      this._syncMarvelUi();
    } catch {
      this._pushFeed("AUFNAHME NICHT UNTERSTÜTZT");
    }
  }

  _syncMarvelUi() {
    if (!this._root) return;
    const bar = this._root.querySelector("#gsMarvelBar");
    if (bar) bar.hidden = this._mode !== "marvel";
    this._root.querySelectorAll("[data-gs-mask]").forEach((b) => {
      b.classList.toggle("is-on", b.dataset.gsMask === this._maskMode);
    });
    const zone = MASK_ZONES.find((z) => z.id === this._maskZone) || MASK_ZONES[0];
    const shader = PORTAL_SHADERS.find((s) => s.id === this._portalShader) || PORTAL_SHADERS[0];
    const power = POWER_MODES.find((p) => p.id === this._powerMode) || POWER_MODES[0];
    const zb = this._root.querySelector("#gsZoneBtn");
    if (zb) zb.textContent = `ZONE: ${zone.label}`;
    const sb = this._root.querySelector("#gsShaderBtn");
    if (sb) sb.textContent = `INSIDE: ${shader.label}`;
    const pb = this._root.querySelector("#gsPowerBtn");
    if (pb) pb.textContent = `FX: ${power.label}`;
    const hb = this._root.querySelector("#gsHandBtn");
    if (hb) hb.textContent = `HAND: ${this._handStyle.toUpperCase()}`;
    this._root.querySelector("#gsGlowBtn")?.classList.toggle("is-on", this._glowEdge);
    this._root.querySelector("#gsSfxBtn")?.classList.toggle("is-on", this._marvelFx.sfx.enabled);
    const rb = this._root.querySelector("#gsRecBtn");
    if (rb) {
      rb.classList.toggle("is-rec", this._recording);
      rb.textContent = this._recording ? "■ STOP REC" : "● REC";
    }
  }

  _syncThemeLabel() {
    const isGold = document.body.classList.contains("theme-gold");
    const tb = this._root?.querySelector("#gsThemeBtn");
    if (tb) tb.textContent = isGold ? "FARBE · GOLD" : "FARBE · CYAN";
  }

  _syncReachLabel() {
    const btn = this._root?.querySelector("#gsReachBtn");
    const cur = (this.sensor?.reachProfile || "normal").toUpperCase();
    if (btn) btn.textContent = `REACH · ${cur === "NORMAL" ? "NORM" : cur}`;
  }

  _pushFeed(txt) {
    if (this._feed[0] === txt) return;
    this._feed.unshift(txt);
    if (this._feed.length > 3) this._feed.pop();
    const box = this._root?.querySelector("#gsFeed");
    if (box) {
      box.innerHTML = this._feed
        .map((s, i) => `<div class="${i === 0 ? "is-new" : ""}">${s}</div>`)
        .join("");
    }
  }

  setMode(mode) {
    this._mode = mode;
    this._root?.querySelectorAll("[data-gs-mode]").forEach((b) => {
      b.classList.toggle("is-on", b.dataset.gsMode === mode);
    });
    // In der Kalibrierung treten Titel und Fussleiste zurueck: die vier Zielkreise stehen frei an den echten Ecken.
    this._root?.classList.toggle("gs-kalibrierung", mode === "calibrate");
    if (mode === "marvel") {
      this._faceTracker.ensureLoaded();
      this._marvelFx.preload();
    }
    this._syncMarvelUi();
    this._pushFeed(`MODUS · ${mode.toUpperCase()}`);
  }

  reset() {
    this._hits = 0;
    this._sliderVal = 0.64;
    this._cardIdx = 0;
    this._voiceCount = 0;
    this._core = { x: 0.5, y: 0.48, scale: 1, rot: 0, grabbed: false, grabOffX: 0, grabOffY: 0 };
    this._cornersHit = [false, false, false, false];
    this._shocks = [];
    this._sigilStroke = [];
    this._sigilMatched = null;
    this._spatialBoxes = [
      { id: 1, x: 0.24, y: 0.36, w: 0.16, h: 0.11, label: "INCOMING.MSG", focused: false },
      { id: 2, x: 0.76, y: 0.38, w: 0.16, h: 0.11, label: "PLASMA.LINK", focused: false },
    ];
    this._grabbedBoxId = null;
    this._spawnRect = null;
    this._portalBoxes = [];
    this._portalDrawStart = null;
    this._portalDrawNow = null;
    this._visorTarget = 1;
    this._visorProgress = 1;
    this._marvelFx.siegelRuhe();
    // RESET stellt auch die Marvel-Einstellungen auf den Anfang: Doom, nur im Ausschnitt, Marvel-Portal, alle Effekte
    this._maskMode = "doom";
    this._maskZone = "portal";
    this._portalShader = "marvel";
    this._powerMode = "all";
    this._syncMarvelUi();
    this._griff = [false, false];
    this._rahmenBereitBis = 0;
    this._beideGriffSeit = 0;
    this._pushFeed("LABOR ZURÜCKGESETZT");
  }

  async open() {
    this._ensureDom();
    this._open = true;
    this._syncThemeLabel();
    this._syncReachLabel();
    this._syncMarvelUi();
    if (this._mode === "marvel") {
      this._faceTracker.ensureLoaded();
      this._marvelFx.preload();
    }
    this._root.classList.add("is-open");
    this._root.setAttribute("aria-hidden", "false");
    if (this.sensor && !this.sensor.active) {
      this.sensor.start();
    }
    this._resize();
    if (!this._raf) this._raf = requestAnimationFrame(this._tick);
  }

  close() {
    if (this._recording) this.toggleRecording();
    this.setUiHidden(false);
    this._open = false;
    this._portalDrawStart = null;
    this._portalDrawNow = null;
    this._lastHandsCache = null;
    this._lastTwoHandsCache = null;
    if (this._root) {
      this._root.classList.remove("is-open");
      this._root.setAttribute("aria-hidden", "true");
    }
    if (this._raf) {
      cancelAnimationFrame(this._raf);
      this._raf = 0;
    }
    this.onClose();
  }

  /** Wird bei jedem Live-Kamera-Frame vom Sensor gefuettert. */
  ingestFrame(frame) {
    if (!this._open) return;
    const now = performance.now();
    if (this._lastFrameAt) {
      const dt = (now - this._lastFrameAt) / 1000;
      if (dt > 0.004 && dt < 0.5) {
        this._fps = this._fps ? this._fps * 0.85 + (1 / dt) * 0.15 : 1 / dt;
      }
    }
    this._lastFrameAt = now;
    this._lastFrame = frame;

    const m = frame?.metrics;
    const m2 = frame?.secondary;
    if (frame?.hands?.length) {
      this._lastHandsCache = { hands: frame.hands, metrics: m, secondary: m2 };
      this._lastHandsAt = now;
      if (frame.hands.length >= 2) {
        this._lastTwoHandsCache = { hands: frame.hands, metrics: m, secondary: m2 };
        this._lastTwoHandsAt = now;
      }
    }
    if (m) {
      this._pinchHist.push(clamp(m.pinch, 0, 1.15));
      if (this._pinchHist.length > 60) this._pinchHist.shift();

      const reach = REACH_PROFILES[this.sensor?.reachProfile || "normal"] || REACH_PROFILES.normal;
      const hx = dehneReichweite(m.pointer.x, reach.xMin, reach.xMax);
      const hy = dehneReichweite(m.pointer.y, reach.yMin, reach.yMax);

      this._trail.push({ x: hx, y: hy, t: now });
      if (this._trail.length > 26) this._trail.shift();

      this._updateInteractions(hx, hy, m, m2, reach, now);
    } else {
      this._hoveredTile = -1;
      this._pinchWasDown = false;
      this._core.grabbed = false;
      this._twoHandPrev = null;
      this._portalDrawStart = null;
      this._portalDrawNow = null;
      this._trail = [];
    }
  }

  _updateInteractions(hx, hy, m, m2, reach, now) {
    const isPinch = m.pinch < 0.38;

    // ── Bereich ÜBEN ──
    if (this._mode === "arena") {
      let hov = -1;
      for (let i = 0; i < ARENA_TILES.length; i++) {
        if (Math.hypot(hx - ARENA_TILES[i].x, hy - ARENA_TILES[i].y) < 0.11) {
          hov = i;
          break;
        }
      }
      this._hoveredTile = hov;

      const onSlider = Math.abs(hy - 0.52) < 0.075 && hx >= 0.35 && hx <= 0.65;
      if (isPinch) {
        if (onSlider) {
          this._sliderVal = clamp((hx - 0.35) / 0.30, 0, 1);
          this._setEvent(`PINCH-SLIDER · ${Math.round(this._sliderVal * 100)}%`);
        } else if (!this._pinchWasDown && hov >= 0) {
          this._activeTile = hov;
          this._hits += 1;
          const tile = ARENA_TILES[hov];
          this._shocks.push({ x: tile.x, y: tile.y, t0: now, green: true });
          this._setEvent(`PINCH-TAP TREFFER · ${tile.label}`);
          this._pushFeed(`TAP · ${tile.label} (#${this._hits})`);
        }
      }

      // Peace -> Stimme-Puls
      if (m.isPeace) {
        if (!this._peaceSince) this._peaceSince = now;
        else if (!this._peaceFired && now - this._peaceSince >= 360) {
          this._peaceFired = true;
          this._voiceCount += 1;
          this._shocks.push({ x: 0.5, y: 0.52, t0: now, green: true });
          this._setEvent(`PEACE · STIMME SIGNAL #${this._voiceCount}`);
          this._pushFeed(`PEACE · STIMME #${this._voiceCount}`);
        }
      } else {
        this._peaceSince = 0;
        this._peaceFired = false;
      }

      // Offene Hand -> Wisch blaettert Karten
      if (m.isOpen) {
        this._swipeTrail.push({ x: hx, y: hy, t: now });
        while (this._swipeTrail.length && now - this._swipeTrail[0].t > 360) this._swipeTrail.shift();
        if (now - this._lastSwipeAt > 520 && this._swipeTrail.length >= 4) {
          const dx = hx - this._swipeTrail[0].x;
          const dy = hy - this._swipeTrail[0].y;
          if (Math.abs(dx) > 0.22 && Math.abs(dx) > Math.abs(dy) * 2.1) {
            this._lastSwipeAt = now;
            this._swipeTrail = [];
            this._cardIdx = (this._cardIdx + (dx < 0 ? 1 : 3)) % ARENA_CARDS.length;
            this._setEvent(`WISCH ${dx < 0 ? "LINKS" : "RECHTS"} · ${ARENA_CARDS[this._cardIdx]}`);
            this._pushFeed(`SWIPE · ${ARENA_CARDS[this._cardIdx]}`);
          }
        }
      } else {
        this._swipeTrail = [];
      }
    }

    // ── Modus 2: ARC CORE 3D ──
    if (this._mode === "core") {
      if (m2 && m.pinch < 0.48 && m2.pinch < 0.48) {
        const hx2 = dehneReichweite(m2.pointer.x, reach.xMin, reach.xMax);
        const hy2 = dehneReichweite(m2.pointer.y, reach.yMin, reach.yMax);
        const dist = Math.max(0.05, Math.hypot(hx2 - hx, hy2 - hy));
        const ang = Math.atan2(hy2 - hy, hx2 - hx);
        if (this._twoHandPrev) {
          this._core.scale = clamp(this._core.scale * (dist / this._twoHandPrev.dist), 0.45, 2.6);
          let da = ang - this._twoHandPrev.ang;
          if (da > Math.PI) da -= 2 * Math.PI;
          if (da < -Math.PI) da += 2 * Math.PI;
          this._core.rot += da;
          this._setEvent(`2-HAND · SCALE ${this._core.scale.toFixed(2)}×`);
        }
        this._twoHandPrev = { dist, ang };
      } else {
        this._twoHandPrev = null;
        if (isPinch) {
          if (!this._core.grabbed && Math.hypot(hx - this._core.x, hy - this._core.y) < 0.16 * this._core.scale) {
            this._core.grabbed = true;
            this._core.grabOffX = this._core.x - hx;
            this._core.grabOffY = this._core.y - hy;
            this._pushFeed("ARC CORE · GEGRIFFEN");
          }
          if (this._core.grabbed) {
            this._core.x = clamp(hx + this._core.grabOffX, 0.12, 0.88);
            this._core.y = clamp(hy + this._core.grabOffY, 0.2, 0.78);
            this._setEvent("ARC CORE · DIREKT-LINK");
          }
        } else {
          if (this._core.grabbed && m.spread > 0.92 && m.fingers >= 5) {
            this._shocks.push({ x: this._core.x, y: this._core.y, t0: now, green: false });
            this._pushFeed("ARC CORE · BURST!");
            this._setEvent("PLASMA-BURST DETONIERT");
          }
          this._core.grabbed = false;
        }
      }
      if (m.isFist) {
        this._core = { x: 0.5, y: 0.48, scale: 1, rot: 0, grabbed: false, grabOffX: 0, grabOffY: 0 };
        this._setEvent("FAUST · REAKTOR ZENTRIERT");
      }
    }

    // ── Modus 3: KALIBRIERUNG (4-Ecken-Erreichbarkeits-Check) ──
    if (this._mode === "calibrate") {
      if (hx < 0.14 && hy < 0.22) this._cornersHit[0] = true;
      if (hx > 0.86 && hy < 0.22) this._cornersHit[1] = true;
      if (hx < 0.14 && hy > 0.78) this._cornersHit[2] = true;
      if (hx > 0.86 && hy > 0.78) this._cornersHit[3] = true;
      const done = this._cornersHit.filter(Boolean).length;
      this._setEvent(done === 4 ? "ALLE 4 ECKEN KALIBRIERT · PERFEKT!" : `ECKEN-TEST: ${done}/4 ERREICHT — FAHRE ALLE 4 ECKEN AB`);
    }

    // ── Modus 4: SIGIL & PLASMA (Luft-Sigille ○ ⋈ ∨ ⚡ + Pinch-Spawn-Karten + Bring-It-Here) ──
    if (this._mode === "sigil") {
      const vw = this._cv?.clientWidth || 1280;
      const vh = this._cv?.clientHeight || 720;
      const px = hx * vw;
      const py = hy * vh;
      if (m2 && m.pinch < 0.48 && m2.pinch < 0.48) {
        this._sigilStroke = [];
        this._spawnRect = null;
        this._grabbedBoxId = null;
        const hx2 = dehneReichweite(m2.pointer.x, reach.xMin, reach.xMax);
        const hy2 = dehneReichweite(m2.pointer.y, reach.yMin, reach.yMax);
        const span = Math.hypot(hx2 - hx, hy2 - hy);
        this._setEvent(`PLASMA-ENERGIEBAND · SPANNWEITE ${Math.round(span * 100)} %`);
      } else if (isPinch) {
        if (!this._pinchWasDown) {
          // Pruefen ob ein bestehender Spatial-Node getroffen wurde
          const hit = [...this._spatialBoxes].reverse().find(
            (b) => Math.abs(hx - b.x) <= b.w * 0.55 && Math.abs(hy - b.y) <= b.h * 0.65
          );
          if (hit) {
            this._grabbedBoxId = hit.id;
            this._boxGrabStart = { x: hx, y: hy, ox: hit.x, oy: hit.y, t: now };
            this._sigilStroke = [];
            this._setEvent(`KARTE #${String(hit.id).padStart(2, "0")} GEGRIFFEN`);
          } else {
            this._grabbedBoxId = null;
            this._sigilStroke = [{ x: px, y: py }];
            this._spawnRect = { x0: hx, y0: hy, x1: hx, y1: hy };
          }
        } else if (this._grabbedBoxId != null) {
          const box = this._spatialBoxes.find((b) => b.id === this._grabbedBoxId);
          if (box && this._boxGrabStart) {
            box.x = clamp(this._boxGrabStart.ox + (hx - this._boxGrabStart.x), 0.1, 0.9);
            box.y = clamp(this._boxGrabStart.oy + (hy - this._boxGrabStart.y), 0.22, 0.78);
            if (Math.hypot(box.x - 0.5, box.y - 0.52) < 0.085) {
              this._setEvent("IN DROP-ZONE · LOSLASSEN ZUM ENTFERNEN/ENTFALTEN");
            } else {
              this._setEvent(`KARTE #${String(box.id).padStart(2, "0")} BEWEGEN`);
            }
          }
        } else {
          const last = this._sigilStroke[this._sigilStroke.length - 1];
          if (!last || Math.hypot(px - last.x, py - last.y) >= 6) {
            if (this._sigilStroke.length < 180) this._sigilStroke.push({ x: px, y: py });
          }
          if (this._spawnRect) {
            this._spawnRect.x1 = hx;
            this._spawnRect.y1 = hy;
          }
          const liveSigil = erkenneLuftSigil(this._sigilStroke);
          if (liveSigil) {
            this._setEvent(`SIGIL ERKANNT: ${liveSigil.glyph} ${liveSigil.actionHint}`);
          } else {
            this._setEvent("SIGIL ZEICHNEN (○ ⋈ ∨ ⚡) ODER KARTE SPANNEN");
          }
        }
      } else if (this._pinchWasDown) {
        if (this._grabbedBoxId != null) {
          const box = this._spatialBoxes.find((b) => b.id === this._grabbedBoxId);
          const distMoved = this._boxGrabStart ? Math.hypot(hx - this._boxGrabStart.x, hy - this._boxGrabStart.y) : 1;
          if (box && distMoved < 0.028) {
            // Kurzer Tap -> Doppel-Pinch Fokus pruefen
            if (this._boxLastTap.id === box.id && now - this._boxLastTap.t < 480) {
              box.focused = !box.focused;
              this._shocks.push({ x: box.x, y: box.y, t0: now, green: true });
              this._pushFeed(`FOKUS · #${String(box.id).padStart(2, "0")}`);
              this._boxLastTap = { t: 0, id: null };
            } else {
              this._boxLastTap = { t: now, id: box.id };
            }
          } else if (box && Math.hypot(box.x - 0.5, box.y - 0.52) < 0.085) {
            // Drop in "BRING IT HERE" -> entfaechert 2 neue verknuepfte Folge-Karten
            this._shocks.push({ x: 0.5, y: 0.52, t0: now, green: true });
            const nextN = (this._spatialBoxes[this._spatialBoxes.length - 1]?.id || 0) + 1;
            if (this._spatialBoxes.length < 7) {
              this._spatialBoxes.push({
                id: nextN,
                x: clamp(0.32 + ((nextN * 0.13) % 0.36), 0.16, 0.84),
                y: clamp(0.32 + ((nextN * 0.11) % 0.34), 0.24, 0.72),
                w: 0.15,
                h: 0.1,
                label: `NODE.${String(nextN).padStart(2, "0")}`,
                focused: false,
              });
            }
            this._pushFeed(`BRING IT HERE · #${String(box.id).padStart(2, "0")} ENTFALTET`);
          }
          this._grabbedBoxId = null;
          this._boxGrabStart = null;
        } else if (this._sigilStroke.length >= 6) {
          const match = erkenneLuftSigil(this._sigilStroke);
          if (match) {
            this._sigilMatched = { ...match, cx: match.centroid.x / vw, cy: match.centroid.y / vh };
            this._sigilBadgeUntil = now + 1800;
            this._shocks.push({ x: this._sigilMatched.cx, y: this._sigilMatched.cy, t0: now, green: true });
            this._pushFeed(`SIGIL ${match.glyph} · ${match.actionHint}`);
            this._setEvent(`AUSGELÖST: ${match.glyph} ${match.title} → ${match.actionHint}`);
          } else if (this._spawnRect) {
            const rw = Math.abs(this._spawnRect.x1 - this._spawnRect.x0);
            const rh = Math.abs(this._spawnRect.y1 - this._spawnRect.y0);
            if (rw >= 0.045 && rh >= 0.04 && this._spatialBoxes.length < 8) {
              const id = (this._spatialBoxes[this._spatialBoxes.length - 1]?.id || 0) + 1;
              this._spatialBoxes.push({
                id,
                x: clamp((this._spawnRect.x0 + this._spawnRect.x1) * 0.5, 0.12, 0.88),
                y: clamp((this._spawnRect.y0 + this._spawnRect.y1) * 0.5, 0.24, 0.76),
                w: clamp(rw, 0.12, 0.24),
                h: clamp(rh, 0.09, 0.18),
                label: `CARD.${String(id).padStart(2, "0")}`,
                focused: false,
              });
              this._shocks.push({ x: hx, y: hy, t0: now, green: false });
              this._pushFeed(`KARTE #${String(id).padStart(2, "0")} VERKNÜPFT`);
              this._setEvent(`VERKNÜPFTES FENSTER #${String(id).padStart(2, "0")} ERSTELLT`);
            }
          }
          this._sigilStroke = [];
          this._spawnRect = null;
        }
      }
      if (m.isFist) {
        this._spatialBoxes = this._spatialBoxes.slice(0, 2);
        this._sigilStroke = [];
        this._spawnRect = null;
        this._setEvent("FAUST · KARTEN ZURÜCKGESETZT");
      }
    }

    // ── Modus 5: MARVEL AR · PORTAL (Pinch-Spawn Portal-Boxen + Repulsor-Burst + Visier-Geste) ──
    if (this._mode === "marvel") {
      const bothHands = !!m2;
      // Portal-Box mit einer Hand, als bewusste Geste: Pinch eine halbe Sekunde ruhig halten (die Box „rastet ein"), dann ziehen.
      // Ein beilaeufiger Pinch (etwas greifen, etwas halten) zieht keine Box auf. Im Effekt PINCH BOXEN geht es ohne Halten.
      if (!bothHands && (this._powerMode === "boxes" || this._powerMode === "all")) {
        if (isPinch) {
          if (!this._pinchWasDown) {
            this._boxHalt = { x: hx, y: hy, t: now, fest: this._powerMode === "boxes" };
            this._portalDrawStart = null;
            this._portalDrawNow = null;
          } else if (this._boxHalt && !this._boxHalt.fest) {
            // waehrend des Haltens darf die Hand nicht wandern, sonst beginnt das Halten neu
            if (Math.hypot(hx - this._boxHalt.x, hy - this._boxHalt.y) > 0.035) this._boxHalt = { x: hx, y: hy, t: now, fest: false };
            else if (now - this._boxHalt.t > 520) { this._boxHalt.fest = true; this._shocks.push({ x: hx, y: hy, t0: now, green: this._maskMode.startsWith("doom") }); }
          }
          if (this._boxHalt?.fest) {
            if (!this._portalDrawStart) this._portalDrawStart = { x: this._boxHalt.x, y: this._boxHalt.y };
            this._portalDrawNow = { x: hx, y: hy };
            this._setEvent("PORTAL-BOX EINGERASTET · JETZT ZIEHEN");
          }
        } else if (this._pinchWasDown && this._portalDrawStart && this._portalDrawNow) {
          const rw = Math.abs(this._portalDrawNow.x - this._portalDrawStart.x);
          const rh = Math.abs(this._portalDrawNow.y - this._portalDrawStart.y);
          // In "ALLE GIMMICKS" nur bei bewusstem Aufziehen spawnen (kein Versehen beim Handheben);
          // im dedizierten "PINCH BOXEN"-Modus erzeugt auch ein kurzer Pinch-Tap sofort eine Box!
          const intentionalDrag = rw >= 0.055 && rh >= 0.055;
          if (intentionalDrag || this._powerMode === "boxes") {
            const wBox = rw < 0.03 ? 0.17 : clamp(rw, 0.1, 0.42);
            const hBox = rh < 0.03 ? 0.22 : clamp(rh, 0.1, 0.48);
            const id = (this._portalBoxes[this._portalBoxes.length - 1]?.id || 0) + 1;
            this._portalBoxes.push({
              id,
              x: clamp((this._portalDrawStart.x + this._portalDrawNow.x) * 0.5, 0.08, 0.92),
              y: clamp((this._portalDrawStart.y + this._portalDrawNow.y) * 0.5, 0.14, 0.86),
              w: wBox,
              h: hBox,
              shader: this._portalShader,
              maskMode: this._maskMode,
            });
            if (this._portalBoxes.length > 8) this._portalBoxes.shift();
            this._shocks.push({ x: hx, y: hy, t0: now, green: this._maskMode.startsWith("doom") });
            this._pushFeed(`PORTAL-BOX #${String(id).padStart(2, "0")} GESETZT`);
          }
          this._portalDrawStart = null;
          this._portalDrawNow = null;
        }
      } else {
        this._portalDrawStart = null;
        this._portalDrawNow = null;
        if (bothHands) {
          this._setEvent(
            this._maskZone === "portal"
              ? "2 HÄNDE VOR DEIN GESICHT HALTEN → IRON MAN / DR. DOOM IM AUSSCHNITT!"
              : "2-HAND PORTAL & ENERGIE AKTIV · [V] VISIER · [1-5] MASKE · [ ] SHADER"
          );
        } else if (m.spread > 0.92 && m.fingers >= 5) {
          this._marvelFx.sfx.playRepulsorBlast();
          this._shocks.push({ x: hx, y: hy, t0: now, green: this._maskMode.startsWith("doom") });
          this._setEvent(this._maskMode.startsWith("doom") ? "DR. DOOM ARKAN-IMPULS!" : "IRON MAN REPULSOR BLAST!");
        }
      }
      if (m.isFist && this._portalBoxes.length) {
        this._portalBoxes = [];
        this._pushFeed("FAUST · BOXEN GELEERT");
      }
    }

    this._pinchWasDown = isPinch;
  }

  _setEvent(txt) {
    const el = this._root?.querySelector("#gsEventTxt");
    if (el) el.textContent = txt;
  }

  _resize() {
    if (!this._cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (this._cv.width !== Math.round(w * dpr) || this._cv.height !== Math.round(h * dpr)) {
      this._cv.width = Math.round(w * dpr);
      this._cv.height = Math.round(h * dpr);
      this._ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  _tick = (now) => {
    this._raf = 0;
    if (!this._open) return;
    this._raf = requestAnimationFrame(this._tick);
    this._resize();
    this._render(now);
    this._renderScope();
    this._syncHudText();
  };

  _syncHudText() {
    const m = this._lastFrame?.metrics;
    const m2 = this._lastFrame?.secondary;
    const camTxt = this._root.querySelector("#gsCamTxt");
    const camDot = this._root.querySelector("#gsCamDot");
    const vis = this._root.querySelector("#gsVisTxt");
    const fps = this._root.querySelector("#gsFpsTxt");
    const pose = this._root.querySelector("#gsPoseTxt");
    const mf = this._root.querySelector("#gsMFinger");
    const mp = this._root.querySelector("#gsMPinch");
    const ms = this._root.querySelector("#gsMSpread");

    const vid = this.sensor?.videoElement;
    const st = this.sensor?.lastState?.zustand || (vid && vid.readyState >= 2 ? "an" : "startet");
    if (camTxt) {
      camTxt.textContent =
        vid && vid.readyState >= 2
          ? "LIVE"
          : st === "verweigert"
            ? "GESPERRT"
            : st === "fehler"
              ? "FEHLER"
              : "LÄDT …";
    }
    if (camDot) {
      camDot.style.background =
        vid && vid.readyState >= 2 ? "" : st === "verweigert" || st === "fehler" ? "#ff4e6a" : "#ffba42";
    }

    if (vis) vis.textContent = m ? (m2 ? "42/42 · 2H" : "21/21") : "SEARCH";
    if (fps) fps.textContent = this._fps > 0 ? String(Math.round(this._fps)) : "--";
    if (mf) mf.textContent = m ? String(m.fingers) : "–";
    if (mp) mp.textContent = m ? m.pinch.toFixed(2) : "–";
    if (ms) ms.textContent = m ? m.spread.toFixed(2) : "–";

    let step = 0;
    let poseText = "KEINE HAND IM BILD";
    if (st === "verweigert") {
      poseText = "KAMERA GESPERRT";
      this._setEvent("KAMERA-ZUGRIFF IM BROWSER ODER SYSTEMEINSTELLUNGEN ERLAUBEN");
    } else if (st === "fehler") {
      poseText = "KAMERA-FEHLER";
      this._setEvent(this.sensor?.lastState?.meldung || "KAMERA KONNTE NICHT GESTARTET WERDEN");
    } else if (m) {
      if (m.isFist) { step = 6; poseText = "FAUST · ZURÜCK / RESET"; }
      else if (m.isPeace) { step = 5; poseText = "PEACE · IMPULS"; }
      else if (m2 && m.pinch < 0.48 && m2.pinch < 0.48) { step = 4; poseText = "ZWEI-HAND · ZOOM / ROTATE"; }
      else if (m.pinch < 0.38) { step = this._core.grabbed ? 3 : 2; poseText = this._core.grabbed ? "HOLD + ZUG" : "PINCH · KLICK / ZIEHEN"; }
      else { step = 1; poseText = m.isOpen ? "OFFENE HAND · WISCHEN" : "ZEIGEN · MAGNET-FOKUS"; }
    } else if (this._mode === "marvel") {
      if (this._faceTracker.loading) {
        this._setEvent("LADE 3D-GESICHTS-TRACKER (478 PUNKTE) …");
      } else if (this._faceTracker.failed) {
        this._setEvent(`3D-GESICHTS-TRACKER FEHLER: ${this._faceTracker.error || "OFFLINE"}`);
      } else if (this._lastFacePose) {
        this._setEvent(
          this._maskZone === "portal"
            ? "3D-GESICHT ERKANNT · BEIDE HÄNDE VOR DEIN GESICHT HALTEN ODER [F] VOLLGESICHT!"
            : "3D-GESICHT ERKANNT · [1-5] MASKE · [F] ZONE · [V] VISIER · [Q/E] SHADER"
        );
      } else if (vid && vid.readyState >= 2) {
        this._setEvent("GESICHT & HÄNDE VOR DIE KAMERA HALTEN — [1-5] MASKE · [F] ZONE");
      }
    }
    if (pose) pose.textContent = poseText;
    this._root.querySelectorAll("[data-gs-step]").forEach((s) => {
      s.classList.toggle("is-active", Number(s.dataset.gsStep) === step);
    });
  }

  _renderScope() {
    const ctx = this._scopeCtx;
    const w = this._scopeCv.width;
    const h = this._scopeCv.height;
    const rxRgb = rgbVar("--rx-rgb", "87,240,255");
    const gRgb = rgbVar("--sig-green-rgb", "33,208,122");

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "rgba(4, 10, 16, 0.72)";
    ctx.fillRect(0, 0, w, h);

    // Klick-Schwellenlinie (0.36)
    const thY = h * (1 - 0.36 / 1.15);
    ctx.save();
    ctx.strokeStyle = `rgba(${gRgb}, 0.55)`;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(4, thY);
    ctx.lineTo(w - 4, thY);
    ctx.stroke();
    ctx.restore();

    if (this._pinchHist.length < 2) return;
    ctx.save();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = `rgb(${rxRgb})`;
    ctx.beginPath();
    this._pinchHist.forEach((v, i) => {
      const x = 4 + ((w - 8) * i) / (this._pinchHist.length - 1);
      const y = 4 + (h - 8) * (1 - clamp(v / 1.15, 0, 1));
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.restore();
  }

  _render(now) {
    const ctx = this._ctx;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const rxRgb = rgbVar("--rx-rgb", "87,240,255");
    const hiRgb = rgbVar("--rx-hi-rgb", "169,247,255");
    const gRgb = rgbVar("--sig-green-rgb", "33,208,122");

    ctx.clearRect(0, 0, w, h);

    // 1. Gespiegelte Live-Webcam (exaktes Cover-Rechteck — EINHEITLICHE Wahrheit fuer Bild, Maske & Haende!)
    const isMarvel = this._mode === "marvel";
    const video = this.sensor?.videoElement;
    const cover = berechneCoverRect(video, w, h);
    if (video && video.readyState >= 2) {
      ctx.save();
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
      ctx.globalAlpha = isMarvel ? 0.96 : 0.42;
      ctx.drawImage(video, cover.dx, cover.dy, cover.dw, cover.dh);
      ctx.restore();
    }

    // Kino-Vignette (im MARVEL AR Modus nur sanft am Bildrand, damit das Gesicht klar bleibt)
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * (isMarvel ? 0.36 : 0.18), w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    vig.addColorStop(0, isMarvel ? "rgba(0, 0, 0, 0)" : "rgba(4, 10, 18, 0.12)");
    vig.addColorStop(1, isMarvel ? "rgba(2, 6, 12, 0.52)" : "rgba(2, 6, 12, 0.88)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    // 2. Feines AR-Raster + Scanner-Linie (in Labor-Modi; in MARVEL AR dezent aus fuer Film-Look)
    if (!isMarvel) {
      ctx.save();
      ctx.strokeStyle = `rgba(${rxRgb}, 0.055)`;
      ctx.lineWidth = 1;
      const step = 48;
      for (let x = 0; x < w; x += step) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
      for (let y = 0; y < h; y += step) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
      const scanY = ((now * 0.06) % h);
      const sg = ctx.createLinearGradient(0, scanY - 24, 0, scanY + 24);
      sg.addColorStop(0, `rgba(${rxRgb}, 0)`);
      sg.addColorStop(0.5, `rgba(${hiRgb}, 0.10)`);
      sg.addColorStop(1, `rgba(${rxRgb}, 0)`);
      ctx.fillStyle = sg;
      ctx.fillRect(0, scanY - 24, w, 48);
      ctx.restore();
    }

    // 3. Modus-spezifische Hologramm-Buehne
    const reach = REACH_PROFILES[this.sensor?.reachProfile || "normal"] || REACH_PROFILES.normal;
    if (isMarvel) this._drawMarvelAr(ctx, w, h, rxRgb, hiRgb, gRgb, now, video, cover);
    if (this._mode === "arena") this._drawArena(ctx, w, h, rxRgb, hiRgb, gRgb);
    if (this._mode === "core") this._drawArcCore(ctx, w, h, rxRgb, hiRgb, gRgb, now);
    if (this._mode === "sigil") this._drawSigilPlasma(ctx, w, h, rxRgb, hiRgb, gRgb, now);
    if (this._mode === "calibrate") this._drawCalibration(ctx, w, h, rxRgb, hiRgb, gRgb, reach);

    // 4. Schockwellen
    this._shocks = this._shocks.filter((s) => now - s.t0 < 700);
    for (const s of this._shocks) {
      const p = (now - s.t0) / 700;
      const col = s.green ? gRgb : hiRgb;
      ctx.save();
      ctx.strokeStyle = `rgba(${col}, ${(1 - p) * 0.9})`;
      ctx.lineWidth = 2.4 * (1 - p);
      ctx.beginPath();
      ctx.arc(s.x * w, s.y * h, 18 + p * 180, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 5. Bewegungsspur der Hand (in Labor-Modi; in MARVEL AR aus fuer sauberes Film-Kamerabild)
    if (!isMarvel && this._trail.length >= 2) {
      ctx.save();
      for (let i = 1; i < this._trail.length; i++) {
        const a = i / this._trail.length;
        ctx.strokeStyle = `rgba(${hiRgb}, ${(a * 0.42).toFixed(2)})`;
        ctx.lineWidth = a * 2.4;
        ctx.beginPath();
        ctx.moveTo(this._trail[i - 1].x * w, this._trail[i - 1].y * h);
        ctx.lineTo(this._trail[i].x * w, this._trail[i].y * h);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 6. Vollbild-21-Punkt-Haende (1:1 auf Cover-Video + stabile 2-Hand-Portal-Bruecke gegen Kurz-Aussetzer!)
    const liveHands = this._lastFrame?.hands || [];
    const useTwoCache = liveHands.length < 2 && this._lastTwoHandsCache && now - this._lastTwoHandsAt < 280;
    const useOneCache = !useTwoCache && !liveHands.length && this._lastHandsCache && now - this._lastHandsAt < 200;
    const hands = useTwoCache ? this._lastTwoHandsCache.hands : useOneCache ? this._lastHandsCache.hands : liveHands;
    const m = useTwoCache ? this._lastTwoHandsCache.metrics : useOneCache ? this._lastHandsCache.metrics : this._lastFrame?.metrics;
    const m2 = useTwoCache ? this._lastTwoHandsCache.secondary : useOneCache ? this._lastHandsCache.secondary : this._lastFrame?.secondary;
    const pinchTight = m ? clamp((0.82 - m.pinch) / 0.46, 0, 1) : 0;
    const pinchTight2 = m2 ? clamp((0.82 - m2.pinch) / 0.46, 0, 1) : 0;
    const handCenters = [];
    // Aufnahme-Ansicht (Taste H) im Marvel-Modus: kein Hand-Skelett ueber den Haenden, nur Siegel, Fenster und Maske.
    const drawHandsMode = isMarvel ? (this._uiHidden ? "off" : this._handStyle) : "holo";
    for (let hi = 0; hi < hands.length; hi++) {
      const lm = hands[hi];
      const pts = lm.map((p) => ({ x: cover.dx + (1 - p.x) * cover.dw, y: cover.dy + p.y * cover.dh, z: p.z || 0 }));
      const palmC = {
        x: (pts[0].x + pts[5].x + pts[9].x + pts[13].x + pts[17].x) / 5,
        y: (pts[0].y + pts[5].y + pts[9].y + pts[13].y + pts[17].y) / 5,
      };
      handCenters.push(palmC);
      if (drawHandsMode === "off") continue;
      if (drawHandsMode === "vektor") {
        // Praezises Cyan-/ Gold-Vektor-Skelett (kein billiges Rot/Neongruen!)
        ctx.save();
        ctx.strokeStyle = `rgba(${rxRgb}, 0.88)`;
        ctx.lineWidth = 1.9;
        ctx.lineCap = "round";
        for (const [a, b] of HAND_BONES) {
          ctx.beginPath();
          ctx.moveTo(pts[a].x, pts[a].y);
          ctx.lineTo(pts[b].x, pts[b].y);
          ctx.stroke();
        }
        for (let k = 0; k < pts.length; k++) {
          const isTip = k === 4 || k === 8;
          ctx.fillStyle = isTip ? "#ffffff" : `rgb(${hiRgb})`;
          ctx.beginPath();
          ctx.arc(pts[k].x, pts[k].y, isTip ? 4.4 : 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else {
        const pt = hi === 0 ? pinchTight : pinchTight2;
        const col = hi === 0 ? (pt > 0.58 ? gRgb : rxRgb) : rxRgb;
        drawHologramHand(ctx, pts, {
          mainRgb: col,
          hiRgb,
          greenRgb: gRgb,
          pinchTight: pt,
          isPrimary: hi === 0,
          idle: false,
          t: now,
        });
      }
    }

    if (handCenters.length === 2 && !isMarvel) {
      const [a, b] = handCenters;
      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5;
      const bothPinch = pinchTight > 0.55 && pinchTight2 > 0.55;
      ctx.save();
      if (bothPinch) {
        // Stark / Dr. Doom Plasma-Energieband zwischen beiden Zeigefinger-Pinches!
        const p1lm = hands[0][8], p2lm = hands[1][8];
        const ax = cover.dx + (1 - p1lm.x) * cover.dw, ay = cover.dy + p1lm.y * cover.dh;
        const bx = cover.dx + (1 - p2lm.x) * cover.dw, by = cover.dy + p2lm.y * cover.dh;
        const dx = bx - ax, dy = by - ay;
        const len = Math.max(1, Math.hypot(dx, dy));
        const nx = -dy / len, ny = dx / len;
        const amp = Math.min(36, len * 0.13);
        const ph = now * 0.008;
        ctx.shadowColor = `rgb(${rxRgb})`;
        ctx.shadowBlur = 18;
        ctx.strokeStyle = `rgba(${rxRgb}, 0.42)`;
        ctx.lineWidth = 11;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.bezierCurveTo(
          ax + dx * 0.33 + nx * Math.sin(ph) * amp, ay + dy * 0.33 + ny * Math.sin(ph) * amp,
          ax + dx * 0.67 - nx * Math.sin(ph) * amp, ay + dy * 0.67 - ny * Math.sin(ph) * amp,
          bx, by
        );
        ctx.stroke();
        ctx.shadowBlur = 8;
        ctx.strokeStyle = `rgba(${hiRgb}, 0.96)`;
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.quadraticCurveTo(
          (ax + bx) * 0.5 + nx * Math.cos(ph * 1.4) * amp * 1.25,
          (ay + by) * 0.5 + ny * Math.cos(ph * 1.4) * amp * 1.25,
          bx, by
        );
        ctx.strokeStyle = `rgba(${gRgb}, 0.72)`;
        ctx.lineWidth = 1.3;
        ctx.stroke();
      } else {
        ctx.strokeStyle = `rgba(${hiRgb}, 0.72)`;
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 6]);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.strokeStyle = `rgba(${rxRgb}, 0.75)`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(mx, my, 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(mx, my, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Code-Terminal zuletzt: es liegt ueber dem Bild und zeigt die echten Werte dieses Bildes
    if (isMarvel && this._terminalAn) {
      // Mit eingeblendetem Menü sitzt das Terminal zwischen Steuerleiste und Fußleiste, in der Aufnahme-Ansicht (H) unten in der Ecke.
      let ty = 0, th = h;
      if (!this._uiHidden) {
        const oben = this._root.querySelector("#gsMarvelBar")?.getBoundingClientRect();
        const unten = this._root.querySelector(".gs-footer")?.getBoundingClientRect();
        if (oben && unten && unten.top - oben.bottom > 200) { ty = oben.bottom; th = unten.top - oben.bottom + 6; }
      }
      ctx.save();
      ctx.translate(0, ty);
      this._terminal.draw(ctx, w, th, now, rxRgb, hiRgb, {
        haende: hands.length,
        offen: hands.map((lm) => handOffenheit(lm).offen),
        siegelPx: this._marvelFx.siegelPx || [],
        fenster: !!this._rahmenAktiv,
        maske: this._maskMode.startsWith("doom") ? "Doom" : this._maskMode === "off" ? "aus" : "Stark",
        fps: this._fps,
        gold: document.body.classList.contains("theme-gold"),
      });
      ctx.restore();
    }
  }

  _drawMarvelAr(ctx, w, h, rxRgb, hiRgb, gRgb, now, video, cover) {
    // Sanfte mechanische Visier-Interpolation (Clank-Down / Open-Up)
    this._visorProgress += (this._visorTarget - this._visorProgress) * 0.24;
    if (Math.abs(this._visorTarget - this._visorProgress) < 0.004) this._visorProgress = this._visorTarget;

    // Kurze Aussetzer der Gesichtserkennung (Haende vor dem Gesicht) ueberbruecken: sonst blitzt die Fenster-Welt ohne Kopf auf.
    const livePose = this._mockFacePose || this._faceTracker.detect(video, now, w, h, cover);
    if (livePose) {
      this._poseHalt = livePose;
      this._poseHaltAt = now;
    }
    // Sind Haende im Bild, verdecken sie oft das Gesicht: dann gilt die letzte gesehene Kopflage weiter (bis zu 30 s),
    // damit die Figur im Fenster auf dem Koerper stehen bleibt. Ohne Haende nur kurz (sonst klebt eine Maske im Leeren).
    const haendeDa = (this._lastFrame?.hands || []).length > 0 || (this._lastHandsCache && now - this._lastHandsAt < 400);
    const facePose = livePose || (this._poseHalt && now - this._poseHaltAt < (haendeDa ? 30000 : 900) ? this._poseHalt : null);
    this._lastFacePose = facePose;
    const themeTone = document.body.classList.contains("theme-gold")
      ? "gold"
      : document.body.classList.contains("theme-green")
        ? "green"
        : "blue";

    const liveHands = this._lastFrame?.hands || [];
    const useTwoCache = liveHands.length < 2 && this._lastTwoHandsCache && now - this._lastTwoHandsAt < 280;
    const useOneCache = !useTwoCache && !liveHands.length && this._lastHandsCache && now - this._lastHandsAt < 200;
    const hands = useTwoCache ? this._lastTwoHandsCache.hands : useOneCache ? this._lastHandsCache.hands : liveHands;
    const m = useTwoCache ? this._lastTwoHandsCache.metrics : useOneCache ? this._lastHandsCache.metrics : this._lastFrame?.metrics;
    const m2 = useTwoCache ? this._lastTwoHandsCache.secondary : useOneCache ? this._lastHandsCache.secondary : this._lastFrame?.secondary;
    const powerSurge = m && m2 && m.pinch < 0.48 && m2.pinch < 0.48 ? 0.95 : m && m.fingers >= 4 && m.spread > 0.78 ? 0.62 : 0.22;

    // 1. Vollgesicht- oder Cyborg-Split-Maske (wenn Zone != "portal")
    if (facePose && this._maskMode !== "off") {
      if (this._maskZone === "full") {
        this._marvelFx.drawMarvelMask(ctx, facePose, this._maskMode, {
          visorProgress: this._visorProgress,
          powerSurge,
          now,
        });
      } else if (this._maskZone === "split") {
        const splitX = facePose.cx + Math.sin(now * 0.0018) * facePose.faceW * 0.55;
        ctx.save();
        ctx.beginPath();
        ctx.rect(splitX, 0, w - splitX, h);
        ctx.clip();
        this._marvelFx.drawMarvelMask(ctx, facePose, this._maskMode, {
          visorProgress: this._visorProgress,
          powerSurge: Math.max(0.45, powerSurge),
          now,
        });
        ctx.restore();
        // Gluehende Cyborg-Scanlinie ueber das Gesicht
        const scRgb = this._maskMode.startsWith("doom") ? "64, 255, 136" : "88, 228, 255";
        ctx.save();
        ctx.strokeStyle = `rgb(${scRgb})`;
        ctx.shadowColor = `rgb(${scRgb})`;
        ctx.shadowBlur = 16;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(splitX, facePose.forehead.y - facePose.faceH * 0.35);
        ctx.lineTo(splitX, facePose.chin.y + facePose.faceH * 0.25);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 2. Verknuepfte Pinch-Spawn Portal-Boxen (#01 -> #02 -> #03 ... Reel 3 Mode 2 + Marvel Mask Inside!)
    if (this._portalBoxes.length) {
      ctx.save();
      for (let i = 1; i < this._portalBoxes.length; i++) {
        const a = this._portalBoxes[i - 1], b = this._portalBoxes[i];
        ctx.strokeStyle = `rgba(${hiRgb}, 0.62)`;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(a.x * w, a.y * h);
        ctx.lineTo(b.x * w, b.y * h);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.restore();

      for (const box of this._portalBoxes) {
        const bw = box.w * w, bh = box.h * h;
        const minX = box.x * w - bw * 0.5;
        const minY = box.y * h - bh * 0.5;
        this._marvelFx.drawPortalRegion(
          ctx,
          { bounds: { minX, minY, maxX: minX + bw, maxY: minY + bh, w: bw, h: bh } },
          video,
          w,
          h,
          {
            shader: box.shader || this._portalShader,
            maskMode: box.maskMode || this._maskMode,
            facePose,
            overlayMaskInShader: this._maskZone === "portal",
            visorProgress: this._visorProgress,
            powerSurge: 0.72,
            glowEdge: this._glowEdge,
            badge: `#${String(box.id).padStart(2, "0")} · ${(box.shader || this._portalShader).toUpperCase()}`,
            themeTone,
            now,
            rxRgb,
            hiRgb,
          }
        );
      }
    }

    // Laufendes Aufzieh-Rechteck beim bewussten Ziehen einer neuen Portal-Box (>=36px gegen Mikro-Pinch-Blitzer)
    if (this._portalDrawStart && this._portalDrawNow) {
      const rawW = Math.abs(this._portalDrawNow.x - this._portalDrawStart.x) * w;
      const rawH = Math.abs(this._portalDrawNow.y - this._portalDrawStart.y) * h;
      if (rawW >= 64 && rawH >= 64) {
        const x0 = Math.min(this._portalDrawStart.x, this._portalDrawNow.x) * w;
        const y0 = Math.min(this._portalDrawStart.y, this._portalDrawNow.y) * h;
        this._marvelFx.drawPortalRegion(
          ctx,
          { bounds: { minX: x0, minY: y0, maxX: x0 + rawW, maxY: y0 + rawH, w: rawW, h: rawH } },
          video,
          w,
          h,
          {
            shader: this._portalShader,
            maskMode: this._maskMode,
            facePose,
            overlayMaskInShader: this._maskZone === "portal",
            visorProgress: this._visorProgress,
            powerSurge: 0.85,
            glowEdge: this._glowEdge,
            badge: "NEUES PORTAL",
            themeTone,
            now,
            rxRgb,
            hiRgb,
          }
        );
      }
    }

    // 3. LIVE 4-PUNKT HAND-PORTAL ZWISCHEN BEIDEN HÄNDEN (EXAKT REEL 3 + IRON MAN / DR. DOOM NUR IM AUSSCHNITT!)
    const showPortal =
      (this._powerMode === "all" || this._powerMode === "portal" || this._powerMode === "boxes") &&
      (this._maskZone === "portal" || this._portalShader !== "marvel");
    let activeQuad = null;
    // Entweder Siegel oder Fenster: Das Fenster geht nur auf, wenn beide Haende die Ecke zeigen
    // (Zeigefinger gestreckt, die drei anderen Finger eingerollt). Es bleibt offen, bis eine Hand sich oeffnet.
    let rahmenGeste = false;
    if (hands.length >= 2) {
      const o0 = handOffenheit(hands[0]);
      const o1 = handOffenheit(hands[1]);
      // Erst die Energielinie, dann das Fenster:
      //   · Pinch an beiden Haenden (Daumen an Zeigefinger): nur der Funke zwischen den Griffen, KEIN Fenster.
      //   · Gehen danach an beiden Haenden Daumen und Zeigefinger auseinander, waechst das Fenster aus der Linie.
      //   · Beide wieder zum Pinch: Fenster zu, Linie zurueck. Eine Hand flach geoeffnet: Fenster zu.
      if (!this._griff) this._griff = [false, false];
      const pinch = [m ? m.pinch : 1, m2 ? m2.pinch : 1];
      for (let i = 0; i < 2; i++) this._griff[i] = this._griff[i] ? pinch[i] < 0.6 : pinch[i] < 0.38; // mit Hysterese, kein Flackern
      const beideGriff = this._griff[0] && this._griff[1];
      // Das Fenster gibt es NUR nach der Energielinie: beide Haende muessen erst wirklich gepincht haben, und die Linie muss
      // einen Moment gestanden haben. Eine Hand auf dem Weg zum Pinch (Zeigefinger gestreckt, Finger eingerollt) oeffnet nichts.
      if (beideGriff) {
        if (!this._beideGriffSeit) this._beideGriffSeit = now;
        if (now - this._beideGriffSeit > 350) this._rahmenBereitBis = now + 2500;
      } else {
        this._beideGriffSeit = 0;
      }
      const gespreizt0 = !this._griff[0] && o0.drei < 0.6 && o0.zeige > 0.35;
      const gespreizt1 = !this._griff[1] && o1.drei < 0.6 && o1.zeige > 0.35;
      if (beideGriff) rahmenGeste = false;
      else if (this._rahmenAktiv) rahmenGeste = o0.drei < 0.7 && o1.drei < 0.7;
      else rahmenGeste = gespreizt0 && gespreizt1 && now < (this._rahmenBereitBis || 0);
    }
    this._rahmenAktiv = rahmenGeste;
    if (showPortal && rahmenGeste) {
      const quad = this._marvelFx.computeHandPortalQuad(hands, w, h, cover);
      if (quad) {
        activeQuad = quad;
        this._marvelFx.drawPortalRegion(ctx, quad, video, w, h, {
          shader: this._portalShader,
          maskMode: this._maskMode,
          facePose,
          overlayMaskInShader: this._maskZone === "portal",
          visorProgress: this._visorProgress,
          powerSurge: Math.max(0.65, powerSurge),
          glowEdge: this._glowEdge,
          // Aufnahme-Ansicht (Taste H): keine Beschriftung im Fenster, das Bild gehoert dem Effekt.
          badge: this._uiHidden
            ? ""
            : this._portalShader === "marvel"
              ? (this._maskMode.startsWith("doom") ? "DOOM · AUSSCHNITT" : "MARK 85 · AUSSCHNITT")
              : `${(PORTAL_SHADERS.find((s) => s.id === this._portalShader)?.label || this._portalShader).toUpperCase()}`,
          themeTone,
          now,
          rxRgb,
          hiRgb,
        });
      }
    }

    // 4. Iron Man Repulsor + Dr. Strange / Dr. Doom Mandalas + Arkan-Blitzbogen (100 % Cyan-/ Gold-Theme-synchron!)
    this._marvelFx.drawHandSuperpowers(ctx, hands, [m, m2], w, h, {
      powerMode: this._powerMode,
      maskMode: this._maskMode,
      coverRect: cover,
      portalQuad: activeQuad,
      themeTone,
      rxRgb,
      hiRgb,
      now,
    });

    // 5. Authentisches Marvel Innenhelm-HUD (Cyan-/ Gold-/ Latveria Arcanum)
    this._marvelFx.drawHelmetHud(ctx, w, h, this._maskMode, facePose, now, { themeTone, rxRgb, hiRgb });
  }

  _drawArena(ctx, w, h, rxRgb, hiRgb, gRgb) {
    // 4 schwebende AR-Kacheln mit L-Eck-Winkeln
    for (let i = 0; i < ARENA_TILES.length; i++) {
      const t = ARENA_TILES[i];
      const cx = t.x * w, cy = t.y * h;
      const bw = 186, bh = 78;
      const x = cx - bw / 2, y = cy - bh / 2;
      const hov = this._hoveredTile === i;
      const act = this._activeTile === i;
      const col = hov ? gRgb : act ? hiRgb : rxRgb;

      ctx.save();
      ctx.fillStyle = hov ? "rgba(8, 22, 32, 0.78)" : "rgba(8, 16, 26, 0.58)";
      ctx.strokeStyle = `rgba(${col}, ${hov ? 0.92 : act ? 0.55 : 0.28})`;
      ctx.lineWidth = hov ? 1.8 : 1;
      ctx.beginPath();
      ctx.roundRect(x, y, bw, bh, 12);
      ctx.fill();
      ctx.stroke();

      // 4 scharfe L-Eck-Winkel
      const L = 12;
      ctx.strokeStyle = `rgb(${col})`;
      ctx.lineWidth = 2;
      const corners = [
        [x - 4, y - 4, 1, 1], [x + bw + 4, y - 4, -1, 1],
        [x - 4, y + bh + 4, 1, -1], [x + bw + 4, y + bh + 4, -1, -1],
      ];
      for (const [qx, qy, sx, sy] of corners) {
        ctx.beginPath();
        ctx.moveTo(qx, qy + sy * L);
        ctx.lineTo(qx, qy);
        ctx.lineTo(qx + sx * L, qy);
        ctx.stroke();
      }

      ctx.fillStyle = "#fff";
      ctx.font = "600 13px 'Share Tech Mono', monospace";
      ctx.textAlign = "center";
      ctx.fillText(t.label, cx, cy - 4);
      ctx.fillStyle = `rgba(${col}, 0.88)`;
      ctx.font = "500 9.5px 'Share Tech Mono', monospace";
      ctx.fillText(hov ? "LOCK · PINCH-TAP" : t.sub, cx, cy + 16);
      ctx.restore();
    }

    // Zentraler AR-Slider + Wisch-Karussell + Treffer
    const cx = w * 0.5, cy = h * 0.52;
    const sw = Math.min(340, w * 0.30);
    ctx.save();
    ctx.fillStyle = "rgba(8, 16, 26, 0.66)";
    ctx.strokeStyle = `rgba(${rxRgb}, 0.34)`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(cx - sw / 2 - 20, cy - 58, sw + 40, 118, 16);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.fillStyle = `rgb(${hiRgb})`;
    ctx.font = "600 10px 'Share Tech Mono', monospace";
    ctx.fillText(`TREFFER: ${this._hits}   ·   KARTE ${this._cardIdx + 1}/4: ${ARENA_CARDS[this._cardIdx]}`, cx, cy - 30);
    // es ist ein Uebungsfeld — das steht jetzt da.
    ctx.font = "600 11px 'Share Tech Mono', monospace";
    ctx.fillStyle = `rgba(${hiRgb}, 0.92)`;
    ctx.fillText("ÜBUNGSFELD · HIER ÖFFNET NICHTS — DU TRAINIERST DIE DREI GRIFFE", cx, cy - 96);
    ctx.font = "500 10px 'Share Tech Mono', monospace";
    ctx.fillStyle = `rgba(${hiRgb}, 0.66)`;
    ctx.fillText("PINCH AUF EINE KACHEL = TREFFER   ·   REGLER GREIFEN UND ZIEHEN   ·   OFFENE HAND WISCHEN = NÄCHSTE KARTE", cx, cy - 78);
    ctx.font = "600 10px 'Share Tech Mono', monospace";
    ctx.fillStyle = `rgb(${hiRgb})`;

    // Slider-Track
    const sx = cx - sw / 2, sy = cy + 6;
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.beginPath(); ctx.roundRect(sx, sy, sw, 6, 3); ctx.fill();
    const grad = ctx.createLinearGradient(sx, sy, sx + sw, sy);
    grad.addColorStop(0, `rgb(${rxRgb})`);
    grad.addColorStop(1, `rgb(${gRgb})`);
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.roundRect(sx, sy, Math.max(8, sw * this._sliderVal), 6, 3); ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(sx + sw * this._sliderVal, sy + 3, 7, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = "rgba(255,255,255,0.68)";
    ctx.font = "500 10px 'Share Tech Mono', monospace";
    ctx.fillText(`PINCH-SLIDER: ${Math.round(this._sliderVal * 100)}%   ·   PEACE-SIGNALE: ${this._voiceCount}`, cx, cy + 38);
    ctx.restore();
  }

  _drawArcCore(ctx, w, h, rxRgb, hiRgb, gRgb, now) {
    const cx = this._core.x * w;
    const cy = this._core.y * h;
    const R = 104 * this._core.scale;
    const col = this._core.grabbed ? gRgb : rxRgb;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(this._core.rot);

    // Plasma-Korona
    const glow = ctx.createRadialGradient(0, 0, R * 0.1, 0, 0, R * 1.45);
    glow.addColorStop(0, `rgba(${hiRgb}, 0.42)`);
    glow.addColorStop(0.45, `rgba(${col}, 0.16)`);
    glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, R * 1.45, 0, Math.PI * 2); ctx.fill();

    // 3 gegenlaeufige Luenetten-Ringe
    ctx.strokeStyle = `rgba(${hiRgb}, 0.85)`;
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.stroke();

    ctx.save();
    ctx.rotate(now * 0.0005);
    ctx.strokeStyle = `rgba(${col}, 0.55)`;
    ctx.lineWidth = 2.2;
    ctx.setLineDash([18, 12]);
    ctx.beginPath(); ctx.arc(0, 0, R * 1.16, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.rotate(-now * 0.0008);
    ctx.strokeStyle = `rgba(${hiRgb}, 0.42)`;
    ctx.lineWidth = 1;
    for (let i = 0; i < 36; i++) {
      const a = (i * 10 * Math.PI) / 180;
      const r1 = i % 3 === 0 ? R * 0.72 : R * 0.78;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.lineTo(Math.cos(a) * R * 0.86, Math.sin(a) * R * 0.86);
      ctx.stroke();
    }
    ctx.restore();

    // Kern
    ctx.fillStyle = `rgba(${hiRgb}, 0.92)`;
    ctx.beginPath(); ctx.arc(0, 0, R * 0.24, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.textAlign = "center";
    ctx.fillStyle = `rgb(${hiRgb})`;
    ctx.font = "600 10px 'Share Tech Mono', monospace";
    ctx.fillText(`ARC CORE · ${this._core.scale.toFixed(2)}× · ${Math.round((this._core.rot * 180) / Math.PI)}°`, cx, cy + R * 1.38);
    ctx.restore();
  }

  _drawSigilPlasma(ctx, w, h, rxRgb, hiRgb, gRgb, now) {
    // 1. Zentrale "BRING IT HERE" Zielzone (Reel 4)
    const zx = w * 0.5, zy = h * 0.52;
    const zr = Math.min(w, h) * 0.085;
    ctx.save();
    ctx.setLineDash([5, 6]);
    ctx.strokeStyle = `rgba(${hiRgb}, 0.45)`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(zx, zy, zr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.textAlign = "center";
    ctx.font = "600 9.5px 'Share Tech Mono', monospace";
    ctx.fillStyle = `rgba(${hiRgb}, 0.76)`;
    ctx.fillText("BRING IT HERE", zx, zy - 4);
    ctx.fillStyle = `rgba(${rxRgb}, 0.56)`;
    ctx.font = "500 8px 'Share Tech Mono', monospace";
    ctx.fillText("PINCH = MOVE · 2× PINCH = FOKUS", zx, zy + 11);
    ctx.restore();

    // 2. Verknuepfte Spatial Cards (#01 -> #02 -> #03 ...) mit neuralen Verbindungsfaeden (Reel 3 & 4)
    ctx.save();
    for (let i = 1; i < this._spatialBoxes.length; i++) {
      const a = this._spatialBoxes[i - 1];
      const b = this._spatialBoxes[i];
      ctx.strokeStyle = `rgba(${rxRgb}, 0.52)`;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.moveTo(a.x * w, a.y * h);
      ctx.lineTo(b.x * w, b.y * h);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    for (const box of this._spatialBoxes) {
      const cx = box.x * w, cy = box.y * h;
      const bw = box.w * w * (box.focused ? 1.22 : 1);
      const bh = box.h * h * (box.focused ? 1.22 : 1);
      const col = box.focused ? gRgb : this._grabbedBoxId === box.id ? hiRgb : rxRgb;
      ctx.fillStyle = "rgba(6, 13, 24, 0.74)";
      ctx.strokeStyle = `rgba(${col}, ${box.focused ? 0.96 : 0.65})`;
      ctx.lineWidth = box.focused ? 2 : 1.3;
      ctx.beginPath();
      ctx.roundRect(cx - bw / 2, cy - bh / 2, bw, bh, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = `rgb(${col})`;
      ctx.font = "700 10px 'Share Tech Mono', monospace";
      ctx.textAlign = "left";
      ctx.fillText(`#${String(box.id).padStart(2, "0")} ${box.label}`, cx - bw / 2 + 12, cy - bh / 2 + 20);
      ctx.fillStyle = "rgba(220, 238, 255, 0.72)";
      ctx.font = "500 9px 'Share Tech Mono', monospace";
      ctx.fillText(box.focused ? "◈ FOKUS AKTIV" : "PINCH & ZIEHEN", cx - bw / 2 + 12, cy + 8);
    }
    ctx.restore();

    // 3. Laufendes Aufzieh-Rechteck oder leuchtender Luft-Sigil-Pfad
    if (this._sigilStroke.length >= 2) {
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.shadowColor = `rgb(${rxRgb})`;
      ctx.shadowBlur = 16;
      ctx.strokeStyle = `rgba(${hiRgb}, 0.95)`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(this._sigilStroke[0].x, this._sigilStroke[0].y);
      for (let i = 1; i < this._sigilStroke.length; i++) {
        ctx.lineTo(this._sigilStroke[i].x, this._sigilStroke[i].y);
      }
      ctx.stroke();
      ctx.restore();
    }

    // 4. Sigil-Erfolgsabzeichen + Runen-Legende oben mittig
    if (this._sigilMatched && now < this._sigilBadgeUntil) {
      ctx.save();
      ctx.textAlign = "center";
      ctx.fillStyle = `rgb(${gRgb})`;
      ctx.font = "700 16px 'Rajdhani', sans-serif";
      ctx.fillText(`${this._sigilMatched.glyph} ${this._sigilMatched.title} → ${this._sigilMatched.actionHint}`, w * 0.5, 165);
      ctx.restore();
    } else {
      ctx.save();
      ctx.textAlign = "center";
      ctx.fillStyle = `rgba(${hiRgb}, 0.72)`;
      ctx.font = "600 9.5px 'Share Tech Mono', monospace";
      ctx.fillText("SIGIL IN DIE LUFT ZEICHNEN: ○ PORTAL  ·  ⋈ NEXUS  ·  ∨ IMPULS  ·  ⚡ FOKUS  |  2× PINCH = PLASMA-BAND", w * 0.5, 154);
      ctx.restore();
    }
  }

  _drawCalibration(ctx, w, h, rxRgb, hiRgb, gRgb, reach) {
    // 1. Volle Bildschirm-Zielgrenzen (echte Display-Ecken, nur frei von Topbar & Bottom-HUD)
    // der Rahmen
    // war wegen Kopf- und Fussleiste eingerueckt gezeichnet (34 / 132 / 196 px) — gemeint sind aber die echten Ecken.
    const screenL = 6;
    const screenR = w - 6;
    const screenT = 6;
    const screenB = h - 6;

    // 2. Inneres Kamera-Komfortfeld (dort bewegt sich deine Hand entspannt vor der Brust -> wird auf 100 % Bildschirm gedehnt!)
    const x1 = Math.max(screenL + 40, reach.xMin * w);
    const x2 = Math.min(screenR - 40, reach.xMax * w);
    const y1 = Math.max(screenT + 28, reach.yMin * h);
    const y2 = Math.min(screenB - 28, reach.yMax * h);

    ctx.save();
    // Projektions-Strahlen von den 4 Ecken des Kamera-Komfortfelds bis GANZ an die 4 Bildschirm-Ecken
    const rays = [
      [x1, y1, screenL, screenT],
      [x2, y1, screenR, screenT],
      [x1, y2, screenL, screenB],
      [x2, y2, screenR, screenB],
    ];
    ctx.strokeStyle = `rgba(${hiRgb}, 0.28)`;
    ctx.lineWidth = 1.1;
    ctx.setLineDash([4, 6]);
    for (const [ax, ay, bx, by] of rays) {
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
    }

    // Aeusserer Vollbild-Rand (zeigt den realen 100-%-Bildschirmbereich)
    ctx.strokeStyle = `rgba(${rxRgb}, 0.24)`;
    ctx.lineWidth = 1;
    ctx.setLineDash([]);
    ctx.strokeRect(screenL, screenT, screenR - screenL, screenB - screenT);

    // Inneres Kamera-Komfortfeld (gestrichelt)
    ctx.fillStyle = `rgba(${rxRgb}, 0.038)`;
    ctx.fillRect(x1, y1, x2 - x1, y2 - y1);
    ctx.strokeStyle = `rgba(${rxRgb}, 0.62)`;
    ctx.lineWidth = 1.4;
    ctx.setLineDash([6, 8]);
    ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
    ctx.setLineDash([]);

    // L-Eck-Markierungen am inneren Kamera-Komfortfeld
    const k = 14;
    ctx.strokeStyle = `rgb(${hiRgb})`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(x1, y1 + k); ctx.lineTo(x1, y1); ctx.lineTo(x1 + k, y1);
    ctx.moveTo(x2 - k, y1); ctx.lineTo(x2, y1); ctx.lineTo(x2, y1 + k);
    ctx.moveTo(x1, y2 - k); ctx.lineTo(x1, y2); ctx.lineTo(x1 + k, y2);
    ctx.moveTo(x2 - k, y2); ctx.lineTo(x2, y2); ctx.lineTo(x2, y2 - k);
    ctx.stroke();

    // Klare Beschriftung: Komfortfeld innen -> 100 % Display-Rand aussen
    const prof = (this.sensor?.reachProfile || "normal").toUpperCase();
    // Der Kasten ist kein zweiter Rahmen, sondern der Teil des Kamerabilds, in dem die Hand arbeitet. Das steht im Bild.
    const tag = `IN DIESEM FELD BEWEGT SICH DEINE HAND VOR DER KAMERA (${prof} · ${Math.round((reach.xMax - reach.xMin) * 100)} % × ${Math.round((reach.yMax - reach.yMin) * 100)} % DES KAMERABILDS)  →  ES WIRD AUF DEN GANZEN BILDSCHIRM GEDEHNT: FELD-ECKE = BILDSCHIRM-ECKE`;
    ctx.font = "600 9.5px 'Share Tech Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = `rgba(${hiRgb}, 0.90)`;
    ctx.fillText(tag, (x1 + x2) * 0.5, y1 - 10);

    // 4 echte Bildschirmrand-Zielkreise (OL / OR / UL / UR GANZ AUSSEN am Rand!)
    const corners = [
      { code: "OL", x: screenL + 30, y: screenT + 30, hit: this._cornersHit[0] },
      { code: "OR", x: screenR - 28, y: screenT + 28, hit: this._cornersHit[1] },
      { code: "UL", x: screenL + 28, y: screenB - 28, hit: this._cornersHit[2] },
      { code: "UR", x: screenR - 28, y: screenB - 28, hit: this._cornersHit[3] },
    ];
    for (const c of corners) {
      const col = c.hit ? gRgb : rxRgb;
      ctx.fillStyle = `rgba(${col}, ${c.hit ? 0.24 : 0.09})`;
      ctx.strokeStyle = `rgb(${col})`;
      ctx.lineWidth = 1.9;
      ctx.beginPath(); ctx.arc(c.x, c.y, 22, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = c.hit ? `rgb(${gRgb})` : `rgb(${hiRgb})`;
      ctx.font = "700 9.5px 'Share Tech Mono', monospace";
      ctx.textAlign = "center";
      ctx.fillText(c.hit ? "OK" : c.code, c.x, c.y + 3);
    }

    // Live-Zeiger ueber die VOLLEN 100 % Bildschirmflaeche + feiner Link von echter Handposition zum projizierten Cursor
    const m = this._lastFrame?.metrics;
    if (m) {
      const rawPx = m.pointer.x * w;
      const rawPy = m.pointer.y * h;
      const hx = dehneReichweite(m.pointer.x, reach.xMin, reach.xMax);
      const hy = dehneReichweite(m.pointer.y, reach.yMin, reach.yMax);
      const px = screenL + hx * (screenR - screenL);
      const py = screenT + hy * (screenB - screenT);

      // Feine Projektionslinie von echter Hand zum vollen Bildschirm-Zeiger
      ctx.strokeStyle = `rgba(${gRgb}, 0.42)`;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 5]);
      ctx.beginPath();
      ctx.moveTo(rawPx, rawPy);
      ctx.lineTo(px, py);
      ctx.stroke();
      ctx.setLineDash([]);

      // Projizierter Vollbild-Zeiger (erreicht jeden Rand 100 %)
      ctx.strokeStyle = `rgba(${gRgb}, 0.95)`;
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(px, py, 13, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = "#fff";
      ctx.beginPath(); ctx.arc(px, py, 3.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
}
