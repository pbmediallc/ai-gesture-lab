// M.E.R.A. AI GESTURE LAB — die Effekte.
// Alles laeuft auf einem 2D-Canvas ueber dem gespiegelten Kamerabild. Keine Abhaengigkeiten.
//
//   handOffenheit(lm)            wie weit ist eine Hand offen (0 Faust … 1 gestreckt)
//   GestureFx.zeichneSiegel      Runen-Siegel auf der Handflaeche; Groesse haengt an den Fingern, es dreht und kippt mit der Hand
//   GestureFx.fensterRahmen      das Viereck zwischen Daumen und Zeigefinger beider Haende
//   GestureFx.zeichneFenster     das Fenster: ein Bild als „andere Welt“ oder das Kamerabild als Hologramm

/**
 * Wie weit ist eine Hand offen? Aus den 21 Landmarken, ohne Schwelle: 0 = Faust, 1 = gestreckt.
 * zeige = Zeigefinger, drei = Mittel-, Ring- und kleiner Finger, offen = alle vier gewichtet.
 * Daraus entscheidet das Labor: offene Hand -> Siegel (Groesse = offen), Daumen-Zeigefinger-Ecke -> Fenster.
 */
export function handOffenheit(lm) {
  if (!Array.isArray(lm) || lm.length < 21) return { zeige: 0, drei: 0, offen: 0 };
  const d = (a, b) => Math.hypot(lm[a].x - lm[b].x, lm[a].y - lm[b].y, (lm[a].z || 0) - (lm[b].z || 0));
  const finger = (tip, mcp) => {
    const basis = Math.max(1e-6, d(mcp, 0));
    return clamp((d(tip, 0) / basis - 1.08) / 0.72, 0, 1);
  };
  const zeige = finger(8, 5);
  const drei = (finger(12, 9) + finger(16, 13) + finger(20, 17)) / 3;
  return { zeige, drei, offen: zeige * 0.25 + drei * 0.75 };
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// ── 256-Stufen Vorberechnete Thermal / Plasma / X-Ray Farbtabellen (0 ms Laufzeit!) ──
function buildLut(stops) {
  const lut = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let s0 = stops[0], s1 = stops[stops.length - 1];
    for (let k = 0; k < stops.length - 1; k++) {
      if (t >= stops[k][0] && t <= stops[k + 1][0]) {
        s0 = stops[k];
        s1 = stops[k + 1];
        break;
      }
    }
    const f = s1[0] > s0[0] ? (t - s0[0]) / (s1[0] - s0[0]) : 0;
    lut[i * 3] = Math.round(s0[1] + (s1[1] - s0[1]) * f);
    lut[i * 3 + 1] = Math.round(s0[2] + (s1[2] - s0[2]) * f);
    lut[i * 3 + 2] = Math.round(s0[3] + (s1[3] - s0[3]) * f);
  }
  return lut;
}

// ── 100 % M.E.R.A. & A.M.B.E.R. abgestimmte Farbtabellen (KEIN billiges Regenbogen-/Neon-RGB!) ──
const SHADER_LUTS = {
  // M.E.R.A. Ice-Reactor Thermal: Tief-Obsidian -> Nachtblau -> Cyan -> Eis-Weiss
  mera: buildLut([
    [0.0, 3, 9, 18],
    [0.28, 10, 38, 72],
    [0.58, 28, 146, 206],
    [0.82, 87, 232, 255],
    [1.0, 236, 252, 255],
  ]),
  // A.M.B.E.R. Molten-Gold Thermal: Tief-Obsidian -> Rauch-Bronze -> Glut-Amber -> Champagner-Weiss
  amber: buildLut([
    [0.0, 10, 6, 3],
    [0.28, 62, 31, 8],
    [0.58, 186, 104, 18],
    [0.82, 255, 186, 58],
    [1.0, 255, 246, 222],
  ]),
  // Monochromes Kino-Titan-Roentgen (M.E.R.A.-Kuehl / A.M.B.E.R.-Warm ueber Theme-Varianten)
  xray: buildLut([
    [0.0, 234, 244, 252],
    [0.32, 118, 178, 212],
    [0.66, 24, 52, 78],
    [1.0, 4, 10, 18],
  ]),
  xrayGold: buildLut([
    [0.0, 255, 244, 224],
    [0.32, 214, 158, 76],
    [0.66, 68, 38, 14],
    [1.0, 10, 6, 3],
  ]),
};

