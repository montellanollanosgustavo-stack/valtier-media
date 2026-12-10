'use strict';
// Builds a ready-to-publish demo site (the exact package "Exportar para cliente" makes) from the master template.
//   node tools/export-demo.js <outDir> [paletteName]
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const req = (p) => require(path.join(root, p));

req('src/shared/util'); req('src/shared/money'); req('src/shared/cart'); req('src/shared/whatsapp');
const model = req('src/shared/model');
req('src/editor/zip'); req('src/editor/color'); const lib = req('src/editor/palette-lib'); const sch = req('src/editor/palette-scheme');
const exporter = req('src/editor/export');

const out = path.resolve(process.argv[2] || path.join(root, 'demo-site'));
const paletteName = process.argv[3] || 'Costa amalfitana';
const RUNTIME = ['shared/util.js', 'shared/money.js', 'shared/cart.js', 'shared/whatsapp.js', 'runtime/render.js', 'runtime/live.js'];

(async () => {
  const { doc, blobs } = model.masterProject({ name: 'Demo del catálogo' });
  doc.settings.storeName = 'Tienda Demo';
  doc.settings.title = 'Tienda Demo · Catálogo';
  doc.settings.description = 'Demostración de catálogo con carrito y pedido por WhatsApp.';
  const pal = lib.PALETTES.find((p) => p.name === paletteName) || lib.PALETTES[0];
  sch.applyToDoc(doc, sch.balanced(pal.colors));
  const runtimeJs = RUNTIME.map((f) => fs.readFileSync(path.join(root, 'src', f), 'utf8')).join('\n;\n');
  const css = fs.readFileSync(path.join(root, 'src/runtime/catalog.css'), 'utf8');
  const readAsset = async (id) => ({ bytes: new Uint8Array(await blobs[id].arrayBuffer()), mime: doc.assets[id].mime });
  const res = await exporter.buildExport(doc, readAsset, { kind: 'zip', demo: true, runtimeJs, css });
  if (!res.ok) { console.error('Export bloqueado:', JSON.stringify(res.leaks || res.issues)); process.exit(1); }
  fs.rmSync(out, { recursive: true, force: true });
  res.files.forEach((f) => {
    const dest = path.join(out, f.name);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, typeof f.data === 'string' ? f.data : Buffer.from(f.data));
  });
  console.log('Demo lista en ' + out + ' (' + res.files.length + ' archivos, paleta «' + pal.name + '»)');
})();
