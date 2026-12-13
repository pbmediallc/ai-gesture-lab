// AI GESTURE LAB · src/lab.js — der Einstieg: verbindet Sensor, Start-Assistent und Studio.
//
//   Sensor (Kamera + MediaPipe)  →  ein Bild mit Händen  →  Assistent oder Studio zeichnet es.
//
// Adress-Schalter zum Ausprobieren:
//   ?assistent=1   Assistent immer zeigen        ?studio=1    direkt ins Studio
//   ?farbe=gold    Farbwelt Gold                 ?modus=core  Studio in einem Bereich öffnen (marvel|arena|core|sigil|calibrate)

import { GraspBrowserSensor } from "./studio/sensor.js";
import { GraspStudio } from "./studio/studio.js";
import { Assistent } from "./assistent.js";
import { ladeThema, wechsleThema } from "./thema.js";

ladeThema();
const adresse = new URLSearchParams(location.search);

let studio = null;
let assistent = null;

const sensor = new GraspBrowserSensor({
  onState: (st) => {
    assistent?.zustand(st);
    // Kamera im Studio gesperrt oder ausgefallen: der Assistent erklärt, was zu tun ist
    if ((st.zustand === "verweigert" || st.zustand === "fehler") && !assistent.isOpen) zeigeAssistent(0);
  },
  onFrame: (bild) => {
    if (assistent.isOpen) assistent.ingestFrame(bild);
    else if (studio.isOpen) studio.ingestFrame(bild);
  },
});

studio = new GraspStudio({
  sensor,
  onGuide: () => zeigeAssistent(1),
  onTheme: () => wechsleThema(),
});

assistent = new Assistent({
  sensor,
  onFertig: () => {
    studio.open();
    const modus = adresse.get("modus");
    if (modus) studio.setMode(modus);
  },
});

function zeigeAssistent(schritt) {
  if (studio.isOpen) studio.close();
  assistent.oeffne(schritt);
}

async function start() {
  // Die Canvas-Schriften müssen geladen sein, bevor das erste Bild gezeichnet wird
  try {
    await Promise.all(["11px 'Share Tech Mono'", "700 16px 'Rajdhani'", "14px 'Noto Sans Runic'"].map((f) => document.fonts.load(f, "ᚠA")));
  } catch {}
  document.getElementById("vorhang")?.remove();
  const willAssistent = adresse.has("assistent") || (!Assistent.gesehen() && !adresse.has("studio"));
  if (willAssistent) assistent.oeffne(0);
  else assistent.onFertig();
}
start();

// Zum Basteln in der Konsole: window.lab.studio, window.lab.sensor, window.lab.assistent
window.lab = { sensor, studio, assistent };
