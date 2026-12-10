(function (root) {
  'use strict';
  const VCS = (root.VCS = root.VCS || {});
  const ED = VCS.ed, S = ED.S, ui = VCS.ui, h = ui.h, util = VCS.util, model = VCS.model, money = VCS.money, importer = VCS.importer, D = VCS.dialogs;
  const doc = root.document;
  const $ = (id) => doc.getElementById(id);

  const PU = (VCS.productsUI = {});
  let dragPid = null;

  const STOCK_LABEL = { in: 'Disponible', low: 'Pocas unidades', out: 'Agotado' };
  const priceFmt = (p) => money.formatMoney(p.price, { currency: S.doc.settings.currency, locale: S.doc.settings.locale });

  // ---------- product list (left sidebar tab) ----------
  function visibleProducts() {
    const q = util.norm(S.search);
    return S.doc.products.filter((p) => (!S.filterCat || (S.filterCat === '__none' ? !p.categoryId : p.categoryId === S.filterCat)) && (!q || util.norm(p.name + ' ' + p.sku).indexOf(q) !== -1));
  }

  function renderList() {
    const box = $('products-panel');
    if (!box || !S.doc) return;
    const keepScroll = box.querySelector('.plist-rows') ? box.querySelector('.plist-rows').scrollTop : 0;
    const hadFocus = doc.activeElement && doc.activeElement.id === 'prod-search';
    box.textContent = '';
    const hasDemo = S.doc.products.some((p) => p.demo);
    const search = h('input', { id: 'prod-search', class: 'in', type: 'search', placeholder: 'Buscar por nombre o SKU', value: S.search, 'aria-label': 'Buscar productos' });
    search.addEventListener('input', () => { S.search = search.value; renderList(); });
    const catSel = h('select', { class: 'in', 'aria-label': 'Filtrar por categoría' }, h('option', { value: '', text: 'Todas las categorías' }), h('option', { value: '__none', text: 'Sin categoría' }), S.doc.categories.map((c) => h('option', { value: c.id, text: c.name })));
    catSel.value = S.filterCat;
    catSel.addEventListener('change', () => { S.filterCat = catSel.value; renderList(); });

    box.appendChild(h('div', { class: 'ptools' },
      ui.btn('＋ Producto', () => ED.addProduct(), 'primary'),
      ui.btn('Importar CSV/XLSX', () => PU.openImport(), 'ghost'),
      ui.btn('Fotos en lote', () => PU.openBulkPhotos(), 'ghost')));
    box.appendChild(h('div', { class: 'pfilters' }, search, catSel));
    if (hasDemo) box.appendChild(h('div', { class: 'demobar' }, h('span', { text: 'Hay productos de ejemplo.' }), ui.btn('Quitar ejemplos', () => ED.removeDemoProducts(), 'ghost')));

    const prods = visibleProducts();
    const dups = new Set();
    model.duplicateSkus(S.doc.products).forEach((d) => d.products.forEach((p) => dups.add(p.id)));
    const canDrag = !S.search && !S.filterCat;
    const rows = h('div', { class: 'plist-rows' });
    prods.forEach((p) => {
      const thumb = p.images[0] ? h('img', { src: ED.assetUrl(p.images[0]), alt: '', draggable: false }) : h('span', { class: 'pth-ph', text: (p.name || '?').charAt(0).toUpperCase() });
      const row = h('div', { class: 'prod' + (S.selProduct === p.id ? ' sel' : ''), draggable: canDrag, 'data-id': p.id, role: 'button', tabindex: 0, 'aria-label': 'Editar ' + (p.name || p.sku) },
        h('div', { class: 'pth' }, thumb),
        h('div', { class: 'pmeta' },
          h('div', { class: 'pname', text: p.name || '(sin nombre)' }),
          h('div', { class: 'psub' }, h('span', { class: dups.has(p.id) ? 'dup' : '', text: p.sku || 'sin SKU' }), h('span', { text: ' · ' + priceFmt(p) }), p.stock !== 'in' ? h('span', { class: 'stk stk-' + p.stock, text: ' · ' + STOCK_LABEL[p.stock] }) : null)),
        h('button', { type: 'button', class: 'lbtn' + (p.featured ? ' on star' : ''), title: p.featured ? 'Quitar de destacados' : 'Marcar como destacado', 'aria-label': (p.featured ? 'Quitar de destacados: ' : 'Destacar: ') + p.name, 'aria-pressed': p.featured ? 'true' : 'false', html: ui.icon('star'), onclick: (e) => { e.stopPropagation(); ED.updateProduct(p.id, { featured: !p.featured }, 'feat:' + p.id); } }));
      const select = () => { S.sel = []; S.selProduct = p.id; ED.setTab('products'); renderList(); ED.emit('selection'); ED.emit('doc', { rebuild: true }); };
      row.addEventListener('click', select);
      row.addEventListener('keydown', (e) => { if (e.key === 'Enter') select(); });
      if (canDrag) {
        row.addEventListener('dragstart', (e) => { dragPid = p.id; e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', p.id); } catch (err) { /* ignore */ } });
        row.addEventListener('dragend', () => { dragPid = null; doc.querySelectorAll('.prod.drop-above,.prod.drop-below').forEach((r) => r.classList.remove('drop-above', 'drop-below')); });
        row.addEventListener('dragover', (e) => {
          if (!dragPid || dragPid === p.id) return;
          e.preventDefault();
          const r = row.getBoundingClientRect(), above = e.clientY - r.top < r.height / 2;
          row.classList.toggle('drop-above', above); row.classList.toggle('drop-below', !above); row.dataset.drop = above ? 'above' : 'below';
        });
        row.addEventListener('dragleave', () => row.classList.remove('drop-above', 'drop-below'));
        row.addEventListener('drop', (e) => {
          e.preventDefault();
          if (!dragPid || dragPid === p.id) return;
          const to = S.doc.products.findIndex((x) => x.id === p.id);
          const from = S.doc.products.findIndex((x) => x.id === dragPid);
          ED.moveProduct(dragPid, row.dataset.drop === 'above' ? (from < to ? to - 1 : to) : (from < to ? to : to + 1));
          dragPid = null;
        });
      }
      rows.appendChild(row);
    });
    if (!prods.length) rows.appendChild(h('p', { class: 'empty', text: S.doc.products.length ? 'Ningún producto coincide con el filtro.' : 'Aún no hay productos. Añade uno, importa un CSV/XLSX o carga fotos en lote.' }));
    box.appendChild(h('div', { class: 'pcount', text: prods.length + ' de ' + S.doc.products.length + ' productos' + (canDrag ? ' · arrastra para ordenar' : '') }));
    box.appendChild(rows);
    rows.scrollTop = keepScroll;

    // categories manager
    const cats = h('details', { class: 'cats', open: S.doc.categories.length < 6 }, h('summary', { text: 'Categorías (' + S.doc.categories.length + ')' }));
    S.doc.categories.forEach((c, i) => {
      const n = S.doc.products.filter((p) => p.categoryId === c.id).length;
      const input = h('input', { class: 'in', value: c.name, 'aria-label': 'Nombre de la categoría' });
      input.addEventListener('input', () => { if (input.value.trim()) ED.renameCategory(c.id, input.value); });
      cats.appendChild(h('div', { class: 'catrow' }, input, h('span', { class: 'cn', text: String(n) }),
        ui.ibtn('up', () => ED.moveCategory(c.id, -1), 'Subir categoría'), ui.ibtn('down', () => ED.moveCategory(c.id, 1), 'Bajar categoría'),
        ui.ibtn('trash', async () => { if (!n || await D.confirm('«' + c.name + '» tiene ' + n + ' productos; quedarán sin categoría.', { ok: 'Eliminar', danger: true })) ED.deleteCategory(c.id); }, 'Eliminar categoría')));
    });
    const newCat = h('input', { class: 'in', placeholder: 'Nueva categoría…', 'aria-label': 'Nueva categoría' });
    newCat.addEventListener('keydown', (e) => { if (e.key === 'Enter' && newCat.value.trim()) { ED.addCategory(newCat.value.trim()); newCat.value = ''; } });
    cats.appendChild(h('div', { class: 'catrow' }, newCat, ui.btn('Añadir', () => { if (newCat.value.trim()) { ED.addCategory(newCat.value.trim()); newCat.value = ''; } }, 'ghost')));
    box.appendChild(cats);
    if (hadFocus) { const s = $('prod-search'); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }
  }

  // ---------- product form (right sidebar) ----------
  PU.form = function (id) {
    const P = () => S.doc.products.find((x) => x.id === id);
    const p0 = P();
    if (!p0) return h('p', { class: 'note', text: 'Producto no encontrado.' });
    const set = (patch, key) => ED.updateProduct(id, patch, key);
    const skuNote = h('p', { class: 'note err' });
    const checkSku = () => {
      const d = model.duplicateSkus(S.doc.products).find((x) => x.products.some((p) => p.id === id));
      skuNote.textContent = d ? 'Este SKU está repetido en ' + d.products.length + ' productos. Corrígelo para poder exportar.' : '';
    };
    checkSku();
    const imgs = h('div', { class: 'pimgs' });
    const buildImgs = () => {
      imgs.textContent = '';
      P().images.forEach((a, i) => {
        imgs.appendChild(h('div', { class: 'pimg' + (i === 0 ? ' main' : '') },
          h('img', { src: ED.assetUrl(a), alt: 'Foto ' + (i + 1) + ' de ' + P().name }),
          h('div', { class: 'pimg-act' },
            i > 0 ? h('button', { type: 'button', class: 'mini', text: 'Principal', onclick: () => { set((p) => ({ images: [a].concat(p.images.filter((x) => x !== a)) }), 'imgmain'); buildImgs(); } }) : h('span', { class: 'mini on', text: 'Principal' }),
            h('button', { type: 'button', class: 'mini', 'aria-label': 'Quitar foto', html: ui.icon('trash'), onclick: () => { set((p) => ({ images: p.images.filter((x) => x !== a) }), 'imgdel'); buildImgs(); } }))));
      });
      imgs.appendChild(h('button', { type: 'button', class: 'pimg add', onclick: () => ED.emit('pick-product-images', { productId: id, done: buildImgs }) }, h('span', { html: ui.icon('plus') }), h('span', { text: 'Foto' })));
    };
    buildImgs();
    const catOpts = [['', 'Sin categoría']].concat(S.doc.categories.map((c) => [c.id, c.name])).concat([['__new', '＋ Nueva categoría…']]);
    const dec = money.decimalsFor(S.doc.settings.currency);
    const wrap = h('div', { class: 'pform' },
      h('div', { class: 'phead' }, h('strong', { text: 'Producto' }),
        h('span', { class: 'pact' }, ui.ibtn('copy', () => ED.duplicateProduct(id), 'Duplicar producto'), ui.ibtn('trash', async () => { if (await D.confirm('¿Eliminar «' + (P().name || P().sku) + '»? Puedes deshacerlo con Ctrl+Z.', { ok: 'Eliminar', danger: true })) ED.deleteProduct(id); }, 'Eliminar producto'))),
      ui.sec('Fotos', imgs, ui.note('La primera es la que se ve en la tarjeta. Se optimizan a WebP al subirlas.')),
      ui.sec('Datos',
        ui.row('Nombre', ui.text(() => P().name, (v) => set({ name: v }, 'pname'), { label: 'Nombre del producto' })),
        ui.row('SKU', ui.text(() => P().sku, (v) => { set({ sku: v.trim() }, 'psku'); checkSku(); }, { label: 'SKU', spell: false })), skuNote,
        h('div', { class: 'grid2' },
          ui.row('Precio', ui.num(() => P().price, (v) => set({ price: Math.max(0, v) }, 'pprice'), { min: 0, step: dec ? Math.pow(10, -dec) : 1, w: '100%', label: 'Precio' })),
          ui.row('Precio anterior', ui.num(() => P().compareAt || '', (v) => set({ compareAt: v > 0 ? v : null }, 'pcmp'), { min: 0, step: dec ? Math.pow(10, -dec) : 1, w: '100%', label: 'Precio anterior' }))),
        ui.note('Con precio anterior mayor al actual, la tarjeta muestra la oferta con su porcentaje.'),
        ui.row('Categoría', ui.select(catOpts, () => P().categoryId, async (v) => {
          if (v === '__new') { const name = await D.prompt('Nombre de la categoría', ''); if (name) { const cid = ED.addCategory(name); set({ categoryId: cid }, 'pcat'); } ED.emit('doc', { rebuild: true }); return; }
          set({ categoryId: v }, 'pcat');
        }, { label: 'Categoría' })),
        ui.row('Descripción', ui.text(() => P().description, (v) => set({ description: v }, 'pdesc'), { multiline: true, rows: 3, label: 'Descripción' })),
        ui.row('Disponibilidad', ui.select([['in', 'Disponible'], ['low', 'Pocas unidades'], ['out', 'Agotado']], () => P().stock, (v) => set({ stock: v }, 'pstock'), { label: 'Disponibilidad' })),
        ui.check('Producto destacado', () => P().featured, (v) => set({ featured: v }, 'pfeat'))),
      ui.sec('Privado',
        ui.row('Nota interna', ui.text(() => P().internalNote, (v) => set({ internalNote: v }, 'pnote'), { multiline: true, rows: 2, label: 'Nota interna', placeholder: 'Costo, proveedor…' })),
        ui.note('Nunca se exporta ni se muestra al cliente.')));
    ui.sync();
    return wrap;
  };

  // ---------- import wizard ----------
  function csvTemplate() {
    return '﻿sku,nombre,precio,precio anterior,categoria,descripcion,destacado,disponibilidad,foto\r\n' +
      'ABC-001,"Producto de ejemplo",3990,4990,Categoría A,"Descripción breve",si,disponible,ABC-001.jpg\r\n';
  }

  PU.openImport = function () {
    const st = { rows: [], headers: [], mapping: null, hasHeader: true, onExisting: 'update', createCats: true, photos: [], plan: null, fileName: '' };
    const body = h('div', { class: 'imp' });
    let m;
    const fileInput = h('input', { type: 'file', accept: '.csv,.tsv,.txt,.xlsx,text/csv', hidden: true });
    const photoInput = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml', multiple: true, hidden: true });
    const mapBox = h('div', { class: 'imp-map' });
    const optBox = h('div', { class: 'imp-opts' });
    const sumBox = h('div', { class: 'imp-sum' });
    const tblBox = h('div', { class: 'imp-tbl' });

    async function loadFile(f) {
      try {
        let rows;
        if (/\.xlsx$/i.test(f.name)) rows = await VCS.xlsx.parseXlsx(new Uint8Array(await f.arrayBuffer()));
        else rows = VCS.csv.parseCSV(await f.text()).rows;
        if (rows.length < 1) throw new Error('El archivo está vacío.');
        st.fileName = f.name; st.rows = rows.map((r) => r.map((c) => String(c == null ? '' : c)));
        remap(); draw();
      } catch (e) { D.alert(e.message || String(e)); }
    }
    function dataRows() { return st.hasHeader ? st.rows.slice(1) : st.rows; }
    function headers() { return st.hasHeader ? st.rows[0] : st.rows[0].map((_, i) => 'Columna ' + String.fromCharCode(65 + (i % 26))); }
    function remap() { st.headers = headers(); st.mapping = importer.mapColumns(st.headers); }
    function replan() {
      st.plan = importer.buildImportPlan(dataRows(), st.mapping, S.doc, {
        onExisting: st.onExisting, createCategories: st.createCats, firstLine: st.hasHeader ? 2 : 1,
        photoNames: st.photos.length ? new Set(st.photos.map((f) => f.name)) : null,
      });
      // photos by filename column, or by SKU when the column is missing
      if (st.photos.length) {
        const names = st.photos.map((f) => f.name);
        const pseudo = st.plan.rows.map((r, i) => ({ id: 'r' + i, sku: r.draft.sku }));
        const match = importer.matchPhotos(names, pseudo);
        st.plan.rows.forEach((r, i) => {
          const bySku = match.matches.filter((x) => x.productId === 'r' + i).map((x) => x.file);
          r.draft.imageNames = r.draft.imageName ? [r.draft.imageName].concat(bySku.filter((n) => n.toLowerCase() !== r.draft.imageName.toLowerCase())) : bySku;
        });
      }
    }
    function draw() {
      body.textContent = '';
      body.appendChild(h('div', { class: 'imp-step' },
        h('div', { class: 'btnrow wrap' }, ui.btn(st.rows.length ? 'Elegir otro archivo…' : 'Elegir archivo CSV o XLSX…', () => fileInput.click(), 'primary'), ui.btn('Descargar plantilla CSV', () => D.download(csvTemplate(), 'plantilla-productos.csv', 'text/csv'), 'ghost')),
        st.rows.length ? ui.note('Archivo: ' + st.fileName + ' · ' + dataRows().length + ' filas.') : ui.note('Columnas reconocidas: sku, nombre, precio, precio anterior, categoría, descripción, destacado, disponibilidad y foto. Nada se guarda hasta que confirmes.')));
      if (!st.rows.length) { m.buttons['Importar'].disabled = true; return; }
      mapBox.textContent = '';
      Object.keys(importer.FIELD_LABELS).forEach((f) => {
        const sel = h('select', { class: 'in', 'aria-label': 'Columna para ' + importer.FIELD_LABELS[f] }, h('option', { value: '-1', text: '— no importar —' }), st.headers.map((hd, i) => h('option', { value: String(i), text: (hd || '(vacío)').slice(0, 40) })));
        sel.value = String(st.mapping[f]);
        sel.addEventListener('change', () => { st.mapping[f] = parseInt(sel.value, 10); update(); });
        mapBox.appendChild(h('label', { class: 'maprow' }, h('span', { text: importer.FIELD_LABELS[f] + (f === 'name' || f === 'price' ? ' *' : '') }), sel));
      });
      optBox.textContent = '';
      optBox.appendChild(ui.check('La primera fila son encabezados', () => st.hasHeader, (v) => { st.hasHeader = v; remap(); draw(); }));
      optBox.appendChild(ui.check('Crear categorías nuevas automáticamente', () => st.createCats, (v) => { st.createCats = v; update(); }));
      optBox.appendChild(ui.row('Si el SKU ya existe', ui.select([['update', 'Actualizar el producto'], ['skip', 'Omitir la fila']], () => st.onExisting, (v) => { st.onExisting = v; update(); })));
      optBox.appendChild(h('div', { class: 'btnrow wrap' }, ui.btn(st.photos.length ? st.photos.length + ' fotos cargadas · cambiar' : 'Cargar fotos (opcional)…', () => photoInput.click(), 'ghost'), ui.note('Se asocian por la columna «foto» o por el SKU en el nombre del archivo (ABC-001.jpg, ABC-001-2.jpg).')));
      body.appendChild(h('div', { class: 'imp-cols' }, ui.sec('1 · Columnas', mapBox), ui.sec('2 · Opciones', optBox)));
      body.appendChild(ui.sec('3 · Revisión antes de importar', sumBox, tblBox));
      update(true);
    }
    function update(first) {
      replan();
      const c = st.plan.counts;
      sumBox.textContent = '';
      sumBox.appendChild(h('div', { class: 'chips' },
        h('span', { class: 'chip ok', text: c.create + ' nuevos' }), h('span', { class: 'chip ok', text: c.update + ' a actualizar' }),
        c.warn ? h('span', { class: 'chip warn', text: c.warn + ' con avisos' }) : null, c.skip ? h('span', { class: 'chip', text: c.skip + ' omitidos' }) : null,
        c.error ? h('span', { class: 'chip error', text: c.error + ' con errores (no se importarán)' }) : null,
        st.plan.newCategories.length ? h('span', { class: 'chip', text: 'Categorías nuevas: ' + st.plan.newCategories.join(', ') }) : null));
      tblBox.textContent = '';
      const t = h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, ['Fila', 'Estado', 'SKU', 'Nombre', 'Precio', 'Detalle'].map((x) => h('th', { text: x })))));
      const tb = h('tbody');
      const order = { error: 0, warn: 1, skip: 2, ok: 3 };
      const sorted = st.plan.rows.slice().sort((a, b) => order[a.status] - order[b.status] || a.line - b.line);
      sorted.slice(0, 300).forEach((r) => tb.appendChild(h('tr', { class: r.status },
        h('td', { text: String(r.line) }), h('td', {}, h('span', { class: 'st st-' + r.status, text: { ok: 'Listo', warn: 'Aviso', error: 'Error', skip: 'Omitido' }[r.status] })),
        h('td', { text: r.draft.sku }), h('td', { text: r.draft.name }), h('td', { text: money.formatMoney(r.draft.price, { currency: S.doc.settings.currency, locale: S.doc.settings.locale }) }),
        h('td', { class: 'msgs' }, r.issues.map((i) => h('div', { class: i.level, text: i.msg }))))));
      t.appendChild(tb); tblBox.appendChild(t);
      if (sorted.length > 300) tblBox.appendChild(ui.note('Mostrando 300 de ' + sorted.length + ' filas (primero los errores).'));
      const ok = c.create + c.update;
      m.buttons['Importar'].disabled = ok === 0;
      m.buttons['Importar'].textContent = ok ? 'Importar ' + ok + ' productos' : 'Importar';
    }
    fileInput.addEventListener('change', () => { if (fileInput.files[0]) loadFile(fileInput.files[0]); fileInput.value = ''; });
    photoInput.addEventListener('change', () => { st.photos = Array.from(photoInput.files); photoInput.value = ''; draw(); });

    m = D.modal({
      title: 'Importar productos', wide: true, cls: 'import', body: h('div', {}, body, fileInput, photoInput),
      actions: [{ label: 'Cancelar', kind: 'ghost' }, {
        label: 'Importar', id: 'Importar', kind: 'primary',
        onClick: async (api) => {
          const files = new Map();
          st.photos.forEach((f) => files.set(f.name.toLowerCase(), f));
          const needed = new Set();
          st.plan.rows.forEach((r) => { if (r.action === 'skip' || r.status === 'error') return; (r.draft.imageNames || (r.draft.imageName ? [r.draft.imageName] : [])).forEach((n) => needed.add(n.toLowerCase())); });
          const idByName = {}, failed = [];
          let done = 0;
          for (const name of needed) {
            const f = files.get(name);
            if (!f) continue;
            api.buttons['Importar'].textContent = 'Procesando fotos ' + (++done) + '/' + needed.size + '…';
            try { idByName[name] = await ED.importImage(f, { maxDim: 1600 }); } catch (e) { failed.push(f.name + ': ' + e.message); }
          }
          let res;
          ED.commit('Importar productos', (d) => { res = importer.applyImport(d, st.plan, idByName); });
          ED.toast('Importados: ' + res.created + ' nuevos, ' + res.updated + ' actualizados' + (failed.length ? ' · ' + failed.length + ' fotos con problemas' : ''));
          if (failed.length) D.alert(failed.slice(0, 8).join('\n'), 'Fotos que no se pudieron procesar');
        },
      }],
    });
    m.buttons['Importar'].disabled = true;
    draw();
  };

  // ---------- bulk photos ----------
  PU.openBulkPhotos = function () {
    const st = { files: [], replace: false };
    const box = h('div', { class: 'imp' });
    const input = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml', multiple: true, hidden: true });
    let m, match = null;
    function draw() {
      box.textContent = '';
      box.appendChild(h('div', { class: 'btnrow wrap' }, ui.btn(st.files.length ? 'Cambiar fotos…' : 'Elegir fotos…', () => input.click(), 'primary')));
      box.appendChild(ui.note('Nombra cada archivo con el SKU del producto: ABC-001.jpg es la foto principal; ABC-001-2.jpg, ABC-001-3.jpg… son fotos extra.'));
      if (st.files.length) {
        match = importer.matchPhotos(st.files.map((f) => f.name), S.doc.products);
        box.appendChild(ui.check('Reemplazar las fotos actuales de esos productos', () => st.replace, (v) => { st.replace = v; }));
        box.appendChild(h('div', { class: 'chips' }, h('span', { class: 'chip ok', text: match.matches.length + ' fotos asociadas' }), match.unmatched.length ? h('span', { class: 'chip warn', text: match.unmatched.length + ' sin producto' }) : null));
        const byProd = new Map();
        match.matches.forEach((x) => { if (!byProd.has(x.productId)) byProd.set(x.productId, []); byProd.get(x.productId).push(x.file); });
        const t = h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, ['Producto', 'SKU', 'Fotos'].map((x) => h('th', { text: x })))));
        const tb = h('tbody');
        byProd.forEach((files, pid) => { const p = S.doc.products.find((x) => x.id === pid); tb.appendChild(h('tr', {}, h('td', { text: p.name }), h('td', { text: p.sku }), h('td', { text: files.join(', ') }))); });
        match.unmatched.forEach((f) => tb.appendChild(h('tr', { class: 'warn' }, h('td', { text: '— sin producto —' }), h('td', { text: '' }), h('td', { text: f }))));
        t.appendChild(tb); box.appendChild(h('div', { class: 'imp-tbl' }, t));
      }
      m.buttons['Asociar'].disabled = !match || !match.matches.length;
    }
    input.addEventListener('change', () => { st.files = Array.from(input.files); input.value = ''; draw(); });
    m = D.modal({
      title: 'Fotos en lote', wide: true, body: h('div', {}, box, input),
      actions: [{ label: 'Cancelar', kind: 'ghost' }, {
        label: 'Asociar', id: 'Asociar', kind: 'primary',
        onClick: async (api) => {
          const ids = {}, failed = [];
          let n = 0;
          for (const x of match.matches) {
            const f = st.files.find((y) => y.name === x.file);
            api.buttons['Asociar'].textContent = 'Procesando ' + (++n) + '/' + match.matches.length + '…';
            try { ids[x.file] = await ED.importImage(f, { maxDim: 1600 }); } catch (e) { failed.push(x.file + ': ' + e.message); }
          }
          ED.commit('Fotos en lote', (d) => {
            const first = new Set();
            match.matches.forEach((x) => {
              const p = d.products.find((q) => q.id === x.productId);
              const a = ids[x.file];
              if (!p || !a) return;
              if (st.replace && !first.has(p.id)) { p.images = []; first.add(p.id); }
              p.images.push(a);
            });
          });
          ED.toast(n - failed.length + ' fotos asociadas' + (failed.length ? ' · ' + failed.length + ' con problemas' : ''));
          if (failed.length) D.alert(failed.slice(0, 8).join('\n'), 'Fotos que no se pudieron procesar');
        },
      }],
    });
    draw();
  };

  PU.renderList = renderList;
  PU.init = function () {
    ED.on('project', renderList);
    ED.on('doc', () => { const a = doc.activeElement; if (a && a.closest && a.closest('.catrow')) return; renderList(); });
    ED.on('selection', () => { if (S.tab === 'products') renderList(); });
    ED.on('tab', renderList);
  };
})(typeof window !== 'undefined' ? window : globalThis);
