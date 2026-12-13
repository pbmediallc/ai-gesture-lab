// AI GESTURE LAB · src/studio/face.js — Lazy-loaded MediaPipe FaceLandmarker (478 3D-Punkte + 52 Blendshapes).
//
// ZERO-COST IM RUHEZUSTAND:
//   - Wird erst geladen, wenn im Spatial Studio eine Marvel-Maske (Iron Man / Dr. Doom) aktiv ist.
//   - Nutzt dasselbe @mediapipe/tasks-vision-Paket wie sensor.js.
//   - Liefert geglaettete 3D-Kopfpose (Mitte, Augen, Stirn, Kinn, Roll, Yaw, Pitch) & Blinzel-/Mund-Werte.

import { ladeVision, modellUrl } from "./mediapipe.js";

let _facePromise = null;

export async function ladeFaceLandmarker() {
  if (_facePromise) return _facePromise;
  _facePromise = (async () => {
    const { vision, fileset } = await ladeVision();
    const FACE_MODEL_URL = await modellUrl("face_landmarker");
    const opts = (delegate) => ({
      baseOptions: {
        modelAssetPath: FACE_MODEL_URL,
        delegate,
      },
      runningMode: "VIDEO",
      numFaces: 1,
      outputFaceBlendshapes: true,
      outputFacialTransformationMatrixes: false,
      minFaceDetectionConfidence: 0.45,
      minFacePresenceConfidence: 0.45,
      minTrackingConfidence: 0.45,
    });
    try {
      return await vision.FaceLandmarker.createFromOptions(fileset, opts("GPU"));
    } catch {
      return await vision.FaceLandmarker.createFromOptions(fileset, opts("CPU"));
    }
  })().catch((err) => {
    _facePromise = null;
    throw err;
  });
  return _facePromise;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Berechnet exakt das Cover-Rechteck (Aspect-Fill), mit dem ein <video> auf eine w×h-Flaeche gezeichnet wird.
 * Einheitliche Wahrheit fuer Webcam-Bild, 3D-Gesichtsmaske, Hand-Skelett, Repulsor/Mandala & Hand-Portal!
 */
export function berechneCoverRect(video, w, h) {
  const vw = video?.videoWidth || 0;
  const vh = video?.videoHeight || 0;
  if (!vw || !vh || !w || !h) {
    return { dx: 0, dy: 0, dw: w || 1, dh: h || 1 };
  }
  const scale = Math.max(w / vw, h / vh);
  const dw = vw * scale;
  const dh = vh * scale;
  return {
    dx: (w - dw) * 0.5,
    dy: (h - dh) * 0.5,
    dw,
    dh,
  };
}

function blendScore(cats, name) {
  if (!Array.isArray(cats)) return 0;
  for (let i = 0; i < cats.length; i++) {
    if (cats[i].categoryName === name) return Number(cats[i].score) || 0;
  }
  return 0;
}

/**
 * Berechnet aus den 478 MediaPipe Face-Landmarks eine gespiegelte Selfie-Pose in Bildschirm-Pixeln.
 * Beruecksichtigt exakt das Cover-Rechteck (Aspect-Fill) des Live-Videos, damit Maske & Augen 1:1 sitzen.
 */
export function berechneGesichtsPose(lm, w, h, blendCategories = null, mirrored = true, coverRect = null) {
  if (!Array.isArray(lm) || lm.length < 460) return null;
  const dx = coverRect ? coverRect.dx : 0;
  const dy = coverRect ? coverRect.dy : 0;
  const dw = coverRect ? coverRect.dw : w;
  const dh = coverRect ? coverRect.dh : h;
  const px = (idx) => {
    const p = lm[idx];
    return { x: dx + (mirrored ? 1 - p.x : p.x) * dw, y: dy + p.y * dh, z: (p.z || 0) * dw };
  };

  // Schluesselpunkte (MediaPipe 478 Canonical Face Mesh)
  const forehead = px(10);
  const chin = px(152);
  const cheekA = px(234);
  const cheekB = px(454);
  const eyeAOut = px(33), eyeAIn = px(133);
  const eyeBIn = px(362), eyeBOut = px(263);
  const noseBridge = px(168);
  const noseTip = px(1);
  const mouthTop = px(13);
  const mouthBot = px(14);

  const eyeA = { x: (eyeAOut.x + eyeAIn.x) * 0.5, y: (eyeAOut.y + eyeAIn.y) * 0.5 };
  const eyeB = { x: (eyeBOut.x + eyeBIn.x) * 0.5, y: (eyeBOut.y + eyeBIn.y) * 0.5 };
  // Links/Rechts immer in Bildschirm-Reihenfolge (eyeL.x < eyeR.x)
  const eyeL = eyeA.x <= eyeB.x ? eyeA : eyeB;
  const eyeR = eyeA.x <= eyeB.x ? eyeB : eyeA;
  const cheekL = cheekA.x <= cheekB.x ? cheekA : cheekB;
  const cheekR = cheekA.x <= cheekB.x ? cheekB : cheekA;

  const eyeMid = { x: (eyeL.x + eyeR.x) * 0.5, y: (eyeL.y + eyeR.y) * 0.5 };
  const cheekMid = { x: (cheekL.x + cheekR.x) * 0.5, y: (cheekL.y + cheekR.y) * 0.5 };
  const mouthMid = { x: (mouthTop.x + mouthBot.x) * 0.5, y: (mouthTop.y + mouthBot.y) * 0.5 };

  const faceW = Math.max(24, Math.hypot(cheekR.x - cheekL.x, cheekR.y - cheekL.y));
  const faceH = Math.max(30, Math.hypot(chin.x - forehead.x, chin.y - forehead.y));
  const eyeDist = Math.max(12, Math.hypot(eyeR.x - eyeL.x, eyeR.y - eyeL.y));
  const roll = Math.atan2(eyeR.y - eyeL.y, eyeR.x - eyeL.x);

  // 3D-Yaw (-1 = links, +1 = rechts) & Pitch (-1 = hoch, +1 = runter) aus Nasen-Versetzung
  const yaw = clamp(((noseTip.x - cheekMid.x) / (faceW * 0.42)), -1, 1);
  const expectedNoseY = eyeMid.y + (chin.y - eyeMid.y) * 0.42;
  const pitch = clamp(((noseTip.y - expectedNoseY) / (faceH * 0.25)), -1, 1);

  const blinkL = clamp(blendScore(blendCategories, mirrored ? "eyeBlinkRight" : "eyeBlinkLeft"), 0, 1);
  const blinkR = clamp(blendScore(blendCategories, mirrored ? "eyeBlinkLeft" : "eyeBlinkRight"), 0, 1);
  const jawOpen = clamp(
    Math.max(
      blendScore(blendCategories, "jawOpen"),
      clamp((Math.hypot(mouthBot.x - mouthTop.x, mouthBot.y - mouthTop.y) / (faceH * 0.16)) - 0.12, 0, 1)
    ),
    0,
    1
  );

  return {
    cx: (forehead.x + chin.x) * 0.5,
    cy: (forehead.y + chin.y) * 0.5,
    eyeMid,
    eyeL,
    eyeR,
    forehead,
    chin,
    cheekL,
    cheekR,
    noseBridge,
    noseTip,
    mouthMid,
    faceW,
    faceH,
    eyeDist,
    roll,
    yaw,
    pitch,
    blinkL,
    blinkR,
    jawOpen,
  };
}

export class GraspFaceTracker {
  constructor() {
    this._landmarker = null;
    this._loading = false;
    this._failed = false;
    this._errorMsg = "";
    this._lastVideoTime = -1;
    this._lastDetectTs = 0;
    this._smoothed = null;
    this._lastSeenAt = 0;
  }

  get ready() {
    return !!this._landmarker;
  }

  get loading() {
    return this._loading;
  }

  get failed() {
    return this._failed;
  }

  get error() {
    return this._errorMsg;
  }

  ensureLoaded() {
    if (this._landmarker || this._loading || this._failed) return;
    this._loading = true;
    this._errorMsg = "";
    ladeFaceLandmarker()
      .then((lm) => {
        this._landmarker = lm;
        this._loading = false;
      })
      .catch((err) => {
        this._loading = false;
        this._failed = true;
        this._errorMsg = String(err?.message || "Face-Tracker Fehler");
        console.warn("[G.R.A.S.P. Face] FaceLandmarker konnte nicht geladen werden:", err);
      });
  }

  detect(video, nowMs, w, h, coverRect = null) {
    if (!this._landmarker || !video || video.readyState < 2 || !video.videoWidth) {
      if (this._smoothed && nowMs - this._lastSeenAt < 700) return this._smoothed;
      return null;
    }
    if (video.currentTime === this._lastVideoTime) {
      return this._smoothed && nowMs - this._lastSeenAt < 700 ? this._smoothed : null;
    }
    this._lastVideoTime = video.currentTime;

    // MediaPipe VIDEO-Modus verlangt strikt monoton steigende Ganzzahl-Zeitstempel
    const ts = Math.max(this._lastDetectTs + 1, Math.floor(nowMs));
    this._lastDetectTs = ts;

    let res = null;
    try {
      res = this._landmarker.detectForVideo(video, ts);
    } catch {
      return this._smoothed;
    }
    const lm = res?.faceLandmarks?.[0];
    const cats = res?.faceBlendshapes?.[0]?.categories || null;
    if (!lm) {
      if (this._smoothed && nowMs - this._lastSeenAt < 700) return this._smoothed;
      this._smoothed = null;
      return null;
    }

    const rect = coverRect || berechneCoverRect(video, w, h);
    const raw = berechneGesichtsPose(lm, w, h, cats, true, rect);
    if (!raw) return null;
    this._lastSeenAt = nowMs;

    if (!this._smoothed) {
      this._smoothed = raw;
      return raw;
    }
    // Sanfte EMA-Glaettung fuer absolut ruhigen, filmreifen Masken-Sitz (0 Zittern)
    const a = 0.56;
    const b = 1 - a;
    const s = this._smoothed;
    const lerpPt = (p0, p1) => ({ x: p0.x * b + p1.x * a, y: p0.y * b + p1.y * a });
    // Roll-Winkel sauber ueber +-PI interpolieren
    let dRoll = raw.roll - s.roll;
    while (dRoll > Math.PI) dRoll -= Math.PI * 2;
    while (dRoll < -Math.PI) dRoll += Math.PI * 2;

    this._smoothed = {
      cx: s.cx * b + raw.cx * a,
      cy: s.cy * b + raw.cy * a,
      eyeMid: lerpPt(s.eyeMid, raw.eyeMid),
      eyeL: lerpPt(s.eyeL, raw.eyeL),
      eyeR: lerpPt(s.eyeR, raw.eyeR),
      forehead: lerpPt(s.forehead, raw.forehead),
      chin: lerpPt(s.chin, raw.chin),
      cheekL: lerpPt(s.cheekL, raw.cheekL),
      cheekR: lerpPt(s.cheekR, raw.cheekR),
      noseBridge: lerpPt(s.noseBridge, raw.noseBridge),
      noseTip: lerpPt(s.noseTip, raw.noseTip),
      mouthMid: lerpPt(s.mouthMid, raw.mouthMid),
      faceW: s.faceW * b + raw.faceW * a,
      faceH: s.faceH * b + raw.faceH * a,
      eyeDist: s.eyeDist * b + raw.eyeDist * a,
      roll: s.roll + dRoll * a,
      yaw: s.yaw * 0.55 + raw.yaw * 0.45,
      pitch: s.pitch * 0.55 + raw.pitch * 0.45,
      blinkL: raw.blinkL,
      blinkR: raw.blinkR,
      jawOpen: s.jawOpen * 0.4 + raw.jawOpen * 0.6,
    };
    return this._smoothed;
  }

  reset() {
    this._smoothed = null;
    this._lastVideoTime = -1;
  }
}