export class GestureFx {
  constructor({ bild = "assets/portal.jpg", fokus = { x: 0.5, y: 0.4 } } = {}) {
    this._bildQuelle = bild;
    this._fokus = fokus;
    this._bild = null;
    this._shaderCv = null;
    this._shaderCtx = null;
    this._siegel = [];
    this._siegelLage = [];
    this.siegelPx = [];
  }

  /** Andere Welt ins Fenster setzen: { bild, fokus }. */
  setzeWelt({ bild, fokus }) {
    this._bildQuelle = bild;
    this._fokus = fokus || this._fokus;
    this._filmPos = null;
    this.ladeBild(bild);
  }

  /** Bild fuer das Fenster laden (eigene Datei unter assets/portal.jpg ablegen oder hier eine andere Adresse setzen). */
  ladeBild(quelle = this._bildQuelle) {
    const img = new Image();
    img.decoding = "async";
    img.src = quelle;
    this._bild = img;
    return img;
  }

  _getWeltBild() {
    if (!this._bild) this.ladeBild();
    const img = this._bild;
    return img && img.complete && img.naturalWidth > 32 ? img : null;
  }

  /**
   * Siegel fuer alle Haende zeichnen. hands = Liste von 21 Landmarken je Hand (MediaPipe, normiert 0…1).
   * Offene Hand = grosses Siegel, schliessende Hand = kleiner, Faust = erloschen. Ist das Fenster offen, ruhen die Siegel.
   */
  zeichneSiegel(ctx, hands, w, h, now, { fensterOffen = false, coverRect = null } = {}) {
    const dx = coverRect ? coverRect.dx : 0, dy = coverRect ? coverRect.dy : 0;
    const dw = coverRect ? coverRect.dw : w, dh = coverRect ? coverRect.dh : h;
    for (let i = 0; i < hands.length; i++) {
      const lm = hands[i];
      if (!lm || lm.length < 21) continue;
      const pts = lm.map((p) => ({ x: dx + (1 - p.x) * dw, y: dy + p.y * dh }));
      const palmX = (pts[0].x + pts[5].x + pts[9].x + pts[13].x + pts[17].x) / 5;
      const palmY = (pts[0].y + pts[5].y + pts[9].y + pts[13].y + pts[17].y) / 5;
      const handScale = Math.max(28, Math.hypot(pts[9].x - pts[0].x, pts[9].y - pts[0].y));
      const roh = fensterOffen ? 0 : handOffenheit(lm).offen;
      const alt = this._siegel[i] ?? roh;
      const offen = alt + (roh - alt) * (roh > alt ? 0.34 : 0.26);
      this._siegel[i] = offen;
      this.siegelPx[i] = 0;
      if (offen < 0.05) continue;
      const gross = 0.3 + 0.7 * offen * offen * (3 - 2 * offen);
      // Das Siegel sitzt AUF der Hand: es dreht sich mit dem Handgelenk und kippt, wenn die Handflaeche wegdreht.
      const wRoh = Math.atan2(pts[9].y - pts[0].y, pts[9].x - pts[0].x) + Math.PI / 2;
      const breite = Math.hypot(pts[17].x - pts[5].x, pts[17].y - pts[5].y);
      const kRoh = clamp(breite / (handScale * 0.72), 0.42, 1);
      const lage = this._siegelLage[i] || { w: wRoh, k: kRoh };
      let d = wRoh - lage.w;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      lage.w += d * 0.35;
      lage.k += (kRoh - lage.k) * 0.3;
      this._siegelLage[i] = lage;
      this.siegelPx[i] = handScale * 1.5 * gross;
      ctx.save();
      ctx.globalAlpha = clamp(offen * 2.2, 0, 1);
      this._zeichneSiegelBei(ctx, palmX, palmY, this.siegelPx[i], now, i === 0 ? 1 : -1, lage.w, lage.k);
      ctx.restore();
    }
    this._siegel.length = hands.length;
  }

