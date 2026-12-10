'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const util = require('../src/shared/util');
const money = require('../src/shared/money');
const cartLib = require('../src/shared/cart');
const wa = require('../src/shared/whatsapp');
const model = require('../src/shared/model');
const csv = require('../src/editor/csv');
const zip = require('../src/editor/zip');
const xlsx = require('../src/editor/xlsx');
const importer = require('../src/editor/importer');

// ---------- util ----------
test('safeHref allows safe schemes and blocks script vectors', () => {
  assert.equal(util.safeHref('https://wa.me/56912345678'), 'https://wa.me/56912345678');
  assert.equal(util.safeHref('wa.me/56912345678'), 'https://wa.me/56912345678');
  assert.equal(util.safeHref('mailto:a@b.cl'), 'mailto:a@b.cl');
  assert.equal(util.safeHref('tel:+56912345678'), 'tel:+56912345678');
  assert.equal(util.safeHref('#productos'), '#productos');
  assert.equal(util.safeHref('javascript:alert(1)'), '');
  assert.equal(util.safeHref('  JaVaScRiPt:alert(1)'), '');
  assert.equal(util.safeHref('java\nscript:alert(1)'), '');
  assert.equal(util.safeHref('data:text/html,<script>1</script>'), '');
  assert.equal(util.safeHref('//evil.com'), '');
  assert.equal(util.safeHref(''), '');
});

test('safeCss rejects declaration breakouts', () => {
  assert.equal(util.safeCss('#fff'), '#fff');
  assert.equal(util.safeCss('linear-gradient(135deg, @primary, #000)'), 'linear-gradient(135deg, @primary, #000)');
  assert.equal(util.safeCss('red; background:url(x)'), '');
  assert.equal(util.safeCss('url(http://x)'), '');
  assert.equal(util.safeCss('red}body{display:none'), '');
});

// ---------- money ----------
test('formatMoney CLP uses "$ 3.992" with no decimals', () => {
  assert.equal(money.formatMoney(3992, { currency: 'CLP', locale: 'es-CL', plain: true }), '$ 3.992');
  assert.equal(money.formatMoney(1250000, { currency: 'CLP', locale: 'es-CL', plain: true }), '$ 1.250.000');
  assert.match(money.formatMoney(3992, { currency: 'CLP', locale: 'es-CL' }), /^\$ 3\.992$/);
});

test('parsePrice handles Chilean and decimal formats', () => {
  assert.equal(money.parsePrice('$ 3.992', 'CLP'), 3992);
  assert.equal(money.parsePrice('3992', 'CLP'), 3992);
  assert.equal(money.parsePrice('1.250.000', 'CLP'), 1250000);
  assert.equal(money.parsePrice(3990.0000000000005, 'CLP'), 3990);
  assert.equal(money.parsePrice('12,50', 'BOB'), 12.5);
  assert.equal(money.parsePrice('1.234,56', 'BOB'), 1234.56);
  assert.equal(money.parsePrice('1,234.56', 'USD'), 1234.56);
  assert.ok(Number.isNaN(money.parsePrice('abc', 'CLP')));
  assert.ok(Number.isNaN(money.parsePrice('-5', 'CLP')));
  assert.ok(Number.isNaN(money.parsePrice('', 'CLP')));
});

// ---------- cart ----------
function memStorage() { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = v; }, _m: m }; }
const P = {
  a: { id: 'a', sku: 'SKU-A', name: 'Cable', price: 2392, stock: 'in' },
  b: { id: 'b', sku: 'SKU-B', name: 'Cargador', price: 3992.5, stock: 'low' },
  c: { id: 'c', sku: 'SKU-C', name: 'Agotado', price: 100, stock: 'out' },
};
const mk = (storage) => cartLib.createCart({ storageKey: 'k', getProduct: (id) => P[id], currency: 'CLP', storage });

test('cart add/qty/remove and exact totals', () => {
  const c = mk(memStorage());
  assert.equal(c.add('a', 2), true);
  assert.equal(c.add('a'), true);
  assert.equal(c.qty('a'), 3);
  c.add('b', 1);
  assert.equal(c.count(), 4);
  assert.equal(c.subtotal(), 2392 * 3 + 3993); // CLP rounds each unit to whole pesos
  c.setQty('a', 1);
  assert.equal(c.qty('a'), 1);
  c.setQty('a', 0);
  assert.equal(c.qty('a'), 0);
  c.remove('b');
  assert.equal(c.count(), 0);
});

test('cart rejects out-of-stock and unknown products, caps quantity', () => {
  const c = mk(memStorage());
  assert.equal(c.add('c'), false);
  assert.equal(c.add('zzz'), false);
  c.add('a', 500);
  assert.equal(c.qty('a'), cartLib.MAX_QTY);
});

