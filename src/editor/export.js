(function (root) {
  'use strict';
  const VCS = (root.VCS = root.VCS || {});
  const util = VCS.util || (typeof require !== 'undefined' ? require('../shared/util') : null);
  const model = VCS.model || (typeof require !== 'undefined' ? require('../shared/model') : null);
  const zip = VCS.zip || (typeof require !== 'undefined' ? require('./zip') : null);

  const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/svg+xml': 'svg', 'font/woff2': 'woff2', 'font/woff': 'woff', 'font/ttf': 'ttf', 'font/otf': 'otf' };

  const escHtml = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const jsonForScript = (o) => JSON.stringify(o).replace(/</g, '\\u003c').split(String.fromCharCode(0x2028)).join('\\u2028').split(String.fromCharCode(0x2029)).join('\\u2029');

  function b64(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return typeof btoa === 'function' ? btoa(s) : Buffer.from(s, 'binary').toString('base64');
  }

  // One self-contained page: styles, runtime, data. Editor code is never part of it.
  function buildPage(p) {
    const d = p.data;
    const s = d.settings;
    const wa = s.whatsapp;
    const noscript = '<noscript><p style="font:16px system-ui,sans-serif;padding:24px">Este catálogo necesita JavaScript para mostrar los productos.' +
      (wa ? ' Puedes escribirnos por <a href="https://wa.me/' + escHtml(wa) + '">WhatsApp</a>.' : '') + '</p></noscript>';
    const bg = util.safeCss(d.theme.colors.bg) || '#ffffff';
    return '<!doctype html>\n<html lang="' + escHtml(s.lang || 'es') + '">\n<head>\n<meta charset="utf-8">\n' +
      '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n' +
      '<title>' + escHtml(s.title || s.storeName) + '</title>\n' +
      (s.description ? '<meta name="description" content="' + escHtml(s.description) + '">\n' : '') +
      '<meta name="theme-color" content="' + escHtml(util.safeCss(d.theme.colors.primary) || '#17245F') + '">\n' +
      (p.noindex ? '<meta name="robots" content="noindex,nofollow">\n' : '') +
      '<style>html{background:' + bg + '}body{margin:0}\n' + p.css + '\n' + (p.fontCss || '') + '</style>\n</head>\n<body>\n' +
      '<div id="vcs-root"></div>\n' + noscript + '\n' +
      '<script type="application/json" id="vcs-data">' + jsonForScript(d) + '</script>\n' +
      '<script>' + String(p.runtimeJs).replace(/<\/script/gi, '<\\/script') + '\n' +
      'VCS.live.mount(document.getElementById("vcs-root"),JSON.parse(document.getElementById("vcs-data").textContent));</script>\n</body>\n</html>\n';
  }

  // Heuristics that must never match anything inside a customer package.
  const FORBIDDEN = [
    [/\bVCS\.ed\b/, 'código del editor (VCS.ed)'],
    [/indexedDB/i, 'acceso a IndexedDB del estudio'],
    [/internalNote/, 'campo privado internalNote'],
    [/Plantilla maestra/, 'nombre de la plantilla maestra'],
    [/valtier-catalog-studio/i, 'referencia al archivo del estudio'],
    [/sk_live_[0-9a-zA-Z]{10,}/, 'clave secreta tipo Stripe'],
    [/AKIA[0-9A-Z]{16}/, 'clave tipo AWS'],
    [/eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/, 'token JWT'],
    [/(api[_-]?key|secret|password|passwd)["']?\s*[:=]\s*["'][^"']{8,}["']/i, 'posible credencial'],
  ];

  function scanFiles(files, doc) {
    const findings = [];
    const privateStrings = [];
    doc.products.forEach((p) => { if (p.internalNote && p.internalNote.trim().length >= 3) privateStrings.push([p.internalNote.trim(), 'nota interna de «' + (p.name || p.sku) + '»']); });
    const title = doc.settings.title || doc.settings.storeName;
    if (doc.name && doc.name !== title && doc.name !== doc.settings.storeName && doc.name.length >= 4) privateStrings.push([doc.name, 'nombre interno del proyecto']);
    files.forEach((f) => {
      if (typeof f.data !== 'string') return;
      FORBIDDEN.forEach((rule) => { const m = rule[0].exec(f.data); if (m) findings.push({ file: f.name, what: rule[1], sample: m[0].slice(0, 40) }); });
      privateStrings.forEach((ps) => { if (f.data.indexOf(ps[0]) !== -1) findings.push({ file: f.name, what: ps[1], sample: ps[0].slice(0, 40) }); });
    });
    return findings;
  }

  function deployDoc(name, demo) {
    return '# Publicar el catálogo «' + name.replace(/[#`*_<>]/g, '') + '»\n\n' +
      'Esta carpeta ya es el sitio completo. No necesita servidor ni base de datos.\n\n' +
      '- `index.html`: el catálogo (diseño, productos, carrito y pedido por WhatsApp).\n' +
      '- `assets/`: fotos y fuentes.\n' +
      '- `catalog.json`: datos públicos del catálogo (referencia).\n' +
      '- `vercel.json`: cabeceras de seguridad' + (demo ? ' y bloqueo de buscadores (es una demo)' : '') + '.\n\n' +
      '## Opción 1: Vercel\n\n' +
      '1. Instala Node.js desde https://nodejs.org (una sola vez).\n' +
      '2. Abre una terminal dentro de esta carpeta.\n' +
      '3. Ejecuta `npx vercel` (la primera vez pide iniciar sesión) y acepta los valores por defecto.\n' +
      '4. Vercel entrega una URL. Para una URL estable y pública: `npx vercel --prod`.\n\n' +
      'Si la URL pide iniciar sesión, desactiva «Deployment Protection» en el proyecto (Settings) o publica con `--prod`.\n\n' +
      '## Retirar o revocar una demo\n\n' +
      'Vercel no hace caducar los despliegues solo. Cuando termine la demo, elimina el proyecto desde el panel (Settings, Delete Project) o con `npx vercel remove <nombre-del-proyecto>`. El link deja de funcionar al instante.\n\n' +
      '## Opción 2: otro hosting\n\n' +
      'Sube el contenido de esta carpeta tal cual a Netlify, GitHub Pages o cualquier hosting estático. También funciona abriendo `index.html` con doble clic.\n\n' +
      '## Cambios\n\nPide los cambios a la agencia: se editan en el estudio y se entrega una carpeta nueva.\n';
  }

  function vercelJson(demo) {
    const headers = [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    ];
    if (demo) headers.push({ key: 'X-Robots-Tag', value: 'noindex, nofollow' });
    return JSON.stringify({ cleanUrls: true, headers: [{ source: '/(.*)', headers }] }, null, 2) + '\n';
  }

  /**
   * doc: project document. readAsset(id) -> Promise<{bytes:Uint8Array, mime:string}>
   * opts: { kind:'html'|'zip', demo:boolean, runtimeJs, css }
   * Never throws for validation problems: returns { ok:false, issues } so the UI can show them first.
   */
  async function buildExport(doc, readAsset, opts) {
    const issues = model.validateCatalog(doc);
    if (!opts.ignoreErrors && issues.some((i) => i.level === 'error')) return { ok: false, issues, leaks: [] };
    const kind = opts.kind === 'zip' ? 'zip' : 'html';
    const used = model.usedAssetIds(doc);
    const loaded = {};
    for (const id of used) loaded[id] = await readAsset(id);
    const urls = {};
    used.forEach((id) => {
      const a = loaded[id];
      if (!a) return;
      urls[id] = kind === 'html' ? 'data:' + a.mime + ';base64,' + b64(a.bytes) : 'assets/' + id + '.' + (EXT[a.mime] || 'bin');
    });
    const data = model.publicData(doc, { assetUrl: (id) => urls[id] || '', watermark: opts.demo ? true : false });
    const fontCss = VCS.render ? VCS.render.fontFaceCss(data) : '';
    const html = buildPage({ data, runtimeJs: opts.runtimeJs, css: opts.css, fontCss, noindex: !!opts.demo });
    const publicName = doc.settings.title || doc.settings.storeName || 'Catálogo';
    const slug = util.slug(publicName, 'catalogo');
    const files = [{ name: kind === 'html' ? slug + '.html' : 'index.html', data: html }];
    if (kind === 'zip') {
      used.forEach((id) => { const a = loaded[id]; if (a) files.push({ name: 'assets/' + id + '.' + (EXT[a.mime] || 'bin'), data: a.bytes }); });
      files.push({ name: 'catalog.json', data: JSON.stringify(data, null, 2) });
      files.push({ name: 'DEPLOY.md', data: deployDoc(publicName, !!opts.demo) });
      files.push({ name: 'vercel.json', data: vercelJson(!!opts.demo) });
    }
    const leaks = scanFiles(files, doc);
    if (leaks.length) return { ok: false, issues, leaks };
    return { ok: true, issues, leaks: [], files, slug, kind, bytes: kind === 'zip' ? zip.create(files) : null };
  }

  const exporter = { EXT, buildPage, scanFiles, buildExport, deployDoc, vercelJson, b64, escHtml };
  VCS.exporter = exporter;
  if (typeof module !== 'undefined' && module.exports) module.exports = exporter;
})(typeof window !== 'undefined' ? window : globalThis);
