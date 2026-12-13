// AI GESTURE LAB · src/studio/filter.js — Reine Mathematik & Gesten-Physik fuer G.R.A.S.P. 2.0 (ohne DOM, voll testbar).
//
// 1:1 Port des bewaehrten One-Euro-Filters aus der nativen Mac-Fassung,
// plus:
//   - Adaptive Mikro-Totzone im Stillstand (ruhiger Instrument-Zeiger ohne Zittern)
//   - Pinch-Freeze (friert den Zielpunkt beim Schliessen von Daumen+Zeigefinger ein -> kein Klick-Drift!)
//   - Reichweiten-Profile (FEIN / NORMAL / WEIT) fuer verschiedene Sitzabstaende
//   - 21-Punkt-Handmetriken (Offen, Pinch, Faust, Peace, Zeigen, Spread)

// Native Bridge und Browser senden Boolesche Werte, ältere Sensoren einen Fingerabstand.
export function sekundarPinch(wert, schwelle) {
  if (typeof wert === "boolean") return wert;
  if (typeof wert !== "number" && (typeof wert !== "string" || !wert.trim())) return false;
  const abstand = Number(wert);
  return Number.isFinite(abstand) && abstand >= 0 && abstand < schwelle;
}

export class EinEuroFilter {
  constructor(minCutoff = 0.45, beta = 0.08, dCutoff = 1.0) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
    this._x = null;
    this._dx = 0;
    this._t = null;
  }

  reset() {
    this._x = null;
    this._dx = 0;
    this._t = null;
  }

  static _alpha(cutoff, dt) {
    const tau = 1 / (2 * Math.PI * cutoff);
    return 1 / (1 + tau / dt);
  }

  filter(wert, zeitSek) {
    if (!Number.isFinite(wert)) return wert;
    if (this._x === null || this._t === null) {
      this._x = wert;
      this._t = zeitSek;
      return wert;
    }
    const dt = zeitSek - this._t;
    if (!(dt > 0.0005 && dt < 0.5)) {
      this._x = wert;
      this._t = zeitSek;
      this._dx = 0;
      return wert;
    }
    const rohDx = (wert - this._x) / dt;
    const aD = EinEuroFilter._alpha(this.dCutoff, dt);
    const dx = aD * rohDx + (1 - aD) * this._dx;
    this._dx = dx;

    const cutoff = this.minCutoff + this.beta * Math.abs(dx);
    const a = EinEuroFilter._alpha(cutoff, dt);
    const neu = a * wert + (1 - a) * this._x;

    this._x = neu;
    this._t = zeitSek;
    return neu;
  }
}

export class PunktGlaettung {
  constructor(minCutoff = 0.45, beta = 0.08, deadzoneNorm = 0.0018) {
    this.fx = new EinEuroFilter(minCutoff, beta);
    this.fy = new EinEuroFilter(minCutoff, beta);
    this.deadzone = deadzoneNorm;
    this._lastOut = null;
  }

  reset() {
    this.fx.reset();
    this.fy.reset();
    this._lastOut = null;
  }

  filter(x, y, zeitSek) {
    const nx = this.fx.filter(x, zeitSek);
    const ny = this.fy.filter(y, zeitSek);
    // Mikro-Totzone im Stillstand: schluckt minimales Kamera-Rauschen (< ~2.5 px bei 1440px),
    // loest sich bei echter Bewegung sofort weich auf.
    if (this._lastOut && this.deadzone > 0) {
      const d = Math.hypot(nx - this._lastOut.x, ny - this._lastOut.y);
      if (d < this.deadzone) {
        return { ...this._lastOut };
      }
    }
    this._lastOut = { x: nx, y: ny };
    return { x: nx, y: ny };
  }
}

/**
 * Pinch-Freeze (visionOS-Prinzip):
 * Sobald Daumen & Zeigefinger sich annaehern (pinch < freezeAt), wandert der Handmittelpunkt
 * physisch um 15-30 px weg. Diese Klasse friert den Klick-Punkt ein, bis entweder:
 *   - der Pinch wieder losgelassen wird (praeziser Klick am urspruenglichen Ziel!), ODER
 *   - die Hand sich bewusst weit bewegt (> breakoutPx -> sauberer Uebergang in Drag!).
 */
export class PinchFreeze {
  constructor({ freezeAt = 0.56, releaseAt = 0.64, breakoutPx = 24 } = {}) {
    this.freezeAt = freezeAt;
    this.releaseAt = releaseAt;
    this.breakoutPx = breakoutPx;
    this._anchor = null; // { x, y }
    this._brokenOut = false;
  }

