'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../src/shared/util');
require('../src/shared/money');
require('../src/shared/cart');
require('../src/shared/whatsapp');
const model = require('../src/shared/model');
const render = require('../src/runtime/render');
const zip = require('../src/editor/zip');
const exporter = require('../src/editor/export');
const images = require('../src/editor/images');

const RUNTIME = 'var VCS=window.VCS||{};/* runtime */';
const CSS = '.vcs-root{color:red}';
const readAsset = async () => ({ bytes: new Uint8Array([1, 2, 3]), mime: 'image/svg+xml' });
const build = (doc, o) => exporter.buildExport(doc, readAsset, Object.assign({ kind: 'html', demo: false, runtimeJs: RUNTIME, css: CSS }, o));

// ---------- reflow ----------
test('reflow: a growing product grid pushes content below it and stretches the section behind it', () => {
  const layers = [
    { id: 'bgSection', type: 'rect', y: 100, h: 700, visible: true },
    { id: 'title', type: 'text', y: 110, h: 30, visible: true },
    { id: 'grid', type: 'products', y: 150, h: 400, auto: true, visible: true },
    { id: 'footer', type: 'text', y: 560, h: 20, visible: true },
    { id: 'band', type: 'rect', y: 600, h: 100, visible: true },
    { id: 'fixed', type: 'products', y: 800, h: 200, auto: false, visible: true },
  ];
  const r = render.computeReflow(layers, { grid: 520, fixed: 999 });
  assert.equal(r.total, 120);
  assert.equal(r.offsets.footer, 120);
  assert.equal(r.offsets.band, 120);
  assert.equal(r.offsets.title, undefined);
  assert.equal(r.stretch.bgSection, 120);
  assert.equal(r.offsets.fixed, 120);
  assert.equal(r.smart.length, 1, 'auto:false layers never participate');
});

test('reflow: shrinking (filter shows fewer products) pulls content up', () => {
  const layers = [{ id: 'g', type: 'products', y: 0, h: 400, auto: true, visible: true }, { id: 'f', type: 'text', y: 410, h: 20, visible: true }];
  const r = render.computeReflow(layers, { g: 150 });
  assert.equal(r.total, -250);
  assert.equal(r.offsets.f, -250);
});

test('reflow: tiny differences are ignored (no layout jitter)', () => {
  const r = render.computeReflow([{ id: 'g', type: 'products', y: 0, h: 400, auto: true, visible: true }], { g: 400.3 });
  assert.equal(r.total, 0);
});

test('css helper rejects declaration breakouts and resolves theme tokens', () => {
  assert.equal(render.cv('@primary'), 'var(--c-primary)');
  assert.equal(render.cv('linear-gradient(135deg, @primary, #000)'), 'linear-gradient(135deg, var(--c-primary), #000)');
  assert.equal(render.cv('red; background:url(http://x)'), '');
  assert.equal(render.themeFont('nope', { customFonts: {} }), render.FONT_STACKS.system);
});

// ---------- page + privacy ----------
test('buildPage escapes metadata and can never be closed early by data', () => {
  const { doc } = model.masterProject();
  doc.settings.storeName = 'Tienda <script>alert(1)</script> "x"';
  doc.settings.description = 'desc "quoted" <b>';
  doc.products[0].name = '</script><img src=x onerror=alert(1)>';
  const html = exporter.buildPage({ data: model.publicData(doc, { assetUrl: () => 'a.svg' }), runtimeJs: 'var s="</script>";', css: '', fontCss: '' });
  assert.ok(!/<title>[^<]*<script/i.test(html));
  assert.ok(!html.includes('<img src=x'));
  const scripts = html.match(/<script/gi).length;
  assert.equal(scripts, 2, 'only the data block and the runtime block exist');
  const data = JSON.parse(html.match(/id="vcs-data">([\s\S]*?)<\/script>/)[1]);
  assert.equal(data.products[0].name, '</script><img src=x onerror=alert(1)>', 'data survives intact after parsing');
});

