(function (root) {
  'use strict';
  const VCS = (root.VCS = root.VCS || {});
  const color = VCS.color || (typeof require !== 'undefined' ? require('./color') : null);

  const MOODS = [['auto', 'Automático'], ['colorful', 'Colorido'], ['bright', 'Brillante'], ['muted', 'Apagado'], ['deep', 'Intenso'], ['dark', 'Oscuro']];

  // Palette extraction from RGBA pixels: 5-bit histogram -> weighted k-means in Lab -> mood scoring -> diverse pick.
  // Deterministic (same image + options always gives the same result). `rgba` is a Uint8ClampedArray.
  function extractPalette(rgba, opts) {
    opts = Object.assign({ count: 5, mood: 'auto', ignoreBg: true }, opts || {});
    const count = color.clamp(Math.round(opts.count), 2, 8);
    const total = rgba.length / 4;
    const step = Math.max(1, Math.floor(total / 60000));
    const bins = new Map();
    let used = 0;
    for (let i = 0; i < total; i += step) {
      const o = i * 4;
      if (rgba[o + 3] < 128) continue;
      const r = rgba[o], g = rgba[o + 1], b = rgba[o + 2];
      if (opts.ignoreBg && r >= 244 && g >= 244 && b >= 244) continue;
      const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
      let e = bins.get(key);
      if (!e) { e = { n: 0, r: 0, g: 0, b: 0 }; bins.set(key, e); }
      e.n++; e.r += r; e.g += g; e.b += b; used++;
    }
    if (!used) return [];
    let pts = Array.from(bins.values()).map((e) => {
      const r = e.r / e.n, g = e.g / e.n, b = e.b / e.n;
      return { n: e.n, r, g, b, lab: color.rgbToLab(r, g, b) };
    });
    pts.sort((p, q) => q.n - p.n);
    pts = pts.slice(0, 400);

    // k-means++ style deterministic seeding (heaviest point, then farthest weighted)
    const k = Math.min(Math.max(count * 2, 8), pts.length);
    const centers = [pts[0].lab];
    while (centers.length < k) {
      let best = null, bs = -1;
      pts.forEach((p) => {
        const d = Math.min.apply(null, centers.map((c) => color.deltaE(p.lab, c)));
        const s = d * Math.sqrt(p.n);
        if (s > bs) { bs = s; best = p; }
      });
      if (!best || bs <= 0) break;
      centers.push(best.lab);
    }
    let assign = new Array(pts.length).fill(0);
    for (let it = 0; it < 8; it++) {
      pts.forEach((p, i) => {
        let bi = 0, bd = Infinity;
        centers.forEach((c, j) => { const d = color.deltaE(p.lab, c); if (d < bd) { bd = d; bi = j; } });
        assign[i] = bi;
      });
      centers.forEach((c, j) => {
        let w = 0, l = 0, a = 0, b = 0;
        pts.forEach((p, i) => { if (assign[i] === j) { w += p.n; l += p.lab.l * p.n; a += p.lab.a * p.n; b += p.lab.b * p.n; } });
        if (w) { c.l = l / w; c.a = a / w; c.b = b / w; }
      });
    }
    const clusters = centers.map((c, j) => {
      let w = 0, r = 0, g = 0, b = 0;
      pts.forEach((p, i) => { if (assign[i] === j) { w += p.n; r += p.r * p.n; g += p.g * p.n; b += p.b * p.n; } });
      if (!w) return null;
      const hex = color.rgbToHex({ r: r / w, g: g / w, b: b / w });
      return { hex, w: w / used, lab: color.hexLab(hex) };
    }).filter(Boolean);

    const score = (c) => {
      const L = c.lab.l, C = Math.hypot(c.lab.a, c.lab.b), boost = Math.pow(c.w, 0.3);
      switch (opts.mood) {
        case 'colorful': return C * boost;
        case 'bright': return (L >= 45 ? L * 0.8 + C * 0.35 : 0) * boost;
        case 'muted': return (80 - Math.abs(C - 14) * 2 - Math.abs(L - 62) * 0.6) * boost;
        case 'deep': return (C - Math.abs(L - 32) * 0.9 + 40) * boost;
        case 'dark': return (100 - L) * boost;
        default: return c.w;
      }
    };
    clusters.forEach((c) => { c.score = score(c); });
    clusters.sort((p, q) => q.score - p.score);

    // Tiny clusters are usually anti-aliasing blends between two real colors (edges of a logo): skip them first,
    // and only fall back to them if the image really has too few colors to fill the palette.
    const picked = [];
    [[14, 0.012], [7, 0.012]].forEach((pass) => {
      clusters.forEach((c) => {
        if (picked.length >= count || picked.indexOf(c) !== -1 || c.w < pass[1]) return;
        if (picked.every((p) => color.deltaE(p.lab, c.lab) >= pass[0])) picked.push(c);
      });
    });
    // a palette needs at least 2 colors: fall back to the heaviest leftovers only when the image is nearly flat
    clusters.slice().sort((p, q) => q.w - p.w).forEach((c) => { if (picked.length < 2 && picked.indexOf(c) === -1) picked.push(c); });
    if (opts.mood === 'auto') picked.sort((p, q) => q.w - p.w);
    return picked.map((c) => c.hex);
  }

  // Browser helper: decodes any image blob (PNG/JPG/WebP/GIF/SVG) to RGBA pixels at a small size.
  function loadPixels(blob, maxDim) {
    maxDim = maxDim || 180;
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        const w0 = img.naturalWidth || 300, h0 = img.naturalHeight || 300;
        const s = Math.min(1, maxDim / Math.max(w0, h0));
        const w = Math.max(1, Math.round(w0 * s)), h = Math.max(1, Math.round(h0 * s));
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        const ctx = cv.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        resolve({ canvas: cv, data: ctx.getImageData(0, 0, w, h).data, width: w, height: h });
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('No se pudo leer la imagen.')); };
      img.src = url;
    });
  }

  const extract = { MOODS, extractPalette, loadPixels };
  VCS.extract = extract;
  if (typeof module !== 'undefined' && module.exports) module.exports = extract;
})(typeof window !== 'undefined' ? window : globalThis);