  reset() {
    this._anchor = null;
    this._brokenOut = false;
  }

  get frozen() {
    return !!(this._anchor && !this._brokenOut);
  }

  apply(x, y, pinch) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return { x, y, frozen: false };

    if (!this._anchor) {
      if (pinch < this.freezeAt) {
        this._anchor = { x, y };
        this._brokenOut = false;
        return { x, y, frozen: true };
      }
      return { x, y, frozen: false };
    }

    // Pinch wieder geoeffnet -> Freeze loesen
    if (pinch > this.releaseAt) {
      this._anchor = null;
      this._brokenOut = false;
      return { x, y, frozen: false };
    }

    // Bewusste Ziehbewegung -> aus dem Freeze ausbrechen (Drag-Modus)
    if (!this._brokenOut) {
      const d = Math.hypot(x - this._anchor.x, y - this._anchor.y);
      if (d > this.breakoutPx) {
        this._brokenOut = true;
        return { x, y, frozen: false };
      }
      return { x: this._anchor.x, y: this._anchor.y, frozen: true };
    }

    return { x, y, frozen: false };
  }
}

export const REACH_PROFILES = Object.freeze({
  fein:   { xMin: 0.04, xMax: 0.96, yMin: 0.08, yMax: 0.94, label: "FEIN" },
  normal: { xMin: 0.09, xMax: 0.91, yMin: 0.14, yMax: 0.89, label: "NORMAL" },
  weit:   { xMin: 0.16, xMax: 0.84, yMin: 0.20, yMax: 0.83, label: "WEIT" },
});

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/**
 * Dehnt den bequem im Kamerabild erreichbaren Bereich auf 0..1,
 * damit alle vier Bildschirmecken ohne Arm-Verrenkung erreichbar sind.
 */
export function dehneReichweite(v, von, bis) {
  if (!Number.isFinite(v) || bis <= von) return 0.5;
  return clamp((v - von) / (bis - von), 0, 1);
}

/**
 * Berechnet Hand-Metriken aus 21 MediaPipe-Landmarks ({x, y, z} in 0..1).
 */
