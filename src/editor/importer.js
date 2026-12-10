(function (root) {
  'use strict';
  const VCS = (root.VCS = root.VCS || {});
  const util = VCS.util || (typeof require !== 'undefined' ? require('../shared/util') : null);
  const money = VCS.money || (typeof require !== 'undefined' ? require('../shared/money') : null);
  const model = VCS.model || (typeof require !== 'undefined' ? require('../shared/model') : null);

  const ALIASES = {
    sku: ['sku', 'codigo', 'codigo sku', 'cod', 'code', 'referencia', 'ref', 'item'],
    name: ['nombre', 'name', 'producto', 'titulo', 'title', 'nombre producto', 'nombre del producto'],
    price: ['precio', 'price', 'valor', 'precio actual', 'precio venta', 'precio de venta', 'pvp'],
    compareAt: ['precio anterior', 'precio antes', 'precio normal', 'compare at', 'precio lista', 'precio original', 'precio tachado'],
    category: ['categoria', 'category', 'coleccion', 'linea', 'familia', 'tipo'],
    description: ['descripcion', 'description', 'detalle', 'detalles'],
    featured: ['destacado', 'featured', 'destacar', 'favorito'],
    stock: ['stock', 'disponibilidad', 'disponible', 'estado', 'availability'],
    image: ['imagen', 'image', 'foto', 'archivo', 'archivo foto', 'img', 'photo', 'nombre archivo'],
  };
  const FIELD_LABELS = { sku: 'SKU', name: 'Nombre', price: 'Precio', compareAt: 'Precio anterior', category: 'Categoría', description: 'Descripción', featured: 'Destacado', stock: 'Disponibilidad', image: 'Foto (archivo)' };

  function mapColumns(headers) {
    const norm = headers.map((h) => util.norm(h));
    const out = {};
    const used = new Set();
    Object.keys(ALIASES).forEach((field) => {
      let idx = -1;
      for (const alias of ALIASES[field]) {
        const i = norm.findIndex((h, k) => h === alias && !used.has(k));
        if (i !== -1) { idx = i; break; }
      }
      if (idx !== -1) used.add(idx);
      out[field] = idx;
    });
    return out;
  }

  const TRUE = ['1', 'si', 'sí', 'true', 'x', 'yes', 'y', 'verdadero', 'destacado'];
  function parseBool(v) { return TRUE.indexOf(util.norm(v)) !== -1; }
  function parseStock(v) {
    const s = util.norm(v);
    if (!s) return 'in';
    if (/^\d+(\.\d+)?$/.test(s)) return Number(s) === 0 ? 'out' : 'in';
    if (['agotado', 'out', 'no', 'sin stock', 'no disponible', 'sold out'].indexOf(s) !== -1) return 'out';
    if (['low', 'pocas', 'pocas unidades', 'ultimas', 'ultimas unidades', 'bajo'].indexOf(s) !== -1) return 'low';
    return 'in';
  }

  // Dry run: nothing is written. Every row gets a status and readable issues so errors show BEFORE committing.
  function buildImportPlan(rows, mapping, doc, opts) {
    opts = opts || {};
    const onExisting = opts.onExisting === 'skip' ? 'skip' : 'update';
    const currency = doc.settings.currency;
    const photoSet = opts.photoNames ? new Set(Array.from(opts.photoNames).map((n) => n.toLowerCase())) : null;
    const existingBySku = new Map();
    doc.products.forEach((p) => { const k = model.normSku(p.sku); if (k) existingBySku.set(k, p); });
    const catByName = new Map(doc.categories.map((c) => [util.norm(c.name), c]));
    const seenSku = new Map();
    const takenSkus = doc.products.map((p) => ({ sku: p.sku }));
    const newCategories = [];
    const out = [];
    const cell = (r, field) => (mapping[field] >= 0 ? String(r[mapping[field]] == null ? '' : r[mapping[field]]).trim() : '');
    let auto = 0;

    rows.forEach((r, i) => {
      const line = (opts.firstLine || 2) + i;
      const issues = [];
      const err = (m) => issues.push({ level: 'error', msg: m });
      const warn = (m) => issues.push({ level: 'warn', msg: m });
      const name = cell(r, 'name');
      let sku = cell(r, 'sku');
      const priceRaw = cell(r, 'price');
      const price = priceRaw === '' ? NaN : money.parsePrice(priceRaw, currency);
      const compareRaw = cell(r, 'compareAt');
      const compareAt = compareRaw === '' ? null : money.parsePrice(compareRaw, currency);

      if (!name) err('Falta el nombre.');
      if (priceRaw === '') err('Falta el precio.');
      else if (!Number.isFinite(price)) err('Precio no válido: «' + priceRaw + '».');
      else if (price === 0) warn('El precio es 0.');
      if (compareRaw !== '' && !Number.isFinite(compareAt)) { warn('Precio anterior no válido: se ignorará.'); }
      else if (compareAt != null && Number.isFinite(price) && compareAt <= price) warn('El precio anterior no es mayor que el actual: no habrá oferta.');

      let generated = false;
      if (!sku) {
        warn('Sin SKU: se generará uno automático.');
        do { auto++; sku = 'P-' + String(auto).padStart(4, '0'); } while (existingBySku.has(model.normSku(sku)) || seenSku.has(model.normSku(sku)));
        generated = true;
      }
      const key = model.normSku(sku);
      if (!generated && seenSku.has(key)) err('SKU «' + sku + '» repetido en el archivo (también en la fila ' + seenSku.get(key) + ').');
      else seenSku.set(key, line);

      let action = 'create', existingId = null;
      const existing = existingBySku.get(key);
      if (existing && !generated) {
        existingId = existing.id;
        action = onExisting;
        warn(onExisting === 'update' ? 'El SKU ya existe: se actualizará el producto actual.' : 'El SKU ya existe: se omitirá.');
      }

      const catName = cell(r, 'category');
      let categoryId = '', newCategory = null;
      if (catName) {
        const c = catByName.get(util.norm(catName));
        if (c) categoryId = c.id;
        else if (opts.createCategories !== false) {
          newCategory = catName;
          if (newCategories.indexOf(catName) === -1 && !newCategories.some((n) => util.norm(n) === util.norm(catName))) newCategories.push(catName);
        } else warn('Categoría «' + catName + '» no existe: quedará sin categoría.');
      }

      const imageName = cell(r, 'image');
      if (imageName && photoSet && !photoSet.has(imageName.toLowerCase())) warn('Foto «' + imageName + '» no está entre las fotos cargadas.');

      const hasError = issues.some((x) => x.level === 'error');
      out.push({
        line, issues, action: hasError ? 'skip' : action, existingId,
        status: hasError ? 'error' : (action === 'skip' ? 'skip' : (issues.length ? 'warn' : 'ok')),
        draft: {
          sku, name, description: cell(r, 'description'), price: Number.isFinite(price) ? price : 0,
          compareAt: compareAt != null && Number.isFinite(compareAt) && compareAt > price ? compareAt : null,
          categoryId, newCategory, featured: parseBool(cell(r, 'featured')), stock: parseStock(cell(r, 'stock')), imageName,
        },
      });
    });

    const count = (s) => out.filter((x) => x.status === s).length;
    return {
      rows: out, newCategories,
      counts: { total: out.length, ok: count('ok'), warn: count('warn'), error: count('error'), skip: count('skip'),
        create: out.filter((x) => x.action === 'create').length, update: out.filter((x) => x.action === 'update').length },
    };
  }

  // Applies a plan to a doc (call inside an editor commit). assetIdByName maps lowercase file name -> asset id.
  function applyImport(doc, plan, assetIdByName) {
    const byName = assetIdByName || {};
    const catIds = new Map(doc.categories.map((c) => [util.norm(c.name), c.id]));
    plan.newCategories.forEach((n) => {
      if (!catIds.has(util.norm(n))) { const c = { id: util.uid('c'), name: n }; doc.categories.push(c); catIds.set(util.norm(n), c.id); }
    });
    let created = 0, updated = 0;
    plan.rows.forEach((row) => {
      if (row.action === 'skip' || row.status === 'error') return;
      const d = row.draft;
      const categoryId = d.categoryId || (d.newCategory ? catIds.get(util.norm(d.newCategory)) || '' : '');
      const names = d.imageNames && d.imageNames.length ? d.imageNames : (d.imageName ? [d.imageName] : []);
      const imgs = names.map((n) => byName[String(n).toLowerCase()]).filter(Boolean);
      if (row.action === 'update') {
        const p = doc.products.find((x) => x.id === row.existingId);
        if (!p) return;
        p.name = d.name; p.price = d.price; p.compareAt = d.compareAt; p.featured = d.featured; p.stock = d.stock;
        if (d.description) p.description = d.description;
        if (categoryId) p.categoryId = categoryId;
        imgs.slice().reverse().forEach((a) => { if (p.images.indexOf(a) === -1) p.images.unshift(a); });
        updated++;
      } else {
        doc.products.push(model.normalizeProduct({
          id: util.uid('p'), sku: d.sku, name: d.name, description: d.description, price: d.price, compareAt: d.compareAt,
          categoryId, featured: d.featured, stock: d.stock, images: imgs,
        }, new Set(doc.products.map((p) => p.id))));
        created++;
      }
    });
    return { created, updated };
  }

  // Bulk photos: file "ABC-123.jpg" -> product with SKU ABC-123; "ABC-123-2.jpg" adds a second photo.
  function matchPhotos(fileNames, products) {
    const bySku = new Map();
    products.forEach((p) => { const k = model.normSku(p.sku); if (k) bySku.set(k, p); });
    const matches = [], unmatched = [];
    fileNames.forEach((file) => {
      const base = file.replace(/\.[^.]+$/, '');
      let p = bySku.get(model.normSku(base)), order = 0;
      if (!p) {
        const m = /^(.*?)[\s_\-]*\(?(\d{1,2})\)?$/.exec(base);
        if (m) { p = bySku.get(model.normSku(m[1])); order = parseInt(m[2], 10); }
      }
      if (p) matches.push({ file, productId: p.id, order }); else unmatched.push(file);
    });
    matches.sort((a, b) => a.order - b.order);
    return { matches, unmatched };
  }

  const importer = { ALIASES, FIELD_LABELS, mapColumns, parseBool, parseStock, buildImportPlan, applyImport, matchPhotos };
  VCS.importer = importer;
  if (typeof module !== 'undefined' && module.exports) module.exports = importer;
})(typeof window !== 'undefined' ? window : globalThis);
