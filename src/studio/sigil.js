// ══════════════════════════════════════════════════════════════════════════════
// G.R.A.S.P. 2.0 — HOLOGRAPHISCHE LUFT-SIGILLE (Dr.-Doom / Stark Gesten-Erkennung)
// ══════════════════════════════════════════════════════════════════════════════
// Pure Geometrie ohne DOM/Node-Abhaengigkeiten: erkennt gezogene Pinch-Pfade im
// freien Raum zuverlaessig in Echtzeit (Live-Vorschau waehrend des Ziehens +
// Ausfuehrung beim Loslassen).
//
// Erkannte Sigille:
//   - "circle"    (○ Kreis / Portal)       -> Portal
//   - "hourglass" (⌛ Sanduhr / Schleife)   -> Nexus
//   - "vee"       (∨ V / Haken)            -> Sprache / Mikrofon aktivieren
//   - "zigzag"    (⚡ Blitz / Z)           -> Fokus

export const SIGIL_META = Object.freeze({
  circle: Object.freeze({
    id: "circle",
    glyph: "○",
    title: "PORTAL",
    actionHint: "KREIS ERKANNT",
  }),
  hourglass: Object.freeze({
    id: "hourglass",
    glyph: "⋈",
    title: "NEXUS",
    actionHint: "SCHLEIFE ERKANNT",
  }),
  vee: Object.freeze({
    id: "vee",
    glyph: "∨",
    title: "IMPULS",
    actionHint: "HAKEN ERKANNT",
  }),
  zigzag: Object.freeze({
    id: "zigzag",
    glyph: "⚡",
    title: "FOKUS",
    actionHint: "BLITZ ERKANNT",
  }),
});

export function pfadLaenge(points) {
  if (!Array.isArray(points) || points.length < 2) return 0;
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    len += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }
  return len;
}

export function resamplePfad(points, n = 40) {
  if (!Array.isArray(points) || points.length === 0) return [];
  if (points.length === 1) return [{ x: points[0].x, y: points[0].y }];
  const pts = points.map((p) => ({ x: Number(p.x), y: Number(p.y) }));
  const total = pfadLaenge(pts);
  if (total < 1) return [pts[0]];

  const step = total / Math.max(2, n - 1);
  const out = [{ x: pts[0].x, y: pts[0].y }];
  let acc = 0;
  let i = 1;
  while (i < pts.length && out.length < n) {
    const p0 = pts[i - 1];
    const p1 = pts[i];
    const d = Math.hypot(p1.x - p0.x, p1.y - p0.y);
    if (d < 1e-6) {
      i++;
      continue;
    }
    if (acc + d >= step) {
      const t = (step - acc) / d;
      const nx = p0.x + t * (p1.x - p0.x);
      const ny = p0.y + t * (p1.y - p0.y);
      const q = { x: nx, y: ny };
      out.push(q);
      pts.splice(i, 0, q);
      acc = 0;
      i++;
    } else {
      acc += d;
      i++;
    }
  }
  while (out.length < n) {
    const last = pts[pts.length - 1];
    out.push({ x: last.x, y: last.y });
  }
  return out;
}

function boundingBox(points) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  let sumX = 0, sumY = 0;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
    sumX += p.x;
    sumY += p.y;
  }
  const w = Math.max(0, maxX - minX);
  const h = Math.max(0, maxY - minY);
  return {
    minX, minY, maxX, maxY, w, h,
    diag: Math.hypot(w, h),
    cx: sumX / points.length,
    cy: sumY / points.length,
  };
}

function ccw(ax, ay, bx, by, cx, cy) {
  return (cy - ay) * (bx - ax) > (by - ay) * (cx - ax);
}

function segmenteSchneidenSich(a, b, c, d) {
  return (
    ccw(a.x, a.y, c.x, c.y, d.x, d.y) !== ccw(b.x, b.y, c.x, c.y, d.x, d.y) &&
    ccw(a.x, a.y, b.x, b.y, c.x, c.y) !== ccw(a.x, a.y, b.x, b.y, d.x, d.y)
  );
}

