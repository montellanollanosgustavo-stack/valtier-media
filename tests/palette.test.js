'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../src/shared/util');
require('../src/shared/money');
require('../src/shared/whatsapp');
const model = require('../src/shared/model');
const color = require('../src/editor/color');
const lib = require('../src/editor/palette-lib');
const sch = require('../src/editor/palette-scheme');
const extract = require('../src/editor/extract');

// ---------- color math ----------
test('color conversions round-trip (RGB, HSV, HSL, CMYK, Lab)', () => {
  ['#3366CC', '#F2A900', '#0B6E4F', '#FFFFFF', '#000000', '#D1495B'].forEach((hex) => {
    const c = color.hexToRgb(hex);
    const hsv = color.rgbToHsv(c.r, c.g, c.b), hsl = color.rgbToHsl(c.r, c.g, c.b), cm = color.rgbToCmyk(c.r, c.g, c.b), lab = color.rgbToLab(c.r, c.g, c.b);
    assert.equal(color.rgbToHex(color.hsvToRgb(hsv.h, hsv.s, hsv.v)), hex);
    assert.equal(color.rgbToHex(color.hslToRgb(hsl.h, hsl.s, hsl.l)), hex);
    assert.equal(color.rgbToHex(color.cmykToRgb(cm.c, cm.m, cm.y, cm.k)), hex);
    assert.equal(color.rgbToHex(color.labToRgb(lab.l, lab.a, lab.b)), hex);
  });
});

test('WCAG contrast and ensureContrast', () => {
  assert.equal(color.contrast('#000000', '#FFFFFF').toFixed(1), '21.0');
  const fixed = color.ensureContrast('#FFD166', '#FFFFFF', 4.5);
  assert.ok(color.contrast(fixed, '#FFFFFF') >= 4.5);
  const onDark = color.ensureContrast('#1B263B', '#0B1020', 4.5);
  assert.ok(color.contrast(onDark, '#0B1020') >= 4.5, 'lightens on dark backgrounds');
  // black/white fallback always reaches 4.5:1 whatever the background
  for (let l = 0; l <= 255; l += 15) { const g = color.rgbToHex({ r: l, g: l, b: l }); assert.ok(color.contrast(color.bestOn(g, []), g) >= 4.5, g); }
});

test('parseColors reads hex, rgb() and palette urls but ignores plain words', () => {
  assert.deepEqual(color.parseColors('#2B3A67, 496a81 https://coolors.co/264653-2a9d8f-E9C46A facade rgb(10, 20, 30) #abc'),
    ['#2B3A67', '#496A81', '#264653', '#2A9D8F', '#E9C46A', '#0A141E', '#AABBCC']);
  assert.deepEqual(color.parseColors('sin colores aquí decade'), []);
});

test('harmony rules produce Adobe-style relationships around the base', () => {
  const base = { h: 200, s: 70, v: 80 };
  const hues = (rule, n) => color.harmony(rule, base, n, 0).map((x) => Math.round(x.h));
  assert.deepEqual(hues('triad', 3), [200, 320, 80]);
  assert.deepEqual(hues('complementary', 2), [200, 20]);
  assert.deepEqual(hues('analogous', 3), [200, 230, 170]);
  assert.ok(hues('monochromatic', 5).every((h) => h === 200));
  const shades = color.harmony('shades', base, 5, 0);
  assert.equal(new Set(shades.map((x) => Math.round(x.v))).size, 5, 'shades differ in brightness');
  const mid = color.harmony('triad', base, 4, 2);
  assert.equal(mid[2].h, 200, 'base keeps its slot and value');
});

// ---------- library ----------
test('library: 100+ valid, unique, searchable palettes', () => {
  assert.ok(lib.PALETTES.length >= 100);
  const names = new Set();
  lib.PALETTES.forEach((p) => {
    assert.ok(p.colors.length >= 4 && p.colors.length <= 6, p.name);
    p.colors.forEach((c) => assert.ok(color.normHex(c), p.name + ' ' + c));
    assert.ok(!names.has(p.name), 'duplicate name ' + p.name); names.add(p.name);
  });
  assert.ok(lib.search('atardecer').length >= 3, 'search is accent-insensitive');
  assert.ok(lib.search('otono').length >= 3);
  assert.ok(lib.search('', 'neon').length >= 4);
  assert.ok(lib.search('#FF71CE').some((p) => p.name === 'Vaporwave'), 'search by hex');
  assert.equal(lib.search('zzzzzz').length, 0);
  lib.TAGS.forEach((t) => assert.ok(lib.PALETTES.some((p) => p.tags.indexOf(t[0]) !== -1), 'tag without palettes: ' + t[0]));
});