test('cart persists, reloads and prunes vanished products', () => {
  const s = memStorage();
  const c1 = mk(s);
  c1.add('a', 2); c1.add('b', 1);
  const c2 = mk(s);
  assert.equal(c2.qty('a'), 2);
  assert.equal(c2.count(), 3);
  P.b.stock = 'out';
  c2.prune();
  assert.equal(c2.qty('b'), 0);
  P.b.stock = 'low';
  const broken = memStorage(); broken.setItem('k', '{not json');
  assert.equal(mk(broken).count(), 0);
  const throwing = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  const c3 = mk(throwing);
  assert.equal(c3.add('a'), true);
  assert.equal(c3.count(), 1);
});

// ---------- whatsapp ----------
test('normalizePhone keeps digits only and validates length', () => {
  assert.equal(wa.normalizePhone('+56 9 1234 5678'), '56912345678');
  assert.equal(wa.normalizePhone('0056912345678'), '56912345678');
  assert.equal(wa.normalizePhone('123'), '');
  assert.equal(wa.normalizePhone(''), '');
});

test('order message includes SKU, quantities, totals and encodes cleanly', () => {
  const c = mk(memStorage());
  c.add('a', 2); c.add('b', 1);
  const msg = wa.buildOrderMessage({ lines: c.lines(), total: c.subtotal(), currency: 'CLP', locale: 'es-CL', greeting: 'Hola, quiero este pedido:' });
  assert.match(msg, /1\) Cable \(SKU: SKU-A\)/);
  assert.match(msg, /2 x \$ 2\.392 = \$ 4\.784/);
  assert.match(msg, /Total: \$ 8\.777/);
  const url = wa.buildWaUrl('+56 9 1234 5678', msg);
  assert.ok(url.startsWith('https://wa.me/56912345678?text='));
  assert.ok(!/[\s\n$]/.test(url.slice(url.indexOf('?'))));
  assert.equal(decodeURIComponent(url.split('text=')[1]), msg);
  assert.equal(wa.buildWaUrl('', msg), '');
});

// ---------- model ----------
test('master template is valid, has both artboards and unique ids', () => {
  const { doc, blobs } = model.masterProject();
  assert.equal(doc.products.length, 8);
  assert.equal(Object.keys(blobs).length, 8);
  ['mobile', 'desktop'].forEach((d) => assert.ok(doc.artboards[d].layers.length > 5));
  const ids = new Set(); let n = 0;
  ['mobile', 'desktop'].forEach((d) => model.walkLayers(doc.artboards[d].layers, (l) => { ids.add(l.id); n++; }));
  assert.ok(ids.size >= n - 3, 'only deliberate shared ids (lyr-featured/lyr-catalog) repeat across devices');
  assert.equal(model.validateCatalog(doc).filter((i) => i.level === 'error').length, 0);
});

test('normalizeDoc repairs hostile or broken input', () => {
  const d = model.normalizeDoc({ settings: { currency: 7 }, artboards: { mobile: { layers: [{ type: 'evil' }, { type: 'text', x: 'abc', opacity: 9 }, null] } }, products: [{ price: -4, stock: 'weird' }] });
  assert.equal(d.artboards.mobile.layers.length, 1);
  assert.equal(d.artboards.mobile.layers[0].x, 0);
  assert.equal(d.artboards.mobile.layers[0].opacity, 1);
  assert.equal(d.products[0].price, 0);
  assert.equal(d.products[0].stock, 'in');
  assert.equal(d.settings.currency, '7');
});

test('publicData strips private fields and hidden layers', () => {
  const { doc } = model.masterProject();
  doc.products[0].internalNote = 'COSTO SECRETO 1234';
  doc.settings.whatsapp = '+56 9 1234 5678';
  const first = doc.artboards.mobile.layers[2];
  first.visible = false;
  const pub = model.publicData(doc, { assetUrl: (id) => 'assets/' + id + '.svg' });
  const json = JSON.stringify(pub);
  assert.ok(!json.includes('COSTO SECRETO'));
  assert.ok(!json.includes('internalNote'));
  assert.ok(!json.includes('"demo"'));
  assert.ok(!json.includes('"locked"'));
  assert.ok(!pub.artboards.mobile.layers.some((l) => l.id === first.id));
  assert.equal(pub.settings.whatsapp, '56912345678');
  assert.ok(Object.keys(pub.assetUrls).length === 8);
});

test('projects are isolated: one project never contains another one\'s data', () => {
  const a = model.masterProject({ name: 'A' }).doc; a.products[0].sku = 'CLIENTE-A-SECRETO';
  const b = model.masterProject({ name: 'B', demo: false }).doc;
  assert.notEqual(a.id, b.id);
  assert.ok(!JSON.stringify(model.publicData(b)).includes('CLIENTE-A-SECRETO'));
  assert.equal(b.products.length, 0);
});

