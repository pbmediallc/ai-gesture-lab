// AI GESTURE LAB · src/studio/marvelFx.js — Marvel-Film-Masken (Iron Man MK85 & Dr. Doom),
// Reel-3 Heat-Frame / Live-Portal-Shader (8 Looks), Palm-Repulsor, Eldritch/Doom-Mandalas,
// Zwei-Hand-Blitzbogen, Innenhelm-HUD & Web-Audio-Foley fuer G.R.A.S.P. Spatial Studio 2.0.

// Bilder liegen in assets/ neben index.html; der Pfad haengt an dieser Datei, nicht an der Seite.
const asset = (name) => new URL(`../../assets/${name}`, import.meta.url).href;

export const MASK_MODES = Object.freeze([
  { id: "ironman", label: "IRON MAN", sub: "MARK 85 ORIGINAL" },
  { id: "doom", label: "DR. DOOM", sub: "LATVERIA STEEL" },
  { id: "ironman-hud", label: "IRON MAN + HUD", sub: "MK85 · J.A.R.V.I.S." },
  { id: "doom-hud", label: "DOOM + RUNEN", sub: "ARCANUM HUD" },
  { id: "off", label: "OHNE MASKE", sub: "NUR HAND-FX" },
]);

export const MASK_ZONES = Object.freeze([
  { id: "portal", label: "NUR AUSSCHNITT", sub: "NUR IM HAND-FENSTER" },
  { id: "full", label: "VOLLGESICHT", sub: "IMMER AUF DEM KOPF" },
  { id: "split", label: "CYBORG-SCAN", sub: "HALB ECHT · HALB HELM" },
]);

export const PORTAL_SHADERS = Object.freeze([
  { id: "marvel", label: "MARVEL PORTAL", hint: "IRON MAN / DOOM IM AUSSCHNITT" },
  { id: "theme", label: "THERMAL · THEME", hint: "CYAN / GOLD" },
  { id: "mera", label: "EIS-CYAN", hint: "STARK REAKTOR-EISBLAU" },
  { id: "amber", label: "FLÜSSIG-GOLD", hint: "FLÜSSIG-GOLD & OBSIDIAN" },
  { id: "xray", label: "STARK RÖNTGEN", hint: "MONOCHROM TITAN-SCAN" },
  { id: "blueprint", label: "HOLO-KANTEN", hint: "CAD-VEKTOR IM THEME-TON" },
  { id: "doom", label: "DOOM SMARAGD", hint: "LATVERIA-METALLGRÜN" },
  { id: "camera", label: "OPTIK-LUPE", hint: "1,45× PRÄZISIONS-ZOOM" },
]);

export const POWER_MODES = Object.freeze([
  { id: "all", label: "ALLE GIMMICKS", hint: "PORTAL + REPULSOR + BLITZ + MANDALA" },
  { id: "portal", label: "NUR PORTAL", hint: "2-HAND-AUSSCHNITT + MASKE" },
  { id: "boxes", label: "PINCH BOXEN", hint: "VERKNÜPFTE PORTAL-KÄSTEN" },
  { id: "repulsor", label: "REPULSOR", hint: "IRON MAN HANDFLÄCHEN-STRAHL" },
  { id: "mandala", label: "MANDALA", hint: "DR. STRANGE / DOOM SCHILD" },
  { id: "lightning", label: "ARKAN-BLITZ", hint: "STROMBOGEN ZWISCHEN FINGERN" },
]);

// Exakte pixel-vermessene Anker-Kalibrierung der Live-Action Film-Masken (Endgame MK85 & Avengers: Doomsday)
export const MASK_SPECS = {
  ironman: {
    src: asset("ironman-mask.png"),
    eyeYRatio: 0.515,
    eyeSpanRatio: 0.492,
    widthScale: 1.32,
    offsetY: 0.0,
    eyeColor: "165, 244, 255",
    accentRgb: "87, 240, 255",
    glowRgb: "255, 196, 86",
  },
  doom: {
    src: asset("doom-mask.png"),
    eyeYRatio: 0.370,
    eyeSpanRatio: 0.496,
    widthScale: 1.24,
    offsetY: 0.0,
    eyeColor: "64, 232, 136",
    accentRgb: "48, 224, 128",
    glowRgb: "120, 255, 168",
  },
};

// Die Welt im Hand-Fenster (Reel-Vorlage: im Fenster steht Doom selbst, nicht nur eine Maske).
// Doom: ein Standbild (assets/doom.jpg), unbearbeitet.
// Iron Man: das Live-Bild als Hologramm im Theme-Ton.
// fokus = Mitte der Maske im Bild (Anteile). Diese Stelle liegt auf deinem Gesicht.
export const WELT_SPECS = {
  doom: {
    film: asset("doom.jpg"),
    fokus: { x: 0.489, y: 0.346 },
    // Hoehe der Maske im Bild (Stirn bis Kinn, Anteil der Bildhoehe) und wie gross sie auf dem eigenen Gesicht sitzt
    // (1 = genau Stirn bis Kinn). Unter 1, weil Kapuze, Schultern und Ruestung der Figur viel breiter sind als ein Mensch:
    // mit 1 wirkt sie im Verhaeltnis zum eigenen Koerper zu gross.
    maskeHoehe: 0.227,
    // Kopf der Figur (Maske samt Kapuze) als Ellipse im Bild, in Anteilen.
    kopf: { x: 0.497, y: 0.262, rx: 0.128, ry: 0.235 },
    kopfMass: 0.74,
    // Wie weit die Maske unter der Gesichtsmitte sitzt (in Gesichtshoehen). Die Figur traegt den Kopf tief zwischen den
    // Schultern; damit ihre Schultern auf den eigenen liegen, rutscht sie ein Stueck nach unten.
    versatzY: 0.3,
  },
};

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

// ── 100 % Cyan-& Gold-abgestimmte Farbtabellen (KEIN billiges Regenbogen-/Neon-RGB!) ──
const SHADER_LUTS = {
  // Cyan-Ice-Reactor Thermal: Tief-Obsidian -> Nachtblau -> Stark-Cyan -> Eis-Weiss
  mera: buildLut([
    [0.0, 3, 9, 18],
    [0.28, 10, 38, 72],
    [0.58, 28, 146, 206],
    [0.82, 87, 232, 255],
    [1.0, 236, 252, 255],
  ]),
  // Gold-Molten-Gold Thermal: Tief-Obsidian -> Rauch-Bronze -> Glut-Amber -> Champagner-Weiss
  amber: buildLut([
    [0.0, 10, 6, 3],
    [0.28, 62, 31, 8],
    [0.58, 186, 104, 18],
    [0.82, 255, 186, 58],
    [1.0, 255, 246, 222],
  ]),
  // Monochromes Kino-Titan-Roentgen (Cyan-Kuehl / Gold-Warm ueber Theme-Varianten)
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
  // Latveria-Smaragd Metall-Thermal (edel, dunkel, ohne Neon-Magenta)
  doom: buildLut([
    [0.0, 3, 11, 7],
    [0.34, 11, 52, 30],
    [0.68, 36, 178, 104],
    [0.88, 104, 238, 162],
    [1.0, 222, 255, 236],
  ]),
};

/** Leichte Web-Audio-Foley-Synthese (Helm-Klacken, Repulsor-Laden, Plasma-Knacken) */
export class GraspSfx {
  constructor() {
    this._ctx = null;
    this.enabled = true;
    this._lastRepulsorAt = 0;
  }

