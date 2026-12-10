(function (root) {
  'use strict';
  const VCS = (root.VCS = root.VCS || {});
  const util = VCS.util, money = VCS.money, whatsapp = VCS.whatsapp, R = VCS.render;
  const el = R.el;

  const ICON_MENU = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
  const ICON_CART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2.2l2.1 10.2a1.6 1.6 0 0 0 1.6 1.3h8.2a1.6 1.6 0 0 0 1.5-1.2L20.4 8H6.2"/><circle cx="9.5" cy="19.5" r="1.4"/><circle cx="17" cy="19.5" r="1.4"/></svg>';
  const ICON_X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

  function memoryStorage() {
    const m = {};
    return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } };
  }
  function pickStorage() {
    try { const s = root.localStorage; s.setItem('__vcs', '1'); s.removeItem('__vcs'); return s; } catch (e) { return memoryStorage(); }
  }
  const reduced = () => { try { return root.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };

  function iconButton(cls, html, label) {
    const b = el('button', cls);
    b.type = 'button';
    b.innerHTML = html; // static trusted SVG only
    b.setAttribute('aria-label', label);
    return b;
  }

  // Customer-facing catalog. Used by the exported page AND by the editor's "Vista cliente" preview (same code).
  function mount(rootEl, data, opts) {
    opts = opts || {};
    const doc = rootEl.ownerDocument;
    const settings = data.settings;
    const prodMap = new Map(data.products.map((p) => [p.id, p]));
    const state = { category: '', device: null, sheet: null, opener: null };
    const fmt = (n) => money.formatMoney(n, { currency: settings.currency, locale: settings.locale });
    const cart = VCS.cart.createCart({ storageKey: data.cartKey, getProduct: (id) => prodMap.get(id), currency: settings.currency, storage: opts.storage || pickStorage() });
    cart.prune();

    rootEl.className = 'vcs-root vcs-live';
    rootEl.textContent = '';
    R.applyTheme(rootEl, data.theme);

    const stage = el('div', 'vcs-stage');
    const board = el('div');
    stage.appendChild(board);
    rootEl.appendChild(stage);

    // ----- bottom navigation (fixed): Menú + Carrito only -----
    const nav = el('nav', 'vcs-nav');
    nav.setAttribute('aria-label', 'Navegación del catálogo');
    const menuBtn = el('button', 'vcs-nav-btn');
    menuBtn.type = 'button';
    menuBtn.setAttribute('aria-haspopup', 'dialog');
    menuBtn.innerHTML = ICON_MENU;
    const menuLbl = el('span', 'vcs-nav-label', settings.nav.menuLabel || 'Menú');
    menuBtn.appendChild(menuLbl);
    const cartBtn = el('button', 'vcs-nav-btn');
    cartBtn.type = 'button';
    cartBtn.setAttribute('aria-haspopup', 'dialog');
    cartBtn.innerHTML = ICON_CART;
    const cartLbl = el('span', 'vcs-nav-label', settings.nav.cartLabel || 'Carrito');
    const cartSub = el('span', 'vcs-nav-sub');
    const cartCount = el('span', 'vcs-count');
    cartBtn.appendChild(cartLbl); cartBtn.appendChild(cartSub); cartBtn.appendChild(cartCount);
    nav.appendChild(menuBtn); nav.appendChild(cartBtn);
    rootEl.appendChild(nav);

    // ----- sheets -----
    const scrim = el('div', 'vcs-scrim');
    scrim.addEventListener('click', () => closeSheet());
    function makeSheet(id, title) {
      const sheet = el('section', 'vcs-sheet');
      sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-label', title);
      sheet.id = 'vcs-sheet-' + id;
      const head = el('div', 'vcs-sheet-head');
      head.appendChild(el('h2', null, title));
      const x = iconButton('vcs-sheet-close', ICON_X, 'Cerrar');
      x.addEventListener('click', () => closeSheet());
      head.appendChild(x);
      const body = el('div', 'vcs-sheet-body');
      sheet.appendChild(head); sheet.appendChild(body);
      return { sheet, body, close: x };
    }
    const menu = makeSheet('menu', 'Categorías');
    const cartSheet = makeSheet('cart', 'Tu pedido');
    const toast = el('div', 'vcs-toast');
    toast.setAttribute('role', 'status'); toast.setAttribute('aria-live', 'polite');
    rootEl.appendChild(scrim); rootEl.appendChild(menu.sheet); rootEl.appendChild(cartSheet.sheet); rootEl.appendChild(toast);
    if (settings.watermark && settings.watermark.enabled) {
      const wm = el('div', 'vcs-wm', settings.watermark.text || 'Demo');
      wm.setAttribute('aria-hidden', 'true');
      rootEl.appendChild(wm);
    }

    let toastTimer = null;
    function showToast(msg) {
      toast.textContent = msg;
      toast.classList.add('on');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toast.classList.remove('on'), 1800);
    }

    // ----- rendering context -----
    const ctx = {
      live: true, edit: false, data, state, cart, fmt, els: null,
      assetUrl: (id) => (data.assetUrls && data.assetUrls[id]) || '',
      productsFor: (l) => R.selectProducts(data, l, state.category),
      categoryLabel: () => {
        if (!state.category) return R.STR.allProducts;
        const c = data.categories.find((x) => x.id === state.category);
        return c ? c.name : R.STR.allProducts;
      },
      setCategory: (id, scroll) => setCategory(id, scroll),
      onLink: (link) => onLink(link),
      onAdded: () => { showToast('Agregado al carrito'); bump(); },
      onTrack: opts.onTrack || null,
    };

    function ab() { return data.artboards[state.device]; }

    function openUrl(href, newTab) {
      const a = doc.createElement('a');
      a.href = href;
      if (newTab) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
      a.style.display = 'none';
      doc.body.appendChild(a);
      a.click();
      a.remove();
    }

    function scrollToLayer(id) {
      const e = ctx.els && ctx.els.get(id);
      if (!e) return;
      const top = e.getBoundingClientRect().top + (root.pageYOffset || 0) - 12;
      root.scrollTo({ top: Math.max(0, top), behavior: reduced() ? 'auto' : 'smooth' });
    }
    function scrollToCatalog() {
      const l = ab().layers.find((x) => x.type === 'products' && x.source === 'filter') || ab().layers.find((x) => x.type === 'products');
      if (l) scrollToLayer(l.id);
    }

    function onLink(link) {
      if (!link) return;
      if (link.kind === 'scroll') { scrollToLayer(link.value); return; }
      if (link.kind === 'menu') { openSheet('menu', menuBtn); return; }
      if (link.kind === 'cart') { openSheet('cart', cartBtn); return; }
      const href = R.linkHref(link, ctx);
      if (!href) { showToast(link.kind === 'whatsapp' ? 'Este catálogo aún no tiene WhatsApp configurado.' : 'Enlace no disponible.'); return; }
      if (href.charAt(0) === '#') { scrollToLayer(href.slice(1)); return; }
      openUrl(href, /^https?:/i.test(href));
    }

    // ----- category filter -----
    function setCategory(id, scroll) {
      state.category = id || '';
      const r = R.refreshSmart(board, ab(), ctx);
      fitStage(r.height);
      R.syncCards(board, ctx);
      if (state.sheet === 'menu') closeSheet(true);
      if (scroll) scrollToCatalog();
      renderMenu();
    }

    // ----- layout (device artboard + scale) -----
    let scale = 1, boardH = 0;
    function fitStage(h) {
      boardH = h;
      stage.style.height = Math.ceil(h * scale) + 'px';
    }
    function pickDevice(w) {
      const bp = settings.breakpoints;
      const hasD = data.artboards.desktop.layers.length > 0, hasM = data.artboards.mobile.layers.length > 0;
      if (w >= bp.desktopMin && hasD) return 'desktop';
      if (hasM) return 'mobile';
      return hasD ? 'desktop' : 'mobile';
    }
    function layout(force) {
      const w = doc.documentElement.clientWidth || root.innerWidth || 390;
      const bp = settings.breakpoints;
      const dev = pickDevice(w);
      const art = data.artboards[dev];
      const colW = dev === 'desktop' ? Math.min(w, 1600) : Math.min(w, w > bp.mobileMax ? 600 : w);
      scale = colW / art.width;
      rootEl.classList.toggle('vcs-wide', w >= bp.desktopMin);
      rootEl.style.background = R.cv(art.background);
      stage.style.width = colW + 'px';
      if (dev !== state.device || force) {
        state.device = dev;
        const r = R.renderBoard(board, data, dev, ctx);
        boardH = r.height;
      }
      board.style.transform = 'scale(' + scale + ')';
      fitStage(boardH);
    }

    // ----- sheets -----
    function focusables(container) {
      return Array.prototype.slice.call(container.querySelectorAll('button:not([disabled]):not([hidden]), a[href], [tabindex="0"]')).filter((n) => n.offsetParent !== null);
    }
    function openSheet(which, opener) {
      if (state.sheet === which) return;
      if (state.sheet) closeSheet(true);
      state.sheet = which; state.opener = opener || null;
      if (which === 'menu') renderMenu(); else renderCart();
      const s = which === 'menu' ? menu : cartSheet;
      scrim.classList.add('open'); s.sheet.classList.add('open');
      doc.documentElement.classList.add('vcs-lock');
      stage.setAttribute('aria-hidden', 'true'); nav.setAttribute('aria-hidden', 'true');
      setTimeout(() => s.close.focus({ preventScroll: true }), 30);
    }
    function closeSheet(keepFocus) {
      if (!state.sheet) return;
      menu.sheet.classList.remove('open'); cartSheet.sheet.classList.remove('open'); scrim.classList.remove('open');
      doc.documentElement.classList.remove('vcs-lock');
      stage.removeAttribute('aria-hidden'); nav.removeAttribute('aria-hidden');
      const opener = state.opener;
      state.sheet = null; state.opener = null;
      if (!keepFocus && opener) opener.focus({ preventScroll: true });
    }
    doc.addEventListener('keydown', (ev) => {
      if (!state.sheet) return;
      if (ev.key === 'Escape') { ev.preventDefault(); closeSheet(); return; }
      if (ev.key === 'Tab') {
        const s = state.sheet === 'menu' ? menu.sheet : cartSheet.sheet;
        const f = focusables(s);
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (ev.shiftKey && doc.activeElement === first) { ev.preventDefault(); last.focus(); }
        else if (!ev.shiftKey && doc.activeElement === last) { ev.preventDefault(); first.focus(); }
      }
    });
    menuBtn.addEventListener('click', () => openSheet('menu', menuBtn));
    cartBtn.addEventListener('click', () => openSheet('cart', cartBtn));

    // ----- menu: categories ONLY -----
    function renderMenu() {
      const body = menu.body;
      body.textContent = '';
      const counts = new Map();
      data.products.forEach((p) => counts.set(p.categoryId, (counts.get(p.categoryId) || 0) + 1));
      const rows = [{ id: '', name: R.STR.allProducts, n: data.products.length }];
      data.categories.forEach((c) => { if (counts.get(c.id)) rows.push({ id: c.id, name: c.name, n: counts.get(c.id) }); });
      rows.forEach((r) => {
        const b = el('button', 'vcs-menu-item' + (state.category === r.id ? ' on' : ''));
        b.type = 'button';
        b.appendChild(el('span', null, r.name));
        b.appendChild(el('span', 'vcs-menu-n', String(r.n)));
        b.addEventListener('click', () => setCategory(r.id, true));
        body.appendChild(b);
      });
    }

    // ----- cart UI -----
    function bump() {
      if (reduced()) return;
      cartCount.classList.remove('bump'); void cartCount.offsetWidth; cartCount.classList.add('bump');
    }
    function syncNav() {
      const n = cart.count();
      cartCount.textContent = String(n);
      cartCount.hidden = n === 0;
      const sub = settings.nav.showSubtotal && n > 0 ? fmt(cart.subtotal()) : '';
      cartSub.textContent = sub;
      cartSub.hidden = !sub;
      cartBtn.setAttribute('aria-label', (settings.nav.cartLabel || 'Carrito') + ': ' + n + (n === 1 ? ' producto' : ' productos') + (sub ? ', ' + sub : ''));
    }

    function orderMessage() {
      return whatsapp.buildOrderMessage({
        lines: cart.lines(), total: cart.subtotal(), currency: settings.currency, locale: settings.locale,
        greeting: settings.greeting, showSku: settings.showSku,
      });
    }
    async function copyText(text) {
      try { await root.navigator.clipboard.writeText(text); return true; } catch (e) { /* fall through */ }
      try {
        const ta = doc.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
        doc.body.appendChild(ta); ta.select();
        const ok = doc.execCommand('copy'); ta.remove(); return ok;
      } catch (e) { return false; }
    }

    function renderCart() {
      const body = cartSheet.body;
      const active = doc.activeElement && body.contains(doc.activeElement) ? doc.activeElement.getAttribute('data-key') : null;
      body.textContent = '';
      const lines = cart.lines();
      if (!lines.length) {
        const e = el('div', 'vcs-cart-empty');
        e.appendChild(el('p', null, 'Tu carrito está vacío.'));
        const b = el('button', 'vcs-btn-secondary', 'Ver productos');
        b.type = 'button';
        b.addEventListener('click', () => { closeSheet(); scrollToCatalog(); });
        e.appendChild(b);
        body.appendChild(e);
        return;
      }
      const list = el('ul', 'vcs-lines');
      lines.forEach((l) => {
        const li = el('li', 'vcs-line');
        const th = el('div', 'vcs-line-img');
        const u = l.product.images && l.product.images[0] ? ctx.assetUrl(l.product.images[0]) : '';
        if (u) { const i = doc.createElement('img'); i.src = u; i.alt = ''; th.appendChild(i); }
        const info = el('div', 'vcs-line-info');
        info.appendChild(el('div', 'vcs-line-name', l.product.name));
        if (settings.showSku && l.product.sku) info.appendChild(el('div', 'vcs-line-sku', R.STR.sku + ': ' + l.product.sku));
        info.appendChild(el('div', 'vcs-line-unit', fmt(l.unit)));
        const step = el('div', 'vcs-step vcs-step-sm');
        const minus = el('button', 'vcs-step-btn', '−'); minus.type = 'button'; minus.dataset.key = 'm:' + l.id; minus.setAttribute('aria-label', R.STR.less + ': ' + l.product.name);
        const q = el('span', 'vcs-step-qty', String(l.qty));
        const plus = el('button', 'vcs-step-btn', '+'); plus.type = 'button'; plus.dataset.key = 'p:' + l.id; plus.setAttribute('aria-label', R.STR.more + ': ' + l.product.name);
        minus.addEventListener('click', () => cart.setQty(l.id, l.qty - 1));
        plus.addEventListener('click', () => cart.add(l.id, 1));
        step.appendChild(minus); step.appendChild(q); step.appendChild(plus);
        const right = el('div', 'vcs-line-right');
        right.appendChild(el('div', 'vcs-line-total', fmt(l.line)));
        const rm = el('button', 'vcs-link-btn', 'Quitar'); rm.type = 'button'; rm.dataset.key = 'r:' + l.id; rm.setAttribute('aria-label', 'Quitar ' + l.product.name + ' del carrito');
        rm.addEventListener('click', () => cart.remove(l.id));
        right.appendChild(rm);
        li.appendChild(th); li.appendChild(info); li.appendChild(step); li.appendChild(right);
        list.appendChild(li);
      });
      body.appendChild(list);

      const foot = el('div', 'vcs-cart-foot');
      const total = el('div', 'vcs-total');
      total.appendChild(el('span', null, 'Subtotal'));
      total.appendChild(el('b', null, fmt(cart.subtotal())));
      foot.appendChild(total);
      const msg = orderMessage();
      const url = whatsapp.buildWaUrl(settings.whatsapp, msg);
      if (url) {
        const a = el('a', 'vcs-wa', 'Enviar pedido por WhatsApp');
        a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
        a.dataset.key = 'wa';
        if (opts.onTrack) a.addEventListener('click', () => opts.onTrack('order'));
        foot.appendChild(a);
      } else {
        foot.appendChild(el('p', 'vcs-note', 'Este negocio aún no configuró WhatsApp. Copia el pedido y envíalo por el medio que prefieras.'));
      }
      const copy = el('button', 'vcs-btn-secondary', 'Copiar pedido'); copy.type = 'button'; copy.dataset.key = 'copy';
      copy.addEventListener('click', async () => { showToast((await copyText(msg)) ? 'Pedido copiado' : 'No se pudo copiar'); });
      const clear = el('button', 'vcs-link-btn vcs-clear', 'Vaciar carrito'); clear.type = 'button'; clear.dataset.key = 'clear';
      clear.addEventListener('click', () => cart.clear());
      foot.appendChild(copy); foot.appendChild(clear);
      body.appendChild(foot);

      if (active) { const t = body.querySelector('[data-key="' + active.replace(/"/g, '') + '"]'); if (t) t.focus({ preventScroll: true }); }
    }

    cart.onChange(() => {
      syncNav();
      R.syncCards(board, ctx);
      if (state.sheet === 'cart') renderCart();
    });

    // ----- boot -----
    layout(true);
    syncNav();
    let raf = 0;
    const onResize = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => layout(false)); };
    root.addEventListener('resize', onResize);
    root.addEventListener('orientationchange', onResize);
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(() => { const r = R.reflowBoard(board, ab(), ctx); fitStage(r.height); });

    return {
      cart, state, ctx,
      setCategory: (id) => setCategory(id, false),
      openMenu: () => openSheet('menu', menuBtn),
      openCart: () => openSheet('cart', cartBtn),
      closeSheet: () => closeSheet(),
      relayout: () => layout(true),
      destroy() { root.removeEventListener('resize', onResize); root.removeEventListener('orientationchange', onResize); },
    };
  }

  VCS.live = { mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = VCS.live;
})(typeof window !== 'undefined' ? window : globalThis);
