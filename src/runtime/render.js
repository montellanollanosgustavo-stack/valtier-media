(function (root) {
  'use strict';
  const VCS = (root.VCS = root.VCS || {});
  const util = VCS.util;
  const money = VCS.money;
  const whatsapp = VCS.whatsapp;

  const STR = {
    add: 'Agregar', soldOut: 'Agotado', inStock: 'Disponible', low: 'Pocas unidades', sku: 'SKU',
    less: 'Quitar uno', more: 'Agregar uno', empty: 'No hay productos en esta categoría.', all: 'Todos',
    allProducts: 'Todos los productos', imagePh: 'Imagen',
  };

  const FONT_STACKS = {
    system: 'system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif',
    serif: 'Georgia,"Times New Roman",Times,serif',
    rounded: 'ui-rounded,"SF Pro Rounded","Hiragino Maru Gothic ProN",Quicksand,"Segoe UI",system-ui,sans-serif',
    condensed: '"Arial Narrow","Roboto Condensed","Helvetica Neue",Arial,sans-serif',
    mono: 'ui-monospace,SFMono-Regular,Menlo,Consolas,monospace',
    display: '"Trebuchet MS","Gill Sans","Segoe UI",system-ui,sans-serif',
  };
  const FONT_LABELS = { system: 'Sistema', serif: 'Serif', rounded: 'Redondeada', condensed: 'Condensada', mono: 'Monoespaciada', display: 'Display' };

  const px = (n) => n + 'px';

  // '@primary' -> var(--c-primary); anything dangerous collapses to ''
  function cv(v) {
    const s = util.safeCss(v);
    return s ? s.replace(/@([a-zA-Z]+)/g, 'var(--c-$1)') : '';
  }
  function themeFont(key, theme) {
    if (FONT_STACKS[key]) return FONT_STACKS[key];
    if (theme && theme.customFonts && theme.customFonts[key] && /^[\w-]+$/.test(key)) return '"' + key + '",' + FONT_STACKS.system;
    return FONT_STACKS.system;
  }
  function fontVal(v, theme) {
    v = String(v || '@body');
    if (v === '@heading') return 'var(--f-heading)';
    if (v === '@body') return 'var(--f-body)';
    return themeFont(v, theme);
  }
  function cssUrl(u) { return 'url("' + String(u).replace(/["\\\n\r]/g, (c) => encodeURIComponent(c)) + '")'; }
  function fontFaceCss(data) {
    const cf = (data.theme && data.theme.customFonts) || {};
    return Object.keys(cf).filter((k) => /^[\w-]+$/.test(k) && data.assetUrls && data.assetUrls[cf[k].assetId])
      .map((k) => '@font-face{font-family:"' + k + '";src:' + cssUrl(data.assetUrls[cf[k].assetId]) + ';font-display:swap}').join('\n');
  }

  function applyTheme(rootEl, theme) {
    const s = rootEl.style;
    Object.keys(theme.colors || {}).forEach((k) => {
      const c = util.safeCss(theme.colors[k]);
      if (c && /^[a-zA-Z]+$/.test(k)) s.setProperty('--c-' + k, c);
    });
    s.setProperty('--f-heading', themeFont(theme.fonts && theme.fonts.heading, theme));
    s.setProperty('--f-body', themeFont(theme.fonts && theme.fonts.body, theme));
    s.setProperty('--r-card', px(util.num(theme.radius && theme.radius.card, 14)));
    s.setProperty('--r-btn', px(util.num(theme.radius && theme.radius.button, 12)));
  }

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function selectProducts(data, l, activeCat) {
    let list = data.products;
    if (l.source === 'featured') list = list.filter((p) => p.featured);
    else if (l.source === 'category') list = list.filter((p) => p.categoryId === l.categoryId);
    else if (l.source === 'filter' && activeCat) list = list.filter((p) => p.categoryId === activeCat);
    if (l.limit > 0) list = list.slice(0, l.limit);
    return list;
  }

  // ---------- reflow: smart layers (product grids) grow with their content and push what sits below ----------
  function computeReflow(layers, measured) {
    const smart = layers
      .filter((l) => l.type === 'products' && l.auto !== false && l.visible !== false && measured[l.id] != null)
      .map((l) => ({ l, d: Math.round((measured[l.id] - l.h) * 10) / 10 }))
      .filter((s) => Math.abs(s.d) >= 0.5);
    const offsets = {}, stretch = {};
    let total = 0;
    smart.forEach((s) => { total += s.d; });
    layers.forEach((L) => {
      let off = 0, str = 0;
      smart.forEach((s) => {
        if (s.l === L) return;
        const bottom = s.l.y + s.l.h;
        if (L.y >= bottom - 1) off += s.d;
        else if (L.type !== 'group' && L.type !== 'text' && L.h > 0 && L.y <= s.l.y + 1 && L.y + L.h >= bottom - 1) str += s.d;
      });
      if (off) offsets[L.id] = off;
      if (str) stretch[L.id] = str;
    });
    return { offsets, stretch, total, smart: smart.map((s) => ({ id: s.l.id, d: s.d })) };
  }

  function reflowBoard(board, ab, ctx) {
    const measured = {};
    ab.layers.forEach((l) => {
      if (l.type !== 'products') return;
      const e = ctx.els.get(l.id);
      if (e) measured[l.id] = e.offsetHeight;
    });
    const r = computeReflow(ab.layers, measured);
    ab.layers.forEach((l) => {
      const e = ctx.els.get(l.id);
      if (!e) return;
      e.style.top = px(l.y + (r.offsets[l.id] || 0));
      if (r.stretch[l.id]) e.style.height = px(l.h + r.stretch[l.id]);
    });
    const h = ab.height + r.total;
    board.style.height = px(h);
    r.height = h;
    r.measured = measured;
    return r;
  }

  // ---------- layer rendering ----------
  function box(e, l, o) {
    const s = e.style;
    s.left = px(l.x); s.top = px(l.y);
    if (!o || o.w !== false) s.width = px(l.w);
    if (o && o.h) s.height = px(l.h);
    if (l.opacity < 1) s.opacity = String(l.opacity);
  }
  function decor(e, l) {
    const s = e.style;
    if (l.fill) { const f = cv(l.fill); if (f) s.background = f; }
    if (l.radius) s.borderRadius = px(l.radius);
    if (l.border && l.border.w > 0) { const c = cv(l.border.color); if (c) s.border = l.border.w + 'px solid ' + c; }
    if (l.shadow) { const c = cv(l.shadow.color); if (c) s.boxShadow = px(l.shadow.x) + ' ' + px(l.shadow.y) + ' ' + px(l.shadow.blur) + ' ' + c; }
    if (l.blur) s.filter = 'blur(' + l.blur + 'px)';
  }
  function typo(e, l, ctx) {
    const s = e.style;
    s.fontFamily = fontVal(l.font, ctx.data.theme);
    s.fontSize = px(l.size);
    s.fontWeight = l.weight;
    if (l.italic) s.fontStyle = 'italic';
    if (l.underline) s.textDecoration = 'underline';
    if (l.lineHeight) s.lineHeight = px(l.lineHeight);
    if (l.letterSpacing) s.letterSpacing = px(l.letterSpacing);
    if (l.transform) s.textTransform = l.transform;
  }

  function renderText(l, ctx) {
    const e = el('div', 'vcs-l vcs-text');
    box(e, l);
    typo(e, l, ctx);
    e.style.textAlign = l.align;
    e.style.minHeight = px(l.lineHeight || l.size);
    const c = cv(l.color);
    if (/gradient\(/i.test(c)) { e.classList.add('vcs-grad'); e.style.backgroundImage = c; } else if (c) e.style.color = c;
    if (l.shadow) { const sc = cv(l.shadow.color); if (sc) e.style.textShadow = px(l.shadow.x) + ' ' + px(l.shadow.y) + ' ' + px(l.shadow.blur) + ' ' + sc; }
    e.textContent = l.text;
    return e;
  }

  function renderRect(l) {
    const e = el('div', 'vcs-l vcs-rect');
    box(e, l, { h: true });
    decor(e, l);
    return e;
  }

  function renderImage(l, ctx) {
    const e = el('div', 'vcs-l vcs-image');
    box(e, l, { h: true });
    decor(e, l);
    const url = l.assetId ? ctx.assetUrl(l.assetId) : '';
    if (url) {
      const img = document.createElement('img');
      img.src = url;
      img.alt = l.alt || '';
      img.draggable = false;
      img.decoding = 'async';
      if (ctx.live) img.loading = 'lazy';
      img.style.objectFit = l.fit;
      img.style.objectPosition = l.posX + '% ' + l.posY + '%';
      if (l.zoom > 1) { img.style.transform = 'scale(' + l.zoom + ')'; img.style.transformOrigin = l.posX + '% ' + l.posY + '%'; }
      e.appendChild(img);
    } else if (ctx.edit) {
      e.classList.add('vcs-ph');
      e.appendChild(el('span', 'vcs-ph-label', STR.imagePh));
    }
    if (l.overlay && l.overlay.opacity > 0) {
      const ov = el('div', 'vcs-ov');
      const f = cv(l.overlay.fill);
      if (f) ov.style.background = f;
      ov.style.opacity = String(l.overlay.opacity);
      e.appendChild(ov);
    }
    return e;
  }

  function linkHref(link, ctx) {
    if (!link) return '';
    const s = ctx.data.settings;
    if (link.kind === 'url') return util.safeHref(link.value);
    if (link.kind === 'tel') { const d = String(link.value).replace(/[^\d+]/g, ''); return d ? 'tel:' + d : ''; }
    if (link.kind === 'mail') return /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(link.value) ? 'mailto:' + link.value : '';
    if (link.kind === 'whatsapp') return whatsapp.buildWaUrl(s.whatsapp, link.msg || 'Hola, quiero más información sobre sus productos.');
    return '';
  }

  function bindLink(e, l, ctx) {
    if (!l.link || !ctx.live) return;
    e.classList.add('vcs-linked');
    e.setAttribute('role', l.type === 'button' ? 'button' : 'link');
    e.tabIndex = 0;
    const fire = (ev) => { ev.preventDefault(); ctx.onLink(l.link); };
    e.addEventListener('click', fire);
    e.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') fire(ev); });
  }

  function renderButton(l, ctx) {
    const href = ctx.live ? linkHref(l.link, ctx) : '';
    const asAnchor = !!href && /^(https?:|mailto:|tel:)/i.test(href) && l.link && l.link.kind !== 'scroll';
    const e = el(asAnchor ? 'a' : 'div', 'vcs-l vcs-btnl');
    box(e, l, { h: true });
    decor(e, l);
    typo(e, l, ctx);
    const c = cv(l.color); if (c) e.style.color = c;
    e.appendChild(el('span', 'vcs-btn-label', l.label));
    if (asAnchor) {
      e.href = href;
      if (/^https?:/i.test(href)) { e.target = '_blank'; e.rel = 'noopener noreferrer'; }
      e.classList.add('vcs-linked');
      if (l.link.kind === 'whatsapp') e.addEventListener('click', () => ctx.onTrack && ctx.onTrack('whatsapp'));
    } else bindLink(e, l, ctx);
    return e;
  }

  function renderGroup(l, ctx) {
    const e = el('div', 'vcs-l vcs-group');
    e.style.left = px(l.x); e.style.top = px(l.y);
    if (l.opacity < 1) e.style.opacity = String(l.opacity);
    l.children.forEach((c) => { const ce = renderLayer(c, ctx, true); if (ce) e.appendChild(ce); });
    bindLink(e, l, ctx);
    return e;
  }

  // ---------- products ----------
  function discountPct(p) {
    if (!(p.compareAt > p.price) || !(p.price >= 0)) return 0;
    return Math.round((1 - p.price / p.compareAt) * 100);
  }

  function initials(name) {
    return String(name || '?').split(/\s+/).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join('');
  }

  function buildCard(p, l, ctx) {
    const card = el('article', 'vcs-card');
    card.dataset.pid = p.id;
    const media = el('div', 'vcs-card-media');
    media.style.aspectRatio = l.ratio;
    const url = p.images && p.images[0] ? ctx.assetUrl(p.images[0]) : '';
    if (url) {
      const img = document.createElement('img');
      img.src = url; img.alt = p.name; img.draggable = false; img.decoding = 'async';
      if (ctx.live) img.loading = 'lazy';
      media.appendChild(img);
    } else media.appendChild(el('span', 'vcs-noimg', initials(p.name)));
    const pct = discountPct(p);
    if (pct >= 1) media.appendChild(el('span', 'vcs-badge', '-' + pct + '%'));
    card.appendChild(media);

    const body = el('div', 'vcs-card-body');
    if (l.showCategory && p.categoryId) {
      const c = ctx.data.categories.find((x) => x.id === p.categoryId);
      if (c) body.appendChild(el('div', 'vcs-card-cat', c.name));
    }
    body.appendChild(el('h3', 'vcs-card-name', p.name));
    if (l.showSku && ctx.data.settings.showSku && p.sku) body.appendChild(el('div', 'vcs-card-sku', STR.sku + ': ' + p.sku));
    if (l.showDescription && p.description) body.appendChild(el('p', 'vcs-card-desc', p.description));
    const price = el('div', 'vcs-price');
    price.appendChild(el('b', null, ctx.fmt(p.price)));
    if (pct >= 1) price.appendChild(el('s', null, ctx.fmt(p.compareAt)));
    body.appendChild(price);
    if (l.showStock) {
      const st = el('div', 'vcs-stock vcs-stock-' + p.stock);
      st.appendChild(el('i'));
      st.appendChild(el('span', null, p.stock === 'out' ? STR.soldOut : p.stock === 'low' ? STR.low : STR.inStock));
      body.appendChild(st);
    }
    card.appendChild(body);

    const actions = el('div', 'vcs-card-actions');
    const add = el('button', 'vcs-add', p.stock === 'out' ? STR.soldOut : STR.add);
    add.type = 'button';
    add.disabled = p.stock === 'out';
    const step = el('div', 'vcs-step');
    step.hidden = true;
    const minus = el('button', 'vcs-step-btn', '−'); minus.type = 'button'; minus.setAttribute('aria-label', STR.less + ': ' + p.name);
    const qty = el('span', 'vcs-step-qty', '1'); qty.setAttribute('aria-live', 'polite');
    const plus = el('button', 'vcs-step-btn', '+'); plus.type = 'button'; plus.setAttribute('aria-label', STR.more + ': ' + p.name);
    step.appendChild(minus); step.appendChild(qty); step.appendChild(plus);
    actions.appendChild(add); actions.appendChild(step);
    card.appendChild(actions);

    if (ctx.live) {
      add.addEventListener('click', () => { if (ctx.cart.add(p.id, 1)) ctx.onAdded(p); });
      plus.addEventListener('click', () => ctx.cart.add(p.id, 1));
      minus.addEventListener('click', () => ctx.cart.setQty(p.id, ctx.cart.qty(p.id) - 1));
      syncCard(card, ctx);
    }
    return card;
  }

  function syncCard(card, ctx) {
    const q = ctx.cart.qty(card.dataset.pid);
    const add = card.querySelector('.vcs-add'), step = card.querySelector('.vcs-step');
    const focusInside = card.contains(document.activeElement);
    const wasStep = !step.hidden;
    step.hidden = q === 0;
    add.hidden = q > 0;
    card.querySelector('.vcs-step-qty').textContent = String(q);
    // keep keyboard focus in the card when the control swaps (add <-> stepper)
    if (focusInside) {
      if (q > 0 && !wasStep) card.querySelector('.vcs-step-btn:last-child').focus({ preventScroll: true });
      else if (q === 0 && wasStep) add.focus({ preventScroll: true });
    }
  }

  function fillProducts(root, l, ctx) {
    root.textContent = '';
    const list = ctx.productsFor(l);
    if (l.heading) {
      const t = l.heading === '@category' ? ctx.categoryLabel() : l.heading;
      const h = el('h2', 'vcs-sect-title', t);
      h.style.fontSize = px(l.headingSize);
      root.appendChild(h);
    }
    if (!list.length) { root.appendChild(el('div', 'vcs-empty', ctx.edit ? 'Sin productos para este bloque.' : STR.empty)); return; }
    const grid = el('div', 'vcs-grid' + (l.layout === 'scroll' ? ' vcs-scroll' : ''));
    grid.style.setProperty('--cols', String(l.layout === 'scroll' ? l.columns : Math.max(1, Math.round(l.columns))));
    grid.style.setProperty('--gap', px(l.gap));
    list.forEach((p) => grid.appendChild(buildCard(p, l, ctx)));
    root.appendChild(grid);
  }

  function renderProducts(l, ctx) {
    const e = el('div', 'vcs-l vcs-products');
    box(e, l);
    if (l.auto === false) { e.style.height = px(l.h); e.style.overflow = 'hidden'; }
    e.dataset.smart = l.id;
    fillProducts(e, l, ctx);
    return e;
  }

  // ---------- categories ----------
  function fillCategories(root, l, ctx) {
    root.textContent = '';
    const counts = new Map();
    ctx.data.products.forEach((p) => counts.set(p.categoryId, (counts.get(p.categoryId) || 0) + 1));
    const cats = ctx.data.categories.filter((c) => ctx.edit || counts.get(c.id));
    const items = [];
    if (l.showAll) items.push({ id: '', name: STR.all });
    cats.forEach((c) => items.push(c));
    items.forEach((c) => {
      const b = el('button', 'vcs-chip' + (l.style === 'tiles' ? ' vcs-tile' : '') + (ctx.state.category === c.id ? ' on' : ''));
      b.type = 'button';
      b.dataset.cat = c.id;
      b.setAttribute('aria-pressed', ctx.state.category === c.id ? 'true' : 'false');
      if (l.style === 'tiles') {
        const p = ctx.data.products.find((x) => (c.id ? x.categoryId === c.id : true) && x.images && x.images[0]);
        const u = p ? ctx.assetUrl(p.images[0]) : '';
        const th = el('span', 'vcs-tile-img');
        if (u) { const i = document.createElement('img'); i.src = u; i.alt = ''; i.draggable = false; th.appendChild(i); }
        b.appendChild(th);
      }
      b.appendChild(el('span', null, c.name));
      if (ctx.live) b.addEventListener('click', () => ctx.setCategory(c.id, false));
      root.appendChild(b);
    });
  }

  function renderCategories(l, ctx) {
    const e = el('div', 'vcs-l vcs-cats' + (l.wrap ? ' wrap' : '') + (l.style === 'tiles' ? ' tiles' : ''));
    box(e, l);
    e.style.setProperty('--gap', px(l.gap));
    e.style.setProperty('--size', px(l.size));
    e.style.setProperty('--padx', px(l.padX));
    if (ctx.edit) e.style.minHeight = px(l.h);
    fillCategories(e, l, ctx);
    return e;
  }

  function renderLayer(l, ctx, nested) {
    if (l.visible === false) return null;
    let e = null;
    switch (l.type) {
      case 'text': e = renderText(l, ctx); break;
      case 'rect': e = renderRect(l, ctx); break;
      case 'image': e = renderImage(l, ctx); break;
      case 'button': e = renderButton(l, ctx); break;
      case 'group': e = renderGroup(l, ctx); break;
      case 'products': e = renderProducts(l, ctx); break;
      case 'categories': e = renderCategories(l, ctx); break;
      default: return null;
    }
    e.dataset.lid = l.id;
    ctx.els.set(l.id, e);
    if (l.type !== 'button' && l.type !== 'group') bindLink(e, l, ctx);
    return e;
  }

  // Re-renders only the smart layers (category filter / data refresh) and reflows.
  function refreshSmart(board, ab, ctx) {
    ab.layers.forEach((l) => {
      const e = ctx.els.get(l.id);
      if (!e) return;
      if (l.type === 'products') fillProducts(e, l, ctx);
      else if (l.type === 'categories') fillCategories(e, l, ctx);
    });
    return reflowBoard(board, ab, ctx);
  }

  function renderBoard(board, data, device, ctx) {
    const ab = data.artboards[device];
    board.textContent = '';
    board.classList.add('vcs-board');
    board.style.width = px(ab.width);
    board.style.background = cv(ab.background);
    ctx.els = new Map();
    ab.layers.forEach((l) => { const e = renderLayer(l, ctx); if (e) board.appendChild(e); });
    return reflowBoard(board, ab, ctx);
  }

  function syncCards(board, ctx) {
    board.querySelectorAll('.vcs-card[data-pid]').forEach((c) => syncCard(c, ctx));
  }

  VCS.render = {
    STR, FONT_STACKS, FONT_LABELS, cv, fontVal, themeFont, fontFaceCss, cssUrl, applyTheme, el, px,
    selectProducts, computeReflow, reflowBoard, renderBoard, renderLayer, refreshSmart, fillProducts, fillCategories, syncCards, discountPct, linkHref,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = VCS.render;
})(typeof window !== 'undefined' ? window : globalThis);