  /**
   * Das Fenster zeichnen. rahmen = Ergebnis von fensterRahmen(). welt = "bild" (assets/portal.jpg) oder "hologramm".
   */
  zeichneFenster(ctx, rahmen, video, w, h, now, { welt = "bild", ton = "blau", facePose = null } = {}) {
    const b = rahmen.bounds;
    if (!b || b.w < 12 || b.h < 12) return;
    const pfad = () => {
      ctx.beginPath();
      ctx.moveTo(rahmen.pts[0].x, rahmen.pts[0].y);
      for (let i = 1; i < 4; i++) ctx.lineTo(rahmen.pts[i].x, rahmen.pts[i].y);
      ctx.closePath();
    };
    ctx.save();
    pfad();
    ctx.clip();
    if (welt === "hologramm") this._zeichneHologramm(ctx, b, video, w, h, facePose, now, { themeTone: ton === "gold" ? "gold" : "blue" });
    else this._zeichneWelt(ctx, b, facePose, now);
    ctx.restore();
    const rgb = welt === "hologramm" ? (ton === "gold" ? "255, 186, 58" : "87, 232, 255") : "64, 232, 136";
    ctx.save();
    pfad();
    ctx.lineJoin = "round";
    ctx.shadowColor = `rgb(${rgb})`;
    ctx.shadowBlur = 34;
    ctx.strokeStyle = `rgba(${rgb}, 0.34)`;
    ctx.lineWidth = 11;
    ctx.stroke();
    ctx.shadowBlur = 16;
    ctx.strokeStyle = `rgba(${rgb}, 0.95)`;
    ctx.lineWidth = 3.4;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(255,255,255,0.86)";
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.restore();
    // Blitze entlang der oberen und unteren Kante
    const [tl, tr, br, bl] = rahmen.pts;
    this._drawLightningBolt(ctx, tl.x, tl.y, tr.x, tr.y, rgb, 1.4, now + 17);
    this._drawLightningBolt(ctx, bl.x, bl.y, br.x, br.y, rgb, 1.4, now + 93);
  }

  /** Das Viereck zwischen Daumen und Zeigefinger beider Haende (in Bildschirm-Pixeln, Kamerabild gespiegelt). */
  fensterRahmen(hands, w, h, coverRect = null) {
    if (!Array.isArray(hands) || hands.length < 2) return null;
    const hA = hands[0], hB = hands[1];
    if (!hA || !hB || hA.length < 21 || hB.length < 21) return null;

    const dx = coverRect ? coverRect.dx : 0;
    const dy = coverRect ? coverRect.dy : 0;
    const dw = coverRect ? coverRect.dw : w;
    const dh = coverRect ? coverRect.dh : h;
    const toPt = (lm) => ({ x: dx + (1 - lm.x) * dw, y: dy + lm.y * dh });
    // Sortiere Haende nach Bildschirm-X (Links -> Rechts), damit das Quad nie verdreht ist
    const cA = toPt(hA[9]), cB = toPt(hB[9]);
    const leftH = cA.x <= cB.x ? hA : hB;
    const rightH = cA.x <= cB.x ? hB : hA;

    const lThumb = toPt(leftH[4]);
    const lIndex = toPt(leftH[8]);
    const rIndex = toPt(rightH[8]);
    const rThumb = toPt(rightH[4]);

    // Ordne auf jeder Seite oben/unten sauber fuer ein konvexes Quad (oben-links, oben-rechts, unten-rechts, unten-links)
    const lTop = lIndex.y <= lThumb.y ? lIndex : lThumb;
    const lBot = lIndex.y <= lThumb.y ? lThumb : lIndex;
    const rTop = rIndex.y <= rThumb.y ? rIndex : rThumb;
    const rBot = rIndex.y <= rThumb.y ? rThumb : rIndex;

    // Exakte Finger-Hoehe zwischen Daumen & Zeigefinger respektieren!
    // Nur wenn Daumen & Zeigefinger fast komplett aufeinanderliegen (<20px), sanftes 12px Visier-Schlitz-Minimum.
    const padSide = (top, bot) => {
      const d = Math.hypot(bot.x - top.x, bot.y - top.y);
      if (d >= 20) return [top, bot];
      const mx = (top.x + bot.x) * 0.5;
      const my = (top.y + bot.y) * 0.5;
      return [{ x: mx, y: my - 12 }, { x: mx, y: my + 12 }];
    };

    const [tl, bl] = padSide(lTop, lBot);
    const [tr, br] = padSide(rTop, rBot);
    const span = Math.hypot((tr.x + br.x) * 0.5 - (tl.x + bl.x) * 0.5, (tr.y + br.y) * 0.5 - (tl.y + bl.y) * 0.5);
    if (span < 34) return null;

    const minX = Math.min(tl.x, tr.x, br.x, bl.x);
    const maxX = Math.max(tl.x, tr.x, br.x, bl.x);
    const minY = Math.min(tl.y, tr.y, br.y, bl.y);
    const maxY = Math.max(tl.y, tr.y, br.y, bl.y);
    return {
      pts: [tl, tr, br, bl],
      bounds: { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY },
      cx: (tl.x + tr.x + br.x + bl.x) * 0.25,
      cy: (tl.y + tr.y + br.y + bl.y) * 0.25,
      span,
    };
  }