export function berechneHandMetriken(lm, spiegeln = true) {
  if (!Array.isArray(lm) || lm.length < 21) return null;
  const pt = (i) => ({
    x: spiegeln ? 1 - lm[i].x : lm[i].x,
    y: lm[i].y,
    z: lm[i].z || 0,
  });
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  const wrist = pt(0);
  const thumbTip = pt(4);
  const indexMcp = pt(5);
  const indexPip = pt(6);
  const indexTip = pt(8);
  const middleMcp = pt(9);
  const middlePip = pt(10);
  const middleTip = pt(12);
  const ringMcp = pt(13);
  const ringPip = pt(14);
  const ringTip = pt(16);
  const pinkyMcp = pt(17);
  const pinkyPip = pt(18);
  const pinkyTip = pt(20);

  const palmSpan = Math.max(0.035, dist(wrist, middleMcp));

  const palmCenter = {
    x: (wrist.x + indexMcp.x + middleMcp.x + ringMcp.x + pinkyMcp.x) / 5,
    y: (wrist.y + indexMcp.y + middleMcp.y + ringMcp.y + pinkyMcp.y) / 5,
  };
  const pinchMid = {
    x: (thumbTip.x + indexTip.x) * 0.5,
    y: (thumbTip.y + indexTip.y) * 0.5,
  };
  // 50 % Pinch-Mitte + 50 % Handflaeche: stabiler gegen Finger-Beugung beim Klicken
  const pointer = {
    x: pinchMid.x * 0.5 + palmCenter.x * 0.5,
    y: pinchMid.y * 0.5 + palmCenter.y * 0.5,
  };

  // Pinch: 0 = komplett zusammen, 1 = weit offen
  const pinchRaw = dist(thumbTip, indexTip) / palmSpan;
  const pinch = clamp(pinchRaw / 1.15, 0, 1);

  const gestreckt = (tip, pip, mcp) => {
    const dTip = dist(tip, wrist);
    const dPip = dist(pip, wrist);
    const dMcp = dist(mcp, wrist);
    return dTip > dPip * 1.08 && dTip > dMcp * 1.25;
  };
  const thumbOut = dist(thumbTip, pinkyMcp) > palmSpan * 0.95;
  const indexExt = gestreckt(indexTip, indexPip, indexMcp);
  const middleExt = gestreckt(middleTip, middlePip, middleMcp);
  const ringExt = gestreckt(ringTip, ringPip, ringMcp);
  const pinkyExt = gestreckt(pinkyTip, pinkyPip, pinkyMcp);

  const fingers =
    (thumbOut ? 1 : 0) +
    (indexExt ? 1 : 0) +
    (middleExt ? 1 : 0) +
    (ringExt ? 1 : 0) +
    (pinkyExt ? 1 : 0);

  const avgTip =
    (dist(thumbTip, wrist) +
      dist(indexTip, wrist) +
      dist(middleTip, wrist) +
      dist(ringTip, wrist) +
      dist(pinkyTip, wrist)) /
    5;
  const spread = clamp((avgTip / palmSpan - 0.8) / 1.2, 0, 1.5);

  // // ein Pinch mit eingerollten Fingern hat keinen „gestreckten" Zeigefinger und galt deshalb als Faust; der Griff riss ab.
  // Zur Faust gehoert, dass die Zeigefingerspitze in der Handflaeche liegt (naeher am Handgelenk als 0.8 × Grundgelenk).
  // Beim Pinch steht sie weit davor (im Bild 1.38).
  const indexInPalm = dist(indexTip, wrist) < dist(indexMcp, wrist) * 0.8;
  const isFist = !indexExt && !middleExt && !ringExt && !pinkyExt && spread < 0.42 && indexInPalm;

  const isPeace =
    indexExt &&
    middleExt &&
    !ringExt &&
    !pinkyExt &&
    pinch > 0.42 &&
    dist(indexTip, middleTip) > palmSpan * 0.22;

  const isOpen = indexExt && middleExt && ringExt && pinkyExt && pinch > 0.55;

  let pose = "neutral";
  if (isFist) pose = "fist";
  else if (pinch < 0.36) pose = "pinch";
  else if (isPeace) pose = "peace";
  else if (isOpen) pose = "open";
  else if (indexExt && !middleExt && !ringExt && !pinkyExt) pose = "point";

  return {
    pointer,
    palmCenter,
    pinchMid,
    palmSpan,
    pinch,
    spread,
    fingers,
    isFist,
    isPeace,
    isOpen,
    pose,
  };
}

/**
 * 5-Finger-Offen-Halte-Automatik (fuer den Stark 3D Radial-Kompass):
 * Erkennt eine bewusst ausgestreckte, ruhig gehaltene 5-Finger-Hand auf freier Buehne
 * ohne Fehltrigger beim normalen Zeigen, Wischen oder nach einem Pinch/Drag.
 *   · 0..graceMs: still (kein Flackern beim kurzen Verweilen)
 *   · graceMs..(graceMs+chargeMs): progress 0..1 fuer den Lade-Ring am Retikel
 *   · >= graceMs+chargeMs: triggered = true + automatischer Cooldown
 *   · Bewegung > maxDriftPx: Anker wandert mit & Timer startet sauber neu
 *   · Kurzer 1-Frame-Daumen-Aussetzer (softEligible <= jitterMs): bricht laufendes Laden nicht ab
 */
export class OpenPalmHold {
  constructor({
    graceMs = 180,
    chargeMs = 420,
    maxDriftPx = 30,
    cooldownMs = 1500,
    jitterMs = 110,
  } = {}) {
    this.graceMs = graceMs;
    this.chargeMs = chargeMs;
    this.maxDriftPx = maxDriftPx;
    this.cooldownMs = cooldownMs;
    this.jitterMs = jitterMs;
    this._anchor = null;
    this._startedAt = 0;
    this._softDropAt = 0;
    this._cooldownUntil = 0;
  }

  reset() {
    this._anchor = null;
    this._startedAt = 0;
    this._softDropAt = 0;
  }

  cooldown(now, ms = this.cooldownMs) {
    this.reset();
    if (Number.isFinite(now)) {
      this._cooldownUntil = Math.max(this._cooldownUntil, now + ms);
    }
  }

  get active() {
    return this._startedAt > 0 && this._anchor !== null;
  }

