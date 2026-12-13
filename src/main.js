// M.E.R.A. AI GESTURE LAB — Kamera, Hand-Erkennung und die Bildschleife.
// Hand-Erkennung: MediaPipe Tasks Vision (laeuft im Browser, kein Server).
import { GestureFx, handOffenheit } from "./fx.js";
import { Terminal } from "./terminal.js";

const MEDIAPIPE_ESM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/vision_bundle.mjs";
const MEDIAPIPE_WASM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm";
const HAND_MODELL = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

const video = document.getElementById("kamera");
const cv = document.getElementById("bild");
const ctx = cv.getContext("2d");
const meldung = document.getElementById("meldung");

// Die Welten im Fenster: Bild und der Punkt, auf den das Fenster schaut (Anteile 0…1).
const WELTEN = {
  doom: { bild: "assets/doom.jpg", fokus: { x: 0.489, y: 0.346 }, name: "Doom" },
  thronsaal: { bild: "assets/thronsaal.jpg", fokus: { x: 0.5, y: 0.42 }, name: "Thronsaal" },
};
const fx = new GestureFx(WELTEN.doom);
const terminal = new Terminal();
const stand = { welt: "doom", terminal: false, gold: false, fensterOffen: false, fps: 0 };
let haende = null;
let letzteZeit = 0;
let rekorder = null;

function groesse() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.round(window.innerWidth * dpr);
  cv.height = Math.round(window.innerHeight * dpr);
}
window.addEventListener("resize", groesse);
groesse();

/** Deckendes Rechteck des Kamerabilds im Canvas (wie object-fit: cover). */
function coverRect(w, h) {
  const vw = video.videoWidth || 1280, vh = video.videoHeight || 720;
  const s = Math.max(w / vw, h / vh);
  return { dx: (w - vw * s) / 2, dy: (h - vh * s) / 2, dw: vw * s, dh: vh * s };
}

/** Beide Haende zeigen die Ecke: Zeigefinger gestreckt, die drei anderen Finger eingerollt. Bleibt offen, bis eine Hand sich oeffnet. */
function eckenGeste(hands) {
  if (hands.length < 2) return false;
  const a = handOffenheit(hands[0]), b = handOffenheit(hands[1]);
  const eingerollt = Math.max(a.drei, b.drei);
  return stand.fensterOffen ? eingerollt < 0.62 : eingerollt < 0.42 && a.zeige > 0.5 && b.zeige > 0.5;
}

function bild(jetzt) {
  requestAnimationFrame(bild);
  if (!haende || video.readyState < 2) return;
  const w = cv.width, h = cv.height;
  const dt = jetzt - letzteZeit;
  letzteZeit = jetzt;
  if (dt > 0) stand.fps = stand.fps ? stand.fps * 0.9 + (1000 / dt) * 0.1 : 1000 / dt;

  const { landmarks } = haende.detectForVideo(video, jetzt);
  const hands = landmarks || [];
  const cover = coverRect(w, h);

  // 1. Kamerabild, gespiegelt wie ein Spiegel
  ctx.save();
  ctx.translate(w, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(video, cover.dx, cover.dy, cover.dw, cover.dh);
  ctx.restore();

  // 2. Entweder Fenster oder Siegel
  stand.fensterOffen = eckenGeste(hands);
  const rahmen = stand.fensterOffen ? fx.fensterRahmen(hands, w, h, cover) : null;
  if (rahmen) fx.zeichneFenster(ctx, rahmen, video, w, h, jetzt, { welt: stand.welt === "hologramm" ? "hologramm" : "bild", ton: stand.gold ? "gold" : "blau" });
  fx.zeichneSiegel(ctx, hands, w, h, jetzt, { fensterOffen: !!rahmen, coverRect: cover });

  // 3. Code-Terminal mit den echten Werten dieses Bildes
  if (stand.terminal) {
    const farbe = getComputedStyle(document.body);
    terminal.draw(ctx, w, h, jetzt, farbe.getPropertyValue("--rx").trim(), farbe.getPropertyValue("--hi").trim(), {
      haende: hands.length,
      offen: hands.map((lm) => handOffenheit(lm).offen),
      siegelPx: fx.siegelPx,
      fenster: !!rahmen,
      maske: WELTEN[stand.welt]?.name || "Hologramm",
      fps: stand.fps,
      gold: stand.gold,
    });
  }
}

function taste(k) {
  if (k === "1" || k === "3") {
    stand.welt = k === "1" ? "doom" : "thronsaal";
    fx.setzeWelt(WELTEN[stand.welt]);
  } else if (k === "2") stand.welt = "hologramm";
  else if (k === "t") stand.terminal = !stand.terminal;
  else if (k === "g") { stand.gold = !stand.gold; document.body.classList.toggle("gold", stand.gold); }
  else if (k === "h") document.body.classList.toggle("ruhig");
  else if (k === "r") aufnahme();
  document.querySelector('[data-t="1"]').classList.toggle("an", stand.welt === "doom");
  document.querySelector('[data-t="3"]').classList.toggle("an", stand.welt === "thronsaal");
  document.querySelector('[data-t="2"]').classList.toggle("an", stand.welt === "hologramm");
  document.querySelector('[data-t="t"]').classList.toggle("an", stand.terminal);
  document.querySelector('[data-t="g"]').classList.toggle("an", stand.gold);
  document.querySelector('[data-t="r"]').classList.toggle("an", !!rekorder);
}
window.addEventListener("keydown", (e) => taste(e.key.toLowerCase()));
document.getElementById("leiste").addEventListener("click", (e) => { const t = e.target.closest("button"); if (t) taste(t.dataset.t); });

/** Das Bild als Video mitschneiden (Taste R startet und stoppt, die Datei wird heruntergeladen). */
function aufnahme() {
  if (rekorder) { rekorder.stop(); return; }
  if (typeof MediaRecorder === "undefined") return;
  const teile = [];
  const typ = MediaRecorder.isTypeSupported("video/webm;codecs=vp9") ? "video/webm;codecs=vp9" : "video/webm";
  rekorder = new MediaRecorder(cv.captureStream(30), { mimeType: typ, videoBitsPerSecond: 12_000_000 });
  rekorder.ondataavailable = (e) => e.data.size && teile.push(e.data);
  rekorder.onstop = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(teile, { type: "video/webm" }));
    a.download = `gesture-lab-${Date.now()}.webm`;
    a.click();
    rekorder = null;
    taste("");
  };
  rekorder.start();
}

async function start() {
  try {
    meldung.textContent = "Kamera wird geöffnet …";
    const strom = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1920 }, height: { ideal: 1080 }, facingMode: "user" }, audio: false });
    video.srcObject = strom;
    await video.play();
    meldung.textContent = "Hand-Erkennung wird geladen …";
    const { FilesetResolver, HandLandmarker } = await import(MEDIAPIPE_ESM);
    const dateien = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM);
    haende = await HandLandmarker.createFromOptions(dateien, {
      baseOptions: { modelAssetPath: HAND_MODELL, delegate: "GPU" },
      runningMode: "VIDEO",
      numHands: 2,
    });
    fx.ladeBild();
    document.getElementById("start").remove();
    document.body.dataset.laeuft = "1";
    taste("");
    requestAnimationFrame(bild);
  } catch (fehler) {
    meldung.textContent = "Das hat nicht geklappt: " + (fehler && fehler.message ? fehler.message : fehler);
    console.error(fehler);
  }
}
document.getElementById("los").addEventListener("click", start);
if (new URLSearchParams(location.search).has("auto")) start();
