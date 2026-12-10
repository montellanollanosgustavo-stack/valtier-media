'use strict';
// Builds the single-file editor: valtier-catalog-studio.html (no dependencies, no network).
const fs = require('fs');
const path = require('path');

const read = (p) => fs.readFileSync(path.join(__dirname, p), 'utf8');

const RUNTIME = ['src/shared/util.js', 'src/shared/money.js', 'src/shared/cart.js', 'src/shared/whatsapp.js', 'src/runtime/render.js', 'src/runtime/live.js'];
const EDITOR = ['src/shared/model.js', 'src/editor/zip.js', 'src/editor/csv.js', 'src/editor/xlsx.js', 'src/editor/importer.js', 'src/editor/export.js',
  'src/editor/images.js', 'src/editor/db.js', 'src/editor/color.js', 'src/editor/palette-lib.js', 'src/editor/palette-scheme.js', 'src/editor/extract.js', 'src/editor/ui.js', 'src/editor/state.js', 'src/editor/canvas.js', 'src/editor/panels.js',
  'src/editor/dialogs.js', 'src/editor/products.js', 'src/editor/palette-ui.js', 'src/editor/main.js'];

// Safe to embed inside <script>: "</script" can never close the tag early.
const forScript = (s) => s.replace(/<\/script/gi, '<\\/script');

const runtimeSrc = RUNTIME.map(read).join('\n;\n');
const scripts = runtimeSrc + '\n;\n' + EDITOR.map(read).join('\n;\n');
const catalogCss = read('src/runtime/catalog.css');
const editorCss = read('src/editor/editor.css') + '\n' + read('src/editor/palette.css');

let html = read('src/editor/template.html');
const fill = (token, value) => { if (html.indexOf(token) === -1) throw new Error('Missing template token ' + token); html = html.replace(token, () => value); };
fill('/*__EDITOR_CSS__*/', editorCss);
fill('/*__CATALOG_CSS__*/', catalogCss);
fill('/*__RUNTIME_SRC__*/', forScript(runtimeSrc));
fill('/*__CATALOG_CSS_SRC__*/', catalogCss.replace(/<\/style/gi, '<\\/style'));
fill('/*__SCRIPTS__*/', forScript(scripts));

const out = path.join(__dirname, 'valtier-catalog-studio.html');
fs.writeFileSync(out, html);
console.log('Built ' + path.basename(out) + ' (' + (html.length / 1024).toFixed(0) + ' KB)');
