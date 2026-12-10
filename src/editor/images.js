(function (root) {
  'use strict';
  const VCS = (root.VCS = root.VCS || {});

  const MAX_BYTES = 15 * 1024 * 1024;
  const MAX_SVG = 2 * 1024 * 1024;
  const MAX_FONT = 5 * 1024 * 1024;

  const startsWith = (b, sig, off) => sig.every((v, i) => b[(off || 0) + i] === v);

  // Trust bytes, not file names or the browser-reported type.
  function sniffMime(b) {
    if (b.length < 4) return '';
    if (startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
    if (startsWith(b, [0xff, 0xd8, 0xff])) return 'image/jpeg';
    if (startsWith(b, [0x47, 0x49, 0x46, 0x38]) && (b[4] === 0x37 || b[4] === 0x39) && b[5] === 0x61) return 'image/gif';
    if (startsWith(b, [0x52, 0x49, 0x46, 0x46]) && startsWith(b, [0x57, 0x45, 0x42, 0x50], 8)) return 'image/webp';
    if (startsWith(b, [0x77, 0x4f, 0x46, 0x32])) return 'font/woff2';
    if (startsWith(b, [0x77, 0x4f, 0x46, 0x46])) return 'font/woff';
    if (startsWith(b, [0x4f, 0x54, 0x54, 0x4f])) return 'font/otf';
    if (startsWith(b, [0x00, 0x01, 0x00, 0x00]) || startsWith(b, [0x74, 0x72, 0x75, 0x65])) return 'font/ttf';
    let head = '';
    try { head = new TextDecoder('utf-8').decode(b.subarray(0, 2048)).replace(/^﻿/, '').trim(); } catch (e) { return ''; }
    if (head.charAt(0) === '<' && /<svg[\s>]/i.test(head)) return 'image/svg+xml';
    return '';
  }

  // Removes scripts, event handlers, foreign content and external references from an SVG.
  function sanitizeSvg(text) {
    const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
    if (doc.getElementsByTagName('parsererror').length || !doc.documentElement || doc.documentElement.localName !== 'svg') return null;
    const bad = ['script', 'foreignObject', 'iframe', 'object', 'embed', 'audio', 'video', 'animate', 'set', 'handler', 'listener'];
    bad.forEach((t) => Array.prototype.slice.call(doc.getElementsByTagName(t)).forEach((n) => n.remove()));
    Array.prototype.slice.call(doc.getElementsByTagName('style')).forEach((n) => {
      if (/@import|url\s*\(\s*['"]?\s*(https?:|\/\/)/i.test(n.textContent)) n.remove();
    });
    const all = doc.getElementsByTagName('*');
    for (let i = 0; i < all.length; i++) {
      const n = all[i];
      Array.prototype.slice.call(n.attributes).forEach((a) => {
        const name = a.name.toLowerCase(), val = a.value.trim();
        if (name.indexOf('on') === 0) n.removeAttribute(a.name);
        else if ((name === 'href' || name === 'xlink:href') && !(val.charAt(0) === '#' || /^data:image\/(png|jpeg|gif|webp);base64,/i.test(val))) n.removeAttribute(a.name);
        else if (name === 'style' && /@import|url\s*\(\s*['"]?\s*(https?:|\/\/|javascript:)/i.test(val)) n.removeAttribute(a.name);
      });
    }
    return new XMLSerializer().serializeToString(doc.documentElement);
  }

  function svgSize(text) {
    const m = /viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(text);
    if (m && +m[1] > 0 && +m[2] > 0) return { w: Math.round(+m[1]), h: Math.round(+m[2]) };
    const w = /\bwidth\s*=\s*["']([\d.]+)/i.exec(text), h = /\bheight\s*=\s*["']([\d.]+)/i.exec(text);
    return { w: w ? Math.round(+w[1]) : 600, h: h ? Math.round(+h[1]) : 600 };
  }

  function canvasBlob(canvas, type, q) {
    return new Promise((res) => canvas.toBlob((b) => res(b), type, q));
  }

  // Validates + optimizes an uploaded image for web delivery (resize, re-encode to WebP when it is smaller).
  async function processImage(file, opts) {
    opts = opts || {};
    const maxDim = opts.maxDim || 1600, quality = opts.quality || 0.82;
    if (file.size > MAX_BYTES) throw new Error('«' + file.name + '» pesa más de 15 MB.');
    const bytes = new Uint8Array(await file.arrayBuffer());
    const mime = sniffMime(bytes);
    if (!/^image\//.test(mime)) throw new Error('«' + file.name + '» no es una imagen válida (usa JPG, PNG, WebP, GIF o SVG).');
    if (mime === 'image/svg+xml') {
      if (bytes.length > MAX_SVG) throw new Error('El SVG «' + file.name + '» pesa más de 2 MB.');
      const clean = sanitizeSvg(new TextDecoder().decode(bytes));
      if (!clean) throw new Error('El SVG «' + file.name + '» no se pudo leer.');
      const sz = svgSize(clean);
      return { blob: new Blob([clean], { type: 'image/svg+xml' }), mime: 'image/svg+xml', w: sz.w, h: sz.h, size: clean.length };
    }
    const bitmap = await createImageBitmap(new Blob([bytes], { type: mime }), { imageOrientation: 'from-image' });
    const w0 = bitmap.width, h0 = bitmap.height;
    if (mime === 'image/gif') { bitmap.close && bitmap.close(); return { blob: new Blob([bytes], { type: mime }), mime, w: w0, h: h0, size: bytes.length }; }
    const scale = Math.min(1, maxDim / Math.max(w0, h0));
    const w = Math.max(1, Math.round(w0 * scale)), h = Math.max(1, Math.round(h0 * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    canvas.getContext('2d').drawImage(bitmap, 0, 0, w, h);
    bitmap.close && bitmap.close();
    let out = await canvasBlob(canvas, 'image/webp', quality);
    if (!out || out.type !== 'image/webp') out = await canvasBlob(canvas, mime === 'image/png' ? 'image/png' : 'image/jpeg', quality);
    if (!out || (scale === 1 && out.size >= bytes.length)) return { blob: new Blob([bytes], { type: mime }), mime, w: w0, h: h0, size: bytes.length };
    return { blob: out, mime: out.type, w, h, size: out.size };
  }

  async function processFont(file) {
    if (file.size > MAX_FONT) throw new Error('La fuente pesa más de 5 MB.');
    const bytes = new Uint8Array(await file.arrayBuffer());
    const mime = sniffMime(bytes);
    if (!/^font\//.test(mime)) throw new Error('«' + file.name + '» no es una fuente válida (usa WOFF2, WOFF, TTF u OTF).');
    return { blob: new Blob([bytes], { type: mime }), mime, w: 0, h: 0, size: bytes.length };
  }

  const images = { MAX_BYTES, sniffMime, sanitizeSvg, processImage, processFont };
  VCS.images = images;
  if (typeof module !== 'undefined' && module.exports) module.exports = images;
})(typeof window !== 'undefined' ? window : globalThis);