  /**
   * Die Welt im Fenster: ein Bild fuellt das Fenster, wandert und kippt leicht mit dem Kopf (facePose, optional),
   * atmet langsam, dazu Lichtbahnen und Funken.
   */
  _zeichneWelt(ctx, b, facePose, now) {
    const film = this._getWeltBild();
    const fx = b.minX + b.w * 0.5;
    const fy = b.minY + b.h * 0.5;
    if (!film) {
      const g = ctx.createLinearGradient(0, b.minY, 0, b.maxY);
      g.addColorStop(0, "#03130b");
      g.addColorStop(0.55, "#0a3a22");
      g.addColorStop(1, "#020a06");
      ctx.fillStyle = g;
      ctx.fillRect(b.minX, b.minY, b.w, b.h);
    } else {
      const fok = this._fokus;
      const iw = film.naturalWidth, ih = film.naturalHeight;
      // Deckend ins Fenster, mit Reserve fuers Wandern und Kippen.
      const atem = 1 + 0.018 * Math.sin(now * 0.0007);
      const scale = Math.max((b.w * 1.16) / iw, (b.h * 1.3) / ih) * atem;
      const dw = iw * scale, dh = ih * scale;
      // Kopf steuert: wandert der Kopf, wandert das Bild ein Stueck mit (Tiefe); Neigen kippt es leicht.
      const kx = facePose ? clamp((facePose.cx - fx) / Math.max(1, b.w), -0.5, 0.5) : 0;
      const ky = facePose ? clamp((facePose.cy - fy) / Math.max(1, b.h), -0.5, 0.5) : 0;
      const roll = facePose ? clamp(facePose.roll, -0.35, 0.35) * 0.45 : 0;
      const zielX = fx + kx * b.w * 0.14;
      const zielY = b.minY + b.h * 0.4 + ky * b.h * 0.1;
      if (this._filmPos == null) this._filmPos = { x: zielX, y: zielY, r: roll };
      const pos = this._filmPos;
      pos.x += (zielX - pos.x) * 0.25;
      pos.y += (zielY - pos.y) * 0.25;
      pos.r += (roll - pos.r) * 0.2;
      // Das Bild darf nie eine Luecke im Fenster lassen: Lage so begrenzen, dass alle Kanten gedeckt bleiben.
      const links = clamp(pos.x - dw * fok.x, b.maxX - dw, b.minX);
      const oben = clamp(pos.y - dh * fok.y, b.maxY - dh, b.minY);
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(pos.r);
      ctx.scale(1 + Math.abs(pos.r) * 0.9, 1 + Math.abs(pos.r) * 0.9);
      ctx.translate(-fx, -fy);
      ctx.drawImage(film, links, oben, dw, dh);
      ctx.restore();
    }
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    // Schraege Lichtbahnen, langsam atmend
    for (let k = 0; k < 4; k++) {
      const px = b.minX + b.w * (0.06 + k * 0.27) + Math.sin(now * 0.00035 + k * 1.7) * 14;
      const breite = 20 + 14 * Math.sin(now * 0.0006 + k * 2.3);
      const a = 0.04 + 0.028 * Math.sin(now * 0.0009 + k);
      const lg = ctx.createLinearGradient(0, b.minY, 0, b.maxY);
      lg.addColorStop(0, `rgba(150, 255, 190, ${(a * 1.6).toFixed(3)})`);
      lg.addColorStop(1, "rgba(150, 255, 190, 0)");
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.moveTo(px, b.minY);
      ctx.lineTo(px + breite, b.minY);
      ctx.lineTo(px + breite + b.h * 0.32, b.maxY);
      ctx.lineTo(px + b.h * 0.32 - breite, b.maxY);
      ctx.closePath();
      ctx.fill();
    }
    // Aufsteigende Glutfunken
    for (let k = 0; k < 26; k++) {
      const t = ((now * 0.00006 * (0.6 + (k % 5) * 0.22) + k * 0.137) % 1);
      const x = b.minX + ((k * 0.6180339) % 1) * b.w + Math.sin(now * 0.001 + k) * 9;
      const y = b.maxY - t * b.h;
      const a = Math.sin(t * Math.PI) * 0.8;
      ctx.fillStyle = `rgba(170, 255, 200, ${a.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(x, y, 0.9 + (k % 3) * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    // Dunkler Rand nach innen: das Bild sitzt IM Fenster, nicht darauf
    const vg = ctx.createRadialGradient(fx, fy, Math.min(b.w, b.h) * 0.35, fx, fy, Math.max(b.w, b.h) * 0.75);
    vg.addColorStop(0, "rgba(0, 0, 0, 0)");
    vg.addColorStop(1, "rgba(0, 8, 4, 0.5)");
    ctx.fillStyle = vg;
    ctx.fillRect(b.minX, b.minY, b.w, b.h);
  }

  /** Das Kamerabild im Fenster als Hologramm im Farbton (blau oder gold) mit Waben-Raster und Abtastlinie. */
  _zeichneHologramm(ctx, b, video, w, h, facePose, now, opts = {}) {
    const tone = opts.themeTone || "blue";
    const lut = tone === "gold" ? SHADER_LUTS.amber : SHADER_LUTS.mera;
    const rgb = tone === "gold" ? "255, 186, 58" : "87, 232, 255";
    this._drawLutVideo(ctx, video, w, h, lut, false);
    // Lichtkern hinter dem Kopf + Waben-Raster + wandernde Abtastlinie
    const cx = facePose ? facePose.cx : b.minX + b.w * 0.5;
    const cy = facePose ? facePose.cy : b.minY + b.h * 0.5;
    const R = Math.max(b.w, b.h) * 0.75;
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, R);
    g.addColorStop(0, `rgba(${rgb}, 0.30)`);
    g.addColorStop(0.45, `rgba(${rgb}, 0.10)`);
    g.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(b.minX, b.minY, b.w, b.h);
    ctx.strokeStyle = `rgba(${rgb}, 0.16)`;
    ctx.lineWidth = 1;
    const s = 26, hh = s * 0.866;
    ctx.beginPath();
    for (let row = Math.floor(b.minY / hh) - 1; row * hh < b.maxY + hh; row++) {
      const off = row % 2 ? s * 1.5 : 0;
      for (let x = Math.floor(b.minX / (s * 3)) * s * 3 - s * 3 + off; x < b.maxX + s; x += s * 3) {
        const y = row * hh;
        ctx.moveTo(x, y);
        ctx.lineTo(x + s * 0.5, y + hh);
        ctx.lineTo(x + s * 1.5, y + hh);
        ctx.lineTo(x + s * 2, y);
        ctx.lineTo(x + s * 3, y);
      }
    }
    ctx.stroke();
    const sy = b.minY + ((now * 0.09) % Math.max(1, b.h));
    const sg = ctx.createLinearGradient(0, sy - 26, 0, sy + 2);
    sg.addColorStop(0, `rgba(${rgb}, 0)`);
    sg.addColorStop(1, `rgba(${rgb}, 0.34)`);
    ctx.fillStyle = sg;
    ctx.fillRect(b.minX, sy - 26, b.w, 28);
    ctx.restore();
  }

  /**
   * Ein Runen-Siegel: flackernde Reife, Runenschrift im Band, verschlungene Quadrate, in der Mitte zweites Runenband,
   * Wirbel und eine Rune, dazu Rauch und Funken.
   */
  _zeichneSiegelBei(ctx, cx, cy, R, now, dreh, winkel = 0, kipp = 1) {
    const RUNEN = "ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ";
    const G = "70, 255, 150";
    const H = "190, 255, 215";
    const t = now * 0.001;
    ctx.save();
    ctx.globalCompositeOperation = "screen";

    // Rauch: weiche gruene Schwaden, die vom Kreis nach oben ziehen
    for (let k = 0; k < 10; k++) {
      const ph = (t * (0.16 + k * 0.021) + k * 0.37) % 1;
      const a0 = k * 0.9 + Math.sin(t * 0.6 + k) * 0.5;
      const x = cx + Math.cos(a0) * R * (0.55 + 0.4 * ph) + Math.sin(t * 1.3 + k * 2.1) * R * 0.08;
      const y = cy + Math.sin(a0) * R * 0.5 - ph * R * 1.15;
      const r = R * (0.22 + 0.34 * ph);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${G}, ${(0.34 * (1 - ph)).toFixed(3)})`);
      g.addColorStop(1, `rgba(${G}, 0)`);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }

