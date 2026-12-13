// AI GESTURE LAB · src/assistent.js — der Start-Assistent.
//
// Führt beim ersten Start in sechs Schritten ins Studio: Kamera erlauben, Hand zeigen, dann die drei Kern-Gesten
// (Hand öffnen und schließen, Fenster aufziehen, Handgelenk drehen), zum Schluss die Tasten.
// Geübt wird am echten Bild: Die Kamera füllt den Schirm, und auf den Händen liegen dieselben Effekte wie im Studio.
// Jeder Schritt hakt sich selbst ab, sobald die Geste erkannt ist. Überspringen geht jederzeit.

import { GraspMarvelFx, handOffenheit } from "./studio/marvelFx.js";
import { drawHologramHand } from "./studio/handRenderer.js";
import { GraspFaceTracker, berechneCoverRect } from "./studio/face.js";
import { farben, wechsleThema, istGold } from "./thema.js";

export const GESEHEN_SCHLUESSEL = "gesturelab.assistent.v1";

const SCHRITTE = [
  {
    id: "kamera",
    kurz: "KAMERA",
    titel: "Kamera erlauben",
    text: "Das Lab sieht deine Hände über die Webcam. Das Bild wird nur auf deinem Rechner ausgewertet und nirgendwohin geschickt.",
    tun: "Klick auf „Kamera erlauben“ und bestätige die Abfrage.",
  },
  {
    id: "hand",
    kurz: "HAND",
    titel: "Zeig eine Hand",
    text: "Halte eine Hand locker vor die Kamera, etwa eine Armlänge entfernt, auf Brust- bis Kopfhöhe. Licht von vorn hilft.",
    tun: "Halte die Hand kurz ruhig, bis das Hologramm auf ihr liegt.",
  },
  {
    id: "runen",
    kurz: "RUNEN",
    titel: "Faust machen, dann öffnen",
    text: "Eine offene Hand allein zeigt noch nichts. Mach eine Faust und öffne sie: Aus der Handfläche wächst ein Runen-Siegel. Je weiter die Finger offen sind, desto größer wird es. Schließt du die Hand, verlischt es.",
    tun: "Hand zeigen, zur Faust schließen, weit öffnen.",
  },
  {
    id: "fenster",
    kurz: "FENSTER",
    titel: "Zieh ein Fenster auf",
    text: "Pinch mit beiden Händen (Daumen an Zeigefinger): zwischen den Griffen steht eine Energielinie. Nimm dann an beiden Händen Daumen und Zeigefinger auseinander: Aus der Linie wächst ein Fenster, die vier Fingerspitzen sind seine Ecken.",
    tun: "Beide Hände pinchen, auseinanderziehen, dann Daumen und Zeigefinger öffnen.",
  },
  {
    id: "drehen",
    kurz: "DREHEN",
    titel: "Dreh das Handgelenk",
    text: "Das Siegel sitzt auf deiner Hand. Drehst du das Handgelenk, dreht es sich mit. Kippst du die Handfläche weg, kippt es.",
    tun: "Offene Hand zeigen und das Handgelenk nach links und rechts drehen.",
  },
  {
    id: "start",
    kurz: "START",
    titel: "Das Studio gehört dir",
    text: "Im Studio warten fünf Bereiche: das Marvel-Portal mit Runen, Fenster und Masken, das Übungsfeld, der Arc Core, die Luft-Sigille und die Kalibrierung.",
    tun: "",
  },
];

const TASTEN = [
  ["1 – 5", "Maske wählen"],
  ["F", "Masken-Bereich"],
  ["Q / E", "Optik im Fenster"],
  ["P", "Hand-Effekte"],
  ["T", "Code-Terminal"],
  ["R", "Aufnahme"],
  ["H", "Menü ausblenden"],
];

