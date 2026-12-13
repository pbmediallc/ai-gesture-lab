// AI GESTURE LAB · src/studio/handRenderer.js — Hochwertiger volumetrischer Stark-/visionOS-Hologramm-Hand-Renderer.
//
// Gemeinsam genutzt vom schwebenden HUD-Instrument und vom Studio.
// Statt simpler 2D-Striche:
//   · Volumetrische Handflaeche mit Triangulations-Bio-Netz & dezentem Palm-Telemetrie-Ring (Repulsor-Kern)
//   · Handgelenk-Emitter-Manschette (gebogener Doppel-Kragen mit Ausrichtung entlang der Handachse)
//   · Konisch zulaufende, artikulierte Cyber-Phalangen-Kapseln (3D-Fuellung, Doppel-Lichtkante, Nervenfaser-Kern, Gelenkspalt)
//   · Praezise Doppelring-Gelenklager mit dunklem optischem Kern fuer echten Tiefenkontrast
//   · Sensor-Zielringe an Daumen (4) & Zeigefinger (8) + geschwungener Doppel-Plasma-Lichtbogen beim Pinch
//   · 100 % Theme-Rampe (--rx-rgb, --rx-hi-rgb, --sig-green-rgb), automatisch skaliert zur realen Handgroesse

const PALM_HULL = [0, 1, 2, 5, 9, 13, 17];
const KNUCKLES = [1, 5, 9, 13, 17];
const MID_JOINTS = [2, 3, 6, 7, 10, 11, 14, 15, 18, 19];
const TIPS = [4, 8, 12, 16, 20];

// Finger-Ketten mit anatomischem Breitenfaktor relativ zur Handflaechengroesse (palmScale)
const FINGER_SEGMENTS = [
  // Daumen
  [1, 2, 0.115, 0.088, true],
  [2, 3, 0.086, 0.068, false],
  [3, 4, 0.066, 0.040, false],
  // Zeigefinger
  [5, 6, 0.098, 0.074, true],
  [6, 7, 0.072, 0.056, false],
  [7, 8, 0.054, 0.032, false],
  // Mittelfinger
  [9, 10, 0.102, 0.078, true],
  [10, 11, 0.076, 0.058, false],
  [11, 12, 0.056, 0.034, false],
  // Ringfinger
  [13, 14, 0.094, 0.070, true],
  [14, 15, 0.068, 0.052, false],
  [15, 16, 0.050, 0.030, false],
  // Kleiner Finger
  [17, 18, 0.082, 0.060, true],
  [18, 19, 0.058, 0.044, false],
  [19, 20, 0.042, 0.026, false],
];

// Mittelhand-Streben innerhalb der Handflaeche
const METACARPALS = [
  [0, 1], [0, 5], [0, 9], [0, 13], [0, 17],
  [2, 5], [5, 9], [9, 13], [13, 17],
];

function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}

/**
 * Zeichnet eine feine Holoprojektor-Plattform unter die schwebende Hand (fuer das HUD-Instrument).
 */
export function drawHoloPedestal(ctx, w, h, { rxRgb, hiRgb, t = 0 }) {
  const cx = w * 0.5;
  const cy = h * 0.89;
  const rx = w * 0.29;
  const ry = Math.max(7, h * 0.042);

  ctx.save();
  // Zarter nach oben auslaufender Projektionskegel
  const cone = ctx.createLinearGradient(cx, cy, cx, h * 0.34);
  cone.addColorStop(0, `rgba(${rxRgb}, 0.16)`);
  cone.addColorStop(0.55, `rgba(${rxRgb}, 0.04)`);
  cone.addColorStop(1, `rgba(${rxRgb}, 0)`);
  ctx.fillStyle = cone;
  ctx.beginPath();
  ctx.moveTo(cx - rx * 0.88, cy);
  ctx.lineTo(cx - rx * 1.42, h * 0.36);
  ctx.lineTo(cx + rx * 1.42, h * 0.36);
  ctx.lineTo(cx + rx * 0.88, cy);
  ctx.closePath();
  ctx.fill();

  // Innerer Leuchtring + gestrichelter Aussenring
  ctx.strokeStyle = `rgba(${hiRgb}, 0.34)`;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * 0.72, ry * 0.68, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = `rgba(${rxRgb}, 0.24)`;
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 6]);
  ctx.lineDashOffset = -(t * 0.012);
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

