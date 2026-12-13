// AI GESTURE LAB · src/thema.js — die Farbwelt: Cyan (Standard) oder Gold.
//
// Alles im Lab liest seine Farben aus zwei CSS-Variablen am <body> (siehe styles/lab.css):
//   --rx-rgb     Grundton         --rx-hi-rgb   heller Ton
// Gold schaltet die Klasse `theme-gold` am <body>. Die Wahl wird gemerkt.

const SCHLUESSEL = "gesturelab.thema";

export function istGold() {
  return document.body.classList.contains("theme-gold");
}

export function setzeThema(name) {
  const gold = name === "gold";
  document.body.classList.toggle("theme-gold", gold);
  try { localStorage.setItem(SCHLUESSEL, gold ? "gold" : "cyan"); } catch {}
  window.dispatchEvent(new CustomEvent("lab:thema", { detail: { gold } }));
  return gold;
}

export function wechsleThema() {
  return setzeThema(istGold() ? "cyan" : "gold");
}

/** Beim Start: gemerkte Wahl oder ?farbe=gold aus der Adresse. */
export function ladeThema() {
  let name = "cyan";
  try { name = localStorage.getItem(SCHLUESSEL) || "cyan"; } catch {}
  const ausAdresse = new URLSearchParams(location.search).get("farbe");
  if (ausAdresse === "gold" || ausAdresse === "cyan") name = ausAdresse;
  document.body.classList.toggle("theme-gold", name === "gold");
}

/** Die beiden Töne als "r, g, b" für Canvas-Zeichner. */
export function farben() {
  const st = getComputedStyle(document.body);
  return {
    rx: st.getPropertyValue("--rx-rgb").trim() || "87,240,255",
    hi: st.getPropertyValue("--rx-hi-rgb").trim() || "169,247,255",
    gruen: st.getPropertyValue("--sig-green-rgb").trim() || "33,208,122",
    ton: istGold() ? "gold" : "blue",
  };
}
