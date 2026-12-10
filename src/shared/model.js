(function (root) {
  'use strict';
  const VCS = (root.VCS = root.VCS || {});
  const util = VCS.util || (typeof require !== 'undefined' ? require('./util') : null);
  const money = VCS.money || (typeof require !== 'undefined' ? require('./money') : null);
  const whatsapp = VCS.whatsapp || (typeof require !== 'undefined' ? require('./whatsapp') : null);

  const DEVICES = ['mobile', 'desktop'];
  const LAYER_TYPES = ['text', 'rect', 'image', 'button', 'group', 'products', 'categories'];
  const STOCK = ['in', 'low', 'out'];
  const LINK_KINDS = ['url', 'whatsapp', 'tel', 'mail', 'scroll', 'menu', 'cart'];
  const COLOR_TOKENS = ['primary', 'primaryDark', 'accent', 'text', 'muted', 'bg', 'surface', 'line', 'onPrimary', 'onAccent'];
  const FONT_KEYS = ['system', 'serif', 'rounded', 'condensed', 'mono', 'display'];

  const DEFAULT_COLORS = {
    primary: '#17245F', primaryDark: '#0C1438', accent: '#F0A01C', text: '#0C1438', muted: '#4E5667',
    bg: '#FFFFFF', surface: '#FFFFFF', line: '#E4E7EE', onPrimary: '#FFFFFF', onAccent: '#0C1438',
  };

  const LAYER_DEFAULTS = {
    text: { text: 'Texto', font: '@body', size: 18, weight: '400', italic: false, underline: false, color: '@text', lineHeight: 24, letterSpacing: 0, transform: '', align: 'left', shadow: null },
    rect: { fill: '@primary', radius: 0, border: null, shadow: null, blur: 0 },
    image: { assetId: null, alt: '', fit: 'cover', posX: 50, posY: 50, zoom: 1, radius: 0, border: null, shadow: null, overlay: null },
    button: { label: 'Botón', font: '@body', size: 16, weight: '700', color: '@onAccent', fill: '@accent', radius: 12, border: null, shadow: null, letterSpacing: 0, transform: '' },
    group: { children: [] },
    products: { source: 'all', categoryId: '', columns: 2, gap: 12, limit: 0, layout: 'grid', heading: '', auto: true, showSku: true, showDescription: false, showStock: true, showCategory: false, ratio: '1/1', headingSize: 20 },
    categories: { style: 'chips', gap: 8, showAll: true, wrap: false, size: 15, padX: 0 },
  };
  const LAYER_SIZE = {
    text: { w: 240, h: 24 }, rect: { w: 200, h: 120 }, image: { w: 240, h: 160 }, button: { w: 180, h: 48 },
    group: { w: 0, h: 0 }, products: { w: 358, h: 400 }, categories: { w: 358, h: 44 },
  };
  const LAYER_NAMES = { text: 'Texto', rect: 'Rectángulo', image: 'Imagen', button: 'Botón', group: 'Grupo', products: 'Productos', categories: 'Categorías' };

  // ---------- tree helpers ----------
  function walkLayers(layers, fn, parentLayer) {
    for (let i = 0; i < layers.length; i++) {
      fn(layers[i], layers, i, parentLayer || null);
      if (layers[i].type === 'group' && Array.isArray(layers[i].children)) walkLayers(layers[i].children, fn, layers[i]);
    }
  }
  function findLayer(layers, id) {
    let hit = null;
    walkLayers(layers, (l, arr, i, parent) => { if (!hit && l.id === id) hit = { layer: l, siblings: arr, index: i, parent }; });
    return hit;
  }

  function newLayer(type, props) {
    const base = Object.assign({
      id: util.uid('L'), name: LAYER_NAMES[type] || type, type, x: 0, y: 0, visible: true, locked: false, opacity: 1, link: null,
    }, util.clone(LAYER_SIZE[type]), util.clone(LAYER_DEFAULTS[type]));
    return Object.assign(base, props || {});
  }

  // ---------- normalization ----------
  const str = (v, d) => (typeof v === 'string' ? v : (v == null ? (d || '') : String(v)));
  const bool = (v, d) => (typeof v === 'boolean' ? v : d);

  function normLink(l) {
    if (!l || typeof l !== 'object' || LINK_KINDS.indexOf(l.kind) === -1) return null;
    return { kind: l.kind, value: str(l.value), msg: str(l.msg) };
  }
  function normBorder(b) { return b && typeof b === 'object' ? { w: util.clamp(util.num(b.w, 1), 0, 40), color: str(b.color, '@line') } : null; }
  function normShadow(s) { return s && typeof s === 'object' ? { x: util.num(s.x), y: util.num(s.y, 4), blur: util.clamp(util.num(s.blur, 12), 0, 200), color: str(s.color, 'rgba(0,0,0,.25)') } : null; }

  function normalizeLayer(raw, seen) {
    if (!raw || typeof raw !== 'object' || LAYER_TYPES.indexOf(raw.type) === -1) return null;
    const type = raw.type;
    const d = LAYER_DEFAULTS[type];
    const l = Object.assign({}, util.clone(d), raw);
    let id = str(l.id);
    if (!id || seen.has(id)) id = util.uid('L');
    seen.add(id);
    l.id = id; l.type = type;
    l.name = str(l.name, LAYER_NAMES[type]) || LAYER_NAMES[type];
    l.x = util.num(l.x); l.y = util.num(l.y);
    l.w = Math.max(0, util.num(l.w, LAYER_SIZE[type].w)); l.h = Math.max(0, util.num(l.h, LAYER_SIZE[type].h));
    l.visible = bool(l.visible, true); l.locked = bool(l.locked, false);
    l.opacity = util.clamp(util.num(l.opacity, 1), 0, 1);
    l.link = normLink(l.link);
    if (typeof l.role === 'string' && /^[a-z]+(-[a-z]+)*$/.test(l.role) && l.role.length <= 24) { /* template role kept: the palette tool targets it */ } else delete l.role;
    if ('border' in d) l.border = normBorder(l.border);
    if ('shadow' in d) l.shadow = normShadow(l.shadow);
    if (type === 'text') {
      l.text = str(l.text); l.size = util.clamp(util.num(l.size, 18), 1, 600); l.lineHeight = util.clamp(util.num(l.lineHeight, l.size * 1.3), 1, 900);
      l.letterSpacing = util.num(l.letterSpacing); l.weight = str(l.weight, '400');
      if (['', 'uppercase', 'lowercase', 'capitalize'].indexOf(l.transform) === -1) l.transform = '';
      if (['left', 'center', 'right', 'justify'].indexOf(l.align) === -1) l.align = 'left';
      l.italic = !!l.italic; l.underline = !!l.underline;
    } else if (type === 'rect') {
      l.radius = Math.max(0, util.num(l.radius)); l.blur = util.clamp(util.num(l.blur), 0, 200);
    } else if (type === 'image') {
      l.assetId = l.assetId ? str(l.assetId) : null;
      if (['cover', 'contain', 'fill'].indexOf(l.fit) === -1) l.fit = 'cover';
      l.posX = util.clamp(util.num(l.posX, 50), 0, 100); l.posY = util.clamp(util.num(l.posY, 50), 0, 100);
      l.zoom = util.clamp(util.num(l.zoom, 1), 1, 8); l.radius = Math.max(0, util.num(l.radius));
      l.overlay = l.overlay && typeof l.overlay === 'object' ? { fill: str(l.overlay.fill, '#000000'), opacity: util.clamp(util.num(l.overlay.opacity, 0.3), 0, 1) } : null;
      l.alt = str(l.alt);
    } else if (type === 'button') {
      l.label = str(l.label); l.size = util.clamp(util.num(l.size, 16), 1, 200); l.radius = Math.max(0, util.num(l.radius));
      l.letterSpacing = util.num(l.letterSpacing); l.weight = str(l.weight, '700');
      if (['', 'uppercase', 'lowercase', 'capitalize'].indexOf(l.transform) === -1) l.transform = '';
    } else if (type === 'group') {
      l.children = (Array.isArray(l.children) ? l.children : []).map((c) => normalizeLayer(c, seen)).filter(Boolean);
      l.w = 0; l.h = 0;
    } else if (type === 'products') {
      if (['all', 'featured', 'category', 'filter'].indexOf(l.source) === -1) l.source = 'all';
      l.columns = util.clamp(util.num(l.columns, 2), 1, 6); l.gap = util.clamp(util.num(l.gap, 12), 0, 80); l.limit = Math.max(0, Math.floor(util.num(l.limit)));
      if (['grid', 'scroll'].indexOf(l.layout) === -1) l.layout = 'grid';
      l.categoryId = str(l.categoryId); l.heading = str(l.heading); l.auto = l.auto !== false;
      l.showSku = l.showSku !== false; l.showStock = l.showStock !== false; l.showDescription = !!l.showDescription; l.showCategory = !!l.showCategory;
      if (['1/1', '4/5', '3/4', '4/3'].indexOf(l.ratio) === -1) l.ratio = '1/1';
      l.headingSize = util.clamp(util.num(l.headingSize, 20), 8, 80);
    } else if (type === 'categories') {
      if (['chips', 'tiles'].indexOf(l.style) === -1) l.style = 'chips';
      l.gap = util.clamp(util.num(l.gap, 8), 0, 60); l.showAll = l.showAll !== false; l.wrap = !!l.wrap;
      l.size = util.clamp(util.num(l.size, 15), 8, 60); l.padX = Math.max(0, util.num(l.padX));
    }
    return l;
  }

  function normalizeProduct(raw, seen) {
    const p = raw && typeof raw === 'object' ? raw : {};
    let id = str(p.id);
    if (!id || seen.has(id)) id = util.uid('p');
    seen.add(id);
    const price = util.num(p.price, 0);
    const compare = util.num(p.compareAt, 0);
    return {
      id,
      sku: str(p.sku).trim(),
      name: str(p.name).trim(),
      description: str(p.description),
      price: price >= 0 ? price : 0,
      compareAt: compare > 0 ? compare : null,
      categoryId: str(p.categoryId),
      images: Array.isArray(p.images) ? p.images.filter((x) => typeof x === 'string' && x) : [],
      featured: !!p.featured,
      stock: STOCK.indexOf(p.stock) === -1 ? 'in' : p.stock,
      internalNote: str(p.internalNote),
      demo: !!p.demo,
    };
  }

  function blankSettings() {
    return {
      storeName: 'Mi tienda', currency: 'CLP', locale: 'es-CL', whatsapp: '', greeting: 'Hola, quiero hacer este pedido:',
      showSku: true, lang: 'es', title: '', description: '',
      nav: { menuLabel: 'Menú', cartLabel: 'Carrito', showSubtotal: true },
      watermark: { enabled: false, text: 'Demo · Valtier Signal' },
      breakpoints: { mobileMax: 767, desktopMin: 1024 },
    };
  }

  function blankDoc() {
    return {
      v: 1, id: util.uid('P'), name: 'Catálogo nuevo', createdAt: Date.now(), updatedAt: Date.now(),
      settings: blankSettings(),
      theme: { colors: Object.assign({}, DEFAULT_COLORS), fonts: { heading: 'system', body: 'system' }, customFonts: {}, radius: { card: 14, button: 12 } },
      categories: [], products: [], assets: {}, palette: null,
      artboards: {
        mobile: { width: 390, height: 1200, background: '@bg', layers: [] },
        desktop: { width: 1200, height: 1400, background: '@bg', layers: [] },
      },
    };
  }

  // Template roles: the palette tool ("Aplicar colores" / "Remix") recolors these coherently on both artboards.
  const ROLE_BY_NAME = {
    'Fondo hero': 'hero-bg', 'Imagen de portada': 'hero-scrim', 'Marca': 'hero-brand', 'Titular': 'hero-title', 'Subtítulo': 'hero-sub',
    'CTA principal': 'cta-primary', 'CTA secundario': 'cta-secondary', 'Título destacados': 'section-title', 'Título categorías': 'section-title',
    'Banda final': 'band-bg', 'Cierre titular': 'band-title', 'Cierre texto': 'band-text', 'CTA final': 'cta-final', 'Pie': 'footer',
  };
  // Projects made before roles existed: tag the layers that still carry the template's names (only when no role exists yet).
  function migrateRoles(d) {
    DEVICES.forEach((dev) => {
      const layers = d.artboards[dev].layers;
      let hasRole = false, matches = 0;
      walkLayers(layers, (l) => { if (l.role) hasRole = true; if (ROLE_BY_NAME[l.name]) matches++; });
      if (hasRole || matches < 5) return;
      walkLayers(layers, (l) => { if (ROLE_BY_NAME[l.name]) l.role = ROLE_BY_NAME[l.name]; });
    });
  }

  // Palette tool state saved with the project (never published).
  function normPalette(p) {
    if (!p || typeof p !== 'object') return null;
    const hex = (c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
    const colors = (Array.isArray(p.colors) ? p.colors : []).filter(hex).map((c) => c.toUpperCase()).slice(0, 8);
    if (!colors.length) return null;
    const scheme = p.scheme && typeof p.scheme === 'object' && p.scheme.v === 1 && p.scheme.hero && p.scheme.band ? p.scheme : null;
    return { name: str(p.name, 'Paleta').slice(0, 60) || 'Paleta', colors, scheme, bgMode: ['white', 'tint', 'custom'].indexOf(p.bgMode) === -1 ? 'white' : p.bgMode, bgCustom: hex(p.bgCustom) ? p.bgCustom.toUpperCase() : '#FFFFFF' };
  }

  function normalizeDoc(raw) {
    const base = blankDoc();
    const r = raw && typeof raw === 'object' ? util.clone(raw) : {};
    const d = base;
    d.id = str(r.id) || base.id; d.name = str(r.name, 'Catálogo') || 'Catálogo';
    d.createdAt = util.num(r.createdAt, base.createdAt); d.updatedAt = util.num(r.updatedAt, base.updatedAt);
    const s = r.settings || {};
    d.settings = Object.assign(base.settings, s);
    d.settings.nav = Object.assign(blankSettings().nav, s.nav || {});
    d.settings.watermark = Object.assign(blankSettings().watermark, s.watermark || {});
    d.settings.breakpoints = Object.assign(blankSettings().breakpoints, s.breakpoints || {});
    d.settings.currency = str(d.settings.currency, 'CLP') || 'CLP';
    d.settings.locale = str(d.settings.locale, 'es-CL') || 'es-CL';
    d.settings.showSku = d.settings.showSku !== false;
    const t = r.theme || {};
    d.theme = {
      colors: Object.assign({}, DEFAULT_COLORS, t.colors || {}),
      fonts: Object.assign({ heading: 'system', body: 'system' }, t.fonts || {}),
      customFonts: t.customFonts && typeof t.customFonts === 'object' ? t.customFonts : {},
      radius: Object.assign({ card: 14, button: 12 }, t.radius || {}),
    };
    d.categories = (Array.isArray(r.categories) ? r.categories : []).filter((c) => c && c.id && typeof c.name === 'string').map((c) => ({ id: String(c.id), name: c.name }));
    const seenP = new Set();
    d.products = (Array.isArray(r.products) ? r.products : []).map((p) => normalizeProduct(p, seenP));
    d.assets = r.assets && typeof r.assets === 'object' ? r.assets : {};
    d.palette = normPalette(r.palette);
    const seenL = new Set();
    DEVICES.forEach((dev) => {
      const a = (r.artboards && r.artboards[dev]) || base.artboards[dev];
      d.artboards[dev] = {
        width: util.clamp(util.num(a.width, base.artboards[dev].width), 200, 4000),
        height: util.clamp(util.num(a.height, base.artboards[dev].height), 100, 40000),
        background: str(a.background, '@bg'),
        layers: (Array.isArray(a.layers) ? a.layers : []).map((l) => normalizeLayer(l, seenL)).filter(Boolean),
      };
    });
    migrateRoles(d);
    return d;
  }

  // ---------- products ----------
  function normSku(s) { return util.norm(s).replace(/\s+/g, ''); }
  function duplicateSkus(products) {
    const map = new Map();
    products.forEach((p) => { const k = normSku(p.sku); if (!k) return; if (!map.has(k)) map.set(k, []); map.get(k).push(p); });
    return Array.from(map.entries()).filter((e) => e[1].length > 1).map((e) => ({ sku: e[1][0].sku, products: e[1] }));
  }
  function uniqueSku(base, products) {
    const taken = new Set(products.map((p) => normSku(p.sku)));
    let b = String(base || 'P').trim() || 'P';
    if (!taken.has(normSku(b))) return b;
    const stem = b.replace(/-\d+$/, '');
    for (let i = 2; i < 9999; i++) { const c = stem + '-' + i; if (!taken.has(normSku(c))) return c; }
    return b + '-' + util.uid('');
  }

  // ---------- publish ----------
  function usedAssetIds(doc) {
    const ids = new Set();
    DEVICES.forEach((dev) => walkLayers(doc.artboards[dev].layers, (l) => { if (l.visible !== false && l.type === 'image' && l.assetId) ids.add(l.assetId); }));
    doc.products.forEach((p) => p.images.forEach((a) => ids.add(a)));
    Object.keys(doc.theme.customFonts || {}).forEach((k) => { const f = doc.theme.customFonts[k]; if (f && f.assetId) ids.add(f.assetId); });
    return Array.from(ids).filter((id) => doc.assets[id]);
  }

  function stripLayer(l) {
    const o = util.clone(l);
    delete o.name; delete o.locked; delete o.role;
    if (o.type === 'group') o.children = o.children.filter((c) => c.visible !== false).map(stripLayer);
    return o;
  }

  // The ONLY shape a customer page ever receives. Anything not copied here (notes, names, locked flags, hidden layers,
  // demo flags, version history, other projects) cannot leak into an export.
  function publicData(doc, opts) {
    opts = opts || {};
    const assetUrls = {};
    usedAssetIds(doc).forEach((id) => { const u = opts.assetUrl ? opts.assetUrl(id) : ''; if (u) assetUrls[id] = u; });
    const artboards = {};
    DEVICES.forEach((dev) => {
      const a = doc.artboards[dev];
      artboards[dev] = { width: a.width, height: a.height, background: a.background, layers: a.layers.filter((l) => l.visible !== false).map(stripLayer) };
    });
    const s = doc.settings;
    const wm = typeof opts.watermark === 'boolean' ? opts.watermark : s.watermark.enabled;
    return {
      v: 1,
      cartKey: 'vcs:' + doc.id,
      settings: {
        storeName: s.storeName, currency: s.currency, locale: s.locale, whatsapp: whatsapp.normalizePhone(s.whatsapp), greeting: s.greeting,
        showSku: s.showSku, lang: s.lang || 'es', title: s.title || s.storeName, description: s.description,
        nav: Object.assign({}, s.nav), watermark: { enabled: !!wm, text: s.watermark.text }, breakpoints: Object.assign({}, s.breakpoints),
      },
      theme: { colors: Object.assign({}, doc.theme.colors), fonts: Object.assign({}, doc.theme.fonts), customFonts: util.clone(doc.theme.customFonts), radius: Object.assign({}, doc.theme.radius) },
      categories: doc.categories.map((c) => ({ id: c.id, name: c.name })),
      products: doc.products.map((p) => ({
        id: p.id, sku: p.sku, name: p.name, description: p.description, price: p.price, compareAt: p.compareAt,
        categoryId: p.categoryId, images: p.images.slice(), featured: p.featured, stock: p.stock,
      })),
      artboards,
      assetUrls,
    };
  }

  // ---------- validation (export gate + UI hints) ----------
  function validateCatalog(doc) {
    const out = [];
    const add = (level, code, msg, ref) => out.push({ level, code, msg, ref: ref || null });
    if (!doc.products.length) add('warn', 'no-products', 'El catálogo no tiene productos.');
    duplicateSkus(doc.products).forEach((d) => add('error', 'dup-sku', 'SKU duplicado «' + d.sku + '» en ' + d.products.length + ' productos.', d.products[0].id));
    const cats = new Set(doc.categories.map((c) => c.id));
    doc.products.forEach((p) => {
      const label = p.name || p.sku || '(sin nombre)';
      if (!p.name) add('error', 'no-name', 'Hay un producto sin nombre (SKU ' + (p.sku || '—') + ').', p.id);
      if (!(p.price > 0)) add('warn', 'no-price', '«' + label + '» no tiene precio.', p.id);
      if (!p.sku) add('warn', 'no-sku', '«' + label + '» no tiene SKU.', p.id);
      if (!p.images.length) add('warn', 'no-image', '«' + label + '» no tiene foto.', p.id);
      if (p.categoryId && !cats.has(p.categoryId)) add('warn', 'bad-category', '«' + label + '» apunta a una categoría que no existe.', p.id);
      if (p.compareAt && p.compareAt <= p.price) add('warn', 'bad-compare', '«' + label + '»: el precio anterior no es mayor que el actual (no se mostrará oferta).', p.id);
    });
    if (!doc.settings.whatsapp) add('warn', 'no-whatsapp', 'No hay número de WhatsApp: el pedido solo se podrá copiar.');
    else if (!whatsapp.normalizePhone(doc.settings.whatsapp)) add('warn', 'bad-whatsapp', 'El número de WhatsApp no es válido (usa código de país + número, entre 8 y 15 dígitos).');
    DEVICES.forEach((dev) => {
      if (!doc.artboards[dev].layers.length) add('warn', 'empty-' + dev, 'El diseño ' + (dev === 'mobile' ? 'móvil' : 'de escritorio') + ' está vacío.');
    });
    return out;
  }

  // ---------- sample data + master template ----------
  function placeholderSvg(n, label) {
    const hue = (n * 47 + 210) % 360;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" width="600" height="600">' +
      '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(' + hue + ',55%,88%)"/><stop offset="1" stop-color="hsl(' + ((hue + 30) % 360) + ',50%,74%)"/></linearGradient></defs>' +
      '<rect width="600" height="600" fill="url(#g)"/>' +
      '<rect x="190" y="190" width="220" height="220" rx="36" fill="hsl(' + hue + ',45%,42%)" opacity=".85"/>' +
      '<circle cx="300" cy="300" r="52" fill="hsl(' + hue + ',60%,92%)"/>' +
      '<text x="300" y="500" font-family="system-ui,Arial,sans-serif" font-size="34" font-weight="700" text-anchor="middle" fill="hsl(' + hue + ',45%,24%)">' + label + '</text></svg>';
  }

  function masterProject(opts) {
    opts = opts || {};
    const withDemo = opts.demo !== false;
    const doc = blankDoc();
    doc.name = opts.name || 'Plantilla maestra';
    const blobs = {};
    const c1 = { id: 'cat-a', name: 'Categoría A' }, c2 = { id: 'cat-b', name: 'Categoría B' }, c3 = { id: 'cat-c', name: 'Categoría C' };
    doc.categories = [c1, c2, c3];
    if (withDemo) {
      for (let i = 1; i <= 8; i++) {
        const assetId = util.uid('a');
        const svg = placeholderSvg(i, 'Ejemplo ' + i);
        blobs[assetId] = typeof Blob !== 'undefined' ? new Blob([svg], { type: 'image/svg+xml' }) : svg;
        doc.assets[assetId] = { id: assetId, name: 'ejemplo-' + i + '.svg', mime: 'image/svg+xml', w: 600, h: 600, size: svg.length };
        doc.products.push(normalizeProduct({
          sku: 'DEMO-' + String(i).padStart(3, '0'), name: 'Producto de ejemplo ' + i, description: 'Descripción breve del producto de ejemplo.',
          price: 3990 + i * 1000, compareAt: i % 3 === 0 ? 4990 + i * 1000 : null, categoryId: [c1.id, c2.id, c3.id][i % 3],
          images: [assetId], featured: i <= 4, stock: i === 7 ? 'low' : i === 8 ? 'out' : 'in', demo: true,
        }, new Set()));
      }
    }
    const L = (type, props) => newLayer(type, props);
    const grad = 'linear-gradient(160deg, @primary 0%, @primaryDark 100%)';
    const scrim = { fill: 'linear-gradient(180deg, rgba(12,20,56,.10), rgba(12,20,56,.62))', opacity: 1 };
    const wa = { kind: 'whatsapp', value: '', msg: '' };
    const tag =(layers) => { layers.forEach((l) => { if (ROLE_BY_NAME[l.name]) l.role = ROLE_BY_NAME[l.name]; }); return layers; };

    doc.artboards.mobile.layers = tag([
      L('rect', { name: 'Fondo hero', x: 0, y: 0, w: 390, h: 292, fill: grad }),
      L('image', { name: 'Imagen de portada', x: 0, y: 0, w: 390, h: 292, overlay: scrim }),
      L('text', { name: 'Marca', text: 'MI TIENDA', x: 20, y: 22, w: 240, h: 22, size: 18, weight: '800', color: '@onPrimary', font: '@heading', letterSpacing: 2, lineHeight: 22 }),
      L('text', { name: 'Titular', text: 'Tu catálogo, listo para pedir por WhatsApp', x: 20, y: 66, w: 350, h: 102, size: 30, weight: '800', color: '@onPrimary', font: '@heading', lineHeight: 34 }),
      L('text', { name: 'Subtítulo', text: 'Elige tus productos, arma tu pedido y envíalo en un minuto.', x: 20, y: 150, w: 330, h: 44, size: 15, color: '@onPrimary', opacity: 0.88, lineHeight: 22 }),
      L('button', { name: 'CTA principal', label: 'Ver productos', x: 20, y: 222, w: 168, h: 48, link: { kind: 'scroll', value: 'lyr-featured', msg: '' } }),
      L('button', { name: 'CTA secundario', label: 'Pedir por WhatsApp', x: 202, y: 222, w: 168, h: 48, fill: '', color: '@onPrimary', border: { w: 2, color: '@onPrimary' }, link: util.clone(wa) }),
      L('text', { name: 'Título destacados', text: 'Destacados', x: 16, y: 312, w: 300, h: 28, size: 22, weight: '800', font: '@heading', lineHeight: 28 }),
      L('products', { id: 'lyr-featured', name: 'Productos destacados', x: 16, y: 350, w: 358, h: 672, source: 'featured', columns: 2, gap: 12, limit: 4 }),
      L('text', { name: 'Título categorías', text: 'Categorías', x: 16, y: 1042, w: 300, h: 28, size: 22, weight: '800', font: '@heading', lineHeight: 28 }),
      L('categories', { name: 'Navegación de categorías', x: 0, y: 1082, w: 390, h: 44, padX: 16 }),
      L('products', { id: 'lyr-catalog', name: 'Catálogo', x: 16, y: 1144, w: 358, h: 672, source: 'filter', columns: 2, gap: 12, heading: '@category', showDescription: true }),
      L('rect', { name: 'Banda final', x: 0, y: 1836, w: 390, h: 180, fill: '@primary' }),
      L('text', { name: 'Cierre titular', text: '¿Tienes dudas?', x: 20, y: 1860, w: 350, h: 30, size: 24, weight: '800', color: '@onPrimary', font: '@heading', lineHeight: 30 }),
      L('text', { name: 'Cierre texto', text: 'Escríbenos y te ayudamos a elegir.', x: 20, y: 1896, w: 350, h: 22, size: 15, color: '@onPrimary', opacity: 0.88, lineHeight: 22 }),
      L('button', { name: 'CTA final', label: 'Escribir por WhatsApp', x: 20, y: 1938, w: 350, h: 52, link: util.clone(wa) }),
      L('text', { name: 'Pie', text: 'Precios en pesos chilenos. Stock sujeto a disponibilidad.', x: 20, y: 2036, w: 350, h: 18, size: 12, color: '@muted', align: 'center', lineHeight: 18 }),
    ]);
    doc.artboards.mobile.height = 2080;

    doc.artboards.desktop.layers = tag([
      L('rect', { name: 'Fondo hero', x: 0, y: 0, w: 1200, h: 440, fill: grad }),
      L('image', { name: 'Imagen de portada', x: 0, y: 0, w: 1200, h: 440, overlay: scrim }),
      L('text', { name: 'Marca', text: 'MI TIENDA', x: 80, y: 36, w: 400, h: 28, size: 22, weight: '800', color: '@onPrimary', font: '@heading', letterSpacing: 2, lineHeight: 28 }),
      L('text', { name: 'Titular', text: 'Tu catálogo, listo para pedir por WhatsApp', x: 80, y: 116, w: 620, h: 130, size: 54, weight: '800', color: '@onPrimary', font: '@heading', lineHeight: 62 }),
      L('text', { name: 'Subtítulo', text: 'Elige tus productos, arma tu pedido y envíalo en un minuto.', x: 80, y: 262, w: 520, h: 60, size: 20, color: '@onPrimary', opacity: 0.88, lineHeight: 30 }),
      L('button', { name: 'CTA principal', label: 'Ver productos', x: 80, y: 346, w: 200, h: 56, size: 17, link: { kind: 'scroll', value: 'lyr-featured', msg: '' } }),
      L('button', { name: 'CTA secundario', label: 'Pedir por WhatsApp', x: 296, y: 346, w: 240, h: 56, size: 17, fill: '', color: '@onPrimary', border: { w: 2, color: '@onPrimary' }, link: util.clone(wa) }),
      L('text', { name: 'Título destacados', text: 'Destacados', x: 80, y: 484, w: 400, h: 38, size: 30, weight: '800', font: '@heading', lineHeight: 38 }),
      L('products', { id: 'lyr-featured', name: 'Productos destacados', x: 80, y: 536, w: 1040, h: 440, source: 'featured', columns: 4, gap: 20, limit: 4 }),
      L('text', { name: 'Título categorías', text: 'Categorías', x: 80, y: 1020, w: 400, h: 38, size: 30, weight: '800', font: '@heading', lineHeight: 38 }),
      L('categories', { name: 'Navegación de categorías', x: 80, y: 1070, w: 1040, h: 44, wrap: true, size: 16 }),
      L('products', { id: 'lyr-catalog', name: 'Catálogo', x: 80, y: 1138, w: 1040, h: 900, source: 'filter', columns: 4, gap: 20, heading: '@category', headingSize: 24, showDescription: true }),
      L('rect', { name: 'Banda final', x: 0, y: 2078, w: 1200, h: 240, fill: '@primary' }),
      L('text', { name: 'Cierre titular', text: '¿Tienes dudas?', x: 80, y: 2118, w: 700, h: 42, size: 34, weight: '800', color: '@onPrimary', font: '@heading', lineHeight: 42 }),
      L('text', { name: 'Cierre texto', text: 'Escríbenos y te ayudamos a elegir.', x: 80, y: 2170, w: 700, h: 28, size: 18, color: '@onPrimary', opacity: 0.88, lineHeight: 28 }),
      L('button', { name: 'CTA final', label: 'Escribir por WhatsApp', x: 80, y: 2226, w: 280, h: 56, size: 17, link: util.clone(wa) }),
      L('text', { name: 'Pie', text: 'Precios en pesos chilenos. Stock sujeto a disponibilidad.', x: 80, y: 2350, w: 1040, h: 18, size: 13, color: '@muted', align: 'center', lineHeight: 18 }),
    ]);
    doc.artboards.desktop.height = 2400;
    return { doc: normalizeDoc(doc), blobs };
  }

  function blankProject(opts) {
    const doc = blankDoc();
    doc.name = (opts && opts.name) || 'Proyecto nuevo';
    return { doc: normalizeDoc(doc), blobs: {} };
  }

  const model = {
    DEVICES, LAYER_TYPES, STOCK, LINK_KINDS, COLOR_TOKENS, FONT_KEYS, DEFAULT_COLORS, LAYER_DEFAULTS, LAYER_NAMES,
    walkLayers, findLayer, newLayer, normalizeLayer, normalizeProduct, normalizeDoc, blankDoc, blankSettings,
    normSku, duplicateSkus, uniqueSku, usedAssetIds, publicData, validateCatalog, placeholderSvg, masterProject, blankProject,
  };
  VCS.model = model;
  if (typeof module !== 'undefined' && module.exports) module.exports = model;
})(typeof window !== 'undefined' ? window : globalThis);