  update({ eligible, softEligible = false, x, y, now }) {
    if (!Number.isFinite(now)) return { progress: 0, triggered: false, active: false };
    if (now < this._cooldownUntil) {
      this.reset();
      return { progress: 0, triggered: false, active: false };
    }
    if (!eligible) {
      // Toleriert kurzen Webcam-Winkel-Aussetzer (z. B. Daumen 1-2 Frames verdeckt) waehrend aktivem Halt
      if (softEligible && this._startedAt > 0 && this._anchor) {
        if (!this._softDropAt) this._softDropAt = now;
        if (now - this._softDropAt <= this.jitterMs) {
          return this._compute(now);
        }
      }
      this.reset();
      return { progress: 0, triggered: false, active: false };
    }

    this._softDropAt = 0;
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      this.reset();
      return { progress: 0, triggered: false, active: false };
    }

    if (!this._anchor || !this._startedAt) {
      this._anchor = { x, y };
      this._startedAt = now;
      return { progress: 0, triggered: false, active: true };
    }

    if (Math.hypot(x - this._anchor.x, y - this._anchor.y) > this.maxDriftPx) {
      this._anchor = { x, y };
      this._startedAt = now;
      return { progress: 0, triggered: false, active: true };
    }

    return this._compute(now);
  }

  _compute(now) {
    const elapsed = Math.max(0, now - this._startedAt);
    if (elapsed < this.graceMs) {
      return { progress: 0, triggered: false, active: true };
    }
    const charge = elapsed - this.graceMs;
    if (charge >= this.chargeMs) {
      this.cooldown(now, this.cooldownMs);
      return { progress: 1, triggered: true, active: false };
    }
    return {
      progress: clamp(charge / Math.max(1, this.chargeMs), 0, 1),
      triggered: false,
      active: true,
    };
  }
}

/**
 * Raumgesten-Schliess-Erkenner fuer offene Fenster (reine Mathematik, 0 DOM):
 *   1. Hand nach hinten ziehen ("pullback"): offene Hand von der Kamera wegziehen -> palmSpan schrumpft >= 35 % in 90..440 ms
 *      (mit Schutz gegen Hand-Senken in den Schoss, seitliches Wischen & 1-Frame-Aussetzer).
 *   2. Offene Hand nach oben wegwerfen ("toss-up"): schneller Aufwaertsschwung >= 18 % Hoehe in <= 360 ms.
 *   3. Zwei-Hand-Zuklappen ("collapse"): beide Haende im Pinch von >= 24 % Spannweite auf <= 10.5 % zusammenfuehren.
 */
export class SpatialDismissTracker {
  constructor({
    pullbackWindowMs = 520,
    pullbackMinMs = 85,
    pullbackMinPeak = 0.062,
    pullbackRatio = 0.72,
    pullbackMaxDropY = 0.16,
    pullbackMaxDriftX = 0.16,
    tossWindowMs = 380,
    tossMinDy = 0.155,
    tossRatio = 1.70,
    tossMinSpeed = 0.50,
    collapseWindowMs = 680,
    collapseMinPeak = 0.22,
    collapseMaxEnd = 0.115,
    collapseRatio = 0.48,
    cooldownMs = 950,
  } = {}) {
    this.pullbackWindowMs = pullbackWindowMs;
    this.pullbackMinMs = pullbackMinMs;
    this.pullbackMinPeak = pullbackMinPeak;
    this.pullbackRatio = pullbackRatio;
    this.pullbackMaxDropY = pullbackMaxDropY;
    this.pullbackMaxDriftX = pullbackMaxDriftX;
    this.tossWindowMs = tossWindowMs;
    this.tossMinDy = tossMinDy;
    this.tossRatio = tossRatio;
    this.tossMinSpeed = tossMinSpeed;
    this.collapseWindowMs = collapseWindowMs;
    this.collapseMinPeak = collapseMinPeak;
    this.collapseMaxEnd = collapseMaxEnd;
    this.collapseRatio = collapseRatio;
    this.cooldownMs = cooldownMs;

    this._hist = [];
    this._twoHandHist = [];
    this._nonOpenSince = 0;
    this._cooldownUntil = 0;
    this._suppressUntil = 0;
  }

  reset() {
    this._hist = [];
    this._twoHandHist = [];
    this._nonOpenSince = 0;
  }

  suppress(now, ms = 600) {
    this.reset();
    if (Number.isFinite(now)) {
      this._suppressUntil = Math.max(this._suppressUntil, now + ms);
    }
  }