  _ensure() {
    if (!this.enabled || typeof window === "undefined") return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!this._ctx) this._ctx = new AC();
    if (this._ctx.state === "suspended") this._ctx.resume().catch(() => {});
    return this._ctx;
  }

  playVisorSlam(closing = true) {
    const ctx = this._ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Metallisches Servo-Surren + mechanischer Einrast-Klack
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(closing ? 520 : 190, now);
    osc.frequency.exponentialRampToValueAtTime(closing ? 110 : 620, now + 0.19);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.085, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.setValueAtTime(closing ? 950 : 1200, now);
    osc.connect(f); f.connect(g); g.connect(ctx.destination);
    osc.start(now); osc.stop(now + 0.25);

    // Einrast-Schlag
    const hit = ctx.createOscillator();
    const hg = ctx.createGain();
    hit.type = "triangle";
    hit.frequency.setValueAtTime(closing ? 165 : 240, now + 0.16);
    hit.frequency.exponentialRampToValueAtTime(48, now + 0.28);
    hg.gain.setValueAtTime(0.0001, now + 0.15);
    hg.gain.linearRampToValueAtTime(0.14, now + 0.165);
    hg.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
    hit.connect(hg); hg.connect(ctx.destination);
    hit.start(now + 0.15); hit.stop(now + 0.31);
  }

  playRepulsorBlast() {
    const ctx = this._ensure();
    if (!ctx) return;
    const nowMs = performance.now();
    if (nowMs - this._lastRepulsorAt < 450) return;
    this._lastRepulsorAt = nowMs;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(1680, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.34);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
    osc.connect(g); g.connect(ctx.destination);
    osc.start(now); osc.stop(now + 0.37);
  }
}

export class GraspMarvelFx {
  constructor() {
    this._images = {};
    this._shaderCv = null;
    this._shaderCtx = null;
    this._maskCv = null;
    this._maskCtx = null;
    this._sparks = [];
    this.sfx = new GraspSfx();
  }

  /** Alle Siegel wieder schlafen legen (RESET im Studio). */
  siegelRuhe() {
    this._spuren = [];
    this._siegel = [];
  }

  preload() {
    if (typeof Image === "undefined") return;
    for (const key of Object.keys(MASK_SPECS)) {
      if (this._images[key]) continue;
      const img = new Image();
      img.decoding = "async";
      img.src = MASK_SPECS[key].src;
      this._images[key] = img;
    }
    for (const key of Object.keys(WELT_SPECS)) {
      for (const teil of ["film"]) {
        const id = `${key}-${teil}`;
        if (this._images[id] || !WELT_SPECS[key][teil]) continue;
        const img = new Image();
        img.decoding = "async";
        img.src = WELT_SPECS[key][teil];
        this._images[id] = img;
      }
    }
  }

  _getWeltBild(id) {
    this.preload();
    const img = this._images[id];
    return img && img.complete && img.naturalWidth > 32 ? img : null;
  }

