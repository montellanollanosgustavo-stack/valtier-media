(function (root) {
  'use strict';
  const VCS = (root.VCS = root.VCS || {});
  const ED = VCS.ed, S = ED.S, ui = VCS.ui, h = ui.h, util = VCS.util, model = VCS.model, D = VCS.dialogs, C = ED.canvas;
  const doc = root.document;
  const $ = (id) => doc.getElementById(id);

  // ---------- commands ----------
  const mod = /Mac|iPhone|iPad/.test(root.navigator.platform || '') ? '⌘' : 'Ctrl+';
  const sel = () => S.sel.length > 0;
  const addBlock = (type) => {
    const ab = ED.artboard();
    const bottom = ED.layers().reduce((m, l) => Math.max(m, l.y + (l.h || 0)), 0);
    const w = ab.width - (S.device === 'mobile' ? 32 : 160);
    const props = type === 'products'
      ? { x: (ab.width - w) / 2, y: bottom + 24, w, h: 400, columns: S.device === 'mobile' ? 2 : 4, gap: S.device === 'mobile' ? 12 : 20, source: 'all', name: 'Productos' }
      : { x: S.device === 'mobile' ? 0 : (ab.width - w) / 2, y: bottom + 24, w: S.device === 'mobile' ? ab.width : w, h: 44, padX: S.device === 'mobile' ? 16 : 0, wrap: S.device !== 'mobile', name: 'Categorías' };
    ED.addLayer(type, props);
    ED.canvas.scrollToLayer(S.sel[0]);
  };
  const CMD = {
    projects: () => D.projects(), save: () => ED.saveNow().then(() => ED.toast('Guardado')), versions: () => D.versions(),
    preview: () => D.preview(), export: () => D.exportDialog(), help: () => D.help(),
    backup: async () => D.download(await ED.exportProjectFile(), util.slug(S.doc.name) + '.vcs.json', 'application/json'),
    undo: () => ED.undo(), redo: () => ED.redo(), duplicate: () => ED.duplicateSelection(), delete: () => ED.deleteSelection(),
    copy: () => ED.copy(), paste: () => ED.paste(),
    selectAll: () => ED.select(ED.scope().filter((l) => l.visible !== false && !l.locked).map((l) => l.id), { keepEnter: true }), deselect: () => ED.select([]),
    group: () => ED.group(), ungroup: () => ED.ungroup(),
    front: () => ED.reorder('front'), forward: () => ED.reorder('forward'), backward: () => ED.reorder('backward'), back: () => ED.reorder('back'),
    hide: () => S.sel.forEach((id) => ED.toggle(id, 'visible')), lock: () => S.sel.forEach((id) => ED.toggle(id, 'locked')),
    text: () => ED.emit('tool', 'text'), rect: () => ED.emit('tool', 'rect'), btn: () => ED.emit('tool', 'button'), image: () => ED.emit('tool', 'image'),
    products: () => addBlock('products'), categories: () => addBlock('categories'),
    zoomIn: () => C.zoomBy(1.25), zoomOut: () => C.zoomBy(0.8), fit: () => C.fit(), actual: () => C.actual(),
    snap: () => { S.snap = !S.snap; $('z-snap').classList.toggle('on', S.snap); $('z-snap').setAttribute('aria-pressed', S.snap ? 'true' : 'false'); },
    newProduct: () => { ED.setTab('products'); ED.addProduct(); }, importProducts: () => { ED.setTab('products'); VCS.productsUI.openImport(); }, bulkPhotos: () => { ED.setTab('products'); VCS.productsUI.openBulkPhotos(); },
    copyToDesktop: () => ED.copyDevice('mobile', 'desktop'), copyToMobile: () => ED.copyDevice('desktop', 'mobile'),
    palettes: () => ED.setTab('palettes'),
    applyPalette: () => { ED.setTab('palettes'); VCS.paletteUI.doApply(); },
    remix: () => { ED.setTab('palettes'); VCS.paletteUI.doRemix(); },
  };
  const MENUS = [
    ['Archivo', [['Proyectos y plantillas…', 'projects'], ['Guardar', 'save', mod + 'S'], ['Versiones…', 'versions'], ['Descargar respaldo del proyecto', 'backup'], '-', ['Vista cliente', 'preview'], ['Exportar para cliente…', 'export']]],
    ['Edición', [['Deshacer', 'undo', mod + 'Z'], ['Rehacer', 'redo', mod + '⇧Z'], '-', ['Copiar', 'copy', mod + 'C'], ['Pegar', 'paste', mod + 'V'], ['Duplicar', 'duplicate', mod + 'D'], ['Eliminar', 'delete', '⌫'], '-', ['Seleccionar todo', 'selectAll', mod + 'A'], ['Deseleccionar', 'deselect', 'Esc']]],
    ['Capa', [['Nuevo texto', 'text', 'T'], ['Nuevo rectángulo', 'rect', 'U'], ['Nuevo botón', 'btn', 'B'], ['Nueva imagen…', 'image', 'I'], ['Bloque de productos', 'products'], ['Navegación de categorías', 'categories'], '-', ['Agrupar', 'group', mod + 'G'], ['Desagrupar', 'ungroup', mod + '⇧G'], '-', ['Traer al frente', 'front', mod + '⇧]'], ['Traer adelante', 'forward', mod + ']'], ['Enviar atrás', 'backward', mod + '['], ['Enviar al fondo', 'back', mod + '⇧['], '-', ['Mostrar u ocultar', 'hide', mod + '⇧H'], ['Bloquear o desbloquear', 'lock', mod + '⇧L']]],
    ['Color', [['Paletas de colores…', 'palettes'], ['Aplicar colores', 'applyPalette'], ['Remix de colores', 'remix', '⇧R']]],
    ['Productos', [['Nuevo producto', 'newProduct'], ['Importar CSV/XLSX…', 'importProducts'], ['Fotos en lote…', 'bulkPhotos']]],
    ['Vista', [['Acercar', 'zoomIn', mod + '+'], ['Alejar', 'zoomOut', mod + '−'], ['Ajustar a la pantalla', 'fit', mod + '0'], ['Tamaño real', 'actual', mod + '1'], '-', ['Guías inteligentes', 'snap'], '-', ['Copiar diseño móvil → escritorio', 'copyToDesktop'], ['Copiar diseño escritorio → móvil', 'copyToMobile']]],
    ['Ayuda', [['Atajos de teclado', 'help', '?']]],
  ];

  function buildMenus() {
    const nav = $('menus');
    let open = null;
    const closeAll = () => { nav.querySelectorAll('.menu').forEach((m) => { m.hidden = true; }); nav.querySelectorAll('.menu-btn').forEach((b) => b.setAttribute('aria-expanded', 'false')); open = null; };
    MENUS.forEach((m) => {
      const menu = h('div', { class: 'menu', role: 'menu', hidden: true }, m[1].map((it) => it === '-' ? h('hr') : h('button', { type: 'button', role: 'menuitem', onclick: () => { closeAll(); CMD[it[1]](); } }, h('span', { text: it[0] }), it[2] ? h('kbd', { text: it[2] }) : null)));
      const btn = h('button', { type: 'button', class: 'menu-btn', 'aria-haspopup': 'true', 'aria-expanded': 'false', text: m[0], onclick: (e) => { e.stopPropagation(); const was = open === menu; closeAll(); if (!was) { menu.hidden = false; btn.setAttribute('aria-expanded', 'true'); open = menu; } }, onmouseenter: () => { if (open && open !== menu) { closeAll(); menu.hidden = false; btn.setAttribute('aria-expanded', 'true'); open = menu; } } });
      nav.appendChild(h('div', { class: 'menu-root' }, btn, menu));
    });
    doc.addEventListener('click', closeAll);
    doc.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeAll(); });
  }

  const TOOLS = [['move', 'move', 'Mover (V)'], ['text', 'text', 'Texto (T)'], ['rect', 'rect', 'Rectángulo (U)'], ['button', 'button', 'Botón (B)'], ['image', 'image', 'Imagen (I)'], ['hand', 'hand', 'Mano (H o Espacio)']];
  function buildTools() {
    const box = $('tools');
    TOOLS.forEach((t) => box.appendChild(h('button', { type: 'button', 'data-tool': t[0], title: t[2], 'aria-label': t[2], 'aria-pressed': t[0] === 'move' ? 'true' : 'false', class: t[0] === 'move' ? 'on' : '', html: ui.icon(t[1]), onclick: () => ED.emit('tool', t[0]) })));
    box.appendChild(h('span', { class: 'tools-sep' }));
    box.appendChild(h('button', { type: 'button', title: 'Bloque de productos', 'aria-label': 'Añadir bloque de productos', html: ui.icon('products'), onclick: CMD.products }));
    box.appendChild(h('button', { type: 'button', title: 'Navegación de categorías', 'aria-label': 'Añadir navegación de categorías', html: ui.icon('tag'), onclick: CMD.categories }));
    box.appendChild(h('span', { class: 'tools-sep' }));
    box.appendChild(h('button', { type: 'button', id: 'tool-palette', title: 'Paletas de colores (aplicar y remix)', 'aria-label': 'Abrir paletas de colores', html: ui.icon('palette'), onclick: CMD.palettes }));
    ED.on('tool-changed', () => box.querySelectorAll('button[data-tool]').forEach((b) => { const on = b.dataset.tool === S.tool; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }));
    // the image tool opens the file picker immediately, then returns to Move
    ED.on('tool', (t) => { if (t === 'image') { S.tool = 'move'; pickImage({}); ED.emit('tool-changed'); } });
  }

  function buildLayersFoot() {
    const f = $('layers-foot');
    [['group', 'Agrupar (Ctrl+G)', CMD.group], ['copy', 'Duplicar (Ctrl+D)', CMD.duplicate], ['up', 'Subir capa', CMD.forward], ['down', 'Bajar capa', CMD.backward], ['trash', 'Eliminar (Supr)', CMD.delete]]
      .forEach((b) => f.appendChild(ui.ibtn(b[0], b[2], b[1])));
  }

  // ---------- file pickers ----------
  let imageCtx = {};
  function pickImage(c) { imageCtx = c || {}; $('file-image').click(); }
  async function viewCenter() {
    const vp = $('viewport'), br = $('board').getBoundingClientRect(), vr = vp.getBoundingClientRect();
    const cx = (vr.left + vr.width / 2 - br.left) / S.zoom, cy = (vr.top + vr.height / 2 - br.top) / S.zoom;
    return { x: util.clamp(cx, 0, ED.artboard().width), y: util.clamp(cy, 0, ED.boardHeight()) };
  }
  async function placeImages(files, at) {
    let n = 0;
    for (const f of files) {
      try {
        const id = await ED.importImage(f, { maxDim: 2000 });
        const a = ED.assets.get(id), ab = ED.artboard();
        const w = Math.min(320, ab.width - 32), hgt = Math.round(w * (a.h / a.w || 1) * 10) / 10;
        const pos = at || await viewCenter();
        const abs = S.enter ? ED.absPos(S.enter) : { x: 0, y: 0 };
        ED.addLayer('image', { assetId: id, name: f.name.replace(/\.[^.]+$/, ''), alt: f.name.replace(/\.[^.]+$/, ''), w, h: hgt, x: Math.round(pos.x - w / 2 - abs.x + n * 16), y: Math.round(pos.y - hgt / 2 - abs.y + n * 16) });
        n++;
      } catch (e) { D.alert(e.message); }
    }
  }
  function wireFiles() {
    $('file-image').addEventListener('change', async (e) => {
      const files = Array.from(e.target.files); e.target.value = '';
      if (!files.length) return;
      const c = imageCtx; imageCtx = {};
      if (c.layerId) {
        try {
          const id = await ED.importImage(files[0], { maxDim: 2000 });
          ED.setProps([c.layerId], (l) => ({ assetId: id, alt: l.alt || files[0].name.replace(/\.[^.]+$/, '') }), 'img-replace');
          ED.emit('doc', { rebuild: true });
        } catch (err) { D.alert(err.message); }
      } else placeImages(files);
    });
    $('file-font').addEventListener('change', async (e) => {
      const f = e.target.files[0]; e.target.value = '';
      if (!f) return;
      try {
        const id = await ED.importFont(f);
        const key = 'cf_' + util.uid('').replace(/[^a-z0-9]/gi, '');
        ED.commit('Subir fuente', (d) => { d.theme.customFonts[key] = { name: f.name.replace(/\.[^.]+$/, ''), assetId: id }; });
        VCS.panels.renderBrand();
        ED.toast('Fuente añadida: elígela en Títulos o Texto');
      } catch (err) { D.alert(err.message); }
    });
    ED.on('pick-image', (c) => pickImage(c));
    ED.on('replace-image', (id) => pickImage({ layerId: id }));
    ED.on('pick-font', () => $('file-font').click());
    // product photos
    const pin = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml', multiple: true, hidden: true });
    doc.body.appendChild(pin);
    let pctx = null;
    ED.on('pick-product-images', (c) => { pctx = c; pin.click(); });
    pin.addEventListener('change', async () => {
      const files = Array.from(pin.files); pin.value = '';
      if (!files.length || !pctx) return;
      const c = pctx; pctx = null;
      const ids = [];
      for (const f of files) { try { ids.push(await ED.importImage(f, { maxDim: 1600 })); } catch (err) { D.alert(err.message); } }
      if (ids.length) { ED.updateProduct(c.productId, (p) => ({ images: p.images.concat(ids) }), 'pimgs'); if (c.done) c.done(); }
    });
    // drag & drop images onto the canvas
    const vp = $('viewport');
    vp.addEventListener('dragover', (e) => { if (e.dataTransfer && Array.from(e.dataTransfer.types || []).indexOf('Files') !== -1) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
    vp.addEventListener('drop', (e) => {
      const files = Array.from((e.dataTransfer && e.dataTransfer.files) || []).filter((f) => /^image\//.test(f.type) || /\.(png|jpe?g|webp|gif|svg)$/i.test(f.name));
      if (!files.length) return;
      e.preventDefault();
      const br = $('board').getBoundingClientRect();
      const at = { x: (e.clientX - br.left) / S.zoom, y: (e.clientY - br.top) / S.zoom };
      const target = doc.elementsFromPoint(e.clientX, e.clientY).map((el) => el.closest && el.closest('.vcs-image')).find(Boolean);
      if (target && target.dataset.lid && ED.layer(target.dataset.lid)) pickDrop(target.dataset.lid, files[0]); else placeImages(files, at);
    });
    async function pickDrop(layerId, file) {
      try { const id = await ED.importImage(file, { maxDim: 2000 }); ED.setProps([layerId], { assetId: id }, 'img-replace'); ED.emit('doc', { rebuild: true }); } catch (err) { D.alert(err.message); }
    }
  }

  // ---------- chrome ----------
  function wireChrome() {
    $('dev-mobile').innerHTML = ui.icon('mobile') + '<span>Móvil</span>';
    $('dev-desktop').innerHTML = ui.icon('desktop') + '<span>Escritorio</span>';
    $('btn-undo').innerHTML = ui.icon('undo'); $('btn-redo').innerHTML = ui.icon('redo');
    doc.querySelectorAll('.devsw button').forEach((b) => b.addEventListener('click', () => ED.setDevice(b.dataset.dev)));
    $('btn-undo').addEventListener('click', ED.undo); $('btn-redo').addEventListener('click', ED.redo);
    $('btn-save').addEventListener('click', CMD.save); $('btn-preview').addEventListener('click', CMD.preview); $('btn-export').addEventListener('click', CMD.export);
    $('z-in').addEventListener('click', CMD.zoomIn); $('z-out').addEventListener('click', CMD.zoomOut); $('zoom-label').addEventListener('click', CMD.fit); $('z-snap').addEventListener('click', CMD.snap);
    $('doc-name').addEventListener('click', async () => { const n = await D.prompt('Nombre del proyecto', S.doc.name, { title: 'Renombrar proyecto' }); if (n) ED.renameProject(n); });
    doc.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => ED.setTab(b.dataset.tab)));

    const syncChrome = () => {
      $('btn-undo').disabled = !ED.canUndo(); $('btn-redo').disabled = !ED.canRedo();
      doc.querySelectorAll('.devsw button').forEach((b) => { const on = b.dataset.dev === S.device; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      $('doc-name').textContent = S.doc ? S.doc.name : '';
    };
    const syncTab = () => {
      doc.querySelectorAll('.tabs button').forEach((b) => { const on = b.dataset.tab === S.tab; b.setAttribute('aria-selected', on ? 'true' : 'false'); $('panel-' + b.dataset.tab).hidden = !on; });
      $('app').dataset.tab = S.tab;
      $('tool-palette').classList.toggle('on', S.tab === 'palettes');
      if (S.doc && ED.canvas.drawOverlay) requestAnimationFrame(() => ED.canvas.drawOverlay());
    };
    const syncStatus = () => {
      const el = $('save-status');
      const t = { saved: S.savedAt ? 'Guardado · ' + new Date(S.savedAt).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' }) : 'Guardado', saving: 'Guardando…', dirty: 'Cambios sin guardar…', error: 'No se pudo guardar' }[S.status];
      el.textContent = t; el.className = S.status === 'error' ? 'warn' : '';
    };
    ED.on('doc', syncChrome); ED.on('device', syncChrome); ED.on('project', syncChrome); ED.on('tab', syncTab); ED.on('status', syncStatus);
    ED.on('selection', () => { if (S.sel.length && S.tab === 'products') ED.setTab('layers'); });
    syncChrome(); syncTab();
    root.addEventListener('beforeunload', (e) => { if (!S.persistent && S.doc && S.doc.products.length) { e.preventDefault(); e.returnValue = ''; } });
  }

  async function boot() {
    try {
      buildMenus(); buildTools(); buildLayersFoot(); wireChrome();
      C.init(); VCS.panels.init(); VCS.productsUI.init(); VCS.paletteUI.init(); wireFiles();
    } catch (e) { console.error(e); D.alert('Error al iniciar el estudio: ' + (e && e.message)); return; }
    try { await ED.init(); } catch (e) { console.error(e); D.alert('No se pudo iniciar el almacenamiento: ' + e.message); }
    if (!S.persistent) {
      const b = $('banner');
      b.hidden = false;
      b.textContent = 'Este navegador bloquea el almacenamiento local: tus cambios no se conservarán al cerrar. Descarga un respaldo desde Archivo → Descargar respaldo.';
    }
    root.__VCS_READY = true;
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot); else boot();
})(typeof window !== 'undefined' ? window : globalThis);
