(function (root) {
  'use strict';
  const VCS = (root.VCS = root.VCS || {});
  let seq = 0;

  const util = {
    uid(prefix) {
      seq = (seq + 1) % 46656;
      return (prefix || 'L') + Date.now().toString(36).slice(-4) + seq.toString(36).padStart(2, '0') + Math.random().toString(36).slice(2, 5);
    },
    clamp(n, a, b) { return Math.min(b, Math.max(a, n)); },
    num(v, d) {
      const n = typeof v === 'number' ? v : parseFloat(v);
      return Number.isFinite(n) ? n : (d === undefined ? 0 : d);
    },
    round(n, d) { const p = Math.pow(10, d === undefined ? 1 : d); return Math.round(n * p) / p; },
    clone(o) { return JSON.parse(JSON.stringify(o)); },
    norm(s) {
      return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
    },
    slug(s, fallback) {
      const out = util.norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);
      return out || fallback || 'catalogo';
    },
    // Only links a customer page may safely render. Blocks javascript:, data:, vbscript:, protocol-relative.
    safeHref(raw) {
      if (raw == null) return '';
      const u = String(raw).replace(/[\u0000-\u001f\u007f\s]/g, '');
      if (!u) return '';
      if (/^#[\w\-:.]*$/.test(u)) return u;
      if (/^https?:\/\//i.test(u)) {
        try { new URL(u); } catch (e) { return ''; }
        return u;
      }
      if (/^(mailto:|tel:)/i.test(u)) return u;
      if (/^[a-z][a-z0-9+.\-]*:/i.test(u)) return '';
      if (/^\/\//.test(u)) return '';
      if (/^[\w\-]+(\.[\w\-]+)+(\/|$|\?|#)/.test(u)) return 'https://' + u;
      return '';
    },
    // CSS values come from project JSON: refuse anything that could break out of a declaration.
    safeCss(v) {
      if (v == null) return '';
      const s = String(v).trim();
      if (!s || s.length > 400) return '';
      if (/[;{}\\<>]|url\s*\(|expression|@import|javascript:/i.test(s)) return '';
      return s;
    },
    debounce(fn, ms) {
      let t = null, lastArgs = null;
      const d = function () { lastArgs = arguments; clearTimeout(t); t = setTimeout(() => { t = null; fn.apply(null, lastArgs); }, ms); };
      d.flush = function () { if (t) { clearTimeout(t); t = null; fn.apply(null, lastArgs); } };
      d.cancel = function () { clearTimeout(t); t = null; };
      return d;
    },
    fmtBytes(n) {
      if (n < 1024) return n + ' B';
      if (n < 1048576) return (n / 1024).toFixed(0) + ' KB';
      return (n / 1048576).toFixed(1) + ' MB';
    },
  };

  VCS.util = util;
  if (typeof module !== 'undefined' && module.exports) module.exports = util;
})(typeof window !== 'undefined' ? window : globalThis);