/**
 * Zeichnet eine konische, artikulierte Cyber-Phalanx zwischen Punkt a und b.
 */
function drawCyberPhalanx(ctx, a, b, rA, rB, { mainRgb, hiRgb, hasCollar, idle, detailScale }) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 3) return;

  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;

  // Kurzer mechanischer Gelenkspalt an beiden Enden fuer echten Exoskelett-Look
  const gapA = Math.min(len * 0.16, rA * 0.85);
  const gapB = Math.min(len * 0.14, rB * 0.85);
  const ax = a.x + ux * gapA;
  const ay = a.y + uy * gapA;
  const bx = b.x - ux * gapB;
  const by = b.y - uy * gapB;

  const p1x = ax + nx * rA, p1y = ay + ny * rA;
  const p2x = bx + nx * rB, p2y = by + ny * rB;
  const p3x = bx - nx * rB, p3y = by - ny * rB;
  const p4x = ax - nx * rA, p4y = ay - ny * rA;

  // 1. Weicher aeusserer Volumen-Schein
  if (!idle) {
    ctx.strokeStyle = `rgba(${mainRgb}, 0.18)`;
    ctx.lineWidth = Math.max(3.5, (rA + rB) * 1.45);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }

  // 2. Transluzente konische Hologramm-Kapsel
  const fillGrad = ctx.createLinearGradient(ax, ay, bx, by);
  fillGrad.addColorStop(0, `rgba(${mainRgb}, ${idle ? 0.14 : 0.25})`);
  fillGrad.addColorStop(0.5, `rgba(${hiRgb}, ${idle ? 0.07 : 0.14})`);
  fillGrad.addColorStop(1, `rgba(${mainRgb}, ${idle ? 0.09 : 0.18})`);
  ctx.fillStyle = fillGrad;
  ctx.beginPath();
  ctx.moveTo(p1x, p1y);
  ctx.lineTo(p2x, p2y);
  ctx.lineTo(p3x, p3y);
  ctx.lineTo(p4x, p4y);
  ctx.closePath();
  ctx.fill();

  // 3. Scharfe Doppel-Lichtkanten links & rechts der Phalanx
  ctx.strokeStyle = `rgba(${hiRgb}, ${idle ? 0.42 : 0.78})`;
  ctx.lineWidth = Math.max(0.85, 1.05 * detailScale);
  ctx.beginPath();
  ctx.moveTo(p1x, p1y);
  ctx.lineTo(p2x, p2y);
  ctx.moveTo(p4x, p4y);
  ctx.lineTo(p3x, p3y);
  ctx.stroke();

  // 4. Feine leuchtende optische Nervenfaser entlang der Mittelachse
  ctx.strokeStyle = idle ? `rgba(${hiRgb}, 0.34)` : `rgba(255,255,255,0.72)`;
  ctx.lineWidth = Math.max(0.7, 0.9 * detailScale);
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.stroke();

  // 5. Mechanische Gelenk-Spange in der Mitte der Grundphalangen
  if (hasCollar && len > 16) {
    const mx = (ax + bx) * 0.5;
    const my = (ay + by) * 0.5;
    const rm = (rA + rB) * 0.54;
    ctx.strokeStyle = `rgba(${hiRgb}, ${idle ? 0.26 : 0.55})`;
    ctx.lineWidth = Math.max(0.75, 0.9 * detailScale);
    ctx.beginPath();
    ctx.moveTo(mx - nx * rm, my - ny * rm);
    ctx.lineTo(mx + nx * rm, my + ny * rm);
    ctx.stroke();
  }
}

/**
 * Zeichnet ein praezises Doppelring-Gelenklager (dunkler optischer Kern + Lichtring + Punkt).
 */
