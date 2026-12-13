// AI GESTURE LAB · src/studio/mediapipe.js — woher die Hand- und Gesichtserkennung kommt.
//
// MediaPipe Tasks Vision (Apache 2.0) laeuft komplett im Browser. Liegt das Paket lokal in `vendor/mediapipe/`
// (so in der Mac-App, oder nach `werkzeug/hole-mediapipe.sh`), wird es von dort geladen und das Lab laeuft ohne Netz.
// Sonst kommt es einmalig aus dem CDN.

const VERSION = "0.10.18";
const LOKAL = new URL("../../vendor/mediapipe/", import.meta.url).href;
const CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/`;
const MODELLE_CDN = {
  hand_landmarker: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
  face_landmarker: "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
};

let _lokal = null;
let _vision = null;

/** Gibt es das Paket lokal? Einmal nachsehen, dann merken. */
function istLokal() {
  if (!_lokal) {
    _lokal = fetch(LOKAL + "vision_bundle.mjs", { method: "HEAD" })
      .then((r) => r.ok)
      .catch(() => false);
  }
  return _lokal;
}

/** Laedt das Vision-Paket samt WASM-Dateien. */
export function ladeVision() {
  if (!_vision) {
    _vision = (async () => {
      const basis = (await istLokal()) ? LOKAL : CDN;
      const vision = await import(/* @vite-ignore */ basis + "vision_bundle.mjs");
      const fileset = await vision.FilesetResolver.forVisionTasks(basis + "wasm");
      return { vision, fileset };
    })().catch((err) => {
      _vision = null;
      throw err;
    });
  }
  return _vision;
}

/** Adresse eines Modells ("hand_landmarker" | "face_landmarker"). */
export async function modellUrl(name) {
  return (await istLokal()) ? `${LOKAL}${name}.task` : MODELLE_CDN[name];
}
