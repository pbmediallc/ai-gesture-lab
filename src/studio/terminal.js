// AI GESTURE LAB · src/studio/terminal.js — Code-Terminal im G.R.A.S.P. Spatial Studio (Taste T).
// Fuer das Reel „AI GESTURE LAB“: ein kompaktes Glasfenster in der Ecke unten links. Darin schreibt sich
// der echte Kern des Gesture Lab selbst, darunter laufen die Messwerte der Haende LIVE mit (Oeffnung, Siegel, Fenster).
// Bewusst auf dem Canvas gezeichnet: es ist Teil des Bildes, wird von der Aufnahme (Taste R) mit erfasst
// und traegt die Farbwelt des Themes (M.E.R.A.-Cyan / A.M.B.E.R.-Gold) statt eines grauen Terminals.

const CODE = [
  "// gesture_lab.js",
  'import { HandLandmarker }',
  '  from "@mediapipe/tasks-vision";',
  "",
  "const haende = await HandLandmarker",
  "  .create({ numHands: 2 });",
  "",
  "function handOffenheit(lm) {",
  "  const d = (a, b) => Math.hypot(",
  "    lm[a].x - lm[b].x,",
  "    lm[a].y - lm[b].y);",
  "  const finger = (tip, mcp) => clamp(",
  "    (d(tip, 0) / d(mcp, 0) - 1.08)",
  "    / 0.72);",
  "  const drei = (finger(12, 9)",
  "    + finger(16, 13)",
  "    + finger(20, 17)) / 3;",
  "  const zeige = finger(8, 5);",
  "  return { zeige, drei,",
  "    offen: zeige * 0.25 + drei * 0.75 };",
  "}",
  "",
  "function bild(jetzt) {",
  "  const { landmarks } =",
  "    haende.detect(kamera, jetzt);",
  "  for (const hand of landmarks) {",
  "    const o = handOffenheit(hand);",
  "    if (o.offen > 0.05)",
  "      siegel.zeichne(hand, o.offen);",
  "  }",
  "  if (eckenGeste(landmarks))",
  "    fenster.oeffne(daumen, zeige);",
  "  requestAnimationFrame(bild);",
  "}",
  "",
  "requestAnimationFrame(bild);",
];

const WORTE = new Set([
  "import", "from", "const", "await", "function", "return", "for", "of", "if", "let", "new",
]);

/** Zerlegt eine Code-Zeile in gefaerbte Stuecke: [text, art] mit art = wort | text | zahl | kommentar | name | sonst. */
export function faerbeZeile(zeile) {
  const k = zeile.indexOf("//");
  if (k === 0 || (k > 0 && zeile.slice(0, k).trim() === "")) return [[zeile, "kommentar"]];
  const teile = [];
  const re = /("[^"]*")|(\b\d+(?:\.\d+)?\b)|([A-Za-zÄÖÜäöü_$][\wÄÖÜäöü$]*)|(\s+)|([^\sA-Za-z0-9_$"]+)/g;
  let m;
  while ((m = re.exec(zeile))) {
    if (m[1]) teile.push([m[1], "text"]);
    else if (m[2]) teile.push([m[2], "zahl"]);
    else if (m[3]) {
      const danach = zeile[re.lastIndex] === "(";
      teile.push([m[3], WORTE.has(m[3]) ? "wort" : danach ? "name" : "sonst"]);
    } else teile.push([m[0], "sonst"]);
  }
  return teile;
}

export class GraspTerminal {
  constructor() {
    this._t0 = 0;
    this._log = []; // [{ t, text }]
    this._letzter = { fenster: false, maske: "", haende: 0 };
  }

  /** Ein Ereignis in die Live-Spalte schreiben (neueste unten, hoechstens 5). */
  ereignis(text, now) {
    this._log.push({ t: now, text });
    if (this._log.length > 5) this._log.shift();
  }