// ---------- extraction ----------
function fakeImage(blocks, w, h, bg) {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) { d[i * 4] = bg[0]; d[i * 4 + 1] = bg[1]; d[i * 4 + 2] = bg[2]; d[i * 4 + 3] = bg[3]; }
  blocks.forEach((b) => { for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) { const o = (y * w + x) * 4; d[o] = b.c[0]; d[o + 1] = b.c[1]; d[o + 2] = b.c[2]; d[o + 3] = 255; } });
  return d;
}
const near = (a, b) => color.hexDelta(a, b) < 6;

test('extraction finds the real brand colors of a logo and ignores transparent/white background', () => {
  const px = fakeImage([{ x: 10, y: 10, w: 60, h: 60, c: [11, 110, 79] }, { x: 90, y: 10, w: 40, h: 40, c: [242, 169, 0] }, { x: 90, y: 60, w: 30, h: 30, c: [209, 73, 91] }], 140, 100, [0, 0, 0, 0]);
  const cols = extract.extractPalette(px, { count: 5, mood: 'auto' });
  assert.equal(cols.length, 3, 'no invented in-between colors');
  assert.ok(near(cols[0], '#0B6E4F'), 'largest area first in auto mode');
  assert.ok(cols.some((c) => near(c, '#F2A900')) && cols.some((c) => near(c, '#D1495B')));
  const white = fakeImage([{ x: 10, y: 10, w: 60, h: 60, c: [11, 110, 79] }], 100, 100, [255, 255, 255, 255]);
  assert.equal(extract.extractPalette(white, { ignoreBg: true }).length >= 1, true);
  assert.ok(extract.extractPalette(white, { ignoreBg: true }).every((c) => near(c, '#0B6E4F') || color.hexDelta(c, '#FFFFFF') > 6));
  assert.deepEqual(extract.extractPalette(fakeImage([], 20, 20, [0, 0, 0, 0]), {}), [], 'fully transparent image gives nothing');
});

test('extraction moods rank colors differently and results are deterministic', () => {
  const px = fakeImage([{ x: 0, y: 0, w: 50, h: 100, c: [20, 30, 60] }, { x: 50, y: 0, w: 30, h: 100, c: [250, 120, 30] }, { x: 80, y: 0, w: 20, h: 100, c: [190, 200, 190] }], 100, 100, [255, 255, 255, 255]);
  const mood = (m) => extract.extractPalette(px, { count: 3, mood: m });
  assert.ok(near(mood('dark')[0], '#141E3C'), 'dark mood leads with the darkest');
  assert.ok(near(mood('colorful')[0], '#FA781E'), 'colorful mood leads with the most saturated');
  assert.ok(near(mood('muted')[0], '#BEC8BE'), 'muted mood leads with the least saturated');
  assert.deepEqual(mood('auto'), mood('auto'));
  assert.ok(near(mood('auto')[0], '#141E3C'), 'auto = biggest area first');
});

// ---------- scheme (the Apply / Remix engine) ----------
const PAL = lib.PALETTES;

test('every library palette yields readable results for balanced AND 25 remixes (white and custom backgrounds)', () => {
  let rows = 0;
  PAL.forEach((p, i) => {
    [sch.WHITE, i % 2 ? '#101828' : '#F3E9D2'].forEach((bg) => {
      const seen = [];
      for (let k = 0; k < 25; k++) {
        const s = k === 0 ? sch.balanced(p.colors, { bg }) : sch.remix(p.colors, { bg, seed: k * 977 + i, avoid: seen });
        seen.push(s.sig);
        sch.report(s).forEach((r) => { rows++; assert.notEqual(r.level, 'bad', p.name + ' / ' + r.label + ' ' + r.ratio + ' on ' + bg); });
      }
    });
  });
  assert.ok(rows > 10000);
});

