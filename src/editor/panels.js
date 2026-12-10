(function (root) {
  'use strict';
  const VCS = (root.VCS = root.VCS || {});
  const ED = VCS.ed, S = ED.S, ui = VCS.ui, h = ui.h, model = VCS.model, R = VCS.render, util = VCS.util, money = VCS.money, whatsapp = VCS.whatsapp;
  const doc = root.document;
  const $ = (id) => doc.getElementById(id);

  // =====================================================================
  // LAYERS PANEL
  // =====================================================================
  const expanded = new Set();
  let dragId = null;
  const TYPE_ICON = { text: 'text', rect: 'rect', image: 'image', button: 'button', group: 'group', products: 'products', categories: 'tag' };

  function layerLabel(l) {
    if (l.type === 'text' && /^Texto/.test(l.name)) return (l.text || '').split('\n')[0].slice(0, 28) || l.name;
    return l.name;
  }

  function buildRows(layers, depth, out) {
    for (let i = layers.length - 1; i >= 0; i--) {
      const l = layers[i];
      const sel = S.sel.indexOf(l.id) !== -1;
      const row = h('div', { class: 'lrow' + (sel ? ' sel' : '') + (l.visible === false ? ' off' : '') + (l.locked ? ' lck' : ''), draggable: true, role: 'treeitem', 'aria-selected': sel ? 'true' : 'false', 'data-id': l.id });
      row.style.paddingLeft = 6 + depth * 14 + 'px';
      if (l.type === 'group') {
        const open = expanded.has(l.id);
        row.appendChild(h('button', { type: 'button', class: 'lchev' + (open ? ' open' : ''), 'aria-label': open ? 'Contraer' : 'Expandir', html: ui.icon('chevR'), onclick: (e) => { e.stopPropagation(); if (open) expanded.delete(l.id); else expanded.add(l.id); renderLayers(); } }));
      } else row.appendChild(h('span', { class: 'lchev none' }));
      row.appendChild(h('span', { class: 'licon', html: ui.icon(TYPE_ICON[l.type]) }));
      row.appendChild(h('span', { class: 'lname', text: layerLabel(l), ondblclick: (e) => { e.stopPropagation(); renameInline(row, l); } }));
      row.appendChild(h('button', { type: 'button', class: 'lbtn', title: l.visible === false ? 'Mostrar' : 'Ocultar', 'aria-label': (l.visible === false ? 'Mostrar ' : 'Ocultar ') + l.name, html: ui.icon(l.visible === false ? 'eyeOff' : 'eye'), onclick: (e) => { e.stopPropagation(); ED.toggle(l.id, 'visible'); } }));
      row.appendChild(h('button', { type: 'button', class: 'lbtn' + (l.locked ? ' on' : ''), title: l.locked ? 'Desbloquear' : 'Bloquear', 'aria-label': (l.locked ? 'Desbloquear ' : 'Bloquear ') + l.name, html: ui.icon(l.locked ? 'lock' : 'unlock'), onclick: (e) => { e.stopPropagation(); ED.toggle(l.id, 'locked'); } }));
      row.addEventListener('click', (e) => {
        if (e.shiftKey || e.ctrlKey || e.metaKey) ED.select([l.id], { toggle: true });
        else ED.select([l.id]);
        if (e.detail === 2 && ED.canvas) ED.canvas.scrollToLayer(l.id);
      });
      row.addEventListener('dragstart', (e) => { dragId = l.id; e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', l.id); } catch (err) { /* ignore */ } });
      row.addEventListener('dragend', () => { dragId = null; clearDrop(); });
      row.addEventListener('dragover', (e) => {
        if (!dragId || dragId === l.id) return;
        e.preventDefault();
        const r = row.getBoundingClientRect(), y = (e.clientY - r.top) / r.height;
        const pos = l.type === 'group' && y > 0.25 && y < 0.75 ? 'into' : (y < 0.5 ? 'above' : 'below');
        clearDrop(); row.classList.add('drop-' + pos); row.dataset.drop = pos;
      });
      row.addEventListener('dragleave', () => { row.classList.remove('drop-above', 'drop-below', 'drop-into'); });
      row.addEventListener('drop', (e) => {
        e.preventDefault();
        const pos = row.dataset.drop;
        clearDrop();
        if (dragId && pos) { if (pos === 'into') expanded.add(l.id); ED.moveLayer(dragId, l.id, pos); }
        dragId = null;
      });
      out.appendChild(row);
      if (l.type === 'group' && (expanded.has(l.id) || containsSel(l))) {
        expanded.add(l.id);
        buildRows(l.children, depth + 1, out);
      }
    }
  }
  function containsSel(g) { return g.children.some((c) => S.sel.indexOf(c.id) !== -1 || (c.type === 'group' && containsSel(c))); }
  function clearDrop() { doc.querySelectorAll('.lrow.drop-above,.lrow.drop-below,.lrow.drop-into').forEach((r) => r.classList.remove('drop-above', 'drop-below', 'drop-into')); }

  function renameInline(row, l) {
    const nameEl = row.querySelector('.lname');
    const input = h('input', { class: 'in lrename', value: l.name, 'aria-label': 'Nombre de la capa' });
    nameEl.replaceWith(input);
    input.focus(); input.select();
    const done = (save) => { if (save && input.value.trim() && input.value !== l.name) ED.rename(l.id, input.value); else renderLayers(); };
    input.addEventListener('blur', () => done(true));
    input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') done(true); if (e.key === 'Escape') { input.value = l.name; done(false); } });
  }

  function renderLayers() {
    const list = $('layers-list');
    if (!list || !S.doc) return;
    const keep = list.scrollTop;
    list.textContent = '';
    const rows = doc.createDocumentFragment();
    buildRows(ED.layers(), 0, { appendChild: (n) => rows.appendChild(n) });
    if (!rows.childNodes.length) list.appendChild(h('p', { class: 'empty', text: 'Sin capas. Usa las herramientas de la izquierda para añadir texto, imágenes, botones y productos.' }));
    else list.appendChild(rows);
    list.scrollTop = keep;
    const sel = list.querySelector('.lrow.sel');
    if (sel) { const r = sel.getBoundingClientRect(), lr = list.getBoundingClientRect(); if (r.top < lr.top || r.bottom > lr.bottom) sel.scrollIntoView({ block: 'nearest' }); }
  }

  // =====================================================================
  // PROPERTIES PANEL
  // =====================================================================
  let renderedKey = '';
  const FONT_WEIGHTS = [['300', 'Ligera'], ['400', 'Normal'], ['500', 'Media'], ['600', 'Seminegrita'], ['700', 'Negrita'], ['800', 'Extranegrita'], ['900', 'Negra']];

  function fontOptions() {
    const opts = [['@body', 'Texto del tema'], ['@heading', 'Títulos del tema']];
    Object.keys(R.FONT_LABELS).forEach((k) => opts.push([k, R.FONT_LABELS[k]]));
    const cf = S.doc.theme.customFonts || {};
    Object.keys(cf).forEach((k) => opts.push([k, cf[k].name + ' (subida)']));
    return opts;
  }
  function targetOptions() {
    const out = [];
    model.walkLayers(ED.layers(), (l) => { if (l.visible !== false) out.push([l.id, l.type === 'products' || l.type === 'categories' ? l.name + ' (bloque)' : layerLabel(l)]); });
    return out;
  }

  function shadowEditor(get, set, label) {
    const wrap = h('div', { class: 'sub' });
    const build = () => {
      wrap.textContent = '';
      wrap.appendChild(ui.check(label || 'Sombra', () => !!get(), (on) => { set(on ? { x: 0, y: 4, blur: 12, color: 'rgba(0,0,0,.25)' } : null); build(); ui.sync(); }));
      if (get()) {
        const g = () => get() || { x: 0, y: 4, blur: 12, color: 'rgba(0,0,0,.25)' };
        const upd = (k) => (v) => set(Object.assign({}, g(), { [k]: v }));
        wrap.appendChild(h('div', { class: 'grid3' }, ui.row('X', ui.num(() => g().x, upd('x'), { w: '100%' })), ui.row('Y', ui.num(() => g().y, upd('y'), { w: '100%' })), ui.row('Difuminado', ui.num(() => g().blur, upd('blur'), { min: 0, w: '100%' }))));
        wrap.appendChild(ui.row('Color', ui.color(() => g().color, upd('color'), { noTokens: true })));
      }
    };
    build();
    return wrap;
  }
  function borderEditor(get, set) {
    const wrap = h('div', { class: 'sub' });
    const build = () => {
      wrap.textContent = '';
      wrap.appendChild(ui.check('Borde', () => !!get(), (on) => { set(on ? { w: 1, color: '@line' } : null); build(); ui.sync(); }));
      if (get()) {
        const g = () => get() || { w: 1, color: '@line' };
        wrap.appendChild(ui.row('Grosor', ui.num(() => g().w, (v) => set(Object.assign({}, g(), { w: v })), { min: 0, max: 40, w: '70px', unit: 'px' })));
        wrap.appendChild(ui.row('Color', ui.color(() => g().color, (v) => set(Object.assign({}, g(), { color: v })))));
      }
    };
    build();
    return wrap;
  }

  function layerProps(ids) {
    const l0 = ED.layer(ids[0]);
    const single = ids.length === 1;
    const L = () => ED.layer(ids[0]) || l0;
    const set = (patch, key) => ED.setProps(ids, patch, key);
    const kids = [];
    const head = h('div', { class: 'phead' }, h('span', { class: 'licon', html: ui.icon(TYPE_ICON[l0.type]) }), h('strong', { text: single ? model.LAYER_NAMES[l0.type] : ids.length + ' capas' }));
    kids.push(head);

    // alignment
    const al = (m, ic, t) => ui.ibtn(ic, () => ED.align(m), t);
    kids.push(h('div', { class: 'alignbar' }, al('left', 'alignL', 'Alinear a la izquierda'), al('hcenter', 'alignC', 'Centrar horizontalmente'), al('right', 'alignR', 'Alinear a la derecha'),
      al('top', 'alignT', 'Alinear arriba'), al('vmiddle', 'alignM', 'Centrar verticalmente'), al('bottom', 'alignB', 'Alinear abajo'),
      ids.length > 2 ? ui.ibtn('distH', () => ED.distribute('h'), 'Distribuir horizontalmente') : null, ids.length > 2 ? ui.ibtn('distV', () => ED.distribute('v'), 'Distribuir verticalmente') : null));

    const layerSec = ui.sec('Capa');
    if (single) layerSec.appendChild(ui.row('Nombre', ui.text(() => L().name, (v) => { if (v.trim()) set({ name: v }, 'name:' + ids[0]); }, { label: 'Nombre' })));
    if (single) {
      const t = L().type;
      layerSec.appendChild(h('div', { class: 'grid4' },
        ui.row('X', ui.num(() => L().x, (v) => set({ x: v }, 'x'), { w: '100%' })),
        ui.row('Y', ui.num(() => L().y, (v) => set({ y: v }, 'y'), { w: '100%' })),
        t === 'group' ? null : ui.row('Ancho', ui.num(() => L().w, (v) => set({ w: Math.max(1, v) }, 'w'), { w: '100%', min: 1 })),
        (t === 'group' || t === 'text' || (t === 'products' && L().auto !== false) || t === 'categories') ? null : ui.row('Alto', ui.num(() => L().h, (v) => set({ h: Math.max(1, v) }, 'h'), { w: '100%', min: 1 }))));
    }
    layerSec.appendChild(ui.row('Opacidad', ui.range(() => Math.round(L().opacity * 100), (v) => set({ opacity: util.clamp(v, 0, 100) / 100 }, 'opacity'), { min: 0, max: 100, label: 'Opacidad' })));
    if (single) layerSec.appendChild(h('div', { class: 'togs' }, ui.check('Visible', () => L().visible !== false, (v) => set({ visible: v }, 'vis')), ui.check('Bloqueada', () => !!L().locked, (v) => set({ locked: v }, 'lock'))));
    kids.push(layerSec);

    if (!single) { kids.push(ui.note('Edita las propiedades de una sola capa para ver más opciones.')); return kids; }
    const t = l0.type;

    if (t === 'text') {
      kids.push(ui.sec('Texto',
        ui.text(() => L().text, (v) => set({ text: v }, 'text'), { multiline: true, rows: 3, label: 'Contenido' }),
        ui.row('Fuente', ui.select(fontOptions(), () => L().font, (v) => set({ font: v }), { label: 'Fuente' })),
        ui.row('Peso', ui.select(FONT_WEIGHTS, () => L().weight, (v) => set({ weight: v }), { label: 'Peso' })),
        h('div', { class: 'grid3' },
          ui.row('Tamaño', ui.num(() => L().size, (v) => set({ size: v }, 'size'), { min: 1, w: '100%' })),
          ui.row('Interlínea', ui.num(() => L().lineHeight, (v) => set({ lineHeight: v }, 'lh'), { min: 1, w: '100%' })),
          ui.row('Espaciado', ui.num(() => L().letterSpacing, (v) => set({ letterSpacing: v }, 'ls'), { step: 0.1, w: '100%' }))),
        ui.row('Alineación', ui.seg([['left', 'Izq'], ['center', 'Centro'], ['right', 'Der'], ['justify', 'Just']], () => L().align, (v) => set({ align: v }))),
        ui.row('Mayúsculas', ui.seg([['', 'Aa', 'Normal'], ['uppercase', 'AA', 'MAYÚSCULAS'], ['lowercase', 'aa', 'minúsculas'], ['capitalize', 'Ab', 'Capitalizar']], () => L().transform, (v) => set({ transform: v }))),
        h('div', { class: 'togs' }, ui.check('Cursiva', () => L().italic, (v) => set({ italic: v })), ui.check('Subrayado', () => L().underline, (v) => set({ underline: v })))));
      const colorSec = ui.sec('Color del texto');
      const fill = ui.fill(() => L().color, (v) => set({ color: v || '@text' }, 'color'));
      colorSec.appendChild(fill);
      kids.push(colorSec);
      kids.push(ui.sec('Efectos', shadowEditor(() => L().shadow, (v) => set({ shadow: v }, 'shadow'), 'Sombra de texto')));
    }

    if (t === 'rect') {
      kids.push(ui.sec('Relleno', ui.fill(() => L().fill, (v) => set({ fill: v }, 'fill'), { allowNone: true })));
      kids.push(ui.sec('Forma', ui.row('Radio', ui.num(() => L().radius, (v) => set({ radius: Math.max(0, v) }, 'radius'), { min: 0, w: '80px', unit: 'px' })),
        ui.row('Desenfoque', ui.num(() => L().blur, (v) => set({ blur: Math.max(0, v) }, 'blur'), { min: 0, w: '80px', unit: 'px' })),
        borderEditor(() => L().border, (v) => set({ border: v }, 'border')), shadowEditor(() => L().shadow, (v) => set({ shadow: v }, 'shadow'))));
    }

    if (t === 'button') {
      kids.push(ui.sec('Botón',
        ui.row('Etiqueta', ui.text(() => L().label, (v) => set({ label: v }, 'label'), { label: 'Etiqueta' })),
        ui.row('Fuente', ui.select(fontOptions(), () => L().font, (v) => set({ font: v }))),
        ui.row('Peso', ui.select(FONT_WEIGHTS, () => L().weight, (v) => set({ weight: v }))),
        h('div', { class: 'grid3' }, ui.row('Tamaño', ui.num(() => L().size, (v) => set({ size: v }, 'size'), { min: 1, w: '100%' })), ui.row('Espaciado', ui.num(() => L().letterSpacing, (v) => set({ letterSpacing: v }, 'ls'), { step: 0.1, w: '100%' })), ui.row('Radio', ui.num(() => L().radius, (v) => set({ radius: Math.max(0, v) }, 'radius'), { min: 0, w: '100%' }))),
        ui.row('Mayúsculas', ui.seg([['', 'Aa', 'Normal'], ['uppercase', 'AA', 'MAYÚSCULAS']], () => L().transform, (v) => set({ transform: v })))));
      kids.push(ui.sec('Color del texto', ui.color(() => L().color, (v) => set({ color: v }, 'color'))));
      kids.push(ui.sec('Relleno', ui.fill(() => L().fill, (v) => set({ fill: v }, 'fill'), { allowNone: true })));
      kids.push(ui.sec('Forma', borderEditor(() => L().border, (v) => set({ border: v }, 'border')), shadowEditor(() => L().shadow, (v) => set({ shadow: v }, 'shadow'))));
    }

    if (t === 'image') {
      const a = L().assetId && ED.assets.get(L().assetId);
      kids.push(ui.sec('Imagen',
        h('div', { class: 'imgprev' }, a ? h('img', { src: ED.assetUrl(L().assetId), alt: '' }) : h('span', { text: 'Sin imagen' })),
        a ? ui.note(a.name + ' · ' + a.w + '×' + a.h + ' · ' + util.fmtBytes(a.size)) : null,
        h('div', { class: 'btnrow' }, ui.btn(a ? 'Reemplazar…' : 'Subir imagen…', () => ED.emit('pick-image', { layerId: ids[0] }), 'primary'), a ? ui.btn('Quitar', () => set({ assetId: null }, 'img-remove'), 'ghost') : null),
        ui.row('Texto alternativo', ui.text(() => L().alt, (v) => set({ alt: v }, 'alt'), { label: 'Texto alternativo', placeholder: 'Describe la imagen' }))));
      kids.push(ui.sec('Encuadre',
        ui.row('Ajuste', ui.seg([['cover', 'Cubrir'], ['contain', 'Contener'], ['fill', 'Estirar']], () => L().fit, (v) => set({ fit: v }))),
        ui.row('Proporción', ui.select([['', 'Elegir…'], ['1', '1:1'], ['1.25', '4:5'], ['1.3333', '3:4'], ['0.5625', '16:9'], ['1.7778', '9:16'], ['0.75', '4:3']], () => '', (v) => { if (v) set((l) => ({ h: Math.round(l.w * parseFloat(v) * 10) / 10 }), 'ratio'); }, { label: 'Proporción' })),
        ui.row('Zoom', ui.range(() => L().zoom, (v) => set({ zoom: util.clamp(v, 1, 8) }, 'zoom'), { min: 1, max: 4, step: 0.05, label: 'Zoom' })),
        ui.row('Posición X', ui.range(() => L().posX, (v) => set({ posX: util.clamp(v, 0, 100) }, 'px'), { min: 0, max: 100, label: 'Posición horizontal' })),
        ui.row('Posición Y', ui.range(() => L().posY, (v) => set({ posY: util.clamp(v, 0, 100) }, 'py'), { min: 0, max: 100, label: 'Posición vertical' })),
        ui.row('Radio', ui.num(() => L().radius, (v) => set({ radius: Math.max(0, v) }, 'radius'), { min: 0, w: '80px', unit: 'px' }))));
      const ovWrap = h('div', { class: 'sub' });
      const buildOv = () => {
        ovWrap.textContent = '';
        ovWrap.appendChild(ui.check('Capa de color encima', () => !!L().overlay, (on) => { set({ overlay: on ? { fill: '#000000', opacity: 0.35 } : null }); buildOv(); ui.sync(); }));
        if (L().overlay) {
          ovWrap.appendChild(ui.fill(() => L().overlay.fill, (v) => set({ overlay: Object.assign({}, L().overlay, { fill: v || '#000000' }) }, 'ovfill')));
          ovWrap.appendChild(ui.row('Opacidad', ui.range(() => Math.round(L().overlay.opacity * 100), (v) => set({ overlay: Object.assign({}, L().overlay, { opacity: util.clamp(v, 0, 100) / 100 }) }, 'ovop'), { min: 0, max: 100 })));
        }
      };
      buildOv();
      kids.push(ui.sec('Superposición', ovWrap, borderEditor(() => L().border, (v) => set({ border: v }, 'border')), shadowEditor(() => L().shadow, (v) => set({ shadow: v }, 'shadow'))));
    }

    if (t === 'products') {
      const cats = [['', 'Elegir…']].concat(S.doc.categories.map((c) => [c.id, c.name]));
      const catRow = h('div');
      const buildCat = () => { catRow.textContent = ''; if (L().source === 'category') catRow.appendChild(ui.row('Categoría', ui.select(cats, () => L().categoryId, (v) => set({ categoryId: v }), { label: 'Categoría' }))); };
      buildCat();
      kids.push(ui.sec('Datos',
        ui.row('Mostrar', ui.select([['featured', 'Destacados'], ['all', 'Todos los productos'], ['category', 'Una categoría'], ['filter', 'Sigue el filtro de categorías']], () => L().source, (v) => { set({ source: v }); buildCat(); ui.sync(); }, { label: 'Origen' })),
        catRow,
        h('div', { class: 'grid3' },
          ui.row('Columnas', ui.num(() => L().columns, (v) => set({ columns: util.clamp(v, 1, 6) }, 'cols'), { min: 1, max: 6, step: L().layout === 'scroll' ? 0.1 : 1, w: '100%' })),
          ui.row('Separación', ui.num(() => L().gap, (v) => set({ gap: util.clamp(v, 0, 80) }, 'gap'), { min: 0, w: '100%' })),
          ui.row('Límite', ui.num(() => L().limit, (v) => set({ limit: Math.max(0, Math.floor(v)) }, 'limit'), { min: 0, w: '100%' }))),
        ui.note('Límite 0 = sin límite. Los productos se editan en la pestaña Productos.'),
        ui.row('Diseño', ui.seg([['grid', 'Cuadrícula'], ['scroll', 'Carrusel']], () => L().layout, (v) => set({ layout: v })))));
      kids.push(ui.sec('Título del bloque',
        ui.row('Texto', ui.text(() => (L().heading === '@category' ? '' : L().heading), (v) => set({ heading: v }, 'heading'), { label: 'Título', placeholder: 'Sin título' })),
        ui.check('Usar el nombre de la categoría activa', () => L().heading === '@category', (on) => set({ heading: on ? '@category' : '' })),
        ui.row('Tamaño', ui.num(() => L().headingSize, (v) => set({ headingSize: v }, 'hs'), { min: 8, w: '70px', unit: 'px' }))));
      kids.push(ui.sec('Tarjetas',
        ui.check('Mostrar SKU', () => L().showSku, (v) => set({ showSku: v })), ui.check('Mostrar descripción', () => L().showDescription, (v) => set({ showDescription: v })),
        ui.check('Mostrar disponibilidad', () => L().showStock, (v) => set({ showStock: v })), ui.check('Mostrar categoría', () => L().showCategory, (v) => set({ showCategory: v })),
        ui.row('Foto', ui.seg([['1/1', '1:1'], ['4/5', '4:5'], ['3/4', '3:4'], ['4/3', '4:3']], () => L().ratio, (v) => set({ ratio: v }))),
        ui.check('Alto automático (empuja lo que hay debajo)', () => L().auto !== false, (v) => set({ auto: v }))));
    }

    if (t === 'categories') {
      kids.push(ui.sec('Navegación de categorías',
        ui.row('Estilo', ui.seg([['chips', 'Botones'], ['tiles', 'Miniaturas']], () => L().style, (v) => set({ style: v }))),
        h('div', { class: 'grid3' }, ui.row('Separación', ui.num(() => L().gap, (v) => set({ gap: Math.max(0, v) }, 'gap'), { w: '100%' })), ui.row('Texto', ui.num(() => L().size, (v) => set({ size: v }, 'size'), { w: '100%' })), ui.row('Margen', ui.num(() => L().padX, (v) => set({ padX: Math.max(0, v) }, 'padx'), { w: '100%' }))),
        ui.check('Mostrar «Todos»', () => L().showAll, (v) => set({ showAll: v })), ui.check('Envolver en varias líneas', () => L().wrap, (v) => set({ wrap: v })),
        ui.note('Filtra los bloques de productos con origen «Sigue el filtro». En el cliente solo aparecen categorías con productos.')));
    }

    if (t !== 'products' && t !== 'categories') {
      kids.push(ui.sec('Enlace', ui.linkEditor(() => L().link, (v) => set({ link: v }, 'link'), targetOptions)));
    }
    return kids;
  }

  function artboardProps() {
    const ab = ED.artboard();
    const dev = S.device, other = dev === 'mobile' ? 'desktop' : 'mobile';
    return [
      h('div', { class: 'phead' }, h('strong', { text: dev === 'mobile' ? 'Diseño móvil' : 'Diseño de escritorio' })),
      ui.sec('Lienzo',
        ui.row('Ancho de diseño', h('span', { class: 'ro', text: ab.width + ' px' })),
        ui.row('Alto mínimo', ui.num(() => ED.artboard().height, (v) => ED.commit('Alto del lienzo', (d) => { d.artboards[S.device].height = Math.max(100, v); }, { key: 'abh' }), { min: 100, w: '90px', unit: 'px' })),
        ui.row('Fondo', ui.fill(() => ED.artboard().background, (v) => ED.commit('Fondo', (d) => { d.artboards[S.device].background = v || '@bg'; }, { key: 'abbg' })))),
      ui.sec('Responsive',
        ui.note(dev === 'mobile' ? 'Este diseño se usa en pantallas de hasta 1023 px. En tablets se muestra centrado.' : 'Este diseño se usa desde 1024 px. Si está vacío, el cliente verá el diseño móvil.'),
        ui.btn('Copiar diseño de ' + (other === 'mobile' ? 'móvil' : 'escritorio') + ' aquí', () => {
          if (!ED.artboard().layers.length) return ED.copyDevice(other, dev);
          VCS.dialogs.confirm('Esto reemplaza el diseño actual de ' + (dev === 'mobile' ? 'móvil' : 'escritorio') + '. Puedes deshacerlo con Ctrl+Z.', { ok: 'Reemplazar', danger: true }).then((y) => { if (y) ED.copyDevice(other, dev); });
        }, 'ghost')),
      ui.note('Selecciona una capa en el lienzo para editarla. Las capas bloqueadas se ignoran al hacer clic.'),
    ];
  }

  function renderProps() {
    const box = $('props');
    if (!box || !S.doc) return;
    ui.resetSyncers();
    box.textContent = '';
    renderedKey = propsKey();
    if (S.tab === 'products' && S.selProduct && VCS.productsUI) { box.appendChild(h('div', {}, VCS.productsUI.form(S.selProduct))); return; }
    const ids = S.sel.filter((id) => ED.layer(id));
    const kids = ids.length ? layerProps(ids) : artboardProps();
    kids.forEach((k) => k && box.appendChild(k));
  }
  const propsKey = () => S.sel.join('+') + '|' + S.device + '|' + S.selProduct + '|' + S.tab + '|' + S.doc.id;

  // =====================================================================
  // BRAND PANEL
  // =====================================================================
  function renderBrand() {
    const box = $('brand-panel');
    if (!box || !S.doc) return;
    const d = () => S.doc;
    const c = (label, fn, key) => (v) => ED.commit(label, (doc2) => fn(doc2, v), { key: key });
    box.textContent = '';
    const phoneOk = () => {
      const p = whatsapp.normalizePhone(d().settings.whatsapp);
      return d().settings.whatsapp ? (p ? '✓ Se usará +' + p : 'Número no válido: incluye código de país (ej. 56 9 1234 5678).') : 'Sin número: el cliente solo podrá copiar el pedido.';
    };
    const phoneNote = ui.note(phoneOk());
    const pricePrev = h('span', { class: 'ro' });
    const updatePrice = () => { pricePrev.textContent = 'Ejemplo: ' + money.formatMoney(1234567, { currency: d().settings.currency, locale: d().settings.locale }); };
    updatePrice();
    box.appendChild(ui.sec('Proyecto',
      ui.row('Nombre interno', ui.text(() => d().name, c('Nombre del proyecto', (x, v) => { x.name = v; }, 'name'), { label: 'Nombre interno' })),
      ui.note('Solo lo ves tú; nunca se publica.')));
    box.appendChild(ui.sec('Tienda',
      ui.row('Nombre', ui.text(() => d().settings.storeName, c('Nombre de la tienda', (x, v) => { x.settings.storeName = v; }, 'store'), { label: 'Nombre de la tienda' })),
      ui.row('Título de la página', ui.text(() => d().settings.title, c('Título SEO', (x, v) => { x.settings.title = v; }, 'title'), { placeholder: 'Por defecto: el nombre', label: 'Título de la página' })),
      ui.row('Descripción', ui.text(() => d().settings.description, c('Descripción SEO', (x, v) => { x.settings.description = v; }, 'desc'), { multiline: true, rows: 2, label: 'Descripción para buscadores' }))));
    box.appendChild(ui.sec('Moneda',
      ui.row('Moneda', ui.select(money.CURRENCIES.map((x) => [x[0], x[2]]), () => d().settings.currency, (v) => { const cur = money.CURRENCIES.find((x) => x[0] === v); ED.commit('Moneda', (x) => { x.settings.currency = v; x.settings.locale = cur ? cur[1] : 'es-CL'; }); updatePrice(); }, { label: 'Moneda' })),
      pricePrev));
    box.appendChild(ui.sec('Pedidos por WhatsApp',
      ui.row('Número', ui.text(() => d().settings.whatsapp, (v) => { c('WhatsApp', (x, val) => { x.settings.whatsapp = val; }, 'wa')(v); phoneNote.textContent = phoneOk(); }, { type: 'tel', placeholder: '+56 9 1234 5678', label: 'Número de WhatsApp' })),
      phoneNote,
      ui.row('Saludo', ui.text(() => d().settings.greeting, c('Saludo del pedido', (x, v) => { x.settings.greeting = v; }, 'greet'), { multiline: true, rows: 2, label: 'Saludo del pedido' }))));
    box.appendChild(ui.sec('Colores', h('div', { class: 'colorgrid' }, model.COLOR_TOKENS.map((k) => ui.row(ui.TOKEN_LABEL[k], ui.color(() => d().theme.colors[k], (v) => { if (v) ED.commit('Color ' + k, (x) => { x.theme.colors[k] = v; }, { key: 'col:' + k }); }, { label: ui.TOKEN_LABEL[k], noTokens: true }))))));
    const fonts = Object.keys(R.FONT_LABELS).map((k) => [k, R.FONT_LABELS[k]]).concat(Object.keys(d().theme.customFonts || {}).map((k) => [k, d().theme.customFonts[k].name]));
    const fontList = h('div', { class: 'fontlist' });
    const buildFonts = () => {
      fontList.textContent = '';
      Object.keys(d().theme.customFonts || {}).forEach((k) => fontList.appendChild(h('div', { class: 'fitem' }, h('span', { text: d().theme.customFonts[k].name }), ui.ibtn('trash', () => {
        ED.commit('Quitar fuente', (x) => { delete x.theme.customFonts[k]; if (x.theme.fonts.heading === k) x.theme.fonts.heading = 'system'; if (x.theme.fonts.body === k) x.theme.fonts.body = 'system'; });
        renderBrand();
      }, 'Quitar fuente'))));
    };
    buildFonts();
    box.appendChild(ui.sec('Tipografías',
      ui.row('Títulos', ui.select(fonts, () => d().theme.fonts.heading, (v) => ED.commit('Fuente de títulos', (x) => { x.theme.fonts.heading = v; }), { label: 'Fuente de títulos' })),
      ui.row('Texto', ui.select(fonts, () => d().theme.fonts.body, (v) => ED.commit('Fuente de texto', (x) => { x.theme.fonts.body = v; }), { label: 'Fuente de texto' })),
      fontList, ui.btn('Subir fuente (WOFF2, TTF, OTF)…', () => ED.emit('pick-font'), 'ghost'),
      ui.note('Las fuentes subidas se incluyen en el paquete del cliente.')));
    box.appendChild(ui.sec('Estilo',
      ui.row('Radio de tarjetas', ui.num(() => d().theme.radius.card, (v) => ED.commit('Radio de tarjetas', (x) => { x.theme.radius.card = Math.max(0, v); }, { key: 'rc' }), { min: 0, w: '80px', unit: 'px' })),
      ui.row('Radio de botones', ui.num(() => d().theme.radius.button, (v) => ED.commit('Radio de botones', (x) => { x.theme.radius.button = Math.max(0, v); }, { key: 'rb' }), { min: 0, w: '80px', unit: 'px' })),
      ui.check('Mostrar SKU en las tarjetas', () => d().settings.showSku, (v) => ED.commit('SKU visible', (x) => { x.settings.showSku = v; }))));
    box.appendChild(ui.sec('Barra inferior (móvil)',
      ui.row('Botón menú', ui.text(() => d().settings.nav.menuLabel, c('Etiqueta menú', (x, v) => { x.settings.nav.menuLabel = v; }, 'nm'), { label: 'Etiqueta del menú' })),
      ui.row('Botón carrito', ui.text(() => d().settings.nav.cartLabel, c('Etiqueta carrito', (x, v) => { x.settings.nav.cartLabel = v; }, 'nc'), { label: 'Etiqueta del carrito' })),
      ui.check('Mostrar subtotal en el botón del carrito', () => d().settings.nav.showSubtotal, (v) => ED.commit('Subtotal', (x) => { x.settings.nav.showSubtotal = v; })),
      ui.note('El botón Menú abre solo las categorías. El carrito muestra cantidad y subtotal.')));
    box.appendChild(ui.sec('Insignia de demostración',
      ui.check('Mostrar insignia en la vista cliente', () => d().settings.watermark.enabled, (v) => ED.commit('Insignia', (x) => { x.settings.watermark.enabled = v; })),
      ui.row('Texto', ui.text(() => d().settings.watermark.text, c('Texto de la insignia', (x, v) => { x.settings.watermark.text = v; }, 'wm'), { label: 'Texto de la insignia' })),
      ui.note('Al exportar eliges si es demo (con insignia) o versión final (sin insignia).')));
    ui.sync();
  }

  // =====================================================================
  // wiring
  // =====================================================================
  const P = (VCS.panels = { renderLayers, renderProps, renderBrand });
  P.init = function () {
    const refreshAll = () => { renderLayers(); renderProps(); };
    ED.on('project', () => { expanded.clear(); renderBrand(); refreshAll(); });
    ED.on('selection', () => { renderLayers(); if (renderedKey !== propsKey()) renderProps(); });
    ED.on('device', () => { renderLayers(); renderProps(); });
    ED.on('tab', () => renderProps());
    ED.on('doc', (o) => {
      renderLayers();
      if (o && (o.history || o.project || o.rebuild) || renderedKey !== propsKey()) renderProps(); else ui.sync();
      if (o && (o.history || o.project)) renderBrand();
    });
  };
})(typeof window !== 'undefined' ? window : globalThis);