function zaehleKreuzungen(res) {
  let count = 0;
  const n = res.length;
  for (let i = 0; i < n - 3; i++) {
    for (let j = i + 2; j < n - 1; j++) {
      // Erstes und letztes Segment am Schliesspunkt ignorieren (sonst zaehlt jeder Kreis als Kreuzung)
      if (i === 0 && j === n - 2) continue;
      if (segmenteSchneidenSich(res[i], res[i + 1], res[j], res[j + 1])) {
        count++;
      }
    }
  }
  return count;
}

function zaehleEcken(res, minWinkelGrad = 54) {
  // Glaette leicht in 2er-Spruengen, damit Handzittern keine Mikro-Ecken erzeugt
  const turns = [];
  const win = 3;
  const minRad = (minWinkelGrad * Math.PI) / 180;
  let lastIdx = -99;
  for (let i = win; i < res.length - win; i++) {
    const v1x = res[i].x - res[i - win].x;
    const v1y = res[i].y - res[i - win].y;
    const v2x = res[i + win].x - res[i].x;
    const v2y = res[i + win].y - res[i].y;
    const l1 = Math.hypot(v1x, v1y);
    const l2 = Math.hypot(v2x, v2y);
    if (l1 < 4 || l2 < 4) continue;
    const dot = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (l1 * l2)));
    const ang = Math.acos(dot);
    if (ang >= minRad) {
      if (i - lastIdx <= 4 && turns.length > 0) {
        if (ang > turns[turns.length - 1].angle) {
          turns[turns.length - 1] = { idx: i, angle: ang, pt: res[i], v1x, v1y, v2x, v2y };
          lastIdx = i;
        }
      } else {
        turns.push({ idx: i, angle: ang, pt: res[i], v1x, v1y, v2x, v2y });
        lastIdx = i;
      }
    }
  }
  return turns;
}

function gesamtDrehwinkel(res, cx, cy) {
  let sum = 0;
  for (let i = 1; i < res.length; i++) {
    const a0 = Math.atan2(res[i - 1].y - cy, res[i - 1].x - cx);
    const a1 = Math.atan2(res[i].y - cy, res[i].x - cx);
    let da = a1 - a0;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    sum += da;
  }
  return sum;
}

/**
 * Erkennt ein gezeichnetes Luft-Sigil aus rohen Zeigerpunkten [{x, y}, ...].
 * Gibt `null` zurueck, solange die Geste noch zu kurz oder mehrdeutig ist.
 */