function drawJointBearing(ctx, pt, r, { mainRgb, hiRgb, idle, highlight = 0 }) {
  ctx.save();
  // Dunkle optische Fassung fuer 3D-Tiefe
  ctx.fillStyle = "rgba(4, 10, 18, 0.72)";
  ctx.beginPath();
  ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
  ctx.fill();

  // Aeusserer Lager-Ring
  ctx.strokeStyle = highlight > 0.2
    ? `rgba(255, 255, 255, ${(0.7 + highlight * 0.3).toFixed(2)})`
    : `rgba(${hiRgb}, ${idle ? 0.45 : 0.88})`;
  ctx.lineWidth = Math.max(1, r * 0.32);
  ctx.beginPath();
  ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
  ctx.stroke();

  // Leuchtender Kernpunkt
  ctx.fillStyle = idle ? `rgba(${hiRgb}, ${(0.45 + highlight * 0.5).toFixed(2)})` : `rgb(${mainRgb})`;
  ctx.beginPath();
  ctx.arc(pt.x, pt.y, Math.max(1.1, r * 0.42), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Rendert eine vollstaendige volumetrische Stark-/visionOS-Hologramm-Hand.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Array<{x:number,y:number,z?:number}>} pts — bereits in Canvas-Pixeln (21 Punkte)
 * @param {object} opts
 */
export function drawHologramHand(ctx, pts, {
  mainRgb = "87,240,255",
  hiRgb = "169,247,255",
  greenRgb = "33,208,122",
  pinchTight = 0,
  isPrimary = true,
  idle = false,
  scanY = null,
  t = 0,
} = {}) {
  if (!Array.isArray(pts) || pts.length < 21) return;

  const wrist = pts[0];
  const midMcp = pts[9];
  const palmScale = Math.max(28, Math.hypot(midMcp.x - wrist.x, midMcp.y - wrist.y));
  const detailScale = clamp(palmScale / 95, 0.65, 1.45);

  // Handflaechen-Zentrum (Schwerpunkt aus 0, 5, 9, 13, 17)
  const palmC = {
    x: (pts[0].x + pts[5].x + pts[9].x + pts[13].x + pts[17].x) / 5,
    y: (pts[0].y + pts[5].y + pts[9].y + pts[13].y + pts[17].y) / 5,
  };

  ctx.save();
  if (!isPrimary) ctx.globalAlpha *= 0.76;

  // ── 1. VOLUMETRISCHE HANDFLAECHE + TRIANGULATIONS-NETZ + REPULSOR-TELEMETRIE-KERN ──
  const palmAura = ctx.createRadialGradient(palmC.x, palmC.y, palmScale * 0.05, palmC.x, palmC.y, palmScale * 0.78);
  palmAura.addColorStop(0, `rgba(${mainRgb}, ${idle ? 0.14 : 0.24})`);
  palmAura.addColorStop(0.6, `rgba(${mainRgb}, ${idle ? 0.05 : 0.09})`);
  palmAura.addColorStop(1, `rgba(${mainRgb}, 0)`);
  ctx.fillStyle = palmAura;
  ctx.beginPath();
  PALM_HULL.forEach((idx, i) => (i === 0 ? ctx.moveTo(pts[idx].x, pts[idx].y) : ctx.lineTo(pts[idx].x, pts[idx].y)));
  ctx.closePath();
  ctx.fill();

  // Zarte aeusserste Handflaechen-Kontur
  ctx.strokeStyle = `rgba(${mainRgb}, ${idle ? 0.28 : 0.48})`;
  ctx.lineWidth = Math.max(0.9, 1.15 * detailScale);
  ctx.stroke();

  // Triangulations-Bio-Netz vom Palm-Kern zu allen Knochel-Ankern
  ctx.strokeStyle = `rgba(${hiRgb}, ${idle ? 0.14 : 0.26})`;
  ctx.lineWidth = Math.max(0.65, 0.8 * detailScale);
  ctx.beginPath();
  for (const idx of PALM_HULL) {
    ctx.moveTo(palmC.x, palmC.y);
    ctx.lineTo(pts[idx].x, pts[idx].y);
  }
  ctx.stroke();

  // Mittelhand-Knochenstreben (subtile innere Architektur)
  ctx.strokeStyle = `rgba(${mainRgb}, ${idle ? 0.24 : 0.42})`;
  ctx.lineWidth = Math.max(1.0, 1.35 * detailScale);
  ctx.beginPath();
  for (const [a, b] of METACARPALS) {
    ctx.moveTo(pts[a].x, pts[a].y);
    ctx.lineTo(pts[b].x, pts[b].y);
  }
  ctx.stroke();

  // Stark-Style Palm-Telemetrie-Kern (drehender gestrichelter Ring + innerer Ring)
  const coreR = palmScale * 0.20;
  ctx.save();
  ctx.translate(palmC.x, palmC.y);
  ctx.rotate(t * 0.00075);
  ctx.strokeStyle = `rgba(${hiRgb}, ${idle ? 0.34 : 0.68})`;
  ctx.lineWidth = Math.max(0.9, 1.1 * detailScale);
  ctx.setLineDash([Math.max(3, coreR * 0.35), Math.max(3, coreR * 0.28)]);
  ctx.beginPath();
  ctx.arc(0, 0, coreR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  ctx.strokeStyle = `rgba(${mainRgb}, ${idle ? 0.25 : 0.55})`;
  ctx.lineWidth = Math.max(0.8, 0.95 * detailScale);
  ctx.beginPath();
  ctx.arc(palmC.x, palmC.y, coreR * 0.56, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = `rgba(${hiRgb}, ${idle ? 0.45 : 0.85})`;
  ctx.beginPath();
  ctx.arc(palmC.x, palmC.y, Math.max(1.6, coreR * 0.20), 0, Math.PI * 2);
  ctx.fill();

  // ── 2. HANDGELENK-EMITTER-MANSCHETTE (GAUNTLET CUFF) ──
  const axisAng = Math.atan2(midMcp.y - wrist.y, midMcp.x - wrist.x);
  const cuffR = palmScale * 0.34;
  ctx.save();
  ctx.translate(wrist.x, wrist.y);
  ctx.rotate(axisAng + Math.PI / 2);
  ctx.strokeStyle = `rgba(${hiRgb}, ${idle ? 0.36 : 0.72})`;
  ctx.lineWidth = Math.max(1.2, 1.5 * detailScale);
  ctx.beginPath();
  ctx.arc(0, cuffR * 0.25, cuffR, Math.PI * 1.18, Math.PI * 1.82);
  ctx.stroke();
  ctx.strokeStyle = `rgba(${mainRgb}, ${idle ? 0.20 : 0.42})`;
  ctx.lineWidth = Math.max(0.8, 1.0 * detailScale);
  ctx.beginPath();
  ctx.arc(0, cuffR * 0.44, cuffR * 1.08, Math.PI * 1.24, Math.PI * 1.76);
  ctx.stroke();
  ctx.restore();

  // ── 3. KONISCHE ARTIKULIERTE CYBER-PHALANGEN ──
  for (const [ia, ib, fa, fb, hasCollar] of FINGER_SEGMENTS) {
    const rA = Math.max(1.8, palmScale * fa * 0.55);
    const rB = Math.max(1.3, palmScale * fb * 0.55);
    drawCyberPhalanx(ctx, pts[ia], pts[ib], rA, rB, {
      mainRgb,
      hiRgb,
      hasCollar,
      idle,
      detailScale,
    });
  }

  // ── 4. PRAEZISE DOPPELRING-GELENKLAGER ──
  const scanBoost = (pt) => (scanY != null ? Math.max(0, 1 - Math.abs(pt.y - scanY) / 36) : 0);

  drawJointBearing(ctx, wrist, Math.max(3.0, palmScale * 0.054), {
    mainRgb, hiRgb, idle, highlight: scanBoost(wrist),
  });
  for (const idx of KNUCKLES) {
    drawJointBearing(ctx, pts[idx], Math.max(2.6, palmScale * 0.044), {
      mainRgb, hiRgb, idle, highlight: scanBoost(pts[idx]),
    });
  }
  for (const idx of MID_JOINTS) {
    drawJointBearing(ctx, pts[idx], Math.max(2.0, palmScale * 0.032), {
      mainRgb, hiRgb, idle, highlight: scanBoost(pts[idx]),
    });
  }

  // ── 5. SENSOR-FINGERSPITZEN + ZIELRINGE AN DAUMEN (4) & ZEIGEFINGER (8) ──
  for (const idx of TIPS) {
    const p = pts[idx];
    const isPinchTip = idx === 4 || idx === 8;
    const tipR = Math.max(2.2, palmScale * (isPinchTip ? 0.038 : 0.028));
    const tipRgb = isPrimary && isPinchTip && pinchTight > 0.55 ? greenRgb : hiRgb;
    const near = scanBoost(p);

    // Sanfter Sensor-Halo
    const tg = ctx.createRadialGradient(p.x, p.y, 0.5, p.x, p.y, tipR * 3.4);
    tg.addColorStop(0, `rgba(${tipRgb}, ${idle ? 0.38 + near * 0.45 : 0.72})`);
    tg.addColorStop(1, `rgba(${tipRgb}, 0)`);
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.arc(p.x, p.y, tipR * 3.4, 0, Math.PI * 2);
    ctx.fill();

    // Heller Sensor-Punkt
    ctx.fillStyle = idle ? `rgba(${hiRgb}, ${(0.55 + near * 0.45).toFixed(2)})` : "#fff";
    ctx.beginPath();
    ctx.arc(p.x, p.y, tipR, 0, Math.PI * 2);
    ctx.fill();

    // Praezisions-Zielring auf Daumen (4) & Zeigefinger (8)
    if (isPrimary && isPinchTip && !idle) {
      const ringR = tipR * (2.6 - pinchTight * 0.75);
      const rot = t * (idx === 4 ? 0.0014 : -0.0014);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(rot);
      ctx.strokeStyle = `rgba(${tipRgb}, ${(0.55 + pinchTight * 0.4).toFixed(2)})`;
      ctx.lineWidth = Math.max(1.0, 1.2 * detailScale);
      ctx.beginPath();
      ctx.arc(0, 0, ringR, -0.55, 0.55);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, ringR, Math.PI - 0.55, Math.PI + 0.55);
      ctx.stroke();
      ctx.restore();
    }
  }

  // ── 6. GESCHWUNGENER DOPPEL-PLASMA-LICHTBOGEN BEIM PINCH ──
  if (isPrimary && !idle && pinchTight > 0.14) {
    const p4 = pts[4];
    const p8 = pts[8];
    const mx = (p4.x + p8.x) * 0.5;
    const my = (p4.y + p8.y) * 0.5;
    const dx = p8.x - p4.x;
    const dy = p8.y - p4.y;
    const d = Math.max(1, Math.hypot(dx, dy));
    const nx = -dy / d;
    const ny = dx / d;
    const arcRgb = pinchTight > 0.58 ? greenRgb : hiRgb;
    const bow = Math.min(18, d * 0.24) * (1 - pinchTight * 0.45);
    const wave = Math.sin(t * 0.014) * bow;

    // Aeusserer Plasma-Schein
    ctx.strokeStyle = `rgba(${arcRgb}, ${(0.28 + pinchTight * 0.32).toFixed(2)})`;
    ctx.lineWidth = (4.5 + pinchTight * 3) * detailScale;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(p4.x, p4.y);
    ctx.lineTo(p8.x, p8.y);
    ctx.stroke();

    // Zwei geschwungene Energie-Filamente
    ctx.strokeStyle = `rgba(${arcRgb}, ${(0.68 + pinchTight * 0.3).toFixed(2)})`;
    ctx.lineWidth = (1.2 + pinchTight * 0.9) * detailScale;
    ctx.beginPath();
    ctx.moveTo(p4.x, p4.y);
    ctx.quadraticCurveTo(mx + nx * (bow + wave * 0.35), my + ny * (bow + wave * 0.35), p8.x, p8.y);
    ctx.moveTo(p4.x, p4.y);
    ctx.quadraticCurveTo(mx - nx * (bow - wave * 0.35), my - ny * (bow - wave * 0.35), p8.x, p8.y);
    ctx.stroke();

    // Konvergierender Kontakt-Blitz bei aktivem Pinch-Lock
    if (pinchTight > 0.62) {
      const flareR = Math.max(8, palmScale * 0.16);
      const fg = ctx.createRadialGradient(mx, my, 0.5, mx, my, flareR);
      fg.addColorStop(0, "rgba(255,255,255,0.95)");
      fg.addColorStop(0.35, `rgba(${greenRgb}, 0.72)`);
      fg.addColorStop(1, `rgba(${greenRgb}, 0)`);
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(mx, my, flareR, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}