test('demo export adds noindex + watermark flag; final export has neither', async () => {
  const { doc } = model.masterProject();
  const demo = await build(doc, { demo: true });
  const final = await build(doc, { demo: false });
  assert.ok(demo.ok && final.ok);
  assert.match(demo.files[0].data, /noindex/);
  assert.match(demo.files[0].data, /"watermark":\{"enabled":true/);
  assert.doesNotMatch(final.files[0].data, /noindex/);
  assert.match(final.files[0].data, /"watermark":\{"enabled":false/);
});

test('leak scanner blocks private notes, internal project names and credentials', () => {
  const { doc } = model.masterProject({ name: 'CLIENTE-X borrador interno' });
  doc.products[0].internalNote = 'costo 1234 proveedor Z';
  const leaks = exporter.scanFiles([
    { name: 'a.html', data: '... costo 1234 proveedor Z ... CLIENTE-X borrador interno ... VCS.ed.S ...' },
    { name: 'b.js', data: 'const apiKey = "abcdef1234567890";' },
    { name: 'c.html', data: 'limpio' },
  ], doc);
  const whats = leaks.map((l) => l.what).join('|');
  assert.match(whats, /nota interna/);
  assert.match(whats, /nombre interno/);
  assert.match(whats, /VCS\.ed/);
  assert.match(whats, /credencial/);
  assert.ok(!leaks.some((l) => l.file === 'c.html'));
});

test('real runtime source contains nothing the scanner forbids', () => {
  const fs = require('fs'), path = require('path');
  const files = ['shared/util.js', 'shared/money.js', 'shared/cart.js', 'shared/whatsapp.js', 'runtime/render.js', 'runtime/live.js'].map((f) => ({ name: f, data: fs.readFileSync(path.join(__dirname, '../src', f), 'utf8') }))
    .concat([{ name: 'catalog.css', data: fs.readFileSync(path.join(__dirname, '../src/runtime/catalog.css'), 'utf8') }]);
  const { doc } = model.masterProject();
  assert.deepEqual(exporter.scanFiles(files, doc), []);
});

test('export is blocked by duplicate SKUs (unless previewing) and never contains hidden layers', async () => {
  const { doc } = model.masterProject();
  doc.products[1].sku = doc.products[0].sku;
  const blocked = await build(doc);
  assert.equal(blocked.ok, false);
  assert.ok(blocked.issues.some((i) => i.code === 'dup-sku'));
  const preview = await build(doc, { ignoreErrors: true });
  assert.equal(preview.ok, true);
  doc.products[1].sku = 'UNICO-1';
  const hidden = doc.artboards.mobile.layers.find((l) => l.name === 'Pie');
  hidden.visible = false; hidden.text = 'TEXTO-OCULTO-123';
  const ok = await build(doc);
  assert.ok(!ok.files[0].data.includes('TEXTO-OCULTO-123'));
});

test('zip package: right files, relative assets, public names only', async () => {
  const { doc } = model.masterProject({ name: 'Nombre interno secreto' });
  doc.settings.storeName = 'Tienda Pública';
  const r = await build(doc, { kind: 'zip' });
  assert.ok(r.ok, JSON.stringify(r.leaks));
  const names = zip.read(r.bytes).map((e) => e.name);
  ['index.html', 'catalog.json', 'DEPLOY.md', 'vercel.json'].forEach((n) => assert.ok(names.includes(n), n));
  assert.equal(names.filter((n) => n.startsWith('assets/')).length, 8);
  assert.equal(r.slug, 'tienda-publica');
  const html = new TextDecoder().decode(await zip.read(r.bytes).find((e) => e.name === 'index.html').read());
  assert.match(html, /assets\/[a-z0-9]+\.svg/);
  assert.ok(!html.includes('Nombre interno secreto'));
  assert.ok(!html.includes('data:image/svg+xml;base64'), 'zip keeps assets as files, not inline');
  const single = await build(doc, { kind: 'html' });
  assert.match(single.files[0].data, /data:image\/svg\+xml;base64,/);
});

// ---------- uploads ----------
test('sniffMime trusts bytes, not names: executables and html are rejected', () => {
  const b = (...a) => new Uint8Array(a);
  assert.equal(images.sniffMime(b(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0)), 'image/png');
  assert.equal(images.sniffMime(b(0xff, 0xd8, 0xff, 0xe0)), 'image/jpeg');
  assert.equal(images.sniffMime(new TextEncoder().encode('RIFF\0\0\0\0WEBPVP8 ')), 'image/webp');
  assert.equal(images.sniffMime(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>')), 'image/svg+xml');
  assert.equal(images.sniffMime(new TextEncoder().encode('MZ\x90\x00 this is an exe')), '');
  assert.equal(images.sniffMime(new TextEncoder().encode('<html><script>alert(1)</script></html>')), '');
  assert.equal(images.sniffMime(new TextEncoder().encode('wOF2....')), 'font/woff2');
});