  /**
   * Die Iron-Man-Welt im Hand-Fenster (laeuft INNERHALB des Fenster-Clips):
   * Live-Bild als Hologramm im Theme-Ton (Cyan / Gold) + Waben-Raster.
   * Doom hat eine eigene Szene aus dem Originalbild: _drawDoomFilm.
   */
  _drawPortalWelt(ctx, b, video, w, h, baseId, facePose, now, opts = {}) {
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
   * Doom im Hand-Fenster: das Originalbild aus dem Film fuellt das Fenster (wie das Video in der Reel-Vorlage).
   * Die Figur steht auf dem eigenen Koerper (Maske auf dem Gesicht); zieht man das Fenster auf, kommen Kapuze, Scheiben, Kette,
   * Brustpanzer und Schulterplatten dazu. Lebendig wird es durch die Kopfbewegung, langsames Atmen, Lichtbahnen und Glut.
   */
  _drawDoomFilm(ctx, b, facePose, now) {
    const film = this._getWeltBild("doom-film");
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
      const fok = WELT_SPECS.doom.fokus;
      const iw = film.naturalWidth, ih = film.naturalHeight;
      const atem = 1 + 0.012 * Math.sin(now * 0.0007);
      // Wo steht die Figur? Mit erkanntem Gesicht steht sie GENAU auf dir: ihre Maske liegt auf deinem Gesicht, gleich gross,
      // also liegen Schultern und Brust auf deinen Schultern und deiner Brust. Das Fenster zeigt nur den Ausschnitt,
      // den du aufziehst. Ist das Gesicht kurz verdeckt (Haende davor), bleibt die Figur stehen, wo sie zuletzt stand.
      // Die Figur hat EINE Groesse und EINEN Platz, egal wohin das Fenster gezogen wird. Hat die Kamera das Gesicht einmal
      // gesehen, bleibt sie dort stehen, auch wenn die Haende es verdecken. Zieht man das Fenster nach unten, kommt die Ruestung.
      let ziel;
      const verankert = !!facePose || !!this._filmPos?.anker;
      if (facePose) {
        const mass = this.figurMass ?? WELT_SPECS.doom.kopfMass;
        const versatz = this.figurVersatz ?? WELT_SPECS.doom.versatzY;
        ziel = { x: facePose.cx, y: facePose.cy + facePose.faceH * versatz, s: (facePose.faceH * mass) / (ih * WELT_SPECS.doom.maskeHoehe), r: clamp(facePose.roll, -0.3, 0.3) * 0.6, gier: clamp(facePose.yaw || 0, -1, 1), nick: clamp(facePose.pitch || 0, -1, 1) };
      } else if (verankert) {
        ziel = { ...this._filmPos };
      } else {
        // Noch nie ein Gesicht gesehen: die Maske sitzt im oberen Teil des Fensters, das Bild fuellt es
        ziel = { x: fx, y: b.minY + b.h * 0.4, s: Math.max((b.w * 1.16) / iw, (b.h * 1.3) / ih), r: 0, gier: 0, nick: 0 };
      }
      if (this._filmPos == null || !!this._filmPos.anker !== verankert) this._filmPos = { ...ziel };
      const pos = this._filmPos;
      // Lage: kleines Zittern der Gesichtserkennung bewegt die Figur nicht, echte Bewegung zieht sie ruhig nach
      const weg = Math.hypot(ziel.x - pos.x, ziel.y - pos.y);
      const zug = weg < 6 ? 0.04 : weg < 30 ? 0.15 : 0.3;
      pos.x += (ziel.x - pos.x) * zug;
      pos.y += (ziel.y - pos.y) * zug;
      // Die Groesse folgt nur echten Aenderungen (naeher an die Kamera, weiter weg), nicht dem Zittern der Erkennung
      if (Math.abs(ziel.s / pos.s - 1) > 0.08) pos.s += (ziel.s - pos.s) * 0.08;
      pos.r += (ziel.r - pos.r) * 0.14;
      pos.gier = (pos.gier || 0) + ((ziel.gier || 0) - (pos.gier || 0)) * 0.14;
      pos.nick = (pos.nick || 0) + ((ziel.nick || 0) - (pos.nick || 0)) * 0.14;
      pos.anker = verankert;
      const scale = pos.s * atem;
      const dw = iw * scale, dh = ih * scale;
      const x0 = -dw * fok.x, y0 = -dh * fok.y;
      ctx.save();
      ctx.translate(pos.x, pos.y);
      // Der Koerper bleibt aufrecht stehen. Nur der Kopf folgt der eigenen Kopfbewegung (siehe unten).
      // Reicht das Fenster ueber das Bild hinaus, laeuft dessen Rand weiter (Nebel links, rechts, oben; unten ins Dunkel).
      // Das Bild selbst wird nie groesser gezogen.
      const E = 4000;
      ctx.drawImage(film, 0, 0, iw, 2, x0 - E, y0 - E, dw + 2 * E, E + 1);
      ctx.drawImage(film, 0, ih - 2, iw, 2, x0 - E, y0 + dh - 1, dw + 2 * E, E);
      ctx.drawImage(film, 0, 0, 2, ih, x0 - E, y0, E + 1, dh);
      ctx.drawImage(film, iw - 2, 0, 2, ih, x0 + dw - 1, y0, E, dh);
      ctx.drawImage(film, x0, y0, dw, dh);
      const dunkel = ctx.createLinearGradient(0, y0 + dh * 0.9, 0, y0 + dh + dh * 0.18);
      dunkel.addColorStop(0, "rgba(2, 8, 5, 0)");
      dunkel.addColorStop(1, "rgba(2, 8, 5, 0.94)");
      ctx.fillStyle = dunkel;
      ctx.fillRect(x0 - E, y0 + dh * 0.9, dw + 2 * E, E);
      // Der Kopf (Maske und Kapuze) als eigene Lage: er neigt sich um den Hals, wandert beim Drehen zur Seite und wird dabei
      // schmaler, und nickt mit. So dreht sich der Kopf und nicht die ganze Figur.
      const K = this._doomKopf(film);
      if (K) {
        const hx = (K.kx - iw * fok.x) * scale, hy = (K.ky - ih * fok.y) * scale;
        const prx = K.rx * scale, pry = K.ry * scale;
        // Der Kopf ist eine Spur groesser als im Bild und bewegt sich nur so weit, dass er den Kopf darunter verdeckt.
        // Kein Ersatz-Hintergrund: steht der Kopf gerade, ist das Bild unveraendert.
        ctx.translate(hx, hy + pry * 0.78);
        ctx.rotate(pos.r);
        ctx.translate(pos.gier * prx * 0.13, pos.nick * pry * 0.04 - pry * 0.78);
        ctx.scale(1.05 * (1 - Math.abs(pos.gier) * 0.07), 1.05);
        ctx.drawImage(K.kopf, -prx, -pry, prx * 2, pry * 2);
      }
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

  /** Kopf-Lage der Figur: Maske und Kapuze mit weichem Rand aus dem Bild geschnitten. */
  _doomKopf(film) {
    if (this._kopfLage) return this._kopfLage;
    if (typeof document === "undefined") return null;
    const iw = film.naturalWidth, ih = film.naturalHeight;
    const S = WELT_SPECS.doom;
    const rx = iw * S.kopf.rx, ry = ih * S.kopf.ry, kx = iw * S.kopf.x, ky = ih * S.kopf.y;
    const weich = (quelleX, quelleY, innen) => {
      const cv = document.createElement("canvas");
      cv.width = Math.round(rx * 2);
      cv.height = Math.round(ry * 2);
      const c = cv.getContext("2d");
      {
        c.drawImage(film, quelleX - rx, quelleY - ry, rx * 2, ry * 2, 0, 0, cv.width, cv.height);
      }
      c.globalCompositeOperation = "destination-in";
      c.translate(cv.width / 2, cv.height / 2);
      c.scale(1, ry / rx);
      const g = c.createRadialGradient(0, 0, rx * innen, 0, 0, rx);
      g.addColorStop(0, "rgba(0,0,0,1)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = g;
      c.fillRect(-rx, -rx, rx * 2, rx * 2);
      return cv;
    };
    this._kopfLage = { kopf: weich(kx, ky, 0.9), rx, ry, kx, ky };
    return this._kopfLage;
  }

  _getMaskImage(baseId) {
    this.preload();
    const img = this._images[baseId];
    return img && img.complete && img.naturalWidth > 32 ? img : null;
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

  _ensureMaskCanvas(w, h) {
    if (typeof document === "undefined") return null;
    const tw = Math.max(64, Math.min(720, Math.round(w)));
    const th = Math.max(64, Math.min(720, Math.round(h)));
    if (!this._maskCv) {
      this._maskCv = document.createElement("canvas");
      this._maskCv.width = tw;
      this._maskCv.height = th;
      this._maskCtx = this._maskCv.getContext("2d");
    } else if (this._maskCv.width !== tw || this._maskCv.height !== th) {
      this._maskCv.width = tw;
      this._maskCv.height = th;
    }
    return this._maskCtx;
  }

  /**
   * Der Rahmen zwischen beiden Haenden: ein gerades Rechteck, das die vier Fingerspitzen (Daumen und Zeigefinger jeder
   * Hand) umschliesst. Haende auseinander = breiter, hoeher oder tiefer greifen = hoeher. Nichts wird gedreht.
   * Beim Ueberkreuzen der Haende klappt nichts um.
   */
  computeHandPortalQuad(hands, w, h, coverRect = null) {
    if (!Array.isArray(hands) || hands.length < 2) return null;
    const hA = hands[0], hB = hands[1];
    if (!hA || !hB || hA.length < 21 || hB.length < 21) return null;

    const dx = coverRect ? coverRect.dx : 0;
    const dy = coverRect ? coverRect.dy : 0;
    const dw = coverRect ? coverRect.dw : w;
    const dh = coverRect ? coverRect.dh : h;
    const toPt = (lm) => ({ x: dx + (1 - lm.x) * dw, y: dy + lm.y * dh });

    const seiten = [hA, hB].map((hand) => [toPt(hand[8]), toPt(hand[4])]);
    const mitte = (s) => ({ x: (s[0].x + s[1].x) * 0.5, y: (s[0].y + s[1].y) * 0.5 });
    const mA = mitte(seiten[0]), mB = mitte(seiten[1]);
    const span = Math.hypot(mB.x - mA.x, mB.y - mA.y);
    if (span < 34) return null;
    // Liegen Daumen und Zeigefinger einer Hand fast aufeinander (Pinch), bleibt dort ein feiner Schlitz quer zur
    // Verbindung der Haende stehen. Daraus waechst das Fenster, sobald die Finger auseinandergehen.
    const nx = -(mB.y - mA.y) / span, ny = (mB.x - mA.x) / span;
    for (let i = 0; i < 2; i++) {
      const [p, q] = seiten[i];
      if (Math.hypot(q.x - p.x, q.y - p.y) < 20) {
        const m = mitte(seiten[i]);
        seiten[i] = [{ x: m.x - nx * 12, y: m.y - ny * 12 }, { x: m.x + nx * 12, y: m.y + ny * 12 }];
      }
    }
    const roh = [...seiten[0], ...seiten[1]];
    const cx = (roh[0].x + roh[1].x + roh[2].x + roh[3].x) * 0.25;
    const cy = (roh[0].y + roh[1].y + roh[2].y + roh[3].y) * 0.25;
    // Immer ein gerades Rechteck: es umschliesst die vier Fingerspitzen. Haende auseinander = breiter, hoeher oder tiefer
    // greifen = hoeher. Die Form kann nicht zum Dreieck oder Trapez zusammenfallen, egal was einzelne Finger tun.
    let minX0 = Infinity, maxX0 = -Infinity, minY0 = Infinity, maxY0 = -Infinity;
    for (const q of roh) { if (q.x < minX0) minX0 = q.x; if (q.x > maxX0) maxX0 = q.x; if (q.y < minY0) minY0 = q.y; if (q.y > maxY0) maxY0 = q.y; }
    if (maxY0 - minY0 < 40) { const m = (minY0 + maxY0) / 2; minY0 = m - 20; maxY0 = m + 20; }
    if (maxX0 - minX0 < 40) { const m = (minX0 + maxX0) / 2; minX0 = m - 20; maxX0 = m + 20; }
    let pts = [{ x: minX0, y: minY0 }, { x: maxX0, y: minY0 }, { x: maxX0, y: maxY0 }, { x: minX0, y: maxY0 }];
    // Die Ecken folgen den Fingerspitzen weich: das Zittern der Erkennung wackelt nicht mehr am Rahmen, echte Bewegung
    // kommt trotzdem sofort an (grosse Spruenge werden nicht geglaettet).
    const jetzt = typeof performance !== "undefined" ? performance.now() : Date.now();
    const alt = this._rahmenGlatt;
    if (alt && jetzt - (this._rahmenGlattZeit || 0) < 250 && pts.every((p, i) => Math.hypot(p.x - alt[i].x, p.y - alt[i].y) < span * 0.35)) {
      pts = pts.map((p, i) => {
        const d = Math.hypot(p.x - alt[i].x, p.y - alt[i].y);
        const k = d < 3 ? 0.12 : d < 14 ? 0.35 : 0.7; // Zittern stark daempfen, Zug fast direkt
        return { x: alt[i].x + (p.x - alt[i].x) * k, y: alt[i].y + (p.y - alt[i].y) * k };
      });
    }
    this._rahmenGlatt = pts;
    this._rahmenGlattZeit = jetzt;

    const minX = Math.min(...pts.map((p) => p.x)), maxX = Math.max(...pts.map((p) => p.x));
    const minY = Math.min(...pts.map((p) => p.y)), maxY = Math.max(...pts.map((p) => p.y));
    return { pts, bounds: { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY }, cx, cy, span, winkel: Math.atan2(mB.y - mA.y, mB.x - mA.x) };
  }

  /**
   * Rendert die filmgetreue Iron-Man- oder Dr.-Doom-Maske exakt ausgerichtet auf die 3D-Gesichtspose.
   * Kann sowohl fuer Vollgesicht, Cyborg-Split als auch geclippt im Hand-Portal genutzt werden!
   */
  drawMarvelMask(ctx, facePose, maskMode, opts = {}) {
    if (!facePose || !maskMode || maskMode === "off") return false;
    const baseId = maskMode.startsWith("doom") ? "doom" : "ironman";
    const spec = MASK_SPECS[baseId];
    const img = this._getMaskImage(baseId);
    if (!img) return false;

    const visor = clamp(opts.visorProgress ?? 1, 0, 1);
    const powerSurge = clamp(opts.powerSurge ?? 0, 0, 1);
    const now = opts.now ?? performance.now();

    // Exakte Seitenverhaeltnis-Treue (0 Verzerren der Film-Maske!)
    const drawW = facePose.faceW * spec.widthScale;
    const drawH = drawW * (img.naturalHeight / img.naturalWidth);
    const yawCompress = 1 - Math.abs(facePose.yaw) * 0.14;
    const yawShiftX = facePose.yaw * facePose.faceW * 0.1;
    const pitchShiftY = facePose.pitch * facePose.faceH * 0.08;

    ctx.save();
    // Zum Augenzentrum + Kopf-Roll transformieren
    ctx.translate(facePose.eyeMid.x + yawShiftX, facePose.eyeMid.y + pitchShiftY);
    ctx.rotate(facePose.roll);
    ctx.scale(yawCompress, 1);

    const left = -drawW * 0.5;
    const top = -drawH * spec.eyeYRatio + drawH * spec.offsetY;

    // Mechanische Visier-Schliess-Animation (Iron Man Clank-Down / Doom Manifestation)
    if (visor < 0.995) {
      const revealH = drawH * visor;
      ctx.beginPath();
      ctx.rect(left - 24, top - 24, drawW + 48, revealH + 24);
      ctx.clip();
    }

    // 1. Film-Maske (originalgetreues PBR-Prop-PNG) + isolierte 3D-Yaw-Schattierung OHNE Rechteck-Rand!
    ctx.shadowColor = baseId === "doom" ? "rgba(0, 18, 10, 0.85)" : "rgba(0, 0, 0, 0.85)";
    ctx.shadowBlur = 24;
    if (Math.abs(facePose.yaw) > 0.08) {
      const mCtx = this._ensureMaskCanvas(drawW, drawH);
      if (mCtx && this._maskCv) {
        const mw = this._maskCv.width;
        const mh = this._maskCv.height;
        mCtx.clearRect(0, 0, mw, mh);
        mCtx.globalCompositeOperation = "source-over";
        mCtx.drawImage(img, 0, 0, mw, mh);
        mCtx.globalCompositeOperation = "source-atop";
        const g = mCtx.createLinearGradient(0, 0, mw, 0);
        const dark = Math.min(0.42, Math.abs(facePose.yaw) * 0.48);
        if (facePose.yaw > 0) {
          g.addColorStop(0, `rgba(0,0,0,${dark.toFixed(2)})`);
          g.addColorStop(0.55, "rgba(0,0,0,0)");
          g.addColorStop(1, `rgba(255,255,255,${(dark * 0.35).toFixed(2)})`);
        } else {
          g.addColorStop(0, `rgba(255,255,255,${(dark * 0.35).toFixed(2)})`);
          g.addColorStop(0.45, "rgba(0,0,0,0)");
          g.addColorStop(1, `rgba(0,0,0,${dark.toFixed(2)})`);
        }
        mCtx.fillStyle = g;
        mCtx.fillRect(0, 0, mw, mh);
        mCtx.globalCompositeOperation = "source-over";
        ctx.drawImage(this._maskCv, left, top, drawW, drawH);
      } else {
        ctx.drawImage(img, left, top, drawW, drawH);
      }
    } else {
      ctx.drawImage(img, left, top, drawW, drawH);
    }
    ctx.shadowBlur = 0;

    // 3. Lebendige Augen:
    //    - Iron Man (Endgame MK85): scharfe leuchtende Eisweiss-/Cyan-Linsen, die live blinzeln & bei Energie aufleuchten.
    //    - Dr. Doom (Avengers: Doomsday): echte menschliche Augen bleiben durch die offenen Stahl-Augenschlitze 100 % sichtbar!
    //      Nur bei "DOOM + RUNEN" oder Energie-Surge dezentes kaltes Smaragd-Kantenleuchten am Innenrand (kein Comic-Oval!).
    const eyeHalf = drawW * (spec.eyeSpanRatio * 0.5);
    const eyeY = 0;
    const isDoomMask = baseId === "doom";
    const pulse = 0.85 + 0.15 * Math.sin(now * 0.006);

    if (!isDoomMask) {
      const eyeW = drawW * 0.115;
      const eyeH = drawH * 0.021;
      const intensityL = clamp((1 - facePose.blinkL * 0.88) * (0.62 + powerSurge * 0.55) * pulse, 0.06, 1.25);
      const intensityR = clamp((1 - facePose.blinkR * 0.88) * (0.62 + powerSurge * 0.55) * pulse, 0.06, 1.25);

      const drawEndgameLens = (ex, inten, side) => {
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        const bloomR = eyeW * (1.05 + powerSurge * 0.48);
        const grad = ctx.createRadialGradient(ex, eyeY, 1, ex, eyeY, bloomR);
        grad.addColorStop(0, `rgba(255, 255, 255, ${Math.min(0.92, inten * 0.85).toFixed(2)})`);
        grad.addColorStop(0.36, `rgba(${spec.eyeColor}, ${Math.min(0.75, inten * 0.62).toFixed(2)})`);
        grad.addColorStop(1, `rgba(${spec.eyeColor}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(ex, eyeY, eyeW * (0.98 + powerSurge * 0.3), eyeH * (1.35 + powerSurge * 0.55), side * -0.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };
      drawEndgameLens(-eyeHalf, intensityL, -1);
      drawEndgameLens(eyeHalf, intensityR, 1);
    } else if (maskMode === "doom-hud" || powerSurge > 0.55) {
      // Subtiler kalter Latveria-Smaragd-Schimmer nur am inneren Stahl-Rand — die echten Augen bleiben klar sichtbar!
      const rimAlpha = clamp((maskMode === "doom-hud" ? 0.36 : 0.22) * (0.7 + powerSurge * 0.45) * pulse, 0.05, 0.5);
      const slitW = drawW * 0.145;
      const slitH = drawH * 0.052;
      for (const side of [-1, 1]) {
        const ex = side * eyeHalf;
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        ctx.strokeStyle = `rgba(${spec.eyeColor}, ${rimAlpha.toFixed(2)})`;
        ctx.shadowColor = `rgb(${spec.eyeColor})`;
        ctx.shadowBlur = 10;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(ex - slitW, eyeY - slitH * 0.65, slitW * 2, slitH * 1.3, 6);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 4. Dr. Doom Mund-Respirator-Energie beim Sprechen (exakt im horizontalen Stahl-Mundschlitz, kein Gruen auf der Nase!)
    if (baseId === "doom" && facePose.jawOpen > 0.22) {
      const mGlow = clamp((facePose.jawOpen - 0.18) * 0.9, 0, 0.72);
      const my = drawH * 0.36;
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      const mg = ctx.createRadialGradient(0, my, 2, 0, my, drawW * 0.15);
      mg.addColorStop(0, `rgba(${spec.eyeColor}, ${(mGlow * 0.52).toFixed(2)})`);
      mg.addColorStop(1, `rgba(${spec.eyeColor}, 0)`);
      ctx.fillStyle = mg;
      ctx.fillRect(-drawW * 0.16, my - drawH * 0.035, drawW * 0.32, drawH * 0.07);
      ctx.restore();
    }

    // 5. Gluehende Mechanik-Scanlinie waehrend des Visier-Einrastens
    if (visor > 0.02 && visor < 0.99) {
      const seamY = top + drawH * visor;
      ctx.save();
      ctx.strokeStyle = `rgb(${spec.eyeColor})`;
      ctx.shadowColor = `rgb(${spec.eyeColor})`;
      ctx.shadowBlur = 16;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(left, seamY);
      ctx.lineTo(left + drawW, seamY);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
    return true;
  }

  /**
   * Zeichnet den Reel-3 Portal-Ausschnitt (4-Punkt-Quad ODER Rechteck-Box) mit echtem Live-Shader
   * ODER live geclippter Iron-Man- / Dr.-Doom-Maskentransformation IM AUSSCHNITT!
   */
  drawPortalRegion(ctx, shape, video, w, h, opts = {}) {
    const shader = opts.shader || "marvel";
    const maskMode = opts.maskMode || "ironman";
    const facePose = opts.facePose || null;
    const glowEdge = opts.glowEdge !== false;
    const now = opts.now ?? performance.now();
    const rxRgb = opts.rxRgb || "56, 212, 255";
    const hiRgb = opts.hiRgb || "168, 240, 255";

    const isQuad = Array.isArray(shape.pts) && shape.pts.length === 4;
    const b = shape.bounds;
    if (!b || b.w < 12 || b.h < 12) return;

    const buildPath = () => {
      ctx.beginPath();
      if (isQuad) {
        ctx.moveTo(shape.pts[0].x, shape.pts[0].y);
        ctx.lineTo(shape.pts[1].x, shape.pts[1].y);
        ctx.lineTo(shape.pts[2].x, shape.pts[2].y);
        ctx.lineTo(shape.pts[3].x, shape.pts[3].y);
        ctx.closePath();
      } else {
        ctx.roundRect(b.minX, b.minY, b.w, b.h, 12);
      }
    };

    ctx.save();
    buildPath();
    ctx.clip();

    // 1. Inhalt im 4-Punkt-Ausschnitt (strikt per ctx.clip() auf das Hand-Fenster begrenzt!)
    if (shader === "marvel") {
      // Die Welt im Hand-Fenster (Doom: Originalbild aus dem Film, Iron Man: Hologramm im Theme-Ton).
      const mitWelt = maskMode !== "off" && opts.welt !== false;
      const istDoom = maskMode.startsWith("doom");
      if (mitWelt && istDoom) {
        // Doom: das Originalbild aus dem Film fuellt das Fenster. Keine Maske auf dem eigenen Gesicht darueber —
        // die sitzt nur noch in den Zonen VOLLGESICHT / CYBORG-SCAN (Taste F).
        this._drawDoomFilm(ctx, b, facePose, now);
      } else {
        if (mitWelt) this._drawPortalWelt(ctx, b, video, w, h, "ironman", facePose, now, opts);
        if (facePose && maskMode !== "off") {
          this.drawMarvelMask(ctx, facePose, maskMode, {
            visorProgress: opts.visorProgress ?? 1,
            powerSurge: Math.max(0.38, opts.powerSurge ?? 0.45),
            now,
          });
        }
      }
      // Hauchfeine Kino-Scanlines im aktiven Cyan-/ Gold-/ Doom-Ton
      if (glowEdge) {
        const isDoom = maskMode.startsWith("doom");
        ctx.fillStyle = isDoom ? "rgba(64, 232, 136, 0.045)" : `rgba(${rxRgb}, 0.045)`;
        for (let y = Math.floor(b.minY); y < b.maxY; y += 6) {
          ctx.fillRect(b.minX, y, b.w, 1);
        }
      }
    } else if (shader === "camera") {
      // 1,45× optische Zoom-Lupe direkt aus dem gespiegelten Live-Kamerabild (exakt zentriert auf Portal-Mitte!)
      if (video && video.readyState >= 2 && video.videoWidth) {
        ctx.save();
        const cx = b.minX + b.w * 0.5;
        const cy = b.minY + b.h * 0.5;
        ctx.translate(cx, cy);
        ctx.scale(1.45, 1.45);
        ctx.translate(-cx, -cy);
        this._drawCoverVideo(ctx, video, w, h, true);
        ctx.restore();
      }
    } else {
      // Cyan-/ Gold-/ Doom / Röntgen / Holo-Kanten Per-Pixel Optik-Shader (0 RGB-Kitsch!)
      const themeTone = opts.themeTone || "blue"; // "blue" (Cyan-) | "gold" (Gold-) | "green"
      const resolvedLutKey =
        shader === "theme" || shader === "blueprint"
          ? (themeTone === "gold" ? "amber" : themeTone === "green" ? "doom" : "mera")
          : shader === "xray"
            ? (themeTone === "gold" ? "xrayGold" : "xray")
            : SHADER_LUTS[shader]
              ? shader
              : "mera";
      const lut = SHADER_LUTS[resolvedLutKey] || SHADER_LUTS.mera;
      this._drawLutVideo(ctx, video, w, h, lut, shader === "blueprint");

      // Falls Maskenzone = "portal" UND Maske aktiv -> Maske sauber in den Optik-Ausschnitt setzen!
      if (opts.overlayMaskInShader && facePose && maskMode !== "off") {
        this.drawMarvelMask(ctx, facePose, maskMode, {
          visorProgress: opts.visorProgress ?? 1,
          powerSurge: 0.65,
          now,
        });
      }
    }

    ctx.restore();

    // 2. Praeziser Cyan-/ Gold-/ Doom-Portal-Rahmen + Eck-Markierungen
    ctx.save();
    buildPath();
    const edgeRgb =
      shader === "doom" || (shader === "marvel" && maskMode.startsWith("doom"))
        ? "64, 232, 136"
        : shader === "amber"
          ? "255, 186, 58"
          : shader === "mera"
            ? "87, 240, 255"
            : hiRgb;
    if (glowEdge) {
      ctx.lineJoin = "round";
      ctx.shadowColor = `rgb(${edgeRgb})`;
      ctx.shadowBlur = 34;
      ctx.strokeStyle = `rgba(${edgeRgb}, 0.34)`;
      ctx.lineWidth = 11;
      ctx.stroke();
      ctx.shadowBlur = 16;
      ctx.strokeStyle = `rgba(${edgeRgb}, 0.95)`;
      ctx.lineWidth = 3.4;
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "rgba(255,255,255,0.86)";
      ctx.lineWidth = 1.1;
      ctx.stroke();
    } else {
      ctx.strokeStyle = `rgba(${rxRgb}, 0.54)`;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    if (opts.badge) {
      ctx.font = "600 9.5px 'Share Tech Mono', monospace";
      ctx.textAlign = "left";
      ctx.fillStyle = `rgb(${edgeRgb})`;
      ctx.fillText(opts.badge, b.minX + 10, b.minY + 18);
    }
    ctx.restore();
  }

  /** Live-Kamerabild durch eine Farbtabelle (Cyan / Gold / Latveria-Smaragd) auf die ganze Flaeche. */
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

  /**
   * Iron Man Palm Repulsor + Dr. Strange / Dr. Doom Eldritch Mandalas + Zwei-Hand-Blitzbogen!
   */
  drawHandSuperpowers(ctx, hands, metricsList, w, h, opts = {}) {
    if (!Array.isArray(hands) || hands.length === 0) return;
    const powerMode = opts.powerMode || "all";
    const isDoom = (opts.maskMode || "").startsWith("doom");
    const now = opts.now ?? performance.now();

    const mainRgb = isDoom ? "56, 232, 134" : (opts.rxRgb || "87, 240, 255");
    const mandalaRgb = isDoom ? "56, 232, 134" : (opts.themeTone === "gold" ? "255, 196, 86" : (opts.hiRgb || "169, 247, 255"));

    const cover = opts.coverRect || null;
    const dx = cover ? cover.dx : 0;
    const dy = cover ? cover.dy : 0;
    const dw = cover ? cover.dw : w;
    const dh = cover ? cover.dh : h;
    const mapped = hands.map((lm) => lm.map((p) => ({ x: dx + (1 - p.x) * dw, y: dy + p.y * dh, z: p.z || 0 })));

    // 1. Handflaechen-Gimmicks pro Hand (Repulsor / Mandala)
    // Jede Hand hat eine Spur (ueber ihre Lage wiedererkannt): daran haengt, ob ihr Siegel geweckt ist. So rutscht das
    // nicht auf die andere Hand, wenn eine zweite ins Bild kommt. Eine Spur ohne Hand verfaellt nach gut einer Sekunde.
    this._spuren = (this._spuren || []).filter((s) => now - s.t < 1200);
    const freieSpuren = new Set(this._spuren);
    for (let i = 0; i < mapped.length; i++) {
      const pts = mapped[i];
      const m = metricsList?.[i];
      if (!pts || pts.length < 21) continue;
      const palmX = (pts[0].x + pts[5].x + pts[9].x + pts[13].x + pts[17].x) / 5;
      const palmY = (pts[0].y + pts[5].y + pts[9].y + pts[13].y + pts[17].y) / 5;
      const handScale = Math.max(28, Math.hypot(pts[9].x - pts[0].x, pts[9].y - pts[0].y));
      // Die Finger steuern das Siegel stufenlos: offene Hand = gross, schliessende Hand = kleiner, Faust = erloschen.
      // Solange das Fenster zwischen den Haenden offen ist, gibt es keine Siegel (entweder Runen oder Fenster).
      // Setzt die Hand zum Fenster an (Pinch, oder die drei Finger rollen sich zur Ecke ein), verlischt das Siegel schon dabei.
      const ho = handOffenheit(hands[i]);
      const griff = Math.hypot(pts[4].x - pts[8].x, pts[4].y - pts[8].y) / handScale; // Daumen- zu Zeigefingerspitze, in Handlaengen
      const keinGriff = clamp((griff - 0.3) / 0.3, 0, 1);
      const dreiOffen = clamp((ho.drei - 0.2) / 0.3, 0, 1);
      // Das Siegel muss bewusst geweckt werden. Eine offene Hand allein zeigt nichts, eine Hand, die etwas haelt, auch nicht.
      // Wecken heisst: Handflaeche zur Kamera, alle vier Finger eingerollt, kurz gehalten (Faust), und dann oeffnen.
      let spur = null, naechste = Infinity;
      for (const s of freieSpuren) { const d = Math.hypot(s.x - palmX, s.y - palmY); if (d < naechste) { naechste = d; spur = s; } }
      if (!spur || naechste > Math.max(w, h) * 0.22) { spur = { scharf: false, faustSeit: 0, faustBis: 0 }; this._spuren.push(spur); }
      else freieSpuren.delete(spur);
      spur.x = palmX; spur.y = palmY; spur.t = now;
      const zugewandt = Math.hypot(pts[17].x - pts[5].x, pts[17].y - pts[5].y) / (handScale * 0.72) > 0.7;
      const faust = ho.zeige < 0.22 && ho.drei < 0.16 && zugewandt;
      if (faust) {
        if (!spur.faustSeit) spur.faustSeit = now;
        const gehalten = now - spur.faustSeit;
        // Lange Faust (gut eine Sekunde) legt ein gewecktes Siegel wieder schlafen; es bleibt aus, auch wenn die Hand aufgeht.
        if (spur.scharf && gehalten > 1100) { spur.scharf = false; spur.ruhe = true; spur.faustBis = 0; }
        else if (!spur.ruhe && gehalten > 280) spur.faustBis = now;
      } else {
        spur.faustSeit = 0;
        spur.ruhe = false;
      }
      if (!spur.scharf && spur.faustBis) {
        if (now - spur.faustBis > 1800) spur.faustBis = 0; // Faust ohne Oeffnen: verfaellt
        else if (ho.offen > 0.45 && zugewandt) spur.scharf = true;
      }
      const roh = opts.portalQuad || !spur.scharf ? 0 : ho.offen * keinGriff * dreiOffen;
      if (!this._siegel) this._siegel = [];
      const alt = this._siegel[i] ?? roh;
      // Ist das Fenster offen, ist das Siegel sofort weg (kein Nachleuchten neben dem Rahmen)
      const offen = opts.portalQuad ? 0 : alt + (roh - alt) * (roh > alt ? 0.34 : 0.4);
      this._siegel[i] = offen;
      if (!this.siegelPx) this.siegelPx = [];
      this.siegelPx[i] = 0;
      if (offen < 0.05) continue;
      const gross = 0.3 + 0.7 * offen * offen * (3 - 2 * offen);
      const staerke = clamp(offen * 2.2, 0, 1);
      this.siegelPx[i] = handScale * 1.5 * gross;

      ctx.save();
      ctx.globalAlpha = staerke;
      if (powerMode === "repulsor" || (powerMode === "all" && !isDoom)) {
        this._drawPalmRepulsor(ctx, palmX, palmY, handScale * gross, now, mainRgb, m?.spread || 0.7);
      }
      if (powerMode === "mandala" || (powerMode === "all" && isDoom)) {
        if (isDoom) {
          // Das Siegel sitzt AUF der Hand: es dreht sich mit dem Handgelenk und kippt, wenn die Handflaeche wegdreht.
          const roh = Math.atan2(pts[9].y - pts[0].y, pts[9].x - pts[0].x) + Math.PI / 2;
          const breite = Math.hypot(pts[17].x - pts[5].x, pts[17].y - pts[5].y);
          const kippRoh = clamp(breite / (handScale * 0.72), 0.42, 1);
          if (!this._siegelLage) this._siegelLage = [];
          const lage = this._siegelLage[i] || { w: roh, k: kippRoh };
          let dw = roh - lage.w;
          while (dw > Math.PI) dw -= Math.PI * 2;
          while (dw < -Math.PI) dw += Math.PI * 2;
          lage.w += dw * 0.35;
          lage.k += (kippRoh - lage.k) * 0.3;
          this._siegelLage[i] = lage;
          this._drawDoomSiegel(ctx, palmX, palmY, handScale * 1.5 * gross, now, i === 0 ? 1 : -1, lage.w, lage.k);
        } else {
          this._drawMandalaShield(ctx, palmX, palmY, handScale * 1.5 * gross, now * (i === 0 ? 1 : -1), mandalaRgb, isDoom);
        }
      }
      ctx.restore();
    }

    // 2. Entladungen, gebaut wie ein echter Funke: er springt zwischen zwei Punkten ueber, wenn die Luecke klein genug ist,
    // zuendet in Schlaegen neu (kein weiches Wabern), hat einen weissen Kern mit Seitenaesten und reisst ab, wenn die Luecke zu gross wird.
    const boltRgb = isDoom ? "64, 232, 136" : (opts.hiRgb || opts.rxRgb || "116, 232, 255");
    const schlag = Math.floor(now / 55); // alle 55 ms eine neue Zuendung
    const zufall = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
    if (opts.portalQuad && powerMode !== "repulsor" && powerMode !== "mandala") {
      // Fenster offen: Kontaktfunken an den vier Fingerspitzen, dort wird der Rahmen gehalten. Nichts laeuft an den Kanten entlang.
      const q = opts.portalQuad;
      for (let k = 0; k < 4; k++) {
        if (zufall(schlag * 4 + k) > 0.42) continue; // nicht jede Ecke bei jedem Schlag
        const ecke = q.pts[k];
        const weg = Math.atan2(ecke.y - q.cy, ecke.x - q.cx); // vom Fenster weg
        const anzahl = 1 + Math.floor(zufall(schlag + k * 9.3) * 2.99);
        for (let j = 0; j < anzahl; j++) {
          const wkl = weg + (zufall(schlag * 7 + k * 3 + j) - 0.5) * 2.4;
          const lang = clamp(q.span * (0.04 + zufall(schlag * 5 + k + j * 2) * 0.07), 14, 64);
          this._drawLightningBolt(ctx, ecke.x, ecke.y, ecke.x + Math.cos(wkl) * lang, ecke.y + Math.sin(wkl) * lang, boltRgb, 0.9, schlag * 13 + k * 7 + j, { aeste: 1, ende: false });
        }
      }
    } else if (mapped.length >= 2 && (powerMode === "all" || powerMode === "lightning")) {
      const a = mapped[0];
      const b = mapped[1];
      const m0 = metricsList?.[0];
      const m1 = metricsList?.[1];
      const pinching = m0 && m1 && m0.pinch < 0.5 && m1.pinch < 0.5;
      const mitte = (h) => ({ x: (h[4].x + h[8].x) * 0.5, y: (h[4].y + h[8].y) * 0.5 });
      // Zwei Griffe: EIN Funke von Griff zu Griff. Im Modus ARKAN-BLITZ zusaetzlich zwischen den Fingerspitzen.
      const paare = [];
      if (pinching) paare.push([mitte(a), mitte(b)]);
      if (powerMode === "lightning") paare.push([a[8], b[8]], [a[12], b[12]], [a[4], b[4]]);
      const reichweite = w * 0.85; // groesste Luecke, die ein Funke ueberspringt
      for (let k = 0; k < paare.length; k++) {
        const [p1, p2] = paare[k];
        const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
        if (dist < 24 || dist > reichweite) continue;
        const naehe = 1 - dist / reichweite; // kurze Luecke: kraeftiger und haeufiger
        // Zwischen zwei Griffen steht die Verbindung fast durchgehend (kurzes Aussetzen wie bei einem echten Funken);
        // freie Funken zwischen Fingerspitzen zuenden bei weiter Luecke seltener.
        if (zufall(schlag * 3 + k) > (pinching && k === 0 ? 0.86 : 0.3 + naehe * 0.65)) continue;
        this._drawLightningBolt(ctx, p1.x, p1.y, p2.x, p2.y, boltRgb, 1 + naehe * 1.5, schlag * 17 + k * 5, { aeste: 1 + Math.round(naehe * 3), staerke: 0.55 + naehe * 0.45 });
      }
    }
  }

  _drawPalmRepulsor(ctx, cx, cy, r, now, rgb, spread) {
    const charge = clamp((spread - 0.35) / 0.55, 0.35, 1.25);
    const R = r * 0.52 * charge;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalCompositeOperation = "screen";

    // Blinding Core Glow
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, R * 2.5);
    g.addColorStop(0, "rgba(255, 255, 255, 0.98)");
    g.addColorStop(0.22, `rgba(${rgb}, 0.88)`);
    g.addColorStop(0.55, `rgba(${rgb}, 0.28)`);
    g.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, R * 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Gegenlaeufige Stark-Zielringe
    ctx.strokeStyle = `rgba(${rgb}, 0.92)`;
    ctx.lineWidth = 2;
    ctx.save();
    ctx.rotate(now * 0.004);
    ctx.setLineDash([12, 7]);
    ctx.beginPath();
    ctx.arc(0, 0, R * 1.15, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.rotate(-now * 0.006);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
    ctx.lineWidth = 1.4;
    ctx.setLineDash([5, 9]);
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Licht-Strahlen
    ctx.setLineDash([]);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
    ctx.lineWidth = 1.2;
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4 + now * 0.002;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * R * 0.45, Math.sin(a) * R * 0.45);
      ctx.lineTo(Math.cos(a) * R * (1.35 + 0.2 * Math.sin(now * 0.015 + k)), Math.sin(a) * R * (1.35 + 0.2 * Math.sin(now * 0.015 + k)));
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Dooms Magie auf der Handflaeche (nach Trailer und Bildern zu Avengers: Doomsday):
   * rohe smaragdgruene Energie statt Technik-Grafik. Flackernde Reife, Runenschrift im Band, zwei verschlungene Quadrate,
   * in der Mitte zweites Runenband, Wirbel und eine Rune, dazu Rauch und Funken. R haengt an der Hand-Oeffnung,
   * winkel am Handgelenk (Drehen dreht das Siegel), kipp an der Handflaeche (Wegdrehen kippt es).
   */
  _drawDoomSiegel(ctx, cx, cy, R, now, dreh, winkel = 0, kipp = 1) {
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

    // Schriftband zwischen den Reifen: Runen wie im Zauberbuch, langsam umlaufend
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

    // Zeichen aus dem Zauberbuch: zwei verschlungene Quadrate, langsam gegenlaeufig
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

  _drawMandalaShield(ctx, cx, cy, R, now, rgb, isDoom) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalCompositeOperation = "screen";

    // Leuchtscheibe: das Siegel traegt Licht, nicht nur Linien
    const lg = ctx.createRadialGradient(0, 0, R * 0.08, 0, 0, R * 1.18);
    lg.addColorStop(0, `rgba(${rgb}, 0.42)`);
    lg.addColorStop(0.55, `rgba(${rgb}, 0.16)`);
    lg.addColorStop(0.86, `rgba(${rgb}, 0.22)`);
    lg.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = lg;
    ctx.beginPath(); ctx.arc(0, 0, R * 1.18, 0, Math.PI * 2); ctx.fill();

    ctx.shadowColor = `rgb(${rgb})`;
    ctx.shadowBlur = 18;

    // Aeusserer Doppelring, kraeftig
    ctx.strokeStyle = `rgba(${rgb}, 0.96)`;
    ctx.lineWidth = Math.max(2.4, R * 0.035);
    ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.82)";
    ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = `rgba(${rgb}, 0.9)`;
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(0, 0, R * 0.84, 0, Math.PI * 2); ctx.stroke();

    // Runenband zwischen den Ringen (gegenlaeufig)
    ctx.save();
    ctx.rotate(-now * 0.0011);
    ctx.lineWidth = 1.6;
    for (let k = 0; k < 36; k++) {
      const a = (k / 36) * Math.PI * 2;
      const lang = k % 3 === 0;
      ctx.strokeStyle = lang ? "rgba(255, 255, 255, 0.85)" : `rgba(${rgb}, 0.8)`;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * R * (lang ? 0.86 : 0.89), Math.sin(a) * R * (lang ? 0.86 : 0.89));
      ctx.lineTo(Math.cos(a) * R * 0.98, Math.sin(a) * R * 0.98);
      ctx.stroke();
    }
    ctx.restore();

    // Gestrichelter Mittelring (mitlaufend)
    ctx.save();
    ctx.rotate(now * 0.0016);
    ctx.setLineDash([R * 0.16, R * 0.07]);
    ctx.strokeStyle = `rgba(${rgb}, 0.88)`;
    ctx.lineWidth = Math.max(2, R * 0.03);
    ctx.beginPath(); ctx.arc(0, 0, R * 0.66, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();

    // Rotierende Geometrie (Doom: zwei Sechsecke, sonst zwei Quadrate)
    ctx.save();
    ctx.rotate(now * 0.0009);
    const sides = isDoom ? 6 : 4;
    for (let layer = 0; layer < 2; layer++) {
      ctx.rotate(Math.PI / sides);
      ctx.beginPath();
      for (let i = 0; i <= sides; i++) {
        const a = (i / sides) * Math.PI * 2;
        const x = Math.cos(a) * R * 0.82;
        const y = Math.sin(a) * R * 0.82;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = layer === 0 ? `rgba(${rgb}, 0.9)` : "rgba(255, 255, 255, 0.6)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.restore();

    // Kern: Ring mit Dreieck und Lichtpunkt (langsam gegenlaeufig)
    ctx.save();
    ctx.rotate(-now * 0.0013);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.92)";
    ctx.lineWidth = Math.max(1.8, R * 0.022);
    ctx.beginPath(); ctx.arc(0, 0, R * 0.34, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = `rgba(${rgb}, 0.95)`;
    ctx.beginPath();
    for (let i = 0; i <= 3; i++) {
      const a = (i / 3) * Math.PI * 2 - Math.PI / 2;
      const x = Math.cos(a) * R * 0.3, y = Math.sin(a) * R * 0.3;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
    const kg = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 0.2);
    kg.addColorStop(0, "rgba(255, 255, 255, 0.9)");
    kg.addColorStop(0.4, `rgba(${rgb}, 0.5)`);
    kg.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.shadowBlur = 0;
    ctx.fillStyle = kg;
    ctx.beginPath(); ctx.arc(0, 0, R * 0.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  /**
   * Ein Entladungskanal von (x1, y1) nach (x2, y2). Der Weg entsteht durch Mittelpunkt-Versatz: erst grobe Knicke, darauf
   * immer feinere, wie bei einem echten Funken. `seed` legt die Form fest; wechselt er, zuendet der Funke neu.
   * o.aeste = Zahl der Seitenaeste, o.staerke = 0…1, o.ende = false laesst das ferne Ende im Nichts auslaufen.
   */
  _drawLightningBolt(ctx, x1, y1, x2, y2, rgb, width, seed, o = {}) {
    let z = seed * 1.37 + 0.11;
    const r = () => { z += 1.618; const s = Math.sin(z * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
    const pfad = (ax, ay, bx, by, rau, tiefe) => {
      let pts = [{ x: ax, y: ay }, { x: bx, y: by }];
      let versatz = Math.hypot(bx - ax, by - ay) * rau;
      for (let d = 0; d < tiefe; d++) {
        const neu = [pts[0]];
        for (let i = 0; i < pts.length - 1; i++) {
          const p = pts[i], q = pts[i + 1];
          const dx = q.x - p.x, dy = q.y - p.y;
          const l = Math.hypot(dx, dy) || 1;
          const v = (r() - 0.5) * 2 * versatz;
          neu.push({ x: (p.x + q.x) * 0.5 - (dy / l) * v, y: (p.y + q.y) * 0.5 + (dx / l) * v }, q);
        }
        pts = neu;
        versatz *= 0.52;
      }
      return pts;
    };
    const len = Math.max(1, Math.hypot(x2 - x1, y2 - y1));
    const staerke = o.staerke ?? 1;
    const haupt = pfad(x1, y1, x2, y2, 0.15, len > 260 ? 6 : len > 90 ? 5 : 4);

    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const zeichne = (pts, breite, alpha) => {
      ctx.beginPath();
      pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      // Schein in der Farbe, darin der weissglühende Kern
      ctx.shadowColor = `rgb(${rgb})`;
      ctx.shadowBlur = 16;
      ctx.strokeStyle = `rgba(${rgb}, ${(0.5 * alpha).toFixed(3)})`;
      ctx.lineWidth = breite * 3.2;
      ctx.stroke();
      ctx.shadowBlur = 5;
      ctx.strokeStyle = `rgba(255, 255, 255, ${(0.96 * alpha).toFixed(3)})`;
      ctx.lineWidth = breite;
      ctx.stroke();
    };
    zeichne(haupt, width, staerke);
    // Seitenaeste: zweigen spitz vom Kanal ab, sind duenner und enden im Nichts
    for (let i = 0; i < (o.aeste ?? 0); i++) {
      const idx = 1 + Math.floor(r() * Math.max(1, haupt.length - 3));
      const p = haupt[idx], q = haupt[Math.min(haupt.length - 1, idx + 1)];
      const richtung = Math.atan2(q.y - p.y, q.x - p.x) + (r() < 0.5 ? -1 : 1) * (0.35 + r() * 0.6);
      const l = len * (0.1 + r() * 0.18);
      zeichne(pfad(p.x, p.y, p.x + Math.cos(richtung) * l, p.y + Math.sin(richtung) * l, 0.22, 3), width * 0.5, staerke * 0.6);
    }
    // Zuendpunkte: kurzes weisses Gluehen dort, wo der Funke ansetzt
    ctx.shadowBlur = 0;
    for (const [ex, ey] of o.ende === false ? [[x1, y1]] : [[x1, y1], [x2, y2]]) {
      const rad = 4 + width * 4;
      const g = ctx.createRadialGradient(ex, ey, 0, ex, ey, rad);
      g.addColorStop(0, `rgba(255, 255, 255, ${(0.9 * staerke).toFixed(3)})`);
      g.addColorStop(0.4, `rgba(${rgb}, ${(0.5 * staerke).toFixed(3)})`);
      g.addColorStop(1, `rgba(${rgb}, 0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(ex, ey, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * Authentisches Marvel-Innenhelm-HUD (Iron Man J.A.R.V.I.S. / Cyan-oder Dr. Doom Arcanum).
   * Reagiert live auf echte Kopf-Drehung (Yaw/Roll/Pitch)!
   */
  drawHelmetHud(ctx, w, h, maskMode, facePose, now, opts = {}) {
    if (maskMode !== "ironman-hud" && maskMode !== "doom-hud") return;
    const isDoom = maskMode === "doom-hud";
    const isGold = opts.themeTone === "gold";
    const rgb = isDoom ? "62, 232, 134" : (opts.rxRgb || (isGold ? "255, 181, 46" : "87, 240, 255"));
    const acc = isDoom ? "172, 255, 204" : (opts.hiRgb || (isGold ? "255, 226, 152" : "255, 198, 92"));
    const yaw = facePose?.yaw || 0;
    const roll = facePose?.roll || 0;
    const pitch = facePose?.pitch || 0;

    ctx.save();
    // 1. Gekruemmte linke & rechte Innenhelm-Boegen
    const rArc = Math.min(w, h) * 0.44;
    ctx.strokeStyle = `rgba(${rgb}, 0.34)`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(w * 0.5 - yaw * 24, h * 0.5 - pitch * 16, rArc, Math.PI * 0.74, Math.PI * 1.26);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w * 0.5 - yaw * 24, h * 0.5 - pitch * 16, rArc, -Math.PI * 0.26, Math.PI * 0.26);
    ctx.stroke();

    // 2. Kopf-Horizont-Linie in der Mitte (kippt 1:1 mit dem echten Kopf-Roll!)
    ctx.save();
    ctx.translate(w * 0.5 - yaw * 36, h * 0.5 - pitch * 26);
    ctx.rotate(roll);
    ctx.strokeStyle = `rgba(${rgb}, 0.28)`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-140, 0); ctx.lineTo(-56, 0);
    ctx.moveTo(56, 0); ctx.lineTo(140, 0);
    ctx.stroke();
    ctx.strokeStyle = `rgba(${acc}, 0.55)`;
    ctx.beginPath();
    ctx.arc(0, 0, 26, -0.4, 0.4);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 26, Math.PI - 0.4, Math.PI + 0.4);
    ctx.stroke();
    ctx.restore();

    // 3. Kompass-Band oben (scrollt live mit Kopf-Yaw)
    const compassY = 148;
    const heading = Math.round(((180 + yaw * 90) + 360) % 360);
    ctx.strokeStyle = `rgba(${rgb}, 0.42)`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - 150, compassY);
    ctx.lineTo(w * 0.5 + 150, compassY);
    ctx.stroke();
    ctx.font = "600 9px 'Share Tech Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = `rgba(${rgb}, 0.86)`;
    ctx.fillText(
      isDoom
        ? `LATVERIA ARCANUM · HDG ${String(heading).padStart(3, "0")}° · RUNEN AKTIV`
        : `MARK 85 · ${isGold ? "GOLD" : "CYAN"} HUD · HDG ${String(heading).padStart(3, "0")}° · POWER 98%`,
      w * 0.5,
      compassY - 8
    );

    // 4. Rotierendes Seiten-Telemetrie-Instrument rechts/links
    const drawSideGauge = (gx, gy, label, val) => {
      ctx.save();
      ctx.translate(gx, gy);
      ctx.strokeStyle = `rgba(${rgb}, 0.45)`;
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(0, 0, 28, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = `rgb(${acc})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, 28, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * val);
      ctx.stroke();
      ctx.fillStyle = `rgb(${rgb})`;
      ctx.font = "700 9px 'Share Tech Mono', monospace";
      ctx.textAlign = "center";
      ctx.fillText(label, 0, 3);
      ctx.restore();
    };
    const pulse = 0.72 + 0.14 * Math.sin(now * 0.003);
    drawSideGauge(68, h * 0.5, isDoom ? "ARC" : "CORE", pulse);
    drawSideGauge(w - 68, h * 0.5, isDoom ? "DOOM" : "SYNC", 0.94);

    ctx.restore();
  }
}
