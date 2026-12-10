(function (root) {
  'use strict';
  const VCS = (root.VCS = root.VCS || {});

  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const round = (n, d) => { const p = Math.pow(10, d || 0); return Math.round(n * p) / p; };

  // ---------- parsing / formatting ----------
  function hexToRgb(hex) {
    let s = String(hex == null ? '' : hex).trim().replace(/^#/, '');
    if (/^[0-9a-f]{3}$/i.test(s)) s = s.split('').map((c) => c + c).join('');
    if (/^[0-9a-f]{8}$/i.test(s)) s = s.slice(0, 6);
    if (!/^[0-9a-f]{6}$/i.test(s)) return null;
    return { r: parseInt(s.slice(0, 2), 16), g: parseInt(s.slice(2, 4), 16), b: parseInt(s.slice(4, 6), 16) };
  }
  const h2 = (n) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0').toUpperCase();
  const rgbToHex = (c) => '#' + h2(c.r) + h2(c.g) + h2(c.b);
  function normHex(hex) { const c = hexToRgb(hex); return c ? rgbToHex(c) : null; }

  // ---------- HSV / HSL ----------
  function rgbToHsv(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    let h = 0;
    if (d) {
      if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
      h *= 60; if (h < 0) h += 360;
    }
    return { h, s: mx ? (d / mx) * 100 : 0, v: mx * 100 };
  }
  function hsvToRgb(h, s, v) {
    h = ((h % 360) + 360) % 360; s = clamp(s, 0, 100) / 100; v = clamp(v, 0, 100) / 100;
    const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c;
    let r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; } else if (h < 120) { r = x; g = c; } else if (h < 180) { g = c; b = x; } else if (h < 240) { g = x; b = c; } else if (h < 300) { r = x; b = c; } else { r = c; b = x; }
    return { r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255 };
  }
  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l = (mx + mn) / 2;
    let h = 0, s = 0;
    if (d) {
      s = d / (1 - Math.abs(2 * l - 1));
      if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
      h *= 60; if (h < 0) h += 360;
    }
    return { h, s: s * 100, l: l * 100 };
  }
  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360; s = clamp(s, 0, 100) / 100; l = clamp(l, 0, 100) / 100;
    const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
    let r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; } else if (h < 120) { r = x; g = c; } else if (h < 180) { g = c; b = x; } else if (h < 240) { g = x; b = c; } else if (h < 300) { r = x; b = c; } else { r = c; b = x; }
    return { r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255 };
  }
  const hsvHex = (h, s, v) => rgbToHex(hsvToRgb(h, s, v));
  const hslHex = (h, s, l) => rgbToHex(hslToRgb(h, s, l));
  function hexHsv(hex) { const c = hexToRgb(hex) || { r: 0, g: 0, b: 0 }; return rgbToHsv(c.r, c.g, c.b); }
  function hexHsl(hex) { const c = hexToRgb(hex) || { r: 0, g: 0, b: 0 }; return rgbToHsl(c.r, c.g, c.b); }

  // ---------- CMYK / Lab ----------
  function rgbToCmyk(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const k = 1 - Math.max(r, g, b);
    if (k >= 1) return { c: 0, m: 0, y: 0, k: 100 };
    return { c: ((1 - r - k) / (1 - k)) * 100, m: ((1 - g - k) / (1 - k)) * 100, y: ((1 - b - k) / (1 - k)) * 100, k: k * 100 };
  }
  function cmykToRgb(c, m, y, k) {
    c /= 100; m /= 100; y /= 100; k /= 100;
    return { r: 255 * (1 - c) * (1 - k), g: 255 * (1 - m) * (1 - k), b: 255 * (1 - y) * (1 - k) };
  }
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const unlin = (v) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
  function rgbToLab(r, g, b) {
    const R = lin(r), G = lin(g), B = lin(b);
    let x = (R * 0.4124564 + G * 0.3575761 + B * 0.1804375) / 0.95047;
    let y = R * 0.2126729 + G * 0.7151522 + B * 0.072175;
    let z = (R * 0.0193339 + G * 0.119192 + B * 0.9503041) / 1.08883;
    const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
    x = f(x); y = f(y); z = f(z);
    return { l: 116 * y - 16, a: 500 * (x - y), b: 200 * (y - z) };
  }
  function labToRgb(l, a, b) {
    const fy = (l + 16) / 116, fx = fy + a / 500, fz = fy - b / 200;
    const inv = (t) => (t * t * t > 0.008856 ? t * t * t : (t - 16 / 116) / 7.787);
    const x = inv(fx) * 0.95047, y = inv(fy), z = inv(fz) * 1.08883;
    const R = x * 3.2404542 + y * -1.5371385 + z * -0.4985314;
    const G = x * -0.969266 + y * 1.8760108 + z * 0.041556;
    const B = x * 0.0556434 + y * -0.2040259 + z * 1.0572252;
    return { r: clamp(unlin(clamp(R, 0, 1)), 0, 255), g: clamp(unlin(clamp(G, 0, 1)), 0, 255), b: clamp(unlin(clamp(B, 0, 1)), 0, 255) };
  }
  function hexLab(hex) { const c = hexToRgb(hex) || { r: 0, g: 0, b: 0 }; return rgbToLab(c.r, c.g, c.b); }
  const deltaE = (p, q) => Math.sqrt((p.l - q.l) ** 2 + (p.a - q.a) ** 2 + (p.b - q.b) ** 2);
  const hexDelta = (a, b) => deltaE(hexLab(a), hexLab(b));

  // ---------- accessibility ----------
  function relLum(hex) {
    const c = hexToRgb(hex);
    if (!c) return 0;
    return 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
  }
  function contrast(a, b) {
    const la = relLum(a), lb = relLum(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  }
  const isDark = (hex) => relLum(hex) < 0.18;

  function mix(a, b, t) {
    const p = hexToRgb(a) || { r: 0, g: 0, b: 0 }, q = hexToRgb(b) || { r: 0, g: 0, b: 0 };
    return rgbToHex({ r: p.r + (q.r - p.r) * t, g: p.g + (q.g - p.g) * t, b: p.b + (q.b - p.b) * t });
  }
  const tint = (hex, t) => mix(hex, '#FFFFFF', t);
  const shade = (hex, t) => mix(hex, '#000000', t);

  // Moves lightness (keeping hue/saturation) until `fg` reaches `min` contrast against `bg`.
  function ensureContrast(fg, bg, min) {
    if (contrast(fg, bg) >= min) return normHex(fg);
    const hsl = hexHsl(fg);
    const dir = relLum(bg) > 0.4 ? -1 : 1;
    let l = hsl.l;
    for (let i = 0; i < 100; i++) {
      l += dir * 1.5;
      if (l < 0 || l > 100) break;
      const c = hslHex(hsl.h, hsl.s, l);
      if (contrast(c, bg) >= min) return c;
    }
    return dir < 0 ? '#000000' : '#FFFFFF';
  }
  // Best readable text on a background among candidates; always falls back to pure black/white (>= 4.58:1).
  function bestOn(bg, candidates) {
    let best = null, bc = 0;
    (candidates || []).forEach((c) => { const r = contrast(c, bg); if (r > bc) { bc = r; best = c; } });
    if (best && bc >= 4.5) return best;
    return contrast('#FFFFFF', bg) >= contrast('#000000', bg) ? '#FFFFFF' : '#000000';
  }
  // text color readable over a gradient/solid made of several stops
  function bestOnAll(stops, candidates) {
    let best = null, bm = 0;
    (candidates || []).concat(['#FFFFFF', '#000000']).forEach((c) => {
      const m = Math.min.apply(null, stops.map((s) => contrast(c, s)));
      if (m > bm + 0.01 || (!best && m > 0)) { bm = m; best = c; }
    });
    return best;
  }

  // ---------- parsing text lists ----------
  function parseColors(text) {
    const out = [];
    const re = /#([0-9a-f]{6}|[0-9a-f]{3})\b|\b([0-9a-f]{6})\b|rgba?\(\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*[, ]\s*(\d{1,3})/gi;
    let m;
    const src = String(text || '');
    while ((m = re.exec(src))) {
      let hex = null;
      if (m[1]) hex = normHex(m[1]);
      else if (m[2]) { if (/\d/.test(m[2])) hex = normHex(m[2]); } // bare hex (urls like 264653-2a9d8f) needs a digit so words like "facade" are ignored
      else hex = rgbToHex({ r: clamp(+m[3], 0, 255), g: clamp(+m[4], 0, 255), b: clamp(+m[5], 0, 255) });
      if (hex && out.indexOf(hex) === -1) out.push(hex);
    }
    return out.slice(0, 12);
  }

  // ---------- harmony rules (Adobe-Color style) ----------
  // Each entry is an offset applied to the BASE color: {h: hue degrees, s: saturation points, v: brightness points}
  const PATTERNS = {
    analogous: [{ h: 30, s: 0, v: 0 }, { h: -30, s: 0, v: 0 }, { h: 60, s: -5, v: -8 }, { h: -60, s: -5, v: -8 }, { h: 90, s: -10, v: -12 }, { h: -90, s: -10, v: -12 }, { h: 120, s: -15, v: -16 }],
    monochromatic: [{ h: 0, s: -28, v: 18 }, { h: 0, s: 6, v: -28 }, { h: 0, s: -48, v: 30 }, { h: 0, s: 10, v: -46 }, { h: 0, s: -62, v: 40 }, { h: 0, s: 12, v: -58 }, { h: 0, s: -75, v: 48 }],
    triad: [{ h: 120, s: 0, v: 0 }, { h: 240, s: 0, v: 0 }, { h: 0, s: -35, v: 24 }, { h: 120, s: -35, v: 24 }, { h: 240, s: -35, v: 24 }, { h: 0, s: 6, v: -34 }, { h: 120, s: 6, v: -34 }],
    complementary: [{ h: 180, s: 0, v: 0 }, { h: 0, s: -32, v: 24 }, { h: 180, s: -32, v: 24 }, { h: 0, s: 6, v: -34 }, { h: 180, s: 6, v: -34 }, { h: 0, s: -55, v: 40 }, { h: 180, s: -55, v: 40 }],
    compound: [{ h: 30, s: 0, v: 0 }, { h: 180, s: 0, v: 0 }, { h: 210, s: 0, v: -6 }, { h: 150, s: -6, v: -6 }, { h: 0, s: -35, v: 24 }, { h: 180, s: -35, v: 24 }, { h: 30, s: -35, v: 24 }],
    shades: [{ h: 0, s: 0, v: -22 }, { h: 0, s: 0, v: 22 }, { h: 0, s: 0, v: -44 }, { h: 0, s: 0, v: 40 }, { h: 0, s: 0, v: -62 }, { h: 0, s: 0, v: 55 }, { h: 0, s: 0, v: -76 }],
  };
  const RULES = [['custom', 'Personalizado'], ['analogous', 'Análogos'], ['monochromatic', 'Monocromático'], ['triad', 'Tríada'], ['complementary', 'Complementario'], ['compound', 'Compuesto'], ['shades', 'Matices']];

  // Returns n HSV colors; the one at `baseIdx` is the base. 'custom' keeps the rest as is.
  function harmony(rule, base, n, baseIdx) {
    if (rule === 'shades') {
      // evenly spaced brightness steps (100 -> 18) with the slot nearest to the base color removed, so values never collapse at the ends
      const vals = [];
      for (let i = 0; i < n; i++) vals.push(100 - (i * 82) / Math.max(1, n - 1));
      let near = 0;
      vals.forEach((v, i) => { if (Math.abs(v - base.v) < Math.abs(vals[near] - base.v)) near = i; });
      vals.splice(near, 1);
      let k = 0;
      const out = [];
      for (let i = 0; i < n; i++) out.push(i === baseIdx ? { h: base.h, s: base.s, v: base.v } : { h: base.h, s: base.s, v: vals[k++] });
      return out;
    }
    const pat = PATTERNS[rule];
    const out = [];
    let k = 0;
    for (let i = 0; i < n; i++) {
      if (i === baseIdx) { out.push({ h: base.h, s: base.s, v: base.v }); continue; }
      const p = pat[k++ % pat.length];
      out.push({ h: (base.h + p.h + 360) % 360, s: clamp(base.s + p.s, 6, 100), v: clamp(base.v + p.v, 12, 100) });
    }
    return out;
  }

  const color = {
    clamp, round, hexToRgb, rgbToHex, normHex, rgbToHsv, hsvToRgb, rgbToHsl, hslToRgb, hsvHex, hslHex, hexHsv, hexHsl,
    rgbToCmyk, cmykToRgb, rgbToLab, labToRgb, hexLab, deltaE, hexDelta, relLum, contrast, isDark, mix, tint, shade,
    ensureContrast, bestOn, bestOnAll, parseColors, harmony, RULES, PATTERNS,
  };
  VCS.color = color;
  if (typeof module !== 'undefined' && module.exports) module.exports = color;
})(typeof window !== 'undefined' ? window : globalThis);
