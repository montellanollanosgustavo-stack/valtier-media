(function (root) {
  'use strict';
  const VCS = (root.VCS = root.VCS || {});
  const color = VCS.color || (typeof require !== 'undefined' ? require('./color') : null);
  const { hexHsl, hslHex, relLum, contrast, mix, tint, shade, ensureContrast, bestOn, bestOnAll, normHex, isDark, hexDelta } = color;

  const WHITE = '#FFFFFF';
  const MODES = [['gradient', 'Degradado'], ['duo', 'Dos colores'], ['solid', 'Sólido'], ['accent', 'Acento'], ['tint', 'Claro'], ['dark', 'Oscuro']];
  const ANGLES = [135, 160, 180, 200, 45, 225, 90];

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clean(colors) {
    const out = [];
    (colors || []).forEach((c) => { const h = normHex(c); if (h && out.indexOf(h) === -1) out.push(h); });
    return out.length ? out : ['#17245F'];
  }
  const hueDist = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
  const info = (hex) => { const h = hexHsl(hex); return { hex, h: h.h, s: h.s / 100, l: h.l / 100, lum: relLum(hex) }; };
  const pick = (rnd, arr) => arr[Math.floor(rnd() * arr.length)];
  function weighted(rnd, items, weightFn) {
    const ws = items.map(weightFn);
    const sum = ws.reduce((n, w) => n + w, 0);
    if (!(sum > 0)) return items[Math.floor(rnd() * items.length)];
    let r = rnd() * sum;
    for (let i = 0; i < items.length; i++) { r -= ws[i]; if (r <= 0) return items[i]; }
    return items[items.length - 1];
  }

  function bgFor(mode, custom, colors) {
    if (mode === 'custom' && normHex(custom)) return normHex(custom);
    if (mode === 'tint') return mix(defaultDecision(clean(colors)).primary, WHITE, 0.94);
    return WHITE;
  }

  // ---------- decisions: WHICH palette color plays WHICH role ----------
  function brandScore(c) { const i = info(c); return i.s * (1 - i.lum * 0.55) + (i.lum < 0.35 ? 0.15 : 0); }

  function deriveAccent(primary) {
    const h = hexHsl(primary);
    return hslHex(h.h + 150, 78, 54);
  }

  function defaultDecision(colors) {
    const P = clean(colors);
    const sorted = P.slice().sort((a, b) => brandScore(b) - brandScore(a));
    const primary = sorted[0];
    const others = P.filter((c) => c !== primary);
    const ip = info(primary);
    let accent = others.slice().sort((a, b) => {
      const sa = info(a), sb = info(b);
      return (hueDist(sb.h, ip.h) / 180 * 0.6 + sb.s * 0.4) - (hueDist(sa.h, ip.h) / 180 * 0.6 + sa.s * 0.4);
    })[0];
    if (!accent || hexDelta(accent, primary) < 16) accent = deriveAccent(primary);
    const darkest = P.slice().sort((a, b) => relLum(a) - relLum(b))[0];
    const dark = darkest !== primary && relLum(darkest) < 0.15 ? darkest : null;
    return { primary, accent, dark, heroMode: 'gradient', heroAngle: 160, heroTo: null, bandMode: 'solid', bandAngle: 160, surface: 'white', title: 'text', ctaStyle: 'accent', ink: 'palette' };
  }

  function randomDecision(colors, rnd) {
    const P = clean(colors);
    const infos = P.map(info);
    const darkest = P.slice().sort((a, b) => relLum(a) - relLum(b))[0];
    let primary = rnd() < 0.15 && relLum(darkest) < 0.2 ? darkest : weighted(rnd, P, (c) => { const i = info(c); return (i.s + 0.2) * (i.lum < 0.82 ? 1 : 0.25); });
    const ip = info(primary);
    const others = P.filter((c) => c !== primary);
    let accent = others.length && rnd() > 0.1 ? weighted(rnd, others, (c) => { const i = info(c); return 0.15 + hueDist(i.h, ip.h) / 180 + i.s; }) : deriveAccent(primary);
    if (hexDelta(accent, primary) < 16) accent = deriveAccent(primary);
    const r = rnd();
    const dark = r < 0.5 ? shade(primary, 0.25 + rnd() * 0.2) : r < 0.75 && relLum(darkest) < 0.2 && darkest !== primary ? darkest : shade(accent, 0.5);
    const heroMode = weighted(rnd, MODES.map((m) => m[0]), (m) => ({ gradient: 0.3, duo: 0.2, solid: 0.15, tint: 0.15, accent: 0.1, dark: 0.1 }[m]));
    const bandMode = weighted(rnd, MODES.map((m) => m[0]).filter((m) => m !== 'duo' && m !== heroMode), (m) => ({ gradient: 0.2, solid: 0.3, tint: 0.15, accent: 0.2, dark: 0.15 }[m] || 0.1));
    const heroTo = others.length ? mix(pick(rnd, others), dark, rnd() * 0.25) : null;
    return {
      primary, accent, dark, heroMode, heroAngle: pick(rnd, ANGLES), heroTo, bandMode, bandAngle: pick(rnd, ANGLES),
      surface: rnd() < 0.6 ? 'white' : 'tint', title: rnd() < 0.6 ? 'text' : 'primary', ctaStyle: rnd() < 0.7 ? 'accent' : 'light', ink: rnd() < 0.6 ? 'palette' : 'neutral',
    };
  }

  // ---------- build a scheme (all base colors, hex) from decisions ----------
  function pickInk(colors, mode) {
    const darkest = colors.slice().sort((a, b) => relLum(a) - relLum(b))[0];
    const h = hexHsl(darkest);
    const base = mode === 'palette' && relLum(darkest) < 0.1 ? darkest : hslHex(h.h, Math.min(h.s, 32), 11);
    return ensureContrast(base, WHITE, 12);
  }

  // A gradient whose two ends need opposite text colors is unreadable: pull the second stop toward the first until one text color works.
  function harmonize(b, ink) {
    if (b.from === b.to) return b;
    const cands = [WHITE, ink];
    const ok = (to) => {
      const best = bestOnAll([b.from, to], cands);
      return Math.min(contrast(best, b.from), contrast(best, to)) >= 4.5;
    };
    for (let t = 0; t <= 1.0001; t += 0.2) {
      const to = t === 0 ? b.to : mix(b.to, b.from, Math.min(1, t));
      if (ok(to)) return Object.assign({}, b, { to });
    }
    return Object.assign({}, b, { to: b.from });
  }

  function block(mode, d, angle, primary, dark, accent, ink, to) {
    return harmonize(rawBlock(mode, d, angle, primary, dark, accent, ink, to), ink);
  }

  function rawBlock(mode, d, angle, primary, dark, accent, ink, to) {
    const t = (hex, k) => tint(hex, k);
    switch (mode) {
      case 'solid': return { mode, from: primary, to: primary, angle };
      case 'accent': return { mode, from: accent, to: accent, angle };
      case 'dark': return { mode, from: shade(primary, 0.62), to: shade(primary, 0.62), angle };
      case 'tint': return { mode, from: t(primary, 0.88), to: t(accent, 0.82), angle };
      case 'duo': return { mode, from: primary, to: to || dark, angle };
      default: return { mode: 'gradient', from: primary, to: dark, angle };
    }
  }

  function build(colors, bg, d) {
    const P = clean(colors);
    bg = normHex(bg) || WHITE;
    const ink = pickInk(P, d.ink);
    const dark = isDark(bg);
    const primary = ensureContrast(d.primary, bg, 4.5);
    const accent = d.accent;
    let pDark = d.dark || shade(primary, 0.32);
    if (relLum(pDark) > relLum(primary) * 0.75) pDark = shade(primary, 0.4);

    let text, muted, line, surface;
    if (!dark) {
      text = ensureContrast(ink, bg, 7);
      muted = ensureContrast(mix(text, bg, 0.38), bg, 4.6);
      line = mix(text, bg, 0.88);
      surface = d.surface === 'tint' ? mix(primary, bg, 0.94) : (bg.toUpperCase() === WHITE ? WHITE : mix(bg, WHITE, 0.6));
    } else {
      text = ensureContrast(mix(WHITE, primary, 0.08), bg, 9);
      muted = ensureContrast(mix(text, bg, 0.4), bg, 4.6);
      line = mix(bg, text, 0.16);
      surface = mix(bg, WHITE, 0.06);
    }
    const hero = block(d.heroMode, d, d.heroAngle, primary, pDark, accent, ink, d.heroTo);
    const band = block(d.bandMode, d, d.bandAngle, primary, pDark, accent, ink, d.heroTo);
    const heroMean = mix(hero.from, hero.to, 0.5), bandMean = mix(band.from, band.to, 0.5);
    const pickCta = (bgMean) => {
      if (d.ctaStyle === 'light') return isDark(bgMean) ? WHITE : primary;
      if (isDark(bgMean)) return contrast(accent, bgMean) >= 2.2 ? accent : WHITE;
      return contrast(primary, bgMean) >= 3 ? primary : ink;
    };
    const title = d.title === 'primary' ? primary : text;
    const scheme = {
      v: 1, bg, surface, line, text, muted, primary, primaryDark: pDark, accent, ink, hero, band,
      cta: pickCta(heroMean), ctaFinal: pickCta(bandMean), title,
    };
    scheme.sig = [primary, accent, pDark, hero.mode, hero.to, hero.angle, band.mode, band.angle, d.surface, d.title, d.ctaStyle, d.ink].join('|');
    return scheme;
  }

  function balanced(colors, o) {
    o = o || {};
    const P = clean(colors);
    return build(P, o.bg || WHITE, defaultDecision(P));
  }

  // Another valid distribution of the SAME palette. `avoid` = signatures already seen (never repeats while possible).
  function remix(colors, o) {
    o = o || {};
    const P = clean(colors);
    const rnd = mulberry32(o.seed == null ? (Date.now() ^ ((Math.random() * 4294967296) >>> 0)) : o.seed);
    const avoid = new Set(o.avoid || []);
    let scheme = null;
    for (let i = 0; i < 60; i++) {
      scheme = build(P, o.bg || WHITE, randomDecision(P, rnd));
      if (!avoid.has(scheme.sig)) return scheme;
    }
    // tiny palettes can exhaust the space: nudge angles so the result is still different
    const d = randomDecision(P, rnd);
    d.heroAngle = Math.floor(rnd() * 360); d.bandAngle = Math.floor(rnd() * 360);
    return build(P, o.bg || WHITE, d);
  }

  // Theme tokens as a scheme (what the template looks like before any palette is applied)
  function fromTokens(c) {
    const ink = c.text;
    return {
      v: 1, bg: c.bg, surface: c.surface, line: c.line, text: c.text, muted: c.muted, primary: c.primary, primaryDark: c.primaryDark, accent: c.accent, ink,
      hero: { mode: 'gradient', from: c.primary, to: c.primaryDark, angle: 160 }, band: { mode: 'solid', from: c.primary, to: c.primary, angle: 160 },
      cta: c.accent, ctaFinal: c.accent, title: c.text, sig: 'tokens',
    };
  }

  // ---------- compile: scheme -> theme tokens + per-role values (text colors always recomputed for contrast) ----------
  const rgba = (hex, a) => { const c = color.hexToRgb(hex) || { r: 0, g: 0, b: 0 }; return 'rgba(' + c.r + ',' + c.g + ',' + c.b + ',' + a + ')'; };
  const fillOf = (b) => (b.mode === 'solid' || b.mode === 'accent' || b.mode === 'dark' || b.from === b.to ? b.from : 'linear-gradient(' + b.angle + 'deg, ' + b.from + ', ' + b.to + ')');

  function compile(s) {
    const inks = [s.ink, s.text];
    const on = (bg) => bestOn(bg, [WHITE].concat(inks));
    const onAll = (stops) => bestOnAll(stops, [WHITE].concat(inks));
    const heroText = onAll([s.hero.from, s.hero.to]);
    const bandText = onAll([s.band.from, s.band.to]);
    const scrimBase = heroText === WHITE || relLum(heroText) > 0.5 ? shade(mix(s.hero.from, s.hero.to, 0.5), 0.35) : WHITE;
    return {
      tokens: {
        primary: s.primary, primaryDark: s.primaryDark, accent: s.accent, text: s.text, muted: s.muted, bg: s.bg, surface: s.surface, line: s.line,
        onPrimary: on(s.primary), onAccent: on(s.accent),
      },
      roles: {
        heroFill: fillOf(s.hero), heroText, scrim: 'linear-gradient(180deg, ' + rgba(scrimBase, 0.1) + ', ' + rgba(scrimBase, 0.62) + ')',
        cta1Fill: s.cta, cta1Text: on(s.cta), cta2Border: heroText, cta2Text: heroText, title: s.title,
        bandFill: fillOf(s.band), bandText, ctaFinalFill: s.ctaFinal, ctaFinalText: on(s.ctaFinal), footer: s.muted,
      },
    };
  }

  function walk(layers, fn) { layers.forEach((l) => { fn(l); if (l.type === 'group') walk(l.children, fn); }); }

  function applyRole(l, R) {
    switch (l.role) {
      case 'hero-bg': l.fill = R.heroFill; break;
      case 'hero-scrim': l.overlay = { fill: R.scrim, opacity: 1 }; break;
      case 'hero-brand': case 'hero-title': case 'hero-sub': l.color = R.heroText; break;
      case 'cta-primary': l.fill = R.cta1Fill; l.color = R.cta1Text; break;
      case 'cta-secondary': l.fill = ''; l.border = { w: l.border ? l.border.w : 2, color: R.cta2Border }; l.color = R.cta2Text; break;
      case 'section-title': l.color = R.title; break;
      case 'band-bg': l.fill = R.bandFill; break;
      case 'band-title': case 'band-text': l.color = R.bandText; break;
      case 'cta-final': l.fill = R.ctaFinalFill; l.color = R.ctaFinalText; break;
      case 'footer': l.color = R.footer; break;
      default: break;
    }
  }

  // Mutates a doc: theme tokens (everything token-based follows) + role-tagged template layers on BOTH artboards.
  function applyToDoc(doc, scheme) {
    const c = compile(scheme);
    Object.assign(doc.theme.colors, c.tokens);
    Object.keys(doc.artboards).forEach((dev) => {
      const ab = doc.artboards[dev];
      ab.background = '@bg';
      walk(ab.layers, (l) => applyRole(l, c.roles));
    });
    return c;
  }

  // Readability report (WCAG ratios) for the distribution panel
  function report(s) {
    const c = compile(s);
    const worst = (fg, stops) => Math.min.apply(null, stops.map((b) => contrast(fg, b)));
    const rows = [
      ['Texto sobre el fondo', c.tokens.text, s.bg, contrast(c.tokens.text, s.bg)],
      ['Texto suave sobre el fondo', c.tokens.muted, s.bg, contrast(c.tokens.muted, s.bg)],
      ['Primario sobre el fondo (precios, enlaces)', c.tokens.primary, s.bg, contrast(c.tokens.primary, s.bg)],
      ['Botón «Agregar» (texto sobre primario)', c.tokens.onPrimary, c.tokens.primary, contrast(c.tokens.onPrimary, c.tokens.primary)],
      ['Etiquetas de oferta (texto sobre acento)', c.tokens.onAccent, c.tokens.accent, contrast(c.tokens.onAccent, c.tokens.accent)],
      ['Texto del hero', c.roles.heroText, s.hero.from, worst(c.roles.heroText, [s.hero.from, s.hero.to])],
      ['Botón principal del hero', c.roles.cta1Text, s.cta, contrast(c.roles.cta1Text, s.cta)],
      ['Texto de la banda final', c.roles.bandText, s.band.from, worst(c.roles.bandText, [s.band.from, s.band.to])],
    ];
    return rows.map((r) => ({ label: r[0], fg: r[1], bg: r[2], ratio: Math.round(r[3] * 10) / 10, level: r[3] >= 4.5 ? 'ok' : r[3] >= 3 ? 'warn' : 'bad' }));
  }

  // Same distribution on a different page background: neutrals (text, lines, cards) are recomputed for readability.
  function rebase(s, bg) {
    bg = normHex(bg) || WHITE;
    const o = JSON.parse(JSON.stringify(s));
    const dark = isDark(bg);
    const wasTitlePrimary = s.title === s.primary;
    o.bg = bg;
    o.primary = ensureContrast(s.primary, bg, 4.5);
    if (!dark) {
      o.text = ensureContrast(s.ink, bg, 7);
      o.muted = ensureContrast(mix(o.text, bg, 0.38), bg, 4.6);
      o.line = mix(o.text, bg, 0.88);
      o.surface = bg.toUpperCase() === WHITE ? WHITE : mix(bg, WHITE, 0.6);
    } else {
      o.text = ensureContrast(mix(WHITE, o.primary, 0.08), bg, 9);
      o.muted = ensureContrast(mix(o.text, bg, 0.4), bg, 4.6);
      o.line = mix(bg, o.text, 0.16);
      o.surface = mix(bg, WHITE, 0.06);
    }
    o.title = wasTitlePrimary ? o.primary : o.text;
    o.sig = s.sig + '|bg' + bg;
    return o;
  }

  // Switch the hero/band style (key 'hero' | 'band') recomputing its two colors from the scheme's brand colors.
  function setBlockMode(s, key, mode) {
    const o = JSON.parse(JSON.stringify(s));
    const cur = o[key];
    const to = cur.to !== cur.from ? cur.to : shade(o.accent, 0.4);
    o[key] = harmonize(rawBlock(mode, null, cur.angle || 160, o.primary, o.primaryDark, o.accent, o.ink, to), o.ink);
    return o;
  }

  const scheme = { MODES, ANGLES, WHITE, clean, bgFor, defaultDecision, randomDecision, build, balanced, remix, rebase, setBlockMode, fromTokens, compile, applyToDoc, report, mulberry32 };
  VCS.scheme = scheme;
  if (typeof module !== 'undefined' && module.exports) module.exports = scheme;
})(typeof window !== 'undefined' ? window : globalThis);