test('remix never repeats a distribution while alternatives exist, and really changes the look', () => {
  const p = PAL.find((x) => x.name === 'Costa amalfitana');
  const seen = [sch.balanced(p.colors).sig];
  const fills = new Set();
  for (let i = 0; i < 40; i++) {
    const s = sch.remix(p.colors, { avoid: seen, seed: 100 + i });
    assert.ok(seen.indexOf(s.sig) === -1, 'repeated on press ' + i);
    seen.push(s.sig);
    fills.add(JSON.stringify([s.hero, s.band, s.primary, s.accent]));
  }
  assert.ok(fills.size >= 35, 'visibly different layouts: ' + fills.size);
  const colorsUsed = new Set(['#' + p.colors.join('').replace(/#/g, '')]);
  assert.ok(colorsUsed.size >= 1);
});

test('tiny palettes (1-3 colors, nearly white) still work', () => {
  [['#FF5733'], ['#112233', '#FFEEAA'], ['#FFFFFF', '#FAFAFA', '#EEEEEE']].forEach((cols) => {
    const s = sch.remix(cols, { seed: 3 });
    assert.ok(sch.report(s).every((r) => r.level !== 'bad'), JSON.stringify(cols));
    assert.ok(color.normHex(s.primary) && color.normHex(s.accent));
  });
});

test('applyToDoc recolors theme tokens and role-tagged layers on both artboards, keeps white page and leaves user layers alone', () => {
  const { doc } = model.masterProject();
  assert.equal(doc.theme.colors.bg, '#FFFFFF', 'white page by default');
  const mine = model.newLayer('text', { text: 'mio', color: '#123456', x: 0, y: 3000 });
  doc.artboards.mobile.layers.push(mine);
  const p = PAL.find((x) => x.name === 'Cerezo en flor');
  const s = sch.balanced(p.colors);
  sch.applyToDoc(doc, s);
  assert.equal(doc.theme.colors.bg, '#FFFFFF');
  assert.equal(doc.theme.colors.primary, s.primary);
  ['mobile', 'desktop'].forEach((dev) => {
    const L = doc.artboards[dev].layers;
    const hero = L.find((l) => l.role === 'hero-bg'), title = L.find((l) => l.role === 'hero-title'), band = L.find((l) => l.role === 'band-bg');
    assert.ok(/gradient|^#/.test(hero.fill));
    assert.ok(color.contrast(title.color, s.hero.from) >= 4.5, dev + ' title readable on hero');
    assert.ok(band.fill && band.fill !== '@primary');
    assert.equal(doc.artboards[dev].background, '@bg');
    const cta = L.find((l) => l.role === 'cta-primary');
    assert.ok(color.contrast(cta.color, cta.fill) >= 4.5);
  });
  assert.equal(mine.color, '#123456', 'user-made layers are never touched');
  // remix changes the layers, still valid after normalization (persisted shape)
  const before = JSON.stringify(doc.artboards.mobile.layers.filter((l) => l.role));
  sch.applyToDoc(doc, sch.remix(p.colors, { seed: 42, avoid: [s.sig] }));
  assert.notEqual(JSON.stringify(doc.artboards.mobile.layers.filter((l) => l.role)), before);
  const re = model.normalizeDoc(JSON.parse(JSON.stringify(doc)));
  assert.equal(re.artboards.mobile.layers.filter((l) => l.role).length, 14);
});

test('rebase keeps the distribution on a new background (white -> dark -> tint) with readable neutrals', () => {
  const s = sch.balanced(PAL[3].colors);
  ['#101828', '#F3E9D2', '#FFFFFF'].forEach((bg) => {
    const r = sch.rebase(s, bg);
    assert.equal(r.bg, bg);
    assert.ok(color.contrast(r.text, bg) >= 7 - 0.01 || color.contrast(r.text, bg) >= 4.5);
    assert.ok(color.contrast(r.muted, bg) >= 4.5);
    assert.equal(r.hero.mode, s.hero.mode);
    assert.ok(sch.report(r).every((x) => x.level !== 'bad'));
  });
});

test('setBlockMode switches hero/band style and stays readable', () => {
  const s = sch.balanced(PAL[10].colors);
  sch.MODES.forEach((m) => {
    const o = sch.setBlockMode(s, 'hero', m[0]);
    assert.ok(sch.report(o).every((x) => x.level !== 'bad'), m[0]);
  });
});

test('the saved palette survives normalization and is never published', () => {
  const { doc } = model.masterProject();
  doc.palette = { name: 'Mi paleta', colors: ['#112233', '#445566', 'nope'], scheme: sch.balanced(PAL[0].colors), bgMode: 'white', bgCustom: '#FFFFFF' };
  const re = model.normalizeDoc(JSON.parse(JSON.stringify(doc)));
  assert.deepEqual(re.palette.colors, ['#112233', '#445566']);
  assert.equal(re.palette.bgMode, 'white');
  const pub = JSON.stringify(model.publicData(re));
  assert.ok(!pub.includes('Mi paleta') && !pub.includes('"role"') && !pub.includes('palette'));
  assert.equal(model.normalizeDoc({ palette: { colors: ['x'] } }).palette, null);
});

test('projects created before roles existed get their template layers tagged on load', () => {
  const { doc } = model.masterProject();
  const old = JSON.parse(JSON.stringify(doc));
  ['mobile', 'desktop'].forEach((d) => old.artboards[d].layers.forEach((l) => { delete l.role; }));
  const re = model.normalizeDoc(old);
  assert.equal(re.artboards.mobile.layers.filter((l) => l.role).length, 14);
  assert.equal(re.artboards.desktop.layers.filter((l) => l.role).length, 14);
  // a project that already uses roles (or has unrelated layers) is not touched
  const custom = model.normalizeDoc({ artboards: { mobile: { layers: [{ type: 'text', name: 'Titular' }, { type: 'text', name: 'Otro' }] } } });
  assert.equal(custom.artboards.mobile.layers.filter((l) => l.role).length, 0);
});