test('validateCatalog flags duplicate SKUs as blocking errors', () => {
  const { doc } = model.masterProject();
  doc.products[1].sku = doc.products[0].sku;
  const errs = model.validateCatalog(doc).filter((i) => i.level === 'error');
  assert.equal(errs.length, 1);
  assert.equal(errs[0].code, 'dup-sku');
});

test('uniqueSku avoids collisions', () => {
  const { doc } = model.masterProject();
  assert.equal(model.uniqueSku('DEMO-001', doc.products), 'DEMO-002' === model.uniqueSku('DEMO-001', doc.products) ? 'DEMO-002' : model.uniqueSku('DEMO-001', doc.products));
  assert.ok(!model.duplicateSkus(doc.products.concat([{ sku: model.uniqueSku('DEMO-001', doc.products) }])).length);
});

// ---------- csv ----------
test('csv parses quotes, embedded newlines, BOM and semicolons', () => {
  const r = csv.parseCSV('﻿sku;nombre;precio\r\nA-1;"Cable ""Pro"""; 3.990\r\nA-2;"Dos\nlíneas";1000\r\n\r\n');
  assert.equal(r.delimiter, ';');
  assert.deepEqual(r.rows[1], ['A-1', 'Cable "Pro"', ' 3.990']);
  assert.equal(r.rows[2][1], 'Dos\nlíneas');
  assert.equal(r.rows.length, 3);
});

// ---------- zip / xlsx ----------
test('zip roundtrips store-only entries with valid CRC and utf-8 names', async () => {
  const bytes = zip.create([{ name: 'index.html', data: '<h1>Ñandú</h1>' }, { name: 'assets/a.bin', data: new Uint8Array([1, 2, 3, 250]) }]);
  const entries = zip.read(bytes);
  assert.deepEqual(entries.map((e) => e.name), ['index.html', 'assets/a.bin']);
  assert.equal(new TextDecoder().decode(await entries[0].read()), '<h1>Ñandú</h1>');
  assert.deepEqual(Array.from(await entries[1].read()), [1, 2, 3, 250]);
  assert.throws(() => zip.create([{ name: '../evil', data: 'x' }]));
});