// ── Hand-Posen für die Vorführung (21 Punkte, Anteile 0…1 in einem Quadrat) ──
const POSE_OFFEN = [
  [0.50, 0.85],
  [0.39, 0.76], [0.30, 0.65], [0.23, 0.54], [0.17, 0.44],
  [0.41, 0.54], [0.38, 0.38], [0.36, 0.26], [0.34, 0.16],
  [0.50, 0.51], [0.50, 0.33], [0.50, 0.21], [0.50, 0.11],
  [0.58, 0.54], [0.60, 0.38], [0.62, 0.26], [0.63, 0.17],
  [0.66, 0.60], [0.71, 0.47], [0.74, 0.38], [0.77, 0.30],
];
const POSE_FAUST = [
  [0.50, 0.84],
  [0.40, 0.74], [0.37, 0.64], [0.42, 0.57], [0.49, 0.55],
  [0.42, 0.56], [0.41, 0.48], [0.43, 0.55], [0.44, 0.61],
  [0.50, 0.54], [0.50, 0.46], [0.50, 0.54], [0.50, 0.61],
  [0.57, 0.56], [0.57, 0.49], [0.56, 0.56], [0.55, 0.62],
  [0.63, 0.61], [0.63, 0.54], [0.61, 0.60], [0.60, 0.65],
];
// Die Ecke: Daumen quer, Zeigefinger hoch, die drei anderen eingerollt
const POSE_ECKE = [
  [0.52, 0.84],
  [0.41, 0.76], [0.31, 0.70], [0.21, 0.66], [0.11, 0.63],
  [0.43, 0.55], [0.41, 0.39], [0.40, 0.27], [0.39, 0.16],
  [0.52, 0.54], [0.52, 0.46], [0.52, 0.54], [0.52, 0.61],
  [0.59, 0.56], [0.59, 0.49], [0.58, 0.56], [0.57, 0.62],
  [0.65, 0.61], [0.65, 0.54], [0.63, 0.60], [0.62, 0.65],
];

const klemme = (v, a, b) => (v < a ? a : v > b ? b : v);
const weich = (t) => t * t * (3 - 2 * t);

function mische(a, b, t) {
  const k = klemme(t, 0, 1);
  return a.map((p, i) => [p[0] + (b[i][0] - p[0]) * k, p[1] + (b[i][1] - p[1]) * k]);
}
/** Pose in ein Quadrat (cx, cy, Kantenlänge s) legen, optional spiegeln und um den Handteller drehen. */
function lege(pose, cx, cy, s, { spiegeln = false, winkel = 0 } = {}) {
  const c = Math.cos(winkel), si = Math.sin(winkel);
  return pose.map(([px, py]) => {
    const x = ((spiegeln ? 1 - px : px) - 0.5) * s;
    const y = (py - 0.55) * s;
    return { x: cx + x * c - y * si, y: cy + x * si + y * c, z: 0 };
  });
}
function handteller(pts) {
  return {
    x: (pts[0].x + pts[5].x + pts[9].x + pts[13].x + pts[17].x) / 5,
    y: (pts[0].y + pts[5].y + pts[9].y + pts[13].y + pts[17].y) / 5,
  };
}

export class Assistent {
  /**
   * @param {object} o
   * @param {object} o.sensor   der Hand-Sensor (src/studio/sensor.js)
   * @param {Function} o.onFertig  wird gerufen, wenn es ins Studio geht
   */
  constructor({ sensor, onFertig } = {}) {
    this.sensor = sensor;
    this.onFertig = onFertig || (() => {});
    this.fx = new GraspMarvelFx();
    this.gesicht = new GraspFaceTracker(); // damit die Figur im Fenster auf dem eigenen Körper steht
    this._root = null;
    this._offen = false;
    this._idx = 0;
    this._fertig = new Set();
    this._frame = null;
    this._raf = 0;
    this._weiterUhr = 0;
    this._zustand = { zustand: "aus", meldung: "" };
    this._neuerSchritt();
  }

  get isOpen() {
    return this._offen;
  }

  static gesehen() {
    try { return localStorage.getItem(GESEHEN_SCHLUESSEL) === "1"; } catch { return false; }
  }