    // Lichtkoerper des Kreises
    const lg = ctx.createRadialGradient(cx, cy, R * 0.04, cx, cy, R * 1.22);
    lg.addColorStop(0, `rgba(${H}, 0.5)`);
    lg.addColorStop(0.28, `rgba(${G}, 0.24)`);
    lg.addColorStop(0.8, `rgba(${G}, 0.12)`);
    lg.addColorStop(1, `rgba(${G}, 0)`);
    ctx.fillStyle = lg;
    ctx.beginPath(); ctx.arc(cx, cy, R * 1.22, 0, Math.PI * 2); ctx.fill();

    ctx.translate(cx, cy);
    ctx.rotate(winkel);
    ctx.scale(kipp, 1);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.shadowColor = `rgb(${G})`;

    // Energie-Ring: kein Zirkelstrich, sondern ein lebender, leicht flackernder Reif
    const reif = (radius, breite, alpha, seed, zittern) => {
      ctx.beginPath();
      const n = 180;
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2;
        const j = 1 + zittern * (Math.sin(a * 7 + t * 3.1 + seed) * 0.5 + Math.sin(a * 13 - t * 4.7 + seed * 2) * 0.5);
        const x = Math.cos(a) * radius * j, y = Math.sin(a) * radius * j;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.shadowBlur = 22;
      ctx.strokeStyle = `rgba(${G}, ${alpha})`;
      ctx.lineWidth = breite * 2.4;
      ctx.stroke();
      ctx.shadowBlur = 6;
      ctx.strokeStyle = `rgba(${H}, ${Math.min(1, alpha + 0.15)})`;
      ctx.lineWidth = breite;
      ctx.stroke();
    };
    reif(R, Math.max(1.8, R * 0.018), 0.85, 1.3, 0.007);
    reif(R * 0.8, Math.max(1.1, R * 0.01), 0.62, 4.1, 0.005);