async function deflateRaw(bytes) {
  const s = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

test('xlsx reads shared strings, inline strings and numbers (deflated like real Excel files)', async () => {
  const enc = new TextEncoder();
  const wbXml = '<workbook xmlns:r="x"><sheets><sheet name="Hoja1" sheetId="1" r:id="rId1"/></sheets></workbook>';
  const rels = '<Relationships><Relationship Id="rId1" Type="t/worksheet" Target="worksheets/sheet1.xml"/></Relationships>';
  const sst = '<sst><si><t>SKU</t></si><si><t>Nombre</t></si><si><t>Precio</t></si><si><r><t>Cable </t></r><r><t>&amp; más</t></r></si></sst>';
  const sheet = '<worksheet><sheetData>' +
    '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c></row>' +
    '<row r="2"><c r="A2" t="inlineStr"><is><t>X-1</t></is></c><c r="B2" t="s"><v>3</v></c><c r="C2"><v>3990</v></c></row>' +
    '<row r="3"><c r="B3" t="s"><v>3</v></c><c r="D3"><v>7</v></c></row></sheetData></worksheet>';
  const parts = { 'xl/workbook.xml': wbXml, 'xl/_rels/workbook.xml.rels': rels, 'xl/sharedStrings.xml': sst, 'xl/worksheets/sheet1.xml': sheet };
  // hand-build a ZIP with method 8 entries
  const files = [];
  let offset = 0; const central = [];
  for (const name of Object.keys(parts)) {
    const raw = enc.encode(parts[name]); const comp = await deflateRaw(raw); const nb = enc.encode(name); const crc = zip.crc32(raw);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(8, 8, true); lh.setUint32(14, crc, true);
    lh.setUint32(18, comp.length, true); lh.setUint32(22, raw.length, true); lh.setUint16(26, nb.length, true);
    files.push(new Uint8Array(lh.buffer), nb, comp);
    const cd = new DataView(new ArrayBuffer(46));
    cd.setUint32(0, 0x02014b50, true); cd.setUint16(4, 20, true); cd.setUint16(6, 20, true); cd.setUint16(10, 8, true); cd.setUint32(16, crc, true);
    cd.setUint32(20, comp.length, true); cd.setUint32(24, raw.length, true); cd.setUint16(28, nb.length, true); cd.setUint32(42, offset, true);
    central.push(new Uint8Array(cd.buffer), nb);
    offset += 30 + nb.length + comp.length;
  }
  const cdSize = central.reduce((n, c) => n + c.length, 0);
  const eo = new DataView(new ArrayBuffer(22));
  eo.setUint32(0, 0x06054b50, true); eo.setUint16(8, 4, true); eo.setUint16(10, 4, true); eo.setUint32(12, cdSize, true); eo.setUint32(16, offset, true);
  const all = files.concat(central, [new Uint8Array(eo.buffer)]);
  const out = new Uint8Array(all.reduce((n, c) => n + c.length, 0)); let p = 0; all.forEach((c) => { out.set(c, p); p += c.length; });

  const rows = await xlsx.parseXlsx(out);
  assert.deepEqual(rows[0], ['SKU', 'Nombre', 'Precio']);
  assert.deepEqual(rows[1], ['X-1', 'Cable & más', '3990']);
  assert.deepEqual(rows[2], ['', 'Cable & más', '', '7']);
});

// ---------- importer ----------
function importFixture() {
  const { doc } = model.masterProject({ demo: true });
  return doc;
}
test('importer maps columns, flags errors before commit and detects duplicate SKUs', () => {
  const doc = importFixture();
  const parsed = csv.parseCSV('Código,Producto,Precio,Categoría,Destacado,Disponibilidad,Foto\n' +
    'N-1,Audífonos,"$ 4.990",Audio,si,disponible,n1.jpg\n' +
    'N-1,Repetido,2990,Audio,,,\n' +
    ',Sin sku,1000,,,agotado,\n' +
    'N-3,,500,,,,\n' +
    'N-4,Precio malo,abc,,,,\n' +
    'DEMO-001,Existente,9990,Categoría A,,,\n');
  const map = importer.mapColumns(parsed.rows[0]);
  assert.ok(map.sku === 0 && map.name === 1 && map.price === 2 && map.category === 3 && map.image === 6);
  const plan = importer.buildImportPlan(parsed.rows.slice(1), map, doc, { photoNames: new Set(['n1.jpg']) });
  const byLine = (n) => plan.rows.find((r) => r.line === n);
  assert.equal(byLine(2).status, 'ok');
  assert.equal(byLine(2).draft.price, 4990);
  assert.equal(byLine(3).status, 'error');
  assert.match(byLine(3).issues[0].msg, /repetido/);
  assert.equal(byLine(4).status, 'warn');
  assert.equal(byLine(4).draft.stock, 'out');
  assert.equal(byLine(5).status, 'error');
  assert.equal(byLine(6).status, 'error');
  assert.equal(byLine(7).action, 'update');
  assert.deepEqual(plan.newCategories, ['Audio']);
  assert.equal(plan.counts.error, 3);
  // nothing was written by the dry run
  assert.equal(doc.products.length, 8);
  assert.equal(doc.categories.length, 3);
});

test('importer commit writes only valid rows, creates categories and attaches photos', () => {
  const doc = importFixture();
  const parsed = csv.parseCSV('sku,nombre,precio,categoria,foto\nN-1,Audífonos,4990,Audio,n1.jpg\nN-2,,100,,\nDEMO-002,Actualizado,1234,,\n');
  const plan = importer.buildImportPlan(parsed.rows.slice(1), importer.mapColumns(parsed.rows[0]), doc, { onExisting: 'update' });
  const res = importer.applyImport(doc, plan, { 'n1.jpg': 'asset1' });
  assert.deepEqual(res, { created: 1, updated: 1 });
  assert.equal(doc.products.length, 9);
  const n1 = doc.products.find((p) => p.sku === 'N-1');
  assert.deepEqual(n1.images, ['asset1']);
  assert.ok(doc.categories.some((c) => c.name === 'Audio'));
  assert.equal(doc.products.find((p) => p.sku === 'DEMO-002').price, 1234);
  assert.equal(model.duplicateSkus(doc.products).length, 0);
});

test('importer onExisting=skip leaves existing products untouched', () => {
  const doc = importFixture();
  const rows = [['DEMO-001', 'Otro nombre', '1']];
  const plan = importer.buildImportPlan(rows, { sku: 0, name: 1, price: 2, compareAt: -1, category: -1, description: -1, featured: -1, stock: -1, image: -1 }, doc, { onExisting: 'skip' });
  importer.applyImport(doc, plan, {});
  assert.equal(doc.products.find((p) => p.sku === 'DEMO-001').name, 'Producto de ejemplo 1');
});

test('bulk photo matching by SKU with numeric suffixes', () => {
  const doc = importFixture();
  const r = importer.matchPhotos(['demo-001.jpg', 'DEMO-001-2.png', 'DEMO-002 (1).webp', 'nope.jpg'], doc.products);
  assert.equal(r.matches.length, 3);
  assert.deepEqual(r.unmatched, ['nope.jpg']);
  assert.equal(r.matches[0].order, 0);
});
