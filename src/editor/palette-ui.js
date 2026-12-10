(function (root) {
  'use strict';
  const VCS = (root.VCS = root.VCS || {});
  const ED = VCS.ed, S = ED.S, ui = VCS.ui, h = ui.h, color = VCS.color, lib = VCS.paletteLib, sch = VCS.scheme, ext = VCS.extract, util = VCS.util;
  const doc = root.document;
  const $ = (id) => doc.getElementById(id);

  const PS = {
    sub: 'library', libView: 'lib', q: '', tag: '', cur: null, sel: 0, rule: 'custom', model: 'hex',
    bgMode: 'white', bgCustom: '#FFFFFF', history: [], hIdx: -1, dirty: false, img: null, imgName: '', imgOpts: { count: 5, mood: 'auto', ignoreBg: true }, moreTags: false,
  };
  let CR = null; // refs of the "Crear" pane while it is mounted

  // ---------- my palettes (global to the studio, not to a project) ----------
  const MINE_KEY = 'vcs-my-palettes';
  let memMine = null;
  const validPal = (p) => p && typeof p.name === 'string' && Array.isArray(p.colors) && p.colors.length >= 2 && p.colors.every((c) => color.normHex(c));
  function loadMine() {
    try { return JSON.parse(root.localStorage.getItem(MINE_KEY) || '[]').filter(validPal); } catch (e) { return memMine || []; }
  }
  function saveMine(list) { memMine = list; try { root.localStorage.setItem(MINE_KEY, JSON.stringify(list)); } catch (e) { /* storage blocked: session only */ } }

  const copyText = async (t) => { try { await root.navigator.clipboard.writeText(t); return true; } catch (e) { return false; } };
  const hexes = () => PS.cur.colors;
  const currentScheme = () => (S.doc && S.doc.palette && S.doc.palette.scheme) || null;
  const meta = () => ({ name: PS.cur.name, colors: PS.cur.colors, bgMode: PS.bgMode, bgCustom: PS.bgCustom });
  const bgHex = () => sch.bgFor(PS.bgMode, PS.bgCustom, PS.cur.colors);
  const strip = (colors, cls) => h('span', { class: 'strip ' + (cls || '') }, colors.map((c) => h('i', { style: 'background:' + c, title: c })));

  // ---------- core actions ----------
  function choose(p, apply) {
    PS.cur = { name: p.name, colors: p.colors.map((c) => color.normHex(c)).slice(0, 8), from: p.id || null, myId: p.mine ? p.id : null };
    PS.sel = 0; PS.dirty = true;
    renderStrip(); renderBody(); renderHint();
    if (apply) doApply();
  }
  function pushHistory(s) {
    PS.history = PS.history.slice(0, PS.hIdx + 1);
    PS.history.push(s); PS.hIdx = PS.history.length - 1;
    if (PS.history.length > 60) { PS.history.shift(); PS.hIdx--; }
  }
  function doApply() {
    const s = sch.balanced(PS.cur.colors, { bg: bgHex() });
    pushHistory(s);
    ED.applyScheme(s, meta(), { label: 'Aplicar colores' });
    PS.dirty = false; renderHint(); renderDist(); renderNav();
    ED.toast('Colores aplicados · «' + PS.cur.name + '»');
  }
  function doRemix() {
    const avoid = PS.history.map((x) => x.sig);
    const s = sch.remix(PS.cur.colors, { bg: bgHex(), avoid });
    pushHistory(s);
    ED.applyScheme(s, meta(), { label: 'Remix de colores' });
    PS.dirty = false; renderHint(); renderDist(); renderNav();
  }
  function stepHistory(d) {
    const i = PS.hIdx + d;
    if (i < 0 || i >= PS.history.length) return;
    PS.hIdx = i;
    ED.applyScheme(PS.history[i], meta(), { label: 'Distribución ' + (d < 0 ? 'anterior' : 'siguiente') });
    renderDist(); renderNav();
  }
  // background: always applied on top of the current distribution (white by default)
  // While the user drags a native color picker we update values in place (never rebuild the controls) or the picker would close.
  function commitScheme(s, opts) {
    PS.busy = true;
    try { ED.applyScheme(s, meta(), opts); } finally { PS.busy = false; }
    updateDistValues();
  }
  function setBg(mode, custom, live) {
    PS.bgMode = mode; if (custom) PS.bgCustom = custom;
    const base = currentScheme() || sch.fromTokens(S.doc.theme.colors);
    const s = sch.rebase(base, bgHex());
    if (!currentScheme()) pushHistory(s);
    commitScheme(s, { label: 'Fondo de la página', key: 'pal-bg' });
    if (!live) renderBgSel();
  }
  const getPath = (o, path) => path.split('.').reduce((x, k) => (x == null ? x : x[k]), o);
  function setField(path, value) {
    const base = currentScheme() || sch.fromTokens(S.doc.theme.colors);
    let s;
    if (/\.mode$/.test(path)) s = sch.setBlockMode(base, path.split('.')[0], value);
    else {
      s = util.clone(base);
      const parts = path.split('.');
      let o = s;
      for (let i = 0; i < parts.length - 1; i++) o = o[parts[i]];
      o[parts[parts.length - 1]] = value;
    }
    if (path === 'bg') { PS.bgMode = 'custom'; PS.bgCustom = value; renderBgSel(); }
    commitScheme(s, { label: 'Editar distribución', key: 'pal-field:' + path });
  }
  function updateDistValues() {
    const box = $('pal-dist');
    if (!box) return;
    const sc = currentScheme() || sch.fromTokens(S.doc.theme.colors);
    box.querySelectorAll('[data-path]').forEach((el) => {
      if (doc.activeElement === el && el.type !== 'color') return;
      const v = getPath(sc, el.dataset.path);
      if (v == null) return;
      if (el.type === 'color') el.value = color.normHex(v) || '#000000'; else el.value = v;
    });
    renderReport(sc);
  }
  function renderReport(sc) {
    const box = $('pal-report');
    if (!box) return;
    box.textContent = '';
    sch.report(sc || currentScheme() || sch.fromTokens(S.doc.theme.colors)).forEach((r) => box.appendChild(h('div', { class: 'rep ' + r.level }, h('span', { class: 'rsw', style: 'background:' + r.bg + ';color:' + r.fg, text: 'Aa' }), h('span', { class: 'rl', text: r.label }), h('span', { class: 'rr', text: r.ratio + ':1 ' + (r.level === 'ok' ? '✓' : r.level === 'warn' ? '!' : '✕') }))));
  }

  // ---------- header (active palette + apply / remix) ----------
  function buildHeader() {
    const box = $('pal-active');
    box.textContent = '';
    box.appendChild(h('div', { class: 'pal-title' }, h('strong', { text: 'Paleta activa' }), h('input', { id: 'pal-name', class: 'in', 'aria-label': 'Nombre de la paleta', value: PS.cur.name, oninput: (e) => { PS.cur.name = e.target.value; } })));
    box.appendChild(h('div', { id: 'pal-strip', class: 'pal-swatches' }));
    box.appendChild(h('div', { class: 'pal-actions' },
      h('button', { type: 'button', id: 'pal-apply', class: 'btn primary big', onclick: doApply, title: 'Aplica la paleta a la plantilla (fondo blanco por defecto)' }, h('span', { html: ui.icon('palette') }), h('span', { text: 'Aplicar colores' })),
      h('button', { type: 'button', id: 'pal-remix', class: 'btn big remix', onclick: doRemix, title: 'Otra distribución de los mismos colores (Shift+R). Púlsalo las veces que quieras.' }, h('span', { html: ui.icon('dice') }), h('span', { text: 'Remix' }))));
    box.appendChild(h('div', { class: 'pal-nav' },
      h('button', { type: 'button', id: 'pal-prev', class: 'btn ghost', onclick: () => stepHistory(-1), 'aria-label': 'Distribución anterior', text: '◀ Anterior' }),
      h('span', { id: 'pal-count', class: 'pal-count' }),
      h('button', { type: 'button', id: 'pal-next', class: 'btn ghost', onclick: () => stepHistory(1), 'aria-label': 'Distribución siguiente', text: 'Siguiente ▶' })));
    box.appendChild(h('div', { class: 'pal-bg' }, h('span', { class: 'lbl', text: 'Fondo' }), h('div', { id: 'pal-bgsel', class: 'segline' })));
    box.appendChild(h('p', { id: 'pal-hint', class: 'note' }));
    box.appendChild(h('div', { class: 'pal-tabs', role: 'tablist' }, [['library', 'Biblioteca'], ['create', 'Crear'], ['image', 'Desde imagen']].map((t) => h('button', { type: 'button', role: 'tab', 'data-sub': t[0], onclick: () => { PS.sub = t[0]; renderBody(); markSub(); } }, t[1]))));
    renderStrip(); renderBgSel(); renderNav(); renderHint(); markSub();
  }
  function markSub() { doc.querySelectorAll('.pal-tabs button').forEach((b) => { const on = b.dataset.sub === PS.sub; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); }); }

  function renderStrip() {
    const box = $('pal-strip');
    if (!box) return;
    box.textContent = '';
    PS.cur.colors.forEach((c, i) => {
      const b = h('button', { type: 'button', class: 'pal-sw' + (PS.sub === 'create' && i === PS.sel ? ' sel' : ''), style: 'background:' + c, title: c + ' — clic para editar este color', 'aria-label': 'Color ' + (i + 1) + ' ' + c, onclick: () => { PS.sel = i; if (PS.sub !== 'create') { PS.sub = 'create'; markSub(); renderBody(); } else refreshCreate(true); renderStrip(); } },
        h('span', { class: 'hx', text: c.slice(1) }));
      box.appendChild(b);
    });
    const nm = $('pal-name'); if (nm && doc.activeElement !== nm) nm.value = PS.cur.name;
  }
  function renderNav() {
    const p = $('pal-prev'), n = $('pal-next'), c = $('pal-count');
    if (!p) return;
    p.disabled = PS.hIdx <= 0; n.disabled = PS.hIdx >= PS.history.length - 1;
    c.textContent = PS.history.length ? 'Distribución ' + (PS.hIdx + 1) + ' de ' + PS.history.length : 'Sin aplicar';
  }
  function renderHint() {
    const el = $('pal-hint'), a = $('pal-apply');
    if (!el) return;
    const applied = currentScheme();
    a.classList.toggle('pulse', PS.dirty);
    el.hidden = !PS.dirty;
    el.textContent = PS.dirty ? (applied ? 'La paleta cambió: pulsa «Aplicar colores» o «Remix» para verla en la plantilla.' : 'Elige o crea una paleta y pulsa «Aplicar colores».') : 'Aplicada: ajusta la distribución abajo, o pulsa Remix para probar otras.';
  }
  function renderBgSel() {
    const box = $('pal-bgsel');
    if (!box) return;
    box.textContent = '';
    [['white', 'Blanco'], ['tint', 'Tinte'], ['custom', 'Color…']].forEach((m) => {
      box.appendChild(h('button', { type: 'button', class: 'segb' + (PS.bgMode === m[0] ? ' on' : ''), 'aria-pressed': PS.bgMode === m[0] ? 'true' : 'false', onclick: () => { if (m[0] === 'custom') { const inp = $('pal-bgpick'); if (inp) inp.click(); } else setBg(m[0]); } }, m[1]));
    });
    box.appendChild(h('input', { id: 'pal-bgpick', type: 'color', class: 'clr', value: PS.bgMode === 'custom' ? PS.bgCustom : '#FFFFFF', 'aria-label': 'Color de fondo personalizado', oninput: (e) => { setBg('custom', e.target.value.toUpperCase(), true); box.querySelectorAll('.segb').forEach((b, i) => b.classList.toggle('on', i === 2)); } }));
  }

  // ---------- body router ----------
  function renderBody() {
    const body = $('pal-body');
    if (!body) return;
    body.textContent = ''; CR = null;
    if (PS.sub === 'library') body.appendChild(libPane());
    else if (PS.sub === 'create') body.appendChild(createPane());
    else body.appendChild(imagePane());
    renderStrip();
  }

  // ---------- Biblioteca ----------
  function libPane() {
    const pane = h('div', { class: 'pal-pane' });
    const mine = loadMine().map((p) => Object.assign({}, p, { mine: true, popular: false, tags: p.tags || [] }));
    const searchIn = h('input', { class: 'in', type: 'search', placeholder: 'Buscar por nombre, estilo o color (#hex)', value: PS.q, 'aria-label': 'Buscar paletas' });
    const grid = h('div', { class: 'pgrid' });
    const count = h('span', { class: 'pcount' });
    function drawGrid() {
      grid.textContent = '';
      const src = PS.libView === 'mine' ? mine : lib.PALETTES;
      let list = lib.search(PS.q, PS.tag, src);
      if (PS.libView === 'lib' && !PS.q && !PS.tag) list = list.slice().sort((a, b) => (b.popular ? 1 : 0) - (a.popular ? 1 : 0));
      count.textContent = list.length + (PS.libView === 'mine' ? ' guardadas' : ' paletas');
      if (!list.length) grid.appendChild(h('p', { class: 'empty', text: PS.libView === 'mine' ? 'Aún no guardaste paletas. Crea una en la pestaña «Crear» o extrae una desde una imagen.' : 'Ninguna paleta coincide con la búsqueda.' }));
      list.forEach((p) => {
        const on = PS.cur.from === p.id || (p.mine && PS.cur.myId === p.id);
        const card = h('div', { class: 'pcard' + (on ? ' on' : '') },
          h('button', { type: 'button', class: 'pc-main', title: p.name + ' · ' + p.colors.join(' ') + ' (doble clic: aplicar)', onclick: () => choose(p, false), ondblclick: () => choose(p, true) },
            strip(p.colors, 'big'), h('span', { class: 'pc-name', text: p.name }), p.tags && p.tags.length ? h('span', { class: 'pc-tags', text: p.tags.filter((t) => t !== 'popular').slice(0, 3).join(' · ') }) : null),
          h('span', { class: 'pc-act' },
            h('button', { type: 'button', class: 'mini', text: 'Aplicar', onclick: () => choose(p, true) }),
            h('button', { type: 'button', class: 'mini', text: 'Editar copia', onclick: () => { choose(p, false); PS.sub = 'create'; markSub(); renderBody(); } }),
            p.mine ? h('button', { type: 'button', class: 'mini', 'aria-label': 'Eliminar ' + p.name, html: ui.icon('trash'), onclick: () => { saveMine(loadMine().filter((x) => x.id !== p.id)); renderBody(); } }) : null));
        grid.appendChild(card);
      });
    }
    searchIn.addEventListener('input', () => { PS.q = searchIn.value; drawGrid(); });
    pane.appendChild(h('div', { class: 'segline wide' },
      h('button', { type: 'button', class: 'segb' + (PS.libView === 'lib' ? ' on' : ''), text: 'Biblioteca (' + lib.PALETTES.length + ')', onclick: () => { PS.libView = 'lib'; renderBody(); } }),
      h('button', { type: 'button', class: 'segb' + (PS.libView === 'mine' ? ' on' : ''), text: 'Mis paletas (' + mine.length + ')', onclick: () => { PS.libView = 'mine'; renderBody(); } })));
    pane.appendChild(searchIn);
    if (PS.libView === 'lib') {
      const tags = [['', 'Todas']].concat(lib.TAGS);
      const shown = PS.moreTags ? tags : tags.slice(0, 11);
      pane.appendChild(h('div', { class: 'tagrow' }, shown.map((t) => h('button', { type: 'button', class: 'tagchip' + (PS.tag === t[0] ? ' on' : ''), text: t[1], onclick: () => { PS.tag = t[0]; renderBody(); } })),
        h('button', { type: 'button', class: 'tagchip more', text: PS.moreTags ? 'Menos' : 'Más…', onclick: () => { PS.moreTags = !PS.moreTags; renderBody(); } })));
    }
    pane.appendChild(count);
    pane.appendChild(grid);
    drawGrid();
    // paste import: any HEX list (Adobe Color, Coolors, a brand guide…)
    const ta = h('textarea', { class: 'in', rows: 2, placeholder: 'Pega colores: #2B3A67, #496A81 … o un enlace con códigos', 'aria-label': 'Pegar colores' });
    pane.appendChild(h('details', { class: 'pal-paste' }, h('summary', { text: 'Importar colores pegados (HEX, RGB, enlaces)' }), ta,
      ui.btn('Usar estos colores', () => {
        const cs = color.parseColors(ta.value);
        if (cs.length < 2) { ED.toast('Pega al menos 2 colores (HEX como #2B3A67).'); return; }
        choose({ name: 'Paleta importada', colors: cs }, false); PS.sub = 'create'; markSub(); renderBody();
      }, 'ghost')));
    pane.appendChild(h('p', { class: 'note', text: 'Biblioteca propia de Valtier Catalog Studio (paletas originales por estilo, estación y tema). Para usar una paleta de Adobe Color, cópiala como lista HEX y pégala arriba.' }));
    return pane;
  }

  // ---------- Crear (rueda de color) ----------
  const MODELS = [['hex', 'HEX'], ['rgb', 'RGB'], ['hsb', 'HSB'], ['cmyk', 'CMYK'], ['lab', 'LAB']];
  const W = 224;

  function regen() {
    if (PS.rule === 'custom') return;
    const base = color.hexHsv(PS.cur.colors[PS.sel]);
    const hs = color.harmony(PS.rule, base, PS.cur.colors.length, PS.sel);
    PS.cur.colors = hs.map((x, i) => (i === PS.sel ? PS.cur.colors[PS.sel] : color.hsvHex(x.h, x.s, x.v)));
  }
  function setSel(hex) {
    PS.cur.colors[PS.sel] = color.normHex(hex) || PS.cur.colors[PS.sel];
    regen(); PS.dirty = true; renderStrip(); renderHint(); refreshCreate(false);
  }

  function drawWheel(canvas, v) {
    const dpr = Math.min(2, root.devicePixelRatio || 1), size = Math.round(W * dpr);
    if (canvas.width !== size) { canvas.width = size; canvas.height = size; }
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(size, size), R = size / 2, data = img.data;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = x + 0.5 - R, dy = y + 0.5 - R, r = Math.hypot(dx, dy);
        if (r > R) continue;
        const hue = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360;
        const c = color.hsvToRgb(hue, (r / R) * 100, v);
        const o = (y * size + x) * 4;
        data[o] = c.r; data[o + 1] = c.g; data[o + 2] = c.b; data[o + 3] = r > R - 1.2 ? Math.max(0, (R - r) / 1.2) * 255 : 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  const handlePos = (hex) => {
    const hs = color.hexHsv(hex), a = hs.h * Math.PI / 180, rr = (hs.s / 100) * (W / 2);
    return { x: W / 2 + rr * Math.cos(a), y: W / 2 + rr * Math.sin(a) };
  };

  function fieldDefs(model, hex) {
    const rgb = color.hexToRgb(hex), hsv = color.rgbToHsv(rgb.r, rgb.g, rgb.b), cmyk = color.rgbToCmyk(rgb.r, rgb.g, rgb.b), lab = color.rgbToLab(rgb.r, rgb.g, rgb.b);
    const hx = (r, g, b) => color.rgbToHex({ r, g, b });
    if (model === 'rgb') return [['R', rgb.r, 0, 255, (v, a) => hx(v, a[1], a[2]), (a) => `linear-gradient(90deg,${hx(0, a[1], a[2])},${hx(255, a[1], a[2])})`], ['G', rgb.g, 0, 255, (v, a) => hx(a[0], v, a[2]), (a) => `linear-gradient(90deg,${hx(a[0], 0, a[2])},${hx(a[0], 255, a[2])})`], ['B', rgb.b, 0, 255, (v, a) => hx(a[0], a[1], v), (a) => `linear-gradient(90deg,${hx(a[0], a[1], 0)},${hx(a[0], a[1], 255)})`]];
    if (model === 'hsb') return [['H', hsv.h, 0, 360, (v, a) => color.hsvHex(v, a[1], a[2]), () => 'linear-gradient(90deg,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)'], ['S', hsv.s, 0, 100, (v, a) => color.hsvHex(a[0], v, a[2]), (a) => `linear-gradient(90deg,${color.hsvHex(a[0], 0, a[2])},${color.hsvHex(a[0], 100, a[2])})`], ['B', hsv.v, 0, 100, (v, a) => color.hsvHex(a[0], a[1], v), (a) => `linear-gradient(90deg,#000,${color.hsvHex(a[0], a[1], 100)})`]];
    if (model === 'cmyk') return [['C', cmyk.c, 0, 100, (v, a) => color.rgbToHex(color.cmykToRgb(v, a[1], a[2], a[3]))], ['M', cmyk.m, 0, 100, (v, a) => color.rgbToHex(color.cmykToRgb(a[0], v, a[2], a[3]))], ['Y', cmyk.y, 0, 100, (v, a) => color.rgbToHex(color.cmykToRgb(a[0], a[1], v, a[3]))], ['K', cmyk.k, 0, 100, (v, a) => color.rgbToHex(color.cmykToRgb(a[0], a[1], a[2], v))]];
    if (model === 'lab') return [['L', lab.l, 0, 100, (v, a) => color.rgbToHex(color.labToRgb(v, a[1], a[2]))], ['a', lab.a, -128, 127, (v, a) => color.rgbToHex(color.labToRgb(a[0], v, a[2]))], ['b', lab.b, -128, 127, (v, a) => color.rgbToHex(color.labToRgb(a[0], a[1], v))]];
    return [];
  }

  function buildFields() {
    const box = CR.fields;
    box.textContent = '';
    CR.rows = [];
    const cur = () => PS.cur.colors[PS.sel];
    if (PS.model === 'hex') {
      const t = h('input', { class: 'in hexin', 'aria-label': 'Código HEX', spellcheck: false, maxLength: 7 });
      t.addEventListener('change', () => { const v = color.normHex(t.value); if (v) setSel(v); else t.value = cur(); });
      box.appendChild(h('div', { class: 'frow' }, h('span', { class: 'fl', text: 'HEX' }), t, ui.btn('Copiar', async () => { ED.toast((await copyText(cur())) ? 'Copiado ' + cur() : 'No se pudo copiar'); }, 'ghost')));
      CR.rows.push(() => { if (doc.activeElement !== t) t.value = cur(); });
      return;
    }
    const defs0 = fieldDefs(PS.model, cur());
    defs0.forEach((d0, i) => {
      const rng = h('input', { type: 'range', class: 'rng ch', min: d0[2], max: d0[3], step: 1, 'aria-label': d0[0] });
      const num = h('input', { type: 'number', class: 'in num', min: d0[2], max: d0[3], step: 1, 'aria-label': d0[0] + ' (valor)' });
      const apply = (val) => {
        const defs = fieldDefs(PS.model, cur());
        const vals = defs.map((x) => x[1]);
        vals[i] = color.clamp(parseFloat(val), d0[2], d0[3]);
        if (Number.isFinite(vals[i])) setSel(defs[i][4](vals[i], vals));
      };
      rng.addEventListener('input', () => apply(rng.value));
      num.addEventListener('input', () => { if (num.value !== '' && Number.isFinite(parseFloat(num.value))) apply(num.value); });
      box.appendChild(h('div', { class: 'frow' }, h('span', { class: 'fl', text: d0[0] }), rng, num));
      CR.rows.push(() => {
        const defs = fieldDefs(PS.model, cur()), d = defs[i], vals = defs.map((x) => x[1]);
        rng.value = d[1]; if (doc.activeElement !== num) num.value = Math.round(d[1]);
        if (d[5]) rng.style.background = d[5](vals); else rng.style.background = '';
      });
    });
  }

  // The wheel repaint is deferred; capture the refs so a pane switch in between can't leave it pointing at nothing.
  function scheduleWheel() {
    const refs = CR;
    if (!refs) return;
    cancelAnimationFrame(refs.raf);
    let done = false;
    const run = () => { if (done) return; done = true; if (refs.canvas && refs.canvas.isConnected) drawWheel(refs.canvas, refs.wheelV); };
    refs.raf = requestAnimationFrame(run);
    setTimeout(run, 60);
  }

  function refreshCreate(redrawWheel) {
    if (!CR) return;
    const cols = PS.cur.colors;
    if (PS.sel >= cols.length) PS.sel = cols.length - 1;
    const sel = cols[PS.sel], hs = color.hexHsv(sel);
    CR.handles.forEach((hd, i) => {
      hd.style.display = i < cols.length ? '' : 'none';
      if (i >= cols.length) return;
      const p = handlePos(cols[i]);
      hd.style.left = p.x + 'px'; hd.style.top = p.y + 'px'; hd.style.background = cols[i];
      hd.classList.toggle('base', i === PS.sel);
    });
    CR.bright.value = Math.round(hs.v);
    CR.bright.style.background = 'linear-gradient(90deg,#000,' + color.hsvHex(hs.h, hs.s, 100) + ')';
    CR.rows.forEach((fn) => fn());
    CR.sw.forEach((b, i) => { b.classList.toggle('sel', i === PS.sel); });
    if (redrawWheel !== false) {
      CR.wheelV = hs.v;
      scheduleWheel();
    }
    CR.counts.textContent = cols.length + ' de 8 colores';
  }

  function createPane() {
    const pane = h('div', { class: 'pal-pane' });
    CR = { rows: [], handles: [], sw: [], raf: 0 };
    // swatch toolbar
    const row = h('div', { class: 'pal-edit' });
    CR.counts = h('span', { class: 'pcount' });
    const addBtn = ui.btn('＋ Color', () => {
      if (PS.cur.colors.length >= 8) { ED.toast('Máximo 8 colores.'); return; }
      const base = color.hexHsv(PS.cur.colors[PS.sel]);
      PS.cur.colors.push(color.hsvHex(base.h + 40, base.s, base.v));
      PS.sel = PS.cur.colors.length - 1; regen(); PS.dirty = true; renderBody(); renderHint();
    }, 'ghost');
    const delBtn = ui.btn('− Quitar', () => {
      if (PS.cur.colors.length <= 2) { ED.toast('Una paleta necesita al menos 2 colores.'); return; }
      PS.cur.colors.splice(PS.sel, 1); PS.sel = Math.max(0, PS.sel - 1); regen(); PS.dirty = true; renderBody(); renderHint();
    }, 'ghost');
    const mv = (d) => () => {
      const j = PS.sel + d;
      if (j < 0 || j >= PS.cur.colors.length) return;
      const c = PS.cur.colors; [c[PS.sel], c[j]] = [c[j], c[PS.sel]]; PS.sel = j; PS.dirty = true; renderBody(); renderHint();
    };
    row.appendChild(addBtn); row.appendChild(delBtn); row.appendChild(ui.ibtn('up', mv(-1), 'Mover color a la izquierda', 'rot-l')); row.appendChild(ui.ibtn('down', mv(1), 'Mover color a la derecha', 'rot-r'));
    row.appendChild(ui.btn('Copiar paleta', async () => { ED.toast((await copyText(PS.cur.colors.join(', '))) ? 'Paleta copiada' : 'No se pudo copiar'); }, 'ghost'));
    pane.appendChild(row); pane.appendChild(CR.counts);
    // harmony rule
    const rule = h('select', { class: 'in', 'aria-label': 'Regla de armonía' }, color.RULES.map((r) => h('option', { value: r[0], text: r[1] })));
    rule.value = PS.rule;
    rule.addEventListener('change', () => { PS.rule = rule.value; regen(); PS.dirty = true; renderStrip(); renderHint(); refreshCreate(false); });
    pane.appendChild(h('div', { class: 'row' }, h('span', { class: 'lbl', text: 'Armonía' }), h('span', { class: 'ctl' }, rule)));
    pane.appendChild(h('p', { class: 'note', text: 'El color con anillo grande es la base. Con una regla distinta de «Personalizado», al moverlo los demás lo siguen; en «Personalizado» cada punto es libre.' }));
    // wheel
    const canvas = h('canvas', { class: 'wheel', width: W, height: W, 'aria-label': 'Rueda de color' });
    canvas.style.width = W + 'px'; canvas.style.height = W + 'px';
    CR.canvas = canvas;
    const wrap = h('div', { class: 'wheelwrap' }, canvas);
    wrap.style.width = W + 'px'; wrap.style.height = W + 'px';
    for (let i = 0; i < 8; i++) {
      const hd = h('span', { class: 'whandle' });
      CR.handles.push(hd); wrap.appendChild(hd);
    }
    let dragging = false;
    const toHS = (ev) => {
      const r = canvas.getBoundingClientRect(), x = ev.clientX - r.left - r.width / 2, y = ev.clientY - r.top - r.height / 2, R = r.width / 2;
      return { h: (Math.atan2(y, x) * 180 / Math.PI + 360) % 360, s: Math.min(1, Math.hypot(x, y) / R) * 100 };
    };
    const move = (ev) => {
      const p = toHS(ev), v = color.hexHsv(PS.cur.colors[PS.sel]).v;
      PS.cur.colors[PS.sel] = color.hsvHex(p.h, p.s, v);
      regen(); PS.dirty = true; renderStrip(); renderHint(); refreshCreate(false);
    };
    wrap.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      try { wrap.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
      const r = canvas.getBoundingClientRect(), mx = ev.clientX - r.left, my = ev.clientY - r.top;
      let best = -1, bd = 18;
      PS.cur.colors.forEach((c, i) => { const p = handlePos(c), d = Math.hypot(p.x - mx, p.y - my); if (d < bd) { bd = d; best = i; } });
      if (best >= 0 && best !== PS.sel) { PS.sel = best; renderStrip(); refreshCreate(true); }
      dragging = true; move(ev);
    });
    wrap.addEventListener('pointermove', (ev) => { if (dragging) move(ev); });
    const stop = () => { dragging = false; };
    wrap.addEventListener('pointerup', stop); wrap.addEventListener('pointercancel', stop);
    // brightness
    CR.bright = h('input', { type: 'range', class: 'rng bright', min: 0, max: 100, step: 1, 'aria-label': 'Brillo' });
    CR.bright.addEventListener('input', () => {
      const hs = color.hexHsv(PS.cur.colors[PS.sel]);
      PS.cur.colors[PS.sel] = color.hsvHex(hs.h, hs.s, parseFloat(CR.bright.value));
      regen(); PS.dirty = true; renderStrip(); renderHint(); refreshCreate(false);
      CR.wheelV = parseFloat(CR.bright.value); scheduleWheel();
    });
    pane.appendChild(h('div', { class: 'wheelbox' }, wrap, h('div', { class: 'brightrow' }, h('span', { class: 'fl', text: 'Brillo' }), CR.bright)));
    // color model
    CR.tabs = h('div', { class: 'segline wide' }, MODELS.map((m) => h('button', { type: 'button', class: 'segb' + (PS.model === m[0] ? ' on' : ''), text: m[1], onclick: () => { PS.model = m[0]; CR.tabs.querySelectorAll('.segb').forEach((b, i) => b.classList.toggle('on', MODELS[i][0] === PS.model)); buildFields(); refreshCreate(false); } })));
    CR.fields = h('div', { class: 'fields' });
    pane.appendChild(CR.tabs); pane.appendChild(CR.fields);
    const tools = h('div', { class: 'btnrow wrap' });
    if (root.EyeDropper) tools.appendChild(ui.btn('Cuentagotas', async () => { try { const r = await new root.EyeDropper().open(); setSel(r.sRGBHex); } catch (e) { /* cancelled */ } }, 'ghost'));
    tools.appendChild(ui.btn('Guardar en Mis paletas', () => saveCurrent(false), 'ghost'));
    if (PS.cur.myId) tools.appendChild(ui.btn('Guardar como nueva', () => saveCurrent(true), 'ghost'));
    pane.appendChild(tools);
    buildFields();
    CR.sw = []; // strip swatches are rendered in the header; keep array for symmetry
    refreshCreate(true);
    return pane;
  }

  function saveCurrent(asNew) {
    const list = loadMine();
    const id = !asNew && PS.cur.myId ? PS.cur.myId : 'my-' + util.uid('');
    const rec = { id, name: PS.cur.name || 'Mi paleta', colors: PS.cur.colors.slice(), tags: [], at: Date.now() };
    const i = list.findIndex((p) => p.id === id);
    if (i >= 0) list[i] = rec; else list.unshift(rec);
    saveMine(list.slice(0, 200));
    PS.cur.myId = id;
    ED.toast('Guardada en Mis paletas');
    if (PS.sub === 'create') renderBody();
  }

  // ---------- Desde imagen ----------
  function imagePane() {
    const pane = h('div', { class: 'pal-pane' });
    const fileIn = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml', hidden: true });
    const preview = h('div', { class: 'imgpick' });
    const result = h('div', { class: 'imgres' });
    const drop = h('div', { class: 'dropzone', tabindex: 0, role: 'button', 'aria-label': 'Subir imagen o logotipo' }, h('span', { html: ui.icon('upload') }), h('strong', { text: 'Sube una imagen o logotipo' }), h('span', { class: 'note', text: 'JPG, PNG, WebP, GIF o SVG. También puedes arrastrarla aquí.' }));
    drop.addEventListener('click', () => fileIn.click());
    drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileIn.click(); } });
    ['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
    drop.addEventListener('drop', (e) => { const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) load(f, f.name); });
    fileIn.addEventListener('change', () => { if (fileIn.files[0]) load(fileIn.files[0], fileIn.files[0].name); fileIn.value = ''; });
    async function load(blob, name) {
      try {
        if (blob.size > 15 * 1024 * 1024) throw new Error('La imagen pesa más de 15 MB.');
        PS.img = await ext.loadPixels(blob, 200); PS.imgName = name;
        draw();
      } catch (err) { ED.toast(err.message || 'No se pudo leer la imagen'); }
    }
    const used = [];
    Object.keys(S.doc.assets).forEach((id) => { const a = S.doc.assets[id]; if (/^image\//.test(a.mime) && ED.assets.get(id)) used.push(a); });
    const fromProject = used.length ? h('div', { class: 'proj-imgs' }, h('span', { class: 'note', text: 'o usa una imagen del proyecto:' }), h('div', { class: 'thumbs' }, used.slice(0, 12).map((a) => h('button', { type: 'button', class: 'thumb', title: a.name, 'aria-label': 'Usar ' + a.name, onclick: () => load(ED.assets.get(a.id).blob, a.name) }, h('img', { src: ED.assetUrl(a.id), alt: '' }))))) : null;
    function extractNow() {
      if (!PS.img) return [];
      return ext.extractPalette(PS.img.data, PS.imgOpts);
    }
    function draw() {
      preview.textContent = ''; result.textContent = '';
      if (!PS.img) return;
      const cv = h('canvas', { class: 'imgcv', width: PS.img.width, height: PS.img.height, title: 'Clic en la imagen para añadir ese color', 'aria-label': 'Vista previa de la imagen; haz clic para tomar un color' });
      cv.getContext('2d').drawImage(PS.img.canvas, 0, 0);
      cv.addEventListener('click', (e) => {
        const r = cv.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / r.width * cv.width), y = Math.floor((e.clientY - r.top) / r.height * cv.height);
        const d = cv.getContext('2d').getImageData(x, y, 1, 1).data;
        if (d[3] < 40) { ED.toast('Ese punto es transparente.'); return; }
        if (PS.cur.colors.length >= 8) { ED.toast('La paleta ya tiene 8 colores.'); return; }
        PS.cur.colors.push(color.rgbToHex({ r: d[0], g: d[1], b: d[2] })); PS.dirty = true; renderStrip(); renderHint();
        ED.toast('Color añadido a la paleta activa');
      });
      preview.appendChild(cv);
      preview.appendChild(h('span', { class: 'note', text: PS.imgName }));
      const cols = extractNow();
      const moodSel = h('select', { class: 'in', 'aria-label': 'Ambiente' }, ext.MOODS.map((m) => h('option', { value: m[0], text: m[1] })));
      moodSel.value = PS.imgOpts.mood;
      moodSel.addEventListener('change', () => { PS.imgOpts.mood = moodSel.value; draw(); });
      const cnt = h('input', { type: 'range', class: 'rng', min: 3, max: 8, step: 1, value: PS.imgOpts.count, 'aria-label': 'Cantidad de colores' });
      cnt.addEventListener('change', () => { PS.imgOpts.count = parseInt(cnt.value, 10); draw(); });
      const cntLbl = h('span', { class: 'fl', text: PS.imgOpts.count });
      cnt.addEventListener('input', () => { cntLbl.textContent = cnt.value; });
      const bg = h('input', { type: 'checkbox' }); bg.checked = PS.imgOpts.ignoreBg;
      bg.addEventListener('change', () => { PS.imgOpts.ignoreBg = bg.checked; draw(); });
      result.appendChild(h('div', { class: 'row' }, h('span', { class: 'lbl', text: 'Ambiente' }), h('span', { class: 'ctl' }, moodSel)));
      result.appendChild(h('div', { class: 'row' }, h('span', { class: 'lbl', text: 'Colores' }), h('span', { class: 'ctl' }, cnt, cntLbl)));
      result.appendChild(h('label', { class: 'check' }, bg, h('span', { text: 'Ignorar fondo blanco o transparente (ideal para logotipos)' })));
      result.appendChild(cols.length ? strip(cols, 'huge') : h('p', { class: 'note', text: 'No se encontraron colores. Desmarca «Ignorar fondo blanco».' }));
      result.appendChild(h('div', { class: 'btnrow wrap' },
        ui.btn('Usar esta paleta', () => { choose({ name: 'De ' + (PS.imgName || 'imagen').replace(/\.[^.]+$/, '').slice(0, 30), colors: cols }, false); PS.sub = 'create'; markSub(); renderBody(); }, 'primary'),
        ui.btn('Aplicar colores ahora', () => { choose({ name: 'De ' + (PS.imgName || 'imagen').replace(/\.[^.]+$/, '').slice(0, 30), colors: cols }, true); }, 'ghost')));
      if (cols.length < 2) result.querySelectorAll('.btnrow .btn').forEach((b) => { b.disabled = true; });
    }
    pane.appendChild(drop); pane.appendChild(fileIn);
    if (fromProject) pane.appendChild(fromProject);
    pane.appendChild(preview); pane.appendChild(result);
    pane.appendChild(h('p', { class: 'note', text: 'Elige el ambiente como en Adobe Color: Colorido, Brillante, Apagado, Intenso u Oscuro. El resultado es siempre el mismo para la misma imagen.' }));
    if (PS.img) draw();
    return pane;
  }

  // ---------- Distribución (editable) ----------
  function renderDist() {
    const box = $('pal-dist');
    if (!box || !S.doc) return;
    const s = currentScheme();
    box.textContent = '';
    const sc = s || sch.fromTokens(S.doc.theme.colors);
    const field = (label, path, get) => {
      const val = get(sc);
      const pick = h('input', { type: 'color', class: 'clr', value: color.normHex(val) || '#000000', 'aria-label': label + ' (selector)', 'data-path': path });
      const txt = h('input', { class: 'in hexin', value: val, spellcheck: false, 'aria-label': label, 'data-path': path });
      const commitHex = (v) => { const n = color.normHex(v); if (n) setField(path, n); };
      pick.addEventListener('input', () => commitHex(pick.value));
      txt.addEventListener('change', () => commitHex(txt.value));
      const chips = h('span', { class: 'mini-chips' }, PS.cur.colors.map((c) => h('button', { type: 'button', class: 'mchip', style: 'background:' + c, title: c, 'aria-label': 'Usar ' + c + ' en ' + label, onclick: () => commitHex(c) })));
      return h('div', { class: 'drow' }, h('span', { class: 'dl', text: label }), pick, txt, chips);
    };
    const modeSel = (label, key) => h('div', { class: 'drow' }, h('span', { class: 'dl', text: label }), h('select', { class: 'in', 'aria-label': label, 'data-path': key + '.mode', onchange: (e) => setField(key + '.mode', e.target.value) }, sch.MODES.filter((m) => key === 'hero' || m[0] !== 'duo').map((m) => h('option', { value: m[0], text: m[1], selected: sc[key].mode === m[0] }))));
    box.appendChild(h('div', { class: 'dgroup' }, h('h4', { text: 'Página y texto' }),
      field('Fondo de la página', 'bg', (x) => x.bg), field('Tarjetas y paneles', 'surface', (x) => x.surface), field('Líneas y bordes', 'line', (x) => x.line),
      field('Texto', 'text', (x) => x.text), field('Texto suave', 'muted', (x) => x.muted), field('Títulos de sección', 'title', (x) => x.title)));
    box.appendChild(h('div', { class: 'dgroup' }, h('h4', { text: 'Marca' }),
      field('Primario (botones, precios)', 'primary', (x) => x.primary), field('Primario oscuro', 'primaryDark', (x) => x.primaryDark), field('Acento (ofertas, contador)', 'accent', (x) => x.accent)));
    box.appendChild(h('div', { class: 'dgroup' }, h('h4', { text: 'Portada' }), modeSel('Estilo del hero', 'hero'),
      field('Hero · color 1', 'hero.from', (x) => x.hero.from), field('Hero · color 2', 'hero.to', (x) => x.hero.to), field('Botón principal', 'cta', (x) => x.cta)));
    box.appendChild(h('div', { class: 'dgroup' }, h('h4', { text: 'Banda final' }), modeSel('Estilo de la banda', 'band'),
      field('Banda · color 1', 'band.from', (x) => x.band.from), field('Banda · color 2', 'band.to', (x) => x.band.to), field('Botón final', 'ctaFinal', (x) => x.ctaFinal)));
    // readability
    box.appendChild(h('div', { class: 'dgroup' }, h('h4', { text: 'Legibilidad (WCAG)' }), h('div', { id: 'pal-report' })));
    renderReport(sc);
    box.appendChild(h('div', { class: 'btnrow wrap' }, ui.btn('Restablecer distribución equilibrada', doApply, 'ghost'),
      ui.note('Cada capa de la plantilla sigue siendo editable en el panel Propiedades (relleno, texto, bordes…). Puedes cambiar cualquier color a mano.')));
  }

  // ---------- init ----------
  const PU = (VCS.paletteUI = { choose, doApply, doRemix });
  PU.init = function () {
    const mount = $('palette-panel');
    mount.appendChild(h('div', { id: 'pal-active', class: 'pal-active' }));
    mount.appendChild(h('div', { id: 'pal-body', class: 'pal-body' }));
    mount.appendChild(h('details', { class: 'pal-distwrap', open: true }, h('summary', { text: 'Distribución de colores en la plantilla' }), h('div', { id: 'pal-dist', class: 'pal-dist' })));
    const first = lib.PALETTES.find((p) => p.name === 'Atardecer en el Pacífico') || lib.PALETTES[0];
    PS.cur = { name: first.name, colors: first.colors.slice(), from: first.id, myId: null };
    buildHeader(); renderBody(); renderDist();
    PS.busy = false;
    ED.on('project', () => {
      const p = S.doc.palette;
      if (p) { PS.cur = { name: p.name, colors: p.colors.slice(), from: null, myId: null }; PS.bgMode = p.bgMode; PS.bgCustom = p.bgCustom; PS.history = p.scheme ? [p.scheme] : []; PS.hIdx = p.scheme ? 0 : -1; PS.dirty = false; }
      else { PS.history = []; PS.hIdx = -1; PS.bgMode = 'white'; PS.bgCustom = '#FFFFFF'; PS.dirty = true; }
      PS.sel = 0; $('pal-name').value = PS.cur.name;
      renderStrip(); renderBgSel(); renderNav(); renderHint(); renderDist(); if (PS.sub === 'create') renderBody();
    });
    ED.on('doc', (o) => {
      if (S.tab !== 'palettes' || PS.busy) return;
      if (o && o.history) { const p = S.doc.palette; if (p) { PS.cur = { name: p.name, colors: p.colors.slice(), from: null, myId: PS.cur.myId }; PS.bgMode = p.bgMode; PS.bgCustom = p.bgCustom; renderStrip(); renderBgSel(); if (PS.sub === 'create') renderBody(); } }
      if (!(o && o.palette)) renderDist();
    });
    ED.on('tab', () => { if (S.tab === 'palettes') { renderDist(); renderHint(); } });
    doc.addEventListener('keydown', (e) => {
      if (S.tab === 'palettes' && e.shiftKey && (e.key === 'R' || e.key === 'r') && !e.ctrlKey && !e.metaKey && !(e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) && !doc.querySelector('dialog[open]')) { e.preventDefault(); doRemix(); }
    });
  };
})(typeof window !== 'undefined' ? window : globalThis);