  /**
   * Zeichnet das Terminal als kompaktes Glasfenster in die Ecke unten links.
   * stand = { haende, offen: [l, r], siegelPx: [l, r], fenster, maske, fps, gold }
   */
  draw(ctx, w, h, now, rxRgb, hiRgb, stand = {}) {
    if (!this._t0) this._t0 = now;
    // Ereignisse aus Zustandswechseln ableiten — das Terminal REAGIERT auf die Haende
    const L = this._letzter;
    if (stand.fenster !== L.fenster) {
      this.ereignis(stand.fenster ? `fenster.oeffne("${(stand.maske || "").toLowerCase()}")` : "fenster.schliesse()", now);
      L.fenster = !!stand.fenster;
    }
    if ((stand.maske || "") !== L.maske) {
      if (L.maske) this.ereignis(`welt.wechsle("${(stand.maske || "").toLowerCase()}")`, now);
      L.maske = stand.maske || "";
    }
    if ((stand.haende || 0) !== L.haende) {
      this.ereignis(`haende.erkannt = ${stand.haende || 0}`, now);
      L.haende = stand.haende || 0;
    }

    // Kompaktes Glasfenster in der Ecke unten links
    // Schmal und hoch, durchscheinend: das Kamerabild bleibt dahinter sichtbar
    const pw = Math.round(clampN(w * 0.27, 300, 430));
    const ph = Math.round(clampN(h * 0.66, 320, 640));
    const aussen = Math.round(Math.max(16, w * 0.016));
    const x0 = aussen;
    const y0 = h - ph - aussen;
    const innen = 16;
    const fs = clampN(pw / 29, 10.5, 14);
    const lh = Math.round(fs * 1.5);
    const fam = "'Share Tech Mono', 'SF Mono', Menlo, monospace";

    ctx.save();
    // Glas: dunkel, feiner Rand im Theme-Ton, Lichtkante oben, weicher Schein (kein grauer Kasten)
    ctx.beginPath();
    ctx.roundRect(x0, y0, pw, ph, 14);
    ctx.shadowColor = `rgba(${rxRgb}, 0.3)`;
    ctx.shadowBlur = 20;
    const glas = ctx.createLinearGradient(0, y0, 0, y0 + ph);
    glas.addColorStop(0, "rgba(5, 12, 20, 0.42)");
    glas.addColorStop(1, "rgba(2, 6, 11, 0.56)");
    ctx.fillStyle = glas;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = `rgba(${rxRgb}, 0.38)`;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.save();
    ctx.clip();
    const kante = ctx.createLinearGradient(x0, 0, x0 + pw, 0);
    kante.addColorStop(0, `rgba(${rxRgb}, 0)`);
    kante.addColorStop(0.25, `rgba(${hiRgb}, 0.95)`);
    kante.addColorStop(0.75, `rgba(${rxRgb}, 0.5)`);
    kante.addColorStop(1, `rgba(${rxRgb}, 0)`);
    ctx.fillStyle = kante;
    ctx.fillRect(x0, y0, pw, 1.6);

    // Kopfzeile
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    ctx.font = `700 ${Math.round(fs * 0.86)}px ${fam}`;
    const ky = y0 + Math.round(fs * 2.05);
    const blink = Math.sin(now * 0.008) > 0;
    ctx.fillStyle = `rgb(${blink ? hiRgb : rxRgb})`;
    ctx.beginPath();
    ctx.arc(x0 + innen + 4, ky - fs * 0.3, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(${hiRgb}, 0.96)`;
    ctx.fillText("AI GESTURE LAB", x0 + innen + 15, ky);
    ctx.textAlign = "right";
    ctx.fillStyle = `rgba(${rxRgb}, 0.55)`;
    ctx.fillText("gesture_lab.js", x0 + pw - innen, ky);
    ctx.textAlign = "left";
    ctx.fillStyle = `rgba(${rxRgb}, 0.16)`;
    ctx.fillRect(x0 + innen, ky + Math.round(fs * 0.75), pw - innen * 2, 1);

    // ── Live-Leiste unten im Fenster: die echten Messwerte der Haende ──
    const o = stand.offen || [];
    const s = stand.siegelPx || [];
    const zahl = (v) => (Number.isFinite(v) ? v.toFixed(2) : "–");
    const px = (v) => (Number.isFinite(v) && v > 1 ? `${Math.round(v)}` : "0");
    const liveH = lh * 3 + 14;
    const ly = y0 + ph - liveH;
    ctx.fillStyle = `rgba(${rxRgb}, 0.07)`;
    ctx.fillRect(x0, ly, pw, liveH);
    ctx.fillStyle = `rgba(${rxRgb}, 0.2)`;
    ctx.fillRect(x0, ly, pw, 1);
    ctx.font = `500 ${fs}px ${fam}`;
    const cw = ctx.measureText("M").width;
    const z1 = ly + lh + 2;
    const paar = (label, wert, x, y, an = false) => {
      ctx.fillStyle = `rgba(${rxRgb}, 0.52)`;
      ctx.fillText(label, x, y);
      ctx.fillStyle = an ? "rgba(255, 255, 255, 1)" : `rgba(${hiRgb}, 0.97)`;
      if (an) { ctx.shadowColor = `rgb(${hiRgb})`; ctx.shadowBlur = 10; }
      ctx.fillText(wert, x + (label.length + 1) * cw, y);
      ctx.shadowBlur = 0;
    };
    const sp2 = x0 + innen + Math.round((pw - innen * 2) * 0.56);
    paar("hände", String(stand.haende || 0), x0 + innen, z1);
    paar("fenster", stand.fenster ? "OFFEN" : "zu", sp2, z1, !!stand.fenster);
    paar("siegel", stand.fenster ? "ruht" : `${px(s[0])}·${px(s[1])}`, x0 + innen, z1 + lh);
    paar("welt", (stand.maske || "–").toUpperCase(), sp2, z1 + lh);
    // Hand-Oeffnung als zwei Balken: man SIEHT die Finger im Terminal
    const by = z1 + lh * 2;
    ctx.fillStyle = `rgba(${rxRgb}, 0.52)`;
    ctx.fillText("offen", x0 + innen, by);
    const bx = x0 + innen + cw * 6;
    const bb = Math.round((pw - innen * 2 - cw * 6 - cw * 12) / 2);
    for (let k = 0; k < 2; k++) {
      const v = clampN(Number.isFinite(o[k]) ? o[k] : 0, 0, 1);
      const xx = bx + k * (bb + cw * 6);
      ctx.fillStyle = `rgba(${rxRgb}, 0.16)`;
      ctx.fillRect(xx, by - fs * 0.52, bb, 4);
      ctx.fillStyle = `rgb(${hiRgb})`;
      ctx.shadowColor = `rgb(${hiRgb})`;
      ctx.shadowBlur = 6;
      ctx.fillRect(xx, by - fs * 0.52, bb * v, 4);
      ctx.shadowBlur = 0;
      ctx.fillStyle = `rgba(${hiRgb}, 0.97)`;
      ctx.fillText(zahl(o[k]), xx + bb + cw * 0.8, by);
    }

    // ── Code, der sich selbst schreibt (darueber) ──
    const codeY = ky + Math.round(fs * 0.75) + lh;
    const ereignisY = ly - Math.round(lh * 0.45);
    const zeilenPlatz = Math.max(3, Math.floor((ereignisY - lh - codeY) / lh) + 1);
    const gesamt = CODE.reduce((n, z) => n + z.length + 1, 0);
    const tempo = 0.034; // Zeichen je Millisekunde
    const pause = 2600;
    const lauf = (now - this._t0) % (gesamt / tempo + pause);
    let rest = Math.min(gesamt, Math.floor(lauf * tempo));
    let bis = 0, inZeile = 0;
    for (let i = 0; i < CODE.length; i++) {
      const len = CODE[i].length + 1;
      if (rest >= len) { rest -= len; bis = i + 1; inZeile = 0; } else { bis = i; inZeile = rest; rest = -1; break; }
    }
    const fertig = rest >= 0;
    const aktiv = fertig ? CODE.length - 1 : bis;
    const erste = Math.max(0, aktiv - zeilenPlatz + 1);
    const nrB = cw * 3.2;
    const maxSpalten = Math.floor((pw - innen * 2 - nrB) / cw);
    const FARBE = {
      wort: `rgb(${hiRgb})`,
      text: "rgba(255, 236, 190, 0.95)",
      zahl: "rgba(255, 214, 140, 0.95)",
      kommentar: `rgba(${rxRgb}, 0.48)`,
      name: "rgba(236, 248, 255, 0.98)",
      sonst: `rgba(${rxRgb}, 0.92)`,
    };
    for (let i = erste; i <= aktiv && i < CODE.length; i++) {
      const y = codeY + (i - erste) * lh;
      ctx.textAlign = "right";
      ctx.fillStyle = `rgba(${rxRgb}, ${i === aktiv ? 0.7 : 0.3})`;
      ctx.fillText(String(i + 1), x0 + innen + nrB - cw, y);
      ctx.textAlign = "left";
      const sichtbar = i < aktiv || fertig ? CODE[i].length : inZeile;
      let spalte = 0;
      for (const [text, art] of faerbeZeile(CODE[i])) {
        if (spalte >= sichtbar || spalte >= maxSpalten) break;
        const stueck = text.slice(0, Math.min(sichtbar, maxSpalten) - spalte);
        ctx.fillStyle = FARBE[art] || FARBE.sonst;
        ctx.fillText(stueck, x0 + innen + nrB + spalte * cw, y);
        spalte += text.length;
      }
      if (i === aktiv && blink) {
        ctx.fillStyle = `rgb(${hiRgb})`;
        ctx.fillRect(x0 + innen + nrB + Math.min(sichtbar, maxSpalten) * cw + 1, y - fs * 0.86, cw * 0.56, fs * 1.05);
      }
    }

    // Letztes Ereignis als Befehlszeile ueber der Live-Leiste (verblasst)
    const letzt = this._log[this._log.length - 1];
    if (letzt) {
      const a = clampN(1 - (now - letzt.t) / 9000, 0.3, 1);
      ctx.fillStyle = `rgba(${hiRgb}, ${a.toFixed(2)})`;
      ctx.fillText(`› ${letzt.text}`, x0 + innen, ereignisY);
    }
    ctx.restore();
    ctx.restore();
  }
}

function clampN(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