  // ── Aufbau ──
  _baue() {
    if (this._root) return;
    const el = document.createElement("div");
    el.className = "la";
    el.id = "labAssistent";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    el.setAttribute("aria-labelledby", "laTitel");
    el.innerHTML =
      '<canvas class="la-bild"></canvas>' +
      '<div class="la-schleier"></div>' +
      '<header class="la-kopf">' +
        '<div class="la-marke"><b>AI GESTURE LAB</b><span>START-ASSISTENT</span></div>' +
        '<nav class="la-schritte" aria-label="Schritte">' +
          SCHRITTE.map((s, i) => `<button type="button" class="la-pille" data-la-schritt="${i}"><i>${String(i + 1).padStart(2, "0")}</i><span>${s.kurz}</span></button>`).join("") +
        '</nav>' +
        '<div class="la-kopf-r">' +
          '<button type="button" class="la-knopf" data-la="farbe" title="Farbwelt wechseln">FARBE · CYAN</button>' +
          '<button type="button" class="la-knopf" data-la="ueberspringen">ÜBERSPRINGEN</button>' +
        '</div>' +
      '</header>' +
      '<section class="la-karte">' +
        '<i class="la-ecke ol"></i><i class="la-ecke or"></i><i class="la-ecke ul"></i><i class="la-ecke ur"></i>' +
        '<div class="la-nr" id="laNr"></div>' +
        '<h1 class="la-titel" id="laTitel"></h1>' +
        '<p class="la-text" id="laText"></p>' +
        '<canvas class="la-demo" id="laDemo" width="720" height="380"></canvas>' +
        '<div class="la-tasten" id="laTasten" hidden>' +
          TASTEN.map(([k, v]) => `<div><kbd>${k}</kbd><span>${v}</span></div>`).join("") +
        '</div>' +
        '<div class="la-tun" id="laTun"><i class="la-punkt"></i><span id="laTunText"></span></div>' +
        '<div class="la-mess" id="laMess"><span id="laMessName"></span><i><b id="laMessBalken"></b></i><em id="laMessWert"></em></div>' +
        '<footer class="la-fuss">' +
          '<button type="button" class="la-knopf" data-la="zurueck">← ZURÜCK</button>' +
          '<button type="button" class="la-haupt" data-la="weiter" id="laWeiter">WEITER →</button>' +
        '</footer>' +
      '</section>';
    document.body.appendChild(el);
    this._root = el;
    this._cv = el.querySelector(".la-bild");
    this._ctx = this._cv.getContext("2d");
    this._demoCv = el.querySelector("#laDemo");
    this._demoCtx = this._demoCv.getContext("2d");

    el.addEventListener("click", (e) => {
      const pille = e.target.closest?.("[data-la-schritt]");
      if (pille) return this.geheZu(Number(pille.dataset.laSchritt));
      const knopf = e.target.closest?.("[data-la]");
      if (!knopf) return;
      const was = knopf.dataset.la;
      if (was === "farbe") { wechsleThema(); this._zeigeSchritt(); }
      else if (was === "ueberspringen") this.schliesse();
      else if (was === "zurueck") this.geheZu(this._idx - 1);
      else if (was === "weiter") this._hauptknopf();
    });

    this._taste = (e) => {
      if (!this._offen || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); this.schliesse(); }
      else if (e.key === "ArrowRight" || e.key === "Enter") { e.preventDefault(); e.stopPropagation(); this._hauptknopf(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); e.stopPropagation(); this.geheZu(this._idx - 1); }
      else e.stopPropagation(); // solange der Assistent offen ist, gehören die Tasten nicht dem Studio
    };
    window.addEventListener("keydown", this._taste, true);
  }

  // ── Öffnen, Schließen, Blättern ──
  oeffne(idx = 0) {
    this._baue();
    this.fx.preload();
    this._offen = true;
    this._zustand = this.sensor?.lastState || this._zustand;
    if (this.sensor?.active) this._fertig.add("kamera");
    this._root.classList.add("ist-offen");
    this.geheZu(this.sensor?.active && idx === 0 ? 1 : idx);
    if (!this._raf) this._raf = requestAnimationFrame(this._takt);
  }

  /** Ins Studio. Wird der Assistent bis zum Ende gegangen oder übersprungen, gilt er als gesehen. */
  schliesse() {
    try { localStorage.setItem(GESEHEN_SCHLUESSEL, "1"); } catch {}
    this._offen = false;
    clearTimeout(this._weiterUhr);
    this._weiterUhr = 0;
    this._root?.classList.remove("ist-offen");
    if (this._raf) { cancelAnimationFrame(this._raf); this._raf = 0; }
    this.onFertig();
  }

  geheZu(idx) {
    this._idx = klemme(Math.floor(idx), 0, SCHRITTE.length - 1);
    clearTimeout(this._weiterUhr);
    this._weiterUhr = 0;
    this._neuerSchritt();
    this._zeigeSchritt();
  }

  _hauptknopf() {
    const s = SCHRITTE[this._idx];
    if (s.id === "kamera" && !this.sensor?.active) return this._starteKamera();
    if (this._idx >= SCHRITTE.length - 1) return this.schliesse();
    this.geheZu(this._idx + 1);
  }

  _starteKamera() {
    if (!this.sensor) return;
    this.sensor.start();
  }

  /** Der Sensor meldet seinen Zustand (aus / startet / an / verweigert / fehler). */
  zustand(st) {
    this._zustand = st || this._zustand;
    if (!this._offen) return;
    if (st?.zustand === "an") this._geschafft("kamera");
    this._zeigeSchritt();
  }

  /** Ein Kamerabild mit Händen und Messwerten vom Sensor. */
  ingestFrame(frame) {
    this._frame = frame;
    this._frameZeit = performance.now();
  }

  _neuerSchritt() {
    this._mess = { handSeit: 0, phase: 0, offen: 0, rahmen: false, rahmenSeit: 0, spanStart: 0, span: 0, wMin: null, wMax: null, grad: 0, wLetzt: null, wSumme: 0 };
  }

  _geschafft(id) {
    if (this._fertig.has(id)) return;
    this._fertig.add(id);
    this._zeigeSchritt();
    const hier = SCHRITTE[this._idx].id === id;
    if (hier && this._idx < SCHRITTE.length - 1 && !this._weiterUhr) {
      this._weiterUhr = setTimeout(() => {
        this._weiterUhr = 0;
        if (this._offen && SCHRITTE[this._idx].id === id) this.geheZu(this._idx + 1);
      }, 1500);
    }
  }

  _zeigeSchritt() {
    if (!this._root) return;
    const s = SCHRITTE[this._idx];
    const r = this._root;
    const erledigt = this._fertig.has(s.id);
    const z = this._zustand?.zustand || "aus";
    r.dataset.schritt = s.id;
    r.querySelector("#laNr").textContent = `SCHRITT ${this._idx + 1} VON ${SCHRITTE.length}`;
    r.querySelector("#laTitel").textContent = s.titel;
    r.querySelector("#laText").textContent = s.text;
    r.querySelector('[data-la="farbe"]').textContent = istGold() ? "FARBE · GOLD" : "FARBE · CYAN";
    r.querySelector('[data-la="zurueck"]').disabled = this._idx === 0;
    r.querySelector('[data-la="ueberspringen"]').hidden = this._idx === SCHRITTE.length - 1;
    r.querySelectorAll("[data-la-schritt]").forEach((b, i) => {
      b.classList.toggle("ist-hier", i === this._idx);
      b.classList.toggle("ist-fertig", this._fertig.has(SCHRITTE[i].id));
    });

    // Was jetzt zu tun ist, oder was gerade los ist
    const tun = r.querySelector("#laTun");
    const tunText = r.querySelector("#laTunText");
    let text = s.tun;
    let lage = "";
    if (s.id === "kamera") {
      if (z === "startet") { text = "Kamera und Hand-Erkennung werden geladen …"; lage = "laedt"; }
      else if (z === "verweigert") { text = location.protocol === "lab:"
        ? "Die Kamera ist gesperrt. Öffne Systemeinstellungen → Datenschutz & Sicherheit → Kamera, schalte „AI Gesture Lab“ ein und klick noch einmal."
        : "Die Kamera ist gesperrt. Klick auf das Symbol links in der Adresszeile, erlaube die Kamera und klick noch einmal."; lage = "fehler"; }
      else if (z === "fehler") { text = `Das hat nicht geklappt: ${this._zustand.meldung || "unbekannter Fehler"}. Ist eine Kamera angeschlossen und frei?`; lage = "fehler"; }
    } else if (s.id !== "start" && !this.sensor?.active) {
      text = "Die Kamera läuft noch nicht. Geh zurück zu Schritt 1."; lage = "fehler";
    }
    if (erledigt && s.id !== "start") { text = s.id === "kamera" ? "Kamera läuft." : "Erkannt. Weiter geht's."; lage = "fertig"; }
    tun.dataset.lage = lage;
    tun.hidden = !text;
    tunText.textContent = text;

    r.querySelector("#laTasten").hidden = s.id !== "start";
    r.querySelector("#laDemo").hidden = s.id === "start";
    r.querySelector("#laMess").hidden = s.id === "kamera" || s.id === "start";

    const weiter = r.querySelector("#laWeiter");
    weiter.textContent =
      s.id === "kamera" && !this.sensor?.active ? (z === "startet" ? "LÄDT …" : "KAMERA ERLAUBEN")
        : s.id === "start" ? "INS STUDIO →" : "WEITER →";
    weiter.disabled = s.id === "kamera" && z === "startet";
    weiter.classList.toggle("ist-leise", s.id !== "kamera" && s.id !== "start" && !erledigt);
  }

  // ── Bildschleife ──
  _takt = (jetzt) => {
    this._raf = 0;
    if (!this._offen) return;
    this._raf = requestAnimationFrame(this._takt);
    this._groesse();
    this._werteAus(jetzt);
    this._male(jetzt);
    this._maleDemo(jetzt);
  };

  _groesse() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = window.innerWidth, h = window.innerHeight;
    if (this._cv.width !== Math.round(w * dpr) || this._cv.height !== Math.round(h * dpr)) {
      this._cv.width = Math.round(w * dpr);
      this._cv.height = Math.round(h * dpr);
      this._ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  _haende(jetzt) {
    // Ein Bild ohne Hände zählt erst nach einer Viertelsekunde als „keine Hand“ (kurze Aussetzer überbrücken)
    const f = this._frame;
    if (!f || jetzt - (this._frameZeit || 0) > 600) return { hands: [], m: null, m2: null };
    if (f.hands?.length) this._letzteHaende = { hands: f.hands, m: f.metrics, m2: f.secondary, t: jetzt };
    else if (this._letzteHaende && jetzt - this._letzteHaende.t < 250) return this._letzteHaende;
    return { hands: f.hands || [], m: f.metrics || null, m2: f.secondary || null };
  }

  /** Prüft die Geste des aktuellen Schritts und schreibt die Messzeile. */
  _werteAus(jetzt) {
    const s = SCHRITTE[this._idx];
    const { hands } = this._haende(jetzt);
    const M = this._mess;
    let name = "", wert = "", balken = 0;

    if (s.id === "hand") {
      if (hands.length) { if (!M.handSeit) M.handSeit = jetzt; } else M.handSeit = 0;
      balken = M.handSeit ? klemme((jetzt - M.handSeit) / 700, 0, 1) : 0;
      name = "HÄNDE IM BILD";
      wert = String(hands.length);
      if (balken >= 1) this._geschafft("hand");
    } else if (s.id === "runen") {
      const offen = hands.length ? Math.max(...hands.map((lm) => handOffenheit(lm).offen)) : 0;
      M.offen = offen;
      // Ablauf: auf (0) → zu (1) → auf (2)
      if (M.phase === 0 && offen > 0.72) M.phase = 1;
      else if (M.phase === 1 && offen < 0.22 && hands.length) M.phase = 2;
      else if (M.phase === 2 && offen > 0.72) { M.phase = 3; this._geschafft("runen"); }
      name = ["HAND ZEIGEN", "FAUST MACHEN", "JETZT ÖFFNEN", "GESCHAFFT"][M.phase];
      wert = `${Math.round(offen * 100)} %`;
      balken = offen;
    } else if (s.id === "fenster") {
      let geste = false;
      if (hands.length >= 2) {
        const a = handOffenheit(hands[0]), b = handOffenheit(hands[1]);
        const f = this._frame || {};
        const griffA = !!f.metrics && f.metrics.pinch < 0.42, griffB = !!f.secondary && f.secondary.pinch < 0.42;
        const eckeA = a.drei < 0.45 && a.zeige > 0.45, eckeB = b.drei < 0.45 && b.zeige > 0.45;
        // wie im Studio: beide im Pinch = nur die Energielinie; das Fenster waechst, wenn Daumen und Zeigefinger auseinandergehen
        if (griffA && griffB) M.bereitBis = jetzt + 2500;
        const offenA = !griffA && a.drei < 0.6 && a.zeige > 0.35, offenB = !griffB && b.drei < 0.6 && b.zeige > 0.35;
        if (griffA && griffB) geste = false;
        else if (M.rahmen) geste = a.drei < 0.7 && b.drei < 0.7;
        else geste = (eckeA && eckeB && !griffA && !griffB) || (offenA && offenB && jetzt < (M.bereitBis || 0));
      }
      M.rahmen = geste;
      if (geste && M.span > 0) {
        if (!M.rahmenSeit) { M.rahmenSeit = jetzt; M.spanStart = M.span; }
        const gezogen = M.span / Math.max(1, M.spanStart) - 1;
        balken = klemme(Math.max((jetzt - M.rahmenSeit) / 1600, gezogen / 0.25), 0, 1);
        if (balken >= 1) this._geschafft("fenster");
      } else M.rahmenSeit = 0;
      name = geste ? "FENSTER OFFEN" : hands.length >= 2 ? "ECKEN FORMEN" : "BEIDE HÄNDE ZEIGEN";
      wert = geste ? `${Math.round(M.span)} px` : `${hands.length} / 2`;
    } else if (s.id === "drehen") {
      const lm = hands[0];
      if (lm && handOffenheit(lm).offen > 0.45) {
        const w = Math.atan2(lm[9].y - lm[0].y, -(lm[9].x - lm[0].x));
        if (M.wLetzt != null) {
          let d = w - M.wLetzt;
          while (d > Math.PI) d -= Math.PI * 2;
          while (d < -Math.PI) d += Math.PI * 2;
          if (Math.abs(d) < 0.6) M.wSumme += d;
        } else { M.wSumme = 0; M.wMin = 0; M.wMax = 0; }
        M.wLetzt = w;
        M.wMin = Math.min(M.wMin, M.wSumme);
        M.wMax = Math.max(M.wMax, M.wSumme);
        M.grad = ((M.wMax - M.wMin) * 180) / Math.PI;
      } else M.wLetzt = null;
      name = lm ? "DREHUNG" : "OFFENE HAND ZEIGEN";
      wert = `${Math.round(M.grad)}°`;
      balken = klemme(M.grad / 40, 0, 1);
      if (M.grad >= 40) this._geschafft("drehen");
    }

    if (this._fertig.has(s.id) && s.id !== "kamera" && s.id !== "start") balken = 1;
    const r = this._root;
    r.querySelector("#laMessName").textContent = name;
    r.querySelector("#laMessWert").textContent = wert;
    r.querySelector("#laMessBalken").style.width = `${Math.round(balken * 100)}%`;
  }

  /** Großes Bild: Kamera mit den echten Effekten, davor ohne Kamera die Vorführung. */
  _male(jetzt) {
    const ctx = this._ctx;
    const W = window.innerWidth, h = window.innerHeight;
    const { rx, hi, gruen, ton } = farben();
    const s = SCHRITTE[this._idx];
    const video = this.sensor?.videoElement;
    const live = !!(video && video.readyState >= 2);

    // Grund: dunkle Fläche mit feinem Raster über den ganzen Schirm
    ctx.clearRect(0, 0, W, h);
    ctx.fillStyle = "#03070d";
    ctx.fillRect(0, 0, W, h);
    ctx.strokeStyle = `rgba(${rx}, 0.05)`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = (W * 0.5) % 56; x < W; x += 56) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
    for (let y = (h * 0.5) % 56; y < h; y += 56) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
    ctx.stroke();

    // Die Bühne ist der Platz rechts neben der Karte: dort liegt das Kamerabild, damit keine Hand unter der Karte verschwindet.
    const bx = W >= 900 ? Math.min(482, W * 0.36) : 0;
    const w = W - bx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(bx, 0, w, h);
    ctx.clip();
    ctx.translate(bx, 0);
    this._maleBuehne(ctx, w, h, jetzt, s, video, live, { rx, hi, gruen, ton });
    ctx.restore();
    if (bx) {
      // weiche Kante zwischen Karte und Bühne
      const k = ctx.createLinearGradient(bx, 0, bx + 90, 0);
      k.addColorStop(0, "rgba(3, 7, 13, 1)");
      k.addColorStop(1, "rgba(3, 7, 13, 0)");
      ctx.fillStyle = k;
      ctx.fillRect(bx, 0, 90, h);
    }
  }

  _maleBuehne(ctx, w, h, jetzt, s, video, live, { rx, hi, gruen, ton }) {
    if (!live) {
      const g = ctx.createRadialGradient(w * 0.5, h * 0.5, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.6);
      g.addColorStop(0, `rgba(${rx}, 0.11)`);
      g.addColorStop(1, `rgba(${rx}, 0)`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      const gr = Math.min(h * 0.92, w * 0.9);
      this._vorfuehrung(ctx, w * 0.5, h * 0.52, gr, s.id === "kamera" || s.id === "hand" || s.id === "start" ? "runen" : s.id, jetzt, { rx, hi, gruen });
      return;
    }

    const cover = berechneCoverRect(video, w, h);
    ctx.save();
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, cover.dx, cover.dy, cover.dw, cover.dh);
    ctx.restore();
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.36, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    vig.addColorStop(0, "rgba(0, 0, 0, 0)");
    vig.addColorStop(1, "rgba(2, 6, 12, 0.52)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    const { hands, m, m2 } = this._haende(jetzt);
    if (!hands.length) return;
    const aufBild = (lm) => lm.map((p) => ({ x: cover.dx + (1 - p.x) * cover.dw, y: cover.dy + p.y * cover.dh, z: p.z || 0 }));

    if (s.id === "hand" || s.id === "kamera") {
      hands.forEach((lm, i) => drawHologramHand(ctx, aufBild(lm), { mainRgb: rx, hiRgb: hi, greenRgb: gruen, pinchTight: 0, isPrimary: i === 0, idle: false, t: jetzt }));
      return;
    }
    // Ab hier dieselben Effekte wie im Studio: entweder Fenster oder Siegel
    let quad = null;
    let facePose = null;
    if (s.id === "fenster") {
      this.gesicht.ensureLoaded();
      facePose = this.gesicht.detect(video, jetzt, w, h, cover);
    }
    if (s.id === "fenster" && this._mess.rahmen) {
      quad = this.fx.computeHandPortalQuad(hands, w, h, cover);
      if (quad) {
        this.fx.drawPortalRegion(ctx, quad, video, w, h, { shader: "marvel", maskMode: "doom", facePose, glowEdge: true, badge: "", themeTone: ton, now: jetzt, rxRgb: rx, hiRgb: hi });
      }
    }
    this._mess.span = quad ? quad.span : 0;
    this.fx.drawHandSuperpowers(ctx, hands, [m, m2], w, h, { powerMode: "all", maskMode: "doom", coverRect: cover, portalQuad: quad, themeTone: ton, rxRgb: rx, hiRgb: hi, now: jetzt });
  }

  /** Kleines Bild in der Karte: zeigt die Geste, die gerade dran ist. */
  _maleDemo(jetzt) {
    const cv = this._demoCv;
    if (cv.hidden) return;
    const ctx = this._demoCtx;
    const { rx, hi, gruen } = farben();
    const w = cv.width, h = cv.height;
    ctx.clearRect(0, 0, w, h);
    const id = SCHRITTE[this._idx].id;
    const was = id === "kamera" ? "hand" : id;
    this._vorfuehrung(ctx, w * 0.5, h * (was === "fenster" ? 0.5 : 0.56), h * (was === "fenster" ? 1.15 : 1.4), was, jetzt, { rx, hi, gruen });
  }

  /** Eine Hologramm-Hand führt die Geste vor (an der Stelle cx, cy, in einem Quadrat der Kantenlänge gr). */
  _vorfuehrung(ctx, cx, cy, gr, was, jetzt, { rx, hi, gruen }) {
    const t = jetzt * 0.001;
    const hand = (pts, erste = true) => drawHologramHand(ctx, pts, { mainRgb: rx, hiRgb: hi, greenRgb: gruen, pinchTight: 0, isPrimary: erste, idle: false, t: jetzt });
    const siegel = (pts, offen, dreh, winkel = 0, kipp = 1) => {
      if (offen < 0.05) return;
      const p = handteller(pts);
      const masz = Math.hypot(pts[9].x - pts[0].x, pts[9].y - pts[0].y);
      ctx.save();
      ctx.globalAlpha = klemme(offen * 2.2, 0, 1);
      this.fx._drawDoomSiegel(ctx, p.x, p.y, masz * 1.5 * (0.3 + 0.7 * weich(offen)), jetzt, dreh, winkel, kipp);
      ctx.restore();
    };

    if (was === "hand") {
      const pts = lege(POSE_OFFEN, cx, cy + Math.sin(t * 1.4) * gr * 0.012, gr * 0.86);
      hand(pts);
      // Abtastlinie über der Hand
      const y = cy - gr * 0.42 + ((t * 0.32) % 1) * gr * 0.84;
      const g = ctx.createLinearGradient(cx - gr * 0.34, 0, cx + gr * 0.34, 0);
      g.addColorStop(0, `rgba(${rx}, 0)`);
      g.addColorStop(0.5, `rgba(${hi}, 0.7)`);
      g.addColorStop(1, `rgba(${rx}, 0)`);
      ctx.strokeStyle = g;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(cx - gr * 0.34, y);
      ctx.lineTo(cx + gr * 0.34, y);
      ctx.stroke();
    } else if (was === "runen") {
      const offen = weich(klemme(0.62 + Math.sin(t * 1.25) * 0.7, 0, 1));
      const pts = lege(mische(POSE_FAUST, POSE_OFFEN, offen), cx, cy + gr * 0.06, gr * 0.8);
      siegel(pts, offen, 1);
      hand(pts);
    } else if (was === "drehen") {
      const winkel = Math.sin(t * 1.3) * 0.5;
      const pts = lege(POSE_OFFEN, cx, cy + gr * 0.06, gr * 0.8, { winkel });
      siegel(pts, 1, 1, winkel);
      hand(pts);
    } else if (was === "fenster") {
      // Zwei Ecken, die schräg auseinandergehen; dazwischen geht das Fenster auf
      const auf = weich(klemme(0.5 + Math.sin(t * 1.1) * 0.7, 0, 1));
      const dx = gr * (0.26 + 0.24 * auf);
      const dy = gr * 0.11 * auf;
      const s = gr * 0.5;
      const links = lege(POSE_ECKE, cx - dx, cy + gr * 0.1 + dy, s, { spiegeln: true });
      const rechts = lege(POSE_ECKE, cx + dx, cy + gr * 0.1 - dy, s);
      const quad = [links[8], rechts[8], rechts[4], links[4]];
      ctx.save();
      ctx.beginPath();
      quad.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.closePath();
      const g = ctx.createLinearGradient(0, cy - gr * 0.3, 0, cy + gr * 0.3);
      g.addColorStop(0, "rgba(10, 58, 34, 0.86)");
      g.addColorStop(1, "rgba(2, 10, 6, 0.9)");
      ctx.fillStyle = g;
      ctx.fill();
      ctx.shadowColor = "rgb(64, 232, 136)";
      ctx.shadowBlur = 22;
      ctx.strokeStyle = "rgba(64, 232, 136, 0.95)";
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.8)";
      ctx.lineWidth = 0.9;
      ctx.stroke();
      ctx.restore();
      hand(links);
      hand(rechts, false);
    }
  }
}
