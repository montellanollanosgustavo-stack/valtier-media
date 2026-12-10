(function (root) {
  'use strict';
  const VCS = (root.VCS = root.VCS || {});
  const util = VCS.util;
  const doc = root.document;

  const P = {
    move: 'M5 3.5l13 6.2-5.6 1.7-1.8 5.8z',
    text: 'M5 6.5V4.5h14v2M12 4.5v15M9 19.5h6',
    rect: 'M4 6h16v12H4z',
    image: 'M3.5 5h17v14h-17zM8.5 10a1.5 1.5 0 1 0 0-.01M4 17l5-4.5 4 3.5 3-2.5 4 3.5',
    button: 'M3.5 8h17v8h-17zM8 12h8',
    group: 'M3.5 7v11a1.5 1.5 0 0 0 1.5 1.5h14a1.5 1.5 0 0 0 1.5-1.5V9.5A1.5 1.5 0 0 0 19 8h-7l-2-2.5H5A1.5 1.5 0 0 0 3.5 7z',
    products: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
    tag: 'M4 12.5V5a1 1 0 0 1 1-1h7.5l7 7.5-8 8zM8.5 8.5h.01',
    eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
    eyeOff: 'M3 3l18 18M10.6 6.2A9.5 9.5 0 0 1 12 6c6 0 9.5 6 9.5 6a16 16 0 0 1-3 3.6M6.5 7.5A15 15 0 0 0 2.5 12S6 18 12 18a9.5 9.5 0 0 0 4-.9',
    lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
    unlock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 6.7-1.4',
    plus: 'M12 5v14M5 12h14',
    trash: 'M4 7h16M9 7V4.5h6V7M6.5 7l1 12.5h9l1-12.5',
    copy: 'M8 8h12v12H8zM16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8',
    up: 'M12 19V6M6 11l6-6 6 6',
    down: 'M12 5v13M6 13l6 6 6-6',
    chevR: 'M9 6l6 6-6 6',
    chevD: 'M6 9l6 6 6-6',
    star: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z',
    undo: 'M9 7L4.5 11.5 9 16M4.5 11.5H15a4.5 4.5 0 0 1 0 9h-3',
    redo: 'M15 7l4.5 4.5L15 16M19.5 11.5H9a4.5 4.5 0 0 0 0 9h3',
    hand: 'M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3',
    close: 'M6 6l12 12M18 6L6 18',
    search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM20 20l-4.8-4.8',
    download: 'M12 4v11M7 11l5 5 5-5M5 20h14',
    upload: 'M12 16V5M7 9l5-5 5 5M5 20h14',
    mobile: 'M8 3h8a1.5 1.5 0 0 1 1.5 1.5v15A1.5 1.5 0 0 1 16 21H8a1.5 1.5 0 0 1-1.5-1.5v-15A1.5 1.5 0 0 1 8 3zM11 18h2',
    desktop: 'M3.5 5h17v11h-17zM9 20h6M12 16v4',
    play: 'M8 5.5l11 6.5-11 6.5z',
    alignL: 'M4 4v16M8 7h12M8 14h7',
    alignC: 'M12 4v16M5 7h14M8 14h8',
    alignR: 'M20 4v16M4 7h12M9 14h7',
    alignT: 'M4 4h16M7 8v12M14 8v7',
    alignM: 'M4 12h16M7 5v14M14 8v8',
    alignB: 'M4 20h16M7 4v12M14 9v7',
    distH: 'M4 4v16M20 4v16M9 8h6v8H9z',
    distV: 'M4 4h16M4 20h16M8 9h8v6H8z',
    more: 'M5 12h.01M12 12h.01M19 12h.01',
    cart: 'M3 4h2.2l2.1 10.2a1.6 1.6 0 0 0 1.6 1.3h8.2a1.6 1.6 0 0 0 1.5-1.2L20.4 8H6.2M9.5 19.5h.01M17 19.5h.01',
    folder: 'M3.5 7a1.5 1.5 0 0 1 1.5-1.5h4l2 2.5h8A1.5 1.5 0 0 1 20.5 9.5v8A1.5 1.5 0 0 1 19 19H5a1.5 1.5 0 0 1-1.5-1.5z',
    warn: 'M12 4l9 16H3zM12 10v4M12 17h.01',
    check: 'M5 12.5l4.5 4.5L19 7.5',
    palette: 'M12 3a9 9 0 1 0 0 18c1.4 0 2-.9 2-1.8 0-.5-.2-.9-.5-1.3-.3-.4-.5-.8-.5-1.4 0-1 .8-1.8 1.8-1.8H17a4 4 0 0 0 4-4c0-4.4-4-7.7-9-7.7zM7.5 11.5h.01M10 7.5h.01M15 7.5h.01',
    dice: 'M5 5h14v14H5zM9 9h.01M15 9h.01M12 12h.01M9 15h.01M15 15h.01',
  };
  const icon = (name) => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + (P[name] || '') + '"/></svg>';

  // h('div', {class:'x', onclick: fn, 'data-k': 1, text:'...'}, child, [children], 'text')
  function h(tag, attrs) {
    const e = doc.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach((k) => {
        const v = attrs[k];
        if (v == null || v === false) return;
        if (k === 'class') e.className = v;
        else if (k === 'text') e.textContent = v;
        else if (k === 'html') e.innerHTML = v; // only static, trusted markup (icons)
        else if (k.slice(0, 2) === 'on' && typeof v === 'function') e.addEventListener(k.slice(2), v);
        else if (k in e && k !== 'list' && k !== 'form') { try { e[k] = v; } catch (err) { e.setAttribute(k, v); } }
        else e.setAttribute(k, v === true ? '' : v);
      });
    }
    for (let i = 2; i < arguments.length; i++) append(e, arguments[i]);
    return e;
  }
  function append(e, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) c.forEach((x) => append(e, x));
    else e.appendChild(c.nodeType ? c : doc.createTextNode(String(c)));
  }
  const btn = (label, onclick, cls, title) => h('button', { type: 'button', class: 'btn ' + (cls || ''), onclick, title, text: label });
  const ibtn = (name, onclick, title, cls) => h('button', { type: 'button', class: 'icon-btn ' + (cls || ''), onclick, title, 'aria-label': title, html: icon(name) });

  // ---------- form controls (each returns an element and registers a syncer) ----------
  let syncers = [];
  const ui = { h, icon, btn, ibtn, P };
  ui.resetSyncers = () => { syncers = []; };
  ui.sync = () => { syncers.forEach((fn) => { try { fn(); } catch (e) { /* control detached */ } }); };
  const reg = (fn) => { syncers.push(fn); fn(); };

  ui.sec = (title, ...kids) => h('section', { class: 'sec' }, title ? h('h3', { text: title }) : null, kids);
  ui.row = (label, ...ctrls) => h('div', { class: 'row' }, h('span', { class: 'lbl', text: label }), h('span', { class: 'ctl' }, ctrls));
  ui.note = (t, cls) => h('p', { class: 'note ' + (cls || ''), text: t });

  const fmtNum = (v) => (v == null || Number.isNaN(v) ? '' : String(Math.round(v * 100) / 100));
  ui.num = (get, set, o) => {
    o = o || {};
    const i = h('input', { type: 'number', class: 'in num', step: o.step || 1, min: o.min, max: o.max, inputmode: 'decimal', 'aria-label': o.label });
    if (o.w) i.style.width = o.w;
    i.addEventListener('input', () => {
      const v = parseFloat(i.value);
      if (Number.isFinite(v)) set(o.min != null && v < o.min ? o.min : (o.max != null && v > o.max ? o.max : v));
    });
    reg(() => { if (doc.activeElement !== i) i.value = fmtNum(get()); });
    return o.unit ? h('span', { class: 'unit' }, i, h('em', { text: o.unit })) : i;
  };
  ui.text = (get, set, o) => {
    o = o || {};
    const i = h(o.multiline ? 'textarea' : 'input', { class: 'in', type: o.multiline ? null : (o.type || 'text'), rows: o.rows || 3, placeholder: o.placeholder, maxLength: o.max, 'aria-label': o.label, autocomplete: 'off', spellcheck: o.spell === false ? false : null });
    i.addEventListener('input', () => set(i.value));
    reg(() => { if (doc.activeElement !== i) i.value = get() == null ? '' : get(); });
    return i;
  };
  ui.select = (options, get, set, o) => {
    const s = h('select', { class: 'in', 'aria-label': o && o.label }, options.map((x) => h('option', { value: x[0], text: x[1] })));
    s.addEventListener('change', () => set(s.value));
    reg(() => { const v = String(get() == null ? '' : get()); if (!options.some((x) => String(x[0]) === v)) { if (!Array.from(s.options).some((x) => x.value === v)) s.appendChild(h('option', { value: v, text: v })); } s.value = v; });
    return s;
  };
  ui.check = (label, get, set) => {
    const i = h('input', { type: 'checkbox' });
    i.addEventListener('change', () => set(i.checked));
    reg(() => { i.checked = !!get(); });
    return h('label', { class: 'check' }, i, h('span', { text: label }));
  };
  ui.seg = (options, get, set) => {
    const wrap = h('span', { class: 'seg', role: 'group' });
    const btns = options.map((o) => {
      const b = h('button', { type: 'button', title: o[2] || o[1], 'aria-label': o[2] || o[1], onclick: () => set(o[0]) });
      if (/^</.test(o[1])) b.innerHTML = o[1]; else b.textContent = o[1];
      wrap.appendChild(b);
      return [o[0], b];
    });
    reg(() => btns.forEach((x) => { x[1].classList.toggle('on', String(get()) === String(x[0])); x[1].setAttribute('aria-pressed', String(get()) === String(x[0]) ? 'true' : 'false'); }));
    return wrap;
  };
  ui.range = (get, set, o) => {
    const r = h('input', { type: 'range', class: 'rng', min: o.min, max: o.max, step: o.step || 1, 'aria-label': o.label });
    const n = ui.num(get, set, { min: o.min, max: o.max, step: o.step, w: '58px' });
    r.addEventListener('input', () => set(parseFloat(r.value)));
    reg(() => { r.value = get(); });
    return h('span', { class: 'rngwrap' }, r, n);
  };

  // ---------- colors ----------
  const TOKEN_LABEL = { primary: 'Primario', primaryDark: 'Primario oscuro', accent: 'Acento', text: 'Texto', muted: 'Texto suave', bg: 'Fondo', surface: 'Superficie', line: 'Líneas', onPrimary: 'Texto sobre primario', onAccent: 'Texto sobre acento' };
  ui.TOKEN_LABEL = TOKEN_LABEL;
  const hex6 = (s) => {
    s = String(s || '').trim();
    let m = /^#([0-9a-f]{3})$/i.exec(s); if (m) return '#' + m[1].split('').map((c) => c + c).join('').toLowerCase();
    m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(s); if (m) return '#' + m[1].toLowerCase();
    m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(s);
    if (m) return '#' + [m[1], m[2], m[3]].map((n) => Math.min(255, +n).toString(16).padStart(2, '0')).join('');
    return null;
  };
  ui.resolveColor = (v, theme) => {
    v = String(v || '').trim();
    if (v.charAt(0) === '@') return hex6(theme.colors[v.slice(1)]) || '#000000';
    return hex6(v) || '#000000';
  };
  ui.color = (get, set, o) => {
    o = o || {};
    const theme = () => VCS.ed.S.doc.theme;
    const picker = h('input', { type: 'color', class: 'clr', 'aria-label': (o.label || 'Color') + ' (selector)' });
    const t = h('input', { type: 'text', class: 'in clrtxt', spellcheck: false, autocomplete: 'off', 'aria-label': o.label || 'Color', placeholder: o.placeholder || '#RRGGBB o @token' });
    picker.addEventListener('input', () => set(picker.value));
    t.addEventListener('change', () => { const v = util.safeCss(t.value); if (v || (o.allowNone && !t.value.trim())) set(v); else t.value = get() || ''; });
    const toks = h('span', { class: 'toks' }, Object.keys(TOKEN_LABEL).map((k) => {
      const b = h('button', { type: 'button', class: 'tok', title: TOKEN_LABEL[k], 'aria-label': TOKEN_LABEL[k], onclick: () => set('@' + k) });
      reg(() => { b.style.background = theme().colors[k]; });
      return b;
    }));
    reg(() => { const v = get() || ''; picker.value = ui.resolveColor(v, theme()); if (doc.activeElement !== t) t.value = v; });
    return h('span', { class: 'colorctl' }, h('span', { class: 'colorline' }, picker, t), o.noTokens ? null : toks);
  };

  const splitTop = (s) => {
    const out = []; let d = 0, cur = '';
    for (const c of s) { if (c === '(') d++; if (c === ')') d--; if (c === ',' && d === 0) { out.push(cur.trim()); cur = ''; } else cur += c; }
    if (cur.trim()) out.push(cur.trim());
    return out;
  };
  const parseGrad = (v) => {
    const m = /^linear-gradient\((.*)\)$/i.exec(String(v || '').trim());
    if (!m) return null;
    const parts = splitTop(m[1]);
    let angle = 180;
    if (/^-?\d+(\.\d+)?deg$/i.test(parts[0])) angle = parseFloat(parts.shift());
    if (parts.length < 2) return null;
    return { angle, stops: parts };
  };
  const buildGrad = (g) => 'linear-gradient(' + g.angle + 'deg, ' + g.stops.join(', ') + ')';

  // none | solid | gradient. get/set work with the raw CSS string ('' = none)
  ui.fill = (get, set, o) => {
    o = o || {};
    const box = h('div', { class: 'fillctl' });
    const mode = () => { const v = get(); return !v ? 'none' : (parseGrad(v) ? 'grad' : 'solid'); };
    const modes = [['solid', 'Sólido'], ['grad', 'Degradado']];
    if (o.allowNone) modes.unshift(['none', 'Ninguno']);
    const body = h('div', { class: 'fillbody' });
    const build = () => {
      body.textContent = '';
      const m = mode();
      if (m === 'solid') body.appendChild(ui.color(get, set, { label: o.label }));
      else if (m === 'grad') {
        const g = () => parseGrad(get()) || { angle: 180, stops: ['@primary', '@primaryDark'] };
        body.appendChild(ui.row('Ángulo', ui.num(() => g().angle, (v) => { const x = g(); x.angle = v; set(buildGrad(x)); }, { step: 5, w: '64px', unit: '°' })));
        body.appendChild(ui.row('Color 1', ui.color(() => g().stops[0], (v) => { const x = g(); x.stops[0] = v; set(buildGrad(x)); })));
        body.appendChild(ui.row('Color 2', ui.color(() => g().stops[g().stops.length - 1], (v) => { const x = g(); x.stops[x.stops.length - 1] = v; set(buildGrad(x)); })));
      }
    };
    const sel = ui.seg(modes, mode, (m) => {
      if (m === 'none') set('');
      else if (m === 'solid') { const g = parseGrad(get()); set(g ? g.stops[0].split(/\s+/)[0] : (get() || '@primary')); }
      else { const base = mode() === 'solid' ? get() : '@primary'; set('linear-gradient(135deg, ' + base + ', @primaryDark)'); }
      build(); ui.sync();
    });
    build();
    box.appendChild(sel); box.appendChild(body);
    box.rebuild = () => { build(); ui.sync(); };
    return box;
  };

  ui.linkEditor = (get, set, targets) => {
    const kinds = [['', 'Sin enlace'], ['url', 'Sitio web'], ['whatsapp', 'WhatsApp'], ['tel', 'Llamar'], ['mail', 'Correo'], ['scroll', 'Ir a una sección'], ['menu', 'Abrir categorías'], ['cart', 'Abrir carrito']];
    const wrap = h('div', { class: 'linked' });
    const cur = () => get() || { kind: '', value: '', msg: '' };
    const build = () => {
      wrap.textContent = '';
      const k = cur().kind;
      wrap.appendChild(ui.select(kinds, () => cur().kind, (v) => { set(v ? { kind: v, value: v === cur().kind ? cur().value : '', msg: cur().msg } : null); build(); ui.sync(); }, { label: 'Tipo de enlace' }));
      if (k === 'url') wrap.appendChild(ui.text(() => cur().value, (v) => set({ kind: 'url', value: v, msg: '' }), { placeholder: 'https://… o #sección', label: 'URL' }));
      if (k === 'tel') wrap.appendChild(ui.text(() => cur().value, (v) => set({ kind: 'tel', value: v, msg: '' }), { placeholder: '+56 9 1234 5678', label: 'Teléfono' }));
      if (k === 'mail') wrap.appendChild(ui.text(() => cur().value, (v) => set({ kind: 'mail', value: v, msg: '' }), { placeholder: 'hola@tienda.cl', label: 'Correo' }));
      if (k === 'whatsapp') {
        wrap.appendChild(ui.text(() => cur().msg, (v) => set({ kind: 'whatsapp', value: '', msg: v }), { placeholder: 'Mensaje inicial (opcional)', label: 'Mensaje de WhatsApp', multiline: true, rows: 2 }));
        wrap.appendChild(ui.note('Usa el número configurado en la pestaña Marca.'));
      }
      if (k === 'scroll') wrap.appendChild(ui.select([['', 'Elige una capa…']].concat(targets()), () => cur().value, (v) => set({ kind: 'scroll', value: v, msg: '' }), { label: 'Sección destino' }));
    };
    build();
    return wrap;
  };

  VCS.ui = Object.assign(VCS.ui || {}, ui);
  if (typeof module !== 'undefined' && module.exports) module.exports = VCS.ui;
})(typeof window !== 'undefined' ? window : globalThis);