export function erkenneLuftSigil(points) {
  if (!Array.isArray(points) || points.length < 6) return null;
  const rawLen = pfadLaenge(points);
  if (rawLen < 95) return null;

  const box = boundingBox(points);
  if (Math.max(box.w, box.h) < 48 || box.diag < 58) return null;

  const res = resamplePfad(points, 36);
  const start = res[0];
  const end = res[res.length - 1];
  const gap = Math.hypot(end.x - start.x, end.y - start.y);
  const crossings = zaehleKreuzungen(res);
  const corners = zaehleEcken(res, 56);
  const wind = Math.abs(gesamtDrehwinkel(res, box.cx, box.cy));
  const aspect = Math.max(box.w, box.h) / Math.max(18, Math.min(box.w, box.h));

  // 1. HOURGLASS / BOWTIE / FIGURE-8 (⋈)
  // Charakteristisch: kreuzende Schleife (>= 1 echte Selbstkreuzung) ODER klarer taillierter Doppelkreis
  if (crossings >= 1 && rawLen >= 160 && box.w >= 46 && box.h >= 46) {
    const closeBonus = gap <= box.diag * 0.55 ? 0.14 : 0;
    const conf = Math.min(0.98, 0.78 + Math.min(0.1, (crossings - 1) * 0.04) + closeBonus);
    return {
      ...SIGIL_META.hourglass,
      confidence: conf,
      centroid: { x: box.cx, y: box.cy },
      bounds: box,
    };
  }

  // 2. CIRCLE / PORTAL (○ -> Stark Radial Kompass)
  // Charakteristisch: geschlossene Kurve um Zentrum, >= ~245° Drehung, keine Kreuzungen, ausgewogenes Seitenverhaeltnis
  if (
    crossings === 0 &&
    rawLen >= 135 &&
    Math.min(box.w, box.h) >= 44 &&
    aspect <= 2.25 &&
    wind >= Math.PI * 1.38 &&
    (gap <= box.diag * 0.42 || gap <= rawLen * 0.22)
  ) {
    // Radiale Gleichmaessigkeit pruefen (Abstand zum Zentrum sollte nicht stark zusammenfallen wie ein Z)
    let rSum = 0;
    const rs = res.map((p) => {
      const r = Math.hypot(p.x - box.cx, p.y - box.cy);
      rSum += r;
      return r;
    });
    const rMean = rSum / rs.length;
    const variance = rs.reduce((acc, r) => acc + Math.abs(r - rMean), 0) / rs.length;
    if (rMean >= 20 && variance / rMean <= 0.44) {
      const conf = Math.min(0.99, 0.8 + (1 - Math.min(1, variance / rMean)) * 0.18);
      return {
        ...SIGIL_META.circle,
        confidence: conf,
        centroid: { x: box.cx, y: box.cy },
        bounds: box,
      };
    }
  }

  // Ab hier offene eckige Gesten (Start & Ende duerfen keinen geschlossenen Kreis bilden)
  if (gap < rawLen * 0.24 && wind > Math.PI * 1.3) return null;

  // 3. ZIGZAG / BLITZ / Z (⚡ -> Kommando / Fokus Toggle)
  // Charakteristisch: 2..5 scharfe Richtungswechsel (>= 68°) mit abwechselnden Zug-Richtungen
  const sharpCorners = corners.filter((c) => c.angle >= (68 * Math.PI) / 180);
  if (sharpCorners.length >= 2 && sharpCorners.length <= 5 && rawLen >= 125 && box.w >= 44 && box.h >= 44) {
    let reversals = 0;
    for (let i = 1; i < sharpCorners.length; i++) {
      const prev = sharpCorners[i - 1];
      const cur = sharpCorners[i];
      if (
        prev.v1x * prev.v2x < 0 ||
        cur.v1x * cur.v2x < 0 ||
        prev.v1y * prev.v2y < 0 ||
        cur.v1y * cur.v2y < 0 ||
        prev.v2x * cur.v2x < 0 ||
        prev.v2y * cur.v2y < 0
      ) {
        reversals++;
      }
    }
    if (reversals >= 1) {
      return {
        ...SIGIL_META.zigzag,
        confidence: Math.min(0.95, 0.76 + reversals * 0.08),
        centroid: { x: box.cx, y: box.cy },
        bounds: box,
      };
    }
  }

  // 4. VEE / CHEVRON / HAKEN (∨ -> Stimme / Impuls)
  // Charakteristisch: genau ein starkes Tal (Start oben -> Tiefpunkt unten -> Ende oben), offene Enden
  if (box.h >= 38 && box.w >= 38 && gap >= rawLen * 0.34 && gap >= box.w * 0.45) {
    let maxY = -Infinity, nadirIdx = -1;
    for (let i = 3; i < res.length - 3; i++) {
      if (res[i].y > maxY) {
        maxY = res[i].y;
        nadirIdx = i;
      }
    }
    if (nadirIdx >= 4 && nadirIdx <= res.length - 4) {
      const dropLeft = res[nadirIdx].y - start.y;
      const riseRight = res[nadirIdx].y - end.y;
      const dx1 = res[nadirIdx].x - start.x;
      const dx2 = end.x - res[nadirIdx].x;
      const dx1Len = Math.hypot(dx1, dropLeft);
      const dx2Len = Math.hypot(dx2, riseRight);
      if (dropLeft >= box.h * 0.45 && riseRight >= box.h * 0.42 && dx1Len >= 34 && dx2Len >= 34) {
        // Innenwinkel am Tal-Scheitel (zwischen linkem Aufstieg und rechtem Aufstieg)
        const cosApex = (dropLeft * riseRight - dx1 * dx2) / (dx1Len * dx2Len);
        const vertexAng = Math.acos(Math.max(-1, Math.min(1, cosApex)));
        if (vertexAng >= 0.25 && vertexAng <= 2.3 && sharpCorners.length <= 2) {
          return {
            ...SIGIL_META.vee,
            confidence: 0.87,
            centroid: { x: box.cx, y: box.cy },
            bounds: box,
          };
        }
      }
    }
  }

  return null;
}