  update({
    active = true,
    x,
    y,
    vw = 1440,
    vh = 900,
    palm = null,
    fingers = null,
    pinch = 1,
    pose = "open",
    p2 = null,
    pinch2 = false,
    isDragging = false,
    now,
  } = {}) {
    if (!Number.isFinite(now)) return null;
    if (!active) {
      this.reset();
      return null;
    }
    if (isDragging) {
      this.suppress(now, 520);
      return null;
    }
    if (now < this._cooldownUntil || now < this._suppressUntil) {
      return null;
    }

    const w = Math.max(1, Number(vw) || 1440);
    const h = Math.max(1, Number(vh) || 900);
    const nx = Number.isFinite(x) ? x / w : 0.5;
    const ny = Number.isFinite(y) ? y / h : 0.5;

    // 1. Zwei-Hand-Zuklappen ("collapse"): beide Haende im Pinch schnell zusammenfuehren
    if (p2 && Number.isFinite(p2.x) && Number.isFinite(p2.y) && pinch < 0.44 && pinch2) {
      this._hist = [];
      const span = Math.hypot(p2.x - x, p2.y - y) / w;
      this._twoHandHist.push({ span, t: now });
      while (this._twoHandHist.length && now - this._twoHandHist[0].t > this.collapseWindowMs) {
        this._twoHandHist.shift();
      }
      if (this._twoHandHist.length >= 3) {
        let peakSpan = 0;
        for (const s of this._twoHandHist) {
          if (s.span > peakSpan) peakSpan = s.span;
        }
        if (
          peakSpan >= this.collapseMinPeak &&
          span <= this.collapseMaxEnd &&
          span <= peakSpan * this.collapseRatio
        ) {
          this.reset();
          this._cooldownUntil = now + Math.max(this.cooldownMs, 1100);
          return { gesture: "collapse", badge: "»« ZUGEKLAPPT" };
        }
      }
      return null;
    } else {
      this._twoHandHist = [];
    }

    // 2. Ein-Hand-Gesten (entspannte offene/flache Hand — kein Pinch, keine Faust, keine Gorilla-Spreizung noetig)
    const openEnough =
      !p2 &&
      pose !== "fist" &&
      pinch > 0.42 &&
      (fingers == null ? true : Number(fingers) >= 3);

    if (!openEnough) {
      if (!this._nonOpenSince) this._nonOpenSince = now;
      if (now - this._nonOpenSince > 95) {
        this._hist = [];
      }
      return null;
    }
    this._nonOpenSince = 0;

    const validPalm = Number.isFinite(Number(palm)) && Number(palm) > 0 ? Number(palm) : null;
    this._hist.push({ nx, ny, palm: validPalm, t: now });
    while (this._hist.length && now - this._hist[0].t > Math.max(this.pullbackWindowMs, this.tossWindowMs) + 40) {
      this._hist.shift();
    }

    // 2a. Hand nach hinten ziehen ("pullback"): offene Hand zuegig von der Kamera wegziehen
    if (validPalm !== null && this._hist.length >= 4) {
      let peak = null;
      for (const s of this._hist) {
        const age = now - s.t;
        if (s.palm !== null && age >= this.pullbackMinMs && age <= this.pullbackWindowMs) {
          if (!peak || s.palm > peak.palm) peak = s;
        }
      }
      if (
        peak &&
        peak.palm >= this.pullbackMinPeak &&
        validPalm <= peak.palm * this.pullbackRatio &&
        ny - peak.ny < this.pullbackMaxDropY &&
        Math.abs(nx - peak.nx) < this.pullbackMaxDriftX
      ) {
        const prev = this._hist[this._hist.length - 2];
        const confirmed = !prev || prev.palm === null || prev.palm <= peak.palm * 0.80;
        if (confirmed) {
          this.reset();
          this._cooldownUntil = now + this.cooldownMs;
          return { gesture: "pullback", badge: "✕ WEGGEZOGEN" };
        }
      }
    }

    // 2b. Offene Hand nach oben wegwerfen ("toss-up")
    const tossSamples = this._hist.filter((s) => now - s.t <= this.tossWindowMs);
    if (tossSamples.length >= 4) {
      const first = tossSamples[0];
      const dt = (now - first.t) / 1000;
      const dx = nx - first.nx;
      const dy = ny - first.ny;
      if (
        dt >= 0.05 &&
        dy <= -this.tossMinDy &&
        Math.abs(dy) > Math.abs(dx) * this.tossRatio &&
        Math.abs(dy) / dt >= this.tossMinSpeed
      ) {
        this.reset();
        this._cooldownUntil = now + this.cooldownMs;
        return { gesture: "toss-up", badge: "↑ WEGGEWORFEN" };
      }
    }

    return null;
  }
}