    // Schriftband zwischen den Reifen: Runen, langsam umlaufend
    ctx.save();
    ctx.rotate(dreh * t * 0.22);
    const anzahl = 28;
    ctx.font = `${Math.max(9, Math.round(R * 0.13))}px 'Noto Sans Runic', 'Segoe UI Historic', 'Apple Symbols', serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowBlur = 10;
    for (let i = 0; i < anzahl; i++) {
      const a = (i / anzahl) * Math.PI * 2;
      const flacker = 0.55 + 0.45 * Math.sin(t * 2.2 + i * 1.7);
      ctx.save();
      ctx.rotate(a);
      ctx.translate(0, -R * 0.9);
      ctx.fillStyle = `rgba(${H}, ${(0.5 + 0.5 * flacker).toFixed(2)})`;
      ctx.fillText(RUNEN[i % RUNEN.length], 0, 0);
      ctx.restore();
    }
    ctx.restore();

    // Zwei verschlungene Quadrate, langsam gegenlaeufig
    ctx.save();
    ctx.rotate(-dreh * t * 0.35);
    ctx.shadowBlur = 14;
    for (let q = 0; q < 2; q++) {
      ctx.rotate(Math.PI / 4);
      ctx.beginPath();
      for (let i = 0; i <= 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const x = Math.cos(a) * R * 0.72, y = Math.sin(a) * R * 0.72;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = `rgba(${G}, 0.5)`;
      ctx.lineWidth = Math.max(1, R * 0.008);
      ctx.stroke();
    }
    ctx.restore();

    // Mitte: reich, aber ohne Kreuz und ohne Blitze nach aussen.
    // Aufbau von aussen nach innen: Reif, der die Quadrate von innen beruehrt · zweites, kleineres Runenband gegenlaeufig ·
    // Innenreif · darin ein Wirbel aus Energie, zwei kleine verschlungene Quadrate und eine einzelne gluehende Rune.
    reif(R * 0.5, Math.max(1.2, R * 0.011), 0.7, 7.7, 0.004);
    reif(R * 0.34, Math.max(1.1, R * 0.01), 0.75, 2.9, 0.004);
    ctx.save();
    ctx.rotate(-dreh * t * 0.4);
    const innen = 14;
    ctx.font = `${Math.max(7, Math.round(R * 0.085))}px 'Noto Sans Runic', 'Segoe UI Historic', 'Apple Symbols', serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowBlur = 8;
    for (let i = 0; i < innen; i++) {
      const a = (i / innen) * Math.PI * 2;
      const flacker = 0.5 + 0.5 * Math.sin(t * 2.6 + i * 2.3);
      ctx.save();
      ctx.rotate(a);
      ctx.translate(0, -R * 0.42);
      ctx.fillStyle = `rgba(${H}, ${(0.45 + 0.5 * flacker).toFixed(2)})`;
      ctx.fillText(RUNEN[(i * 5 + 3) % RUNEN.length], 0, 0);
      ctx.restore();
    }
    ctx.restore();

    // Wirbel im Innersten: drei Energie-Arme, die sich zur Mitte eindrehen (bleiben im Innenreif)
    ctx.save();
    ctx.rotate(dreh * t * 1.1);
    for (let arm = 0; arm < 3; arm++) {
      ctx.rotate((Math.PI * 2) / 3);
      ctx.beginPath();
      for (let i = 0; i <= 26; i++) {
        const f = i / 26;
        const rr = R * 0.31 * (1 - f * 0.86);
        const a = f * 2.5;
        const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.shadowBlur = 12;
      ctx.strokeStyle = `rgba(${G}, 0.55)`;
      ctx.lineWidth = Math.max(1.4, R * 0.016);
      ctx.stroke();
      ctx.shadowBlur = 3;
      ctx.strokeStyle = `rgba(${H}, 0.7)`;
      ctx.lineWidth = Math.max(0.8, R * 0.006);
      ctx.stroke();
    }
    ctx.restore();

    // Zwei kleine verschlungene Quadrate (das Motiv von aussen wiederholt sich innen), mitlaufend
    ctx.save();
    ctx.rotate(dreh * t * 0.6);
    ctx.shadowBlur = 10;
    for (let q = 0; q < 2; q++) {
      ctx.rotate(Math.PI / 4);
      ctx.beginPath();
      for (let i = 0; i <= 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const x = Math.cos(a) * R * 0.33, y = Math.sin(a) * R * 0.33;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = `rgba(${H}, 0.72)`;
      ctx.lineWidth = Math.max(1, R * 0.009);
      ctx.stroke();
    }
    ctx.restore();

    // Glut und eine einzelne Rune im Zentrum (steht aufrecht, pulsiert)
    const puls = 0.86 + 0.14 * Math.sin(t * 4.2);
    const kg = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 0.3 * puls);
    kg.addColorStop(0, `rgba(${H}, 0.5)`);
    kg.addColorStop(0.3, `rgba(${G}, 0.4)`);
    kg.addColorStop(0.7, `rgba(${G}, 0.22)`);
    kg.addColorStop(1, `rgba(${G}, 0)`);
    ctx.shadowBlur = 0;
    ctx.fillStyle = kg;
    ctx.beginPath(); ctx.arc(0, 0, R * 0.3 * puls, 0, Math.PI * 2); ctx.fill();
    ctx.font = `${Math.max(12, Math.round(R * 0.24))}px 'Noto Sans Runic', 'Segoe UI Historic', 'Apple Symbols', serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = `rgb(${G})`;
    ctx.shadowBlur = 18;
    ctx.fillStyle = `rgba(255, 255, 255, ${(0.96 * puls).toFixed(2)})`;
    ctx.fillText("ᛟ", 0, R * 0.012);
    ctx.restore();

    // Funken, die vom Reif wegspringen
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    for (let k = 0; k < 18; k++) {
      const ph = (t * (0.7 + (k % 4) * 0.18) + k * 0.211) % 1;
      const a = k * 2.399 + t * 0.4;
      const rr = R * (0.98 + ph * 0.42);
      const al = (1 - ph) * 0.9;
      ctx.fillStyle = `rgba(${H}, ${al.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr - ph * R * 0.12, 0.8 + (k % 3) * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _ensureShaderCanvas(w = 240, h = 150) {
    if (typeof document === "undefined") return null;
    const tw = Math.max(96, Math.round(w));
    const th = Math.max(72, Math.round(h));
    if (!this._shaderCv) {
      this._shaderCv = document.createElement("canvas");
      this._shaderCv.width = tw;
      this._shaderCv.height = th;
      this._shaderCtx = this._shaderCv.getContext("2d", { willReadFrequently: true });
    } else if (this._shaderCv.width !== tw || this._shaderCv.height !== th) {
      this._shaderCv.width = tw;
      this._shaderCv.height = th;
    }
    return this._shaderCtx;
  }

  /** Live-Kamerabild durch eine Farbtabelle (M.E.R.A.-Cyan / A.M.B.E.R.-Gold) auf die ganze Flaeche. */
  _drawLutVideo(ctx, video, w, h, lut, blueprint = false) {
    const shW = 240;
    const shH = Math.max(96, Math.round(shW * (h / Math.max(1, w))));
    const sCtx = this._ensureShaderCanvas(shW, shH);
    if (sCtx) {
      const sw = this._shaderCv.width;
      const sh = this._shaderCv.height;
      if (video && video.readyState >= 2 && video.videoWidth) {
        sCtx.save();
        sCtx.translate(sw, 0);
        sCtx.scale(-1, 1);
        this._drawCoverVideo(sCtx, video, sw, sh, false);
        sCtx.restore();
      } else {
        // Edler Obsidian-Verlauf im Offline-/Vorschau-Modus
        const g = sCtx.createLinearGradient(0, 0, sw, sh);
        g.addColorStop(0, "#080e16");
        g.addColorStop(0.55, "#4c5c6e");
        g.addColorStop(1, "#e8f2fa");
        sCtx.fillStyle = g;
        sCtx.fillRect(0, 0, sw, sh);
      }

      const imgData = sCtx.getImageData(0, 0, sw, sh);
      const data = imgData.data;
      const isBlueprint = !!blueprint;
      if (isBlueprint) {
        // Erst reine Graustufen sichern, damit die Sobel-Kanten nicht Rueckkopplung aus schon gefaerbten Pixeln ziehen!
        const pxCount = sw * sh;
        const gray = new Uint8Array(pxCount);
        for (let p = 0, i = 0; p < pxCount; p++, i += 4) {
          gray[p] = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
        }
        for (let y = 0; y < sh; y++) {
          for (let x = 0; x < sw; x++) {
            const p = y * sw + x;
            const g0 = gray[p];
            const gx = x > 0 ? Math.abs(g0 - gray[p - 1]) : 0;
            const gy = y > 0 ? Math.abs(g0 - gray[p - sw]) : 0;
            const lum = clamp((gx + gy) * 4 + (g0 >> 4), 0, 255);
            const li = lum * 3;
            const i = p * 4;
            data[i] = lut[li];
            data[i + 1] = lut[li + 1];
            data[i + 2] = lut[li + 2];
          }
        }
      } else {
        for (let i = 0; i < data.length; i += 4) {
          const lum = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
          const li = lum * 3;
          data[i] = lut[li];
          data[i + 1] = lut[li + 1];
          data[i + 2] = lut[li + 2];
        }
      }
      sCtx.putImageData(imgData, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(this._shaderCv, 0, 0, w, h);
    }
  }

  _drawCoverVideo(ctx, video, w, h, mirror = true) {
    const vw = video.videoWidth || 1280;
    const vh = video.videoHeight || 720;
    const scale = Math.max(w / vw, h / vh);
    const dw = vw * scale;
    const dh = vh * scale;
    const dx = (w - dw) * 0.5;
    const dy = (h - dh) * 0.5;
    ctx.save();
    if (mirror) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, dx, dy, dw, dh);
    ctx.restore();
  }

  _drawLightningBolt(ctx, x1, y1, x2, y2, rgb, width, seed) {
    const segs = 12;
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.max(1, Math.hypot(dx, dy));
    const nx = -dy / len, ny = dx / len;
    const jitter = Math.min(34, len * 0.12);
    const pts = [{ x: x1, y: y1 }];
    for (let i = 1; i < segs; i++) {
      const t = i / segs;
      const env = Math.sin(t * Math.PI);
      const wave = Math.sin(seed * 0.09 + i * 2.9) * Math.cos(seed * 0.041 - i * 1.7);
      pts.push({
        x: x1 + dx * t + nx * wave * jitter * env,
        y: y1 + dy * t + ny * wave * jitter * env,
      });
    }
    pts.push({ x: x2, y: y2 });

    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.shadowColor = `rgb(${rgb})`;
    ctx.shadowBlur = 18;
    ctx.strokeStyle = `rgba(${rgb}, 0.78)`;
    ctx.lineWidth = width * 2.8;
    ctx.beginPath();
    pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();

    ctx.shadowBlur = 6;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = width;
    ctx.stroke();
    ctx.restore();
  }

}
