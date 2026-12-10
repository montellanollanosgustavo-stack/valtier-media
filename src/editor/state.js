(function (root) {
  'use strict';
  const VCS = (root.VCS = root.VCS || {});
  const util = VCS.util, model = VCS.model, db = VCS.db, images = VCS.images;

  const ED = (VCS.ed = {});
  const S = (ED.S = {
    doc: null, pid: null, isTemplate: false, device: 'mobile', sel: [], enter: null, tool: 'move', zoom: 1,
    tab: 'layers', selProduct: null, search: '', filterCat: '', editing: null, status: 'saved', savedAt: null,
    clipboard: null, snap: true, persistent: true, lastSnapAt: 0, dirtySinceSnap: false,
  });

  // ---------- tiny event bus ----------
  const handlers = {};
  ED.on = (ev, fn) => { (handlers[ev] = handlers[ev] || []).push(fn); };
  ED.emit = (ev, arg) => { (handlers[ev] || []).forEach((fn) => { try { fn(arg); } catch (e) { console.error(e); } }); };
  ED.toast = (msg, kind) => ED.emit('toast', { msg, kind });

  // ---------- assets (blobs live in IndexedDB; object URLs are made lazily) ----------
  const assets = (ED.assets = new Map());
  ED.assetUrl = (id) => {
    const a = assets.get(id);
    if (!a) return '';
    if (!a.url) a.url = URL.createObjectURL(a.blob);
    return a.url;
  };
  ED.readAsset = async (id) => {
    const a = assets.get(id);
    if (!a) return null;
    return { bytes: new Uint8Array(await a.blob.arrayBuffer()), mime: a.mime };
  };
  function clearAssets() { assets.forEach((a) => { if (a.url) URL.revokeObjectURL(a.url); }); assets.clear(); }

  async function registerAsset(proc, name) {
    const id = util.uid('a');
    assets.set(id, { id, name, mime: proc.mime, w: proc.w, h: proc.h, size: proc.size, blob: proc.blob });
    S.doc.assets[id] = { id, name, mime: proc.mime, w: proc.w, h: proc.h, size: proc.size };
    await db.putAsset(S.pid, id, { name, mime: proc.mime, w: proc.w, h: proc.h, size: proc.size, blob: proc.blob });
    return id;
  }
  ED.importImage = async (file, opts) => registerAsset(await images.processImage(file, opts), file.name);
  ED.importFont = async (file) => registerAsset(await images.processFont(file), file.name);

  // ---------- history (snapshots of everything except asset blobs) ----------
  const H = { undo: [], redo: [], max: 100, lastKey: null, lastAt: 0 };
  const snap = () => {
    const d = S.doc;
    return JSON.stringify({ name: d.name, settings: d.settings, theme: d.theme, categories: d.categories, products: d.products, artboards: d.artboards, palette: d.palette || null });
  };
  const restore = (s) => { Object.assign(S.doc, JSON.parse(s)); };
  ED.canUndo = () => H.undo.length > 0;
  ED.canRedo = () => H.redo.length > 0;
  ED.resetHistory = () => { H.undo.length = 0; H.redo.length = 0; H.lastKey = null; };

  function changed(opts) {
    S.doc.updatedAt = Date.now();
    S.dirtySinceSnap = true;
    setStatus('dirty');
    autosave();
    ED.emit('doc', opts || {});
  }

  // Every user-visible mutation goes through commit(): one place that records history, saves and re-renders.
  ED.commit = (label, fn, opts) => {
    opts = opts || {};
    const before = snap();
    fn(S.doc);
    const after = snap();
    if (before === after) return false;
    const now = Date.now();
    const coalesce = opts.key && H.lastKey === opts.key && now - H.lastAt < 900 && H.undo.length;
    if (!coalesce) { H.undo.push(before); if (H.undo.length > H.max) H.undo.shift(); }
    H.lastKey = opts.key || null; H.lastAt = now; H.redo.length = 0;
    changed(opts);
    return true;
  };
  // Mutation that must not create an undo step (derived values synced from the DOM).
  ED.silent = (fn) => { fn(S.doc); S.doc.updatedAt = Date.now(); S.dirtySinceSnap = true; setStatus('dirty'); autosave(); };

  ED.undo = () => {
    if (!H.undo.length) return;
    H.redo.push(snap());
    restore(H.undo.pop());
    H.lastKey = null;
    pruneSelection(); changed({ history: true });
  };
  ED.redo = () => {
    if (!H.redo.length) return;
    H.undo.push(snap());
    restore(H.redo.pop());
    H.lastKey = null;
    pruneSelection(); changed({ history: true });
  };

  // ---------- selection ----------
  ED.layers = () => S.doc.artboards[S.device].layers;
  ED.artboard = () => S.doc.artboards[S.device];
  ED.find = (id) => model.findLayer(ED.layers(), id);
  ED.layer = (id) => { const h = ED.find(id); return h ? h.layer : null; };
  function pruneSelection() {
    S.sel = S.sel.filter((id) => ED.find(id));
    if (S.enter && !ED.find(S.enter)) S.enter = null;
    if (S.selProduct && !S.doc.products.some((p) => p.id === S.selProduct)) S.selProduct = null;
  }
  ED.select = (ids, opts) => {
    ids = Array.isArray(ids) ? ids : (ids ? [ids] : []);
    if (opts && opts.toggle) {
      const set = new Set(S.sel);
      ids.forEach((id) => (set.has(id) ? set.delete(id) : set.add(id)));
      ids = Array.from(set);
    }
    S.sel = ids;
    if (ids.length === 1) { const h = ED.find(ids[0]); S.enter = h && h.parent ? h.parent.id : null; } else if (!ids.length && !(opts && opts.keepEnter)) S.enter = null;
    ED.emit('selection');
  };
  ED.setDevice = (d) => { if (S.device === d) return; S.device = d; S.sel = []; S.enter = null; ED.emit('device'); ED.emit('selection'); ED.emit('doc', { device: true }); };
  ED.setTab = (t) => { S.tab = t; ED.emit('tab'); };

  // ---------- project level state ----------
  function setStatus(st) { S.status = st; ED.emit('status'); }
  const autosave = util.debounce(() => ED.saveNow(), 500);
  ED.saveNow = async () => {
    autosave.cancel();
    if (!S.doc) return;
    setStatus('saving');
    try {
      await db.putProject({ id: S.pid, name: S.doc.name, updatedAt: S.doc.updatedAt, isTemplate: S.isTemplate, doc: S.doc });
      S.savedAt = Date.now();
      setStatus('saved');
    } catch (e) { console.error(e); setStatus('error'); }
  };
  ED.flush = () => { autosave.flush(); };

  ED.saveVersion = async (name, auto) => {
    await db.putVersion({ id: util.uid('v'), pid: S.pid, name: name || 'Versión', auto: !!auto, at: Date.now(), snap: snap() });
    S.dirtySinceSnap = false; S.lastSnapAt = Date.now();
    const list = (await db.listVersions(S.pid)).filter((v) => v.auto);
    for (const v of list.slice(20)) await db.deleteVersion(v.id);
    ED.emit('versions');
  };
  ED.restoreVersion = async (id) => {
    const v = await db.getVersion(id);
    if (!v) return false;
    ED.commit('Restaurar versión', () => restore(v.snap));
    pruneSelection();
    ED.emit('doc', { history: true });
    return true;
  };

  async function loadProject(rec) {
    clearAssets();
    S.pid = rec.id;
    S.isTemplate = !!rec.isTemplate;
    S.doc = model.normalizeDoc(rec.doc);
    S.doc.id = rec.doc.id || rec.id;
    const list = await db.listAssets(rec.id);
    list.forEach((a) => assets.set(a.id, { id: a.id, name: a.name, mime: a.mime, w: a.w, h: a.h, size: a.size, blob: a.blob }));
    S.sel = []; S.enter = null; S.selProduct = null; S.editing = null;
    S.device = 'mobile';
    ED.resetHistory();
    S.dirtySinceSnap = false;
    try { root.localStorage.setItem('vcs-last', rec.id); } catch (e) { /* storage blocked */ }
    setStatus('saved');
    ED.emit('project');
    ED.emit('selection');
    ED.emit('doc', { project: true });
  }

  async function createProjectFrom(built, name, isTemplate) {
    const doc = built.doc;
    doc.name = name || doc.name;
    const pid = util.uid('P');
    doc.id = pid;
    doc.createdAt = doc.updatedAt = Date.now();
    await db.putProject({ id: pid, name: doc.name, updatedAt: doc.updatedAt, isTemplate: !!isTemplate, doc });
    for (const id of Object.keys(built.blobs || {})) {
      const meta = doc.assets[id];
      const blob = built.blobs[id] instanceof Blob ? built.blobs[id] : new Blob([built.blobs[id]], { type: meta.mime });
      await db.putAsset(pid, id, { name: meta.name, mime: meta.mime, w: meta.w, h: meta.h, size: meta.size, blob });
    }
    return pid;
  }

  ED.newProject = async (kind, opts) => {
    opts = opts || {};
    await ED.saveNow();
    let built;
    if (kind === 'blank') built = model.blankProject({ name: opts.name });
    else built = model.masterProject({ name: opts.name, demo: kind === 'master' });
    const pid = await createProjectFrom(built, opts.name || (kind === 'blank' ? 'Proyecto en blanco' : 'Catálogo nuevo'), false);
    await loadProject(await db.getProject(pid));
    return pid;
  };
  ED.openProject = async (id) => {
    await ED.saveNow();
    const rec = await db.getProject(id);
    if (!rec) throw new Error('Proyecto no encontrado');
    await loadProject(rec);
  };
  ED.duplicateProject = async (id, name, asTemplate) => {
    await ED.saveNow();
    const rec = await db.getProject(id);
    if (!rec) return null;
    const doc = model.normalizeDoc(rec.doc);
    doc.name = name || (rec.name + ' (copia)');
    const pid = util.uid('P');
    doc.id = pid; doc.createdAt = doc.updatedAt = Date.now();
    await db.putProject({ id: pid, name: doc.name, updatedAt: doc.updatedAt, isTemplate: !!asTemplate, doc });
    await db.copyAssets(id, pid);
    return pid;
  };
  // Master template for a new client: keeps design + brand, drops products/photos/contact data.
  ED.saveAsTemplate = async (name) => {
    await ED.saveNow();
    const doc = util.clone(S.doc);
    doc.name = name || (S.doc.name + ' (plantilla)');
    doc.products = [];
    doc.settings.whatsapp = '';
    const keep = new Set(model.usedAssetIds(Object.assign(util.clone(doc), { products: [] })));
    const pid = util.uid('P');
    doc.id = pid; doc.createdAt = doc.updatedAt = Date.now();
    Object.keys(doc.assets).forEach((k) => { if (!keep.has(k)) delete doc.assets[k]; });
    await db.putProject({ id: pid, name: doc.name, updatedAt: doc.updatedAt, isTemplate: true, doc });
    await db.copyAssets(S.pid, pid, (id) => keep.has(id));
    return pid;
  };
  ED.deleteProject = async (id) => {
    await db.deleteProject(id);
    if (id === S.pid) {
      const list = await db.listProjects();
      if (list.length) await loadProject(list[0]);
      else await ED.newProject('master', { name: 'Plantilla maestra' });
    }
  };
  ED.renameProject = (name) => ED.commit('Renombrar proyecto', (d) => { d.name = name; }, { key: 'rename' });

  // Portable backup: one JSON file with everything (assets inline as base64).
  ED.exportProjectFile = async () => {
    await ED.saveNow();
    const outAssets = {};
    for (const id of Object.keys(S.doc.assets)) {
      const a = assets.get(id);
      if (a) outAssets[id] = { mime: a.mime, b64: VCS.exporter.b64(new Uint8Array(await a.blob.arrayBuffer())) };
    }
    return JSON.stringify({ format: 'valtier-catalog-studio', v: 1, doc: S.doc, assets: outAssets });
  };
  ED.importProjectFile = async (text) => {
    let data;
    try { data = JSON.parse(text); } catch (e) { throw new Error('El archivo no es un respaldo válido.'); }
    if (!data || data.format !== 'valtier-catalog-studio' || !data.doc) throw new Error('El archivo no es un respaldo de Valtier Catalog Studio.');
    const doc = model.normalizeDoc(data.doc);
    const blobs = {};
    Object.keys(data.assets || {}).forEach((id) => {
      const a = data.assets[id];
      if (!doc.assets[id] || !a || typeof a.b64 !== 'string') return;
      const bin = atob(a.b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const mime = images.sniffMime(bytes);
      if (!mime) { delete doc.assets[id]; return; }
      doc.assets[id].mime = mime;
      blobs[id] = new Blob([bytes], { type: mime });
    });
    await ED.saveNow();
    const pid = await createProjectFrom({ doc, blobs }, doc.name + ' (importado)', false);
    await loadProject(await db.getProject(pid));
  };

  // ---------- layer operations ----------
  const round1 = (n) => Math.round(n * 10) / 10;
  ED.absPos = (id) => {
    const h = ED.find(id);
    if (!h) return { x: 0, y: 0 };
    let x = h.layer.x, y = h.layer.y, p = h.parent;
    while (p) { x += p.x; y += p.y; const hp = ED.find(p.id); p = hp ? hp.parent : null; }
    return { x, y };
  };
  ED.scope = () => {
    if (S.enter) { const h = ED.find(S.enter); if (h && h.layer.type === 'group') return h.layer.children; }
    return ED.layers();
  };

  ED.addLayer = (type, props, opts) => {
    const layer = model.newLayer(type, props);
    ED.commit('Nueva capa: ' + model.LAYER_NAMES[type], () => { ED.scope().push(layer); }, opts);
    ED.select([layer.id]);
    return layer;
  };

  ED.setProps = (ids, patch, key) => {
    const names = typeof patch === 'function' ? 'fn' : Object.keys(patch).join(',');
    return ED.commit('Propiedades', () => {
      ids.forEach((id) => {
        const h = ED.find(id);
        if (!h) return;
        Object.assign(h.layer, typeof patch === 'function' ? patch(h.layer) : util.clone(patch));
      });
    }, { key: key || ('p:' + ids.join('+') + ':' + names) });
  };

  ED.deleteSelection = () => {
    const ids = S.sel.slice();
    if (!ids.length) return;
    ED.commit('Eliminar', () => { ids.forEach((id) => { const h = ED.find(id); if (h) h.siblings.splice(h.index, 1); }); });
    S.sel = [];
    ED.emit('selection');
  };

  function reId(layer) {
    layer.id = util.uid('L');
    if (layer.type === 'group') layer.children.forEach(reId);
    return layer;
  }
  ED.duplicateSelection = () => {
    const ids = S.sel.slice();
    if (!ids.length) return;
    const created = [];
    ED.commit('Duplicar', () => {
      ids.forEach((id) => {
        const h = ED.find(id);
        if (!h) return;
        const c = reId(util.clone(h.layer));
        c.x = round1(c.x + 16); c.y = round1(c.y + 16);
        c.name = h.layer.name + ' copia';
        h.siblings.splice(h.index + 1, 0, c);
        created.push(c.id);
      });
    });
    ED.select(created);
  };

  ED.copy = () => {
    if (!S.sel.length) return;
    S.clipboard = S.sel.map((id) => ED.layer(id)).filter(Boolean).map((l) => util.clone(l));
    ED.toast('Copiado');
  };
  ED.paste = () => {
    if (!S.clipboard || !S.clipboard.length) return;
    const created = [];
    ED.commit('Pegar', () => {
      S.clipboard.forEach((l) => {
        const c = reId(util.clone(l));
        c.x = round1(c.x + 16); c.y = round1(c.y + 16);
        ED.scope().push(c);
        created.push(c.id);
      });
    });
    ED.select(created);
  };

  ED.reorder = (mode) => {
    const ids = S.sel.slice();
    if (!ids.length) return;
    ED.commit('Orden de capas', () => {
      const parents = new Map();
      ids.forEach((id) => { const h = ED.find(id); if (h) parents.set(h.siblings, (parents.get(h.siblings) || []).concat([id])); });
      parents.forEach((sel, arr) => {
        const moving = arr.filter((l) => sel.indexOf(l.id) !== -1);
        const rest = arr.filter((l) => sel.indexOf(l.id) === -1);
        let out;
        if (mode === 'front') out = rest.concat(moving);
        else if (mode === 'back') out = moving.concat(rest);
        else {
          out = arr.slice();
          const order = mode === 'forward' ? moving.slice().reverse() : moving;
          order.forEach((l) => {
            const i = out.indexOf(l), j = mode === 'forward' ? i + 1 : i - 1;
            if (j < 0 || j >= out.length || sel.indexOf(out[j].id) !== -1) return;
            out.splice(i, 1); out.splice(j, 0, l);
          });
        }
        arr.splice(0, arr.length, ...out);
      });
    });
  };

  // Drag & drop in the layers panel. pos: 'above' (higher z) | 'below' | 'into'
  ED.moveLayer = (id, targetId, pos) => {
    if (id === targetId) return;
    ED.commit('Mover capa', () => {
      const h = ED.find(id), t = ED.find(targetId);
      if (!h || !t) return;
      if (h.layer.type === 'group') { // never drop a group inside itself
        let p = t.parent; while (p) { if (p.id === id) return; const hp = ED.find(p.id); p = hp ? hp.parent : null; }
        if (t.layer.id === id) return;
      }
      if (h.layer.type === 'products' && (pos === 'into' || t.parent)) return;
      const abs = ED.absPos(id);
      h.siblings.splice(h.index, 1);
      let dest, idx;
      if (pos === 'into' && t.layer.type === 'group') { dest = t.layer.children; idx = dest.length; }
      else {
        const t2 = ED.find(targetId);
        dest = t2.siblings; idx = t2.index + (pos === 'above' ? 1 : 0);
      }
      dest.splice(idx, 0, h.layer);
      const nh = ED.find(id);
      const parentAbs = nh.parent ? ED.absPos(nh.parent.id) : { x: 0, y: 0 };
      h.layer.x = round1(abs.x - parentAbs.x); h.layer.y = round1(abs.y - parentAbs.y);
    });
    pruneSelection();
  };

  ED.group = () => {
    const ids = S.sel.filter((id) => { const l = ED.layer(id); return l && l.type !== 'products' && l.type !== 'categories'; });
    if (ids.length < 1) { ED.toast('Selecciona capas para agrupar (los bloques de productos y categorías no se agrupan).'); return; }
    const hs = ids.map((id) => ED.find(id));
    if (hs.some((h) => h.siblings !== hs[0].siblings)) { ED.toast('Solo se agrupan capas del mismo nivel.'); return; }
    const boxes = ids.map((id) => ED.canvasBox(id)).filter(Boolean);
    if (!boxes.length) return;
    const x0 = Math.min.apply(null, boxes.map((b) => b.x)), y0 = Math.min.apply(null, boxes.map((b) => b.y));
    const pAbs = hs[0].parent ? ED.absPos(hs[0].parent.id) : { x: 0, y: 0 };
    const gx = round1(x0 - pAbs.x), gy = round1(y0 - pAbs.y);
    const g = model.newLayer('group', { name: 'Grupo', x: gx, y: gy });
    ED.commit('Agrupar', () => {
      const arr = hs[0].siblings;
      const sorted = hs.slice().sort((a, b) => a.index - b.index);
      const top = sorted[sorted.length - 1].index;
      sorted.forEach((h) => { h.layer.x = round1(h.layer.x - gx); h.layer.y = round1(h.layer.y - gy); g.children.push(h.layer); });
      const insertAt = top - (sorted.length - 1);
      sorted.slice().reverse().forEach((h) => { arr.splice(arr.indexOf(h.layer), 1); });
      arr.splice(Math.max(0, insertAt), 0, g);
    });
    ED.select([g.id]);
  };

  ED.ungroup = () => {
    const ids = S.sel.filter((id) => { const l = ED.layer(id); return l && l.type === 'group'; });
    if (!ids.length) return;
    const out = [];
    ED.commit('Desagrupar', () => {
      ids.forEach((id) => {
        const h = ED.find(id);
        if (!h) return;
        const g = h.layer;
        g.children.forEach((c) => { c.x = round1(c.x + g.x); c.y = round1(c.y + g.y); c.opacity = round1(c.opacity * g.opacity * 100) / 100; out.push(c.id); });
        h.siblings.splice(h.index, 1, ...g.children);
      });
    });
    ED.select(out);
  };

  ED.align = (mode) => {
    const ids = S.sel.filter((id) => ED.layer(id));
    if (!ids.length) return;
    const boxes = ids.map((id) => Object.assign({ id }, ED.canvasBox(id)));
    const ab = ED.artboard();
    const bounds = boxes.length === 1 ? { x: 0, y: 0, w: ab.width, h: ED.boardHeight() } : (() => {
      const x0 = Math.min.apply(null, boxes.map((b) => b.x)), y0 = Math.min.apply(null, boxes.map((b) => b.y));
      return { x: x0, y: y0, w: Math.max.apply(null, boxes.map((b) => b.x + b.w)) - x0, h: Math.max.apply(null, boxes.map((b) => b.y + b.h)) - y0 };
    })();
    ED.commit('Alinear', () => {
      boxes.forEach((b) => {
        const l = ED.layer(b.id);
        let dx = 0, dy = 0;
        if (mode === 'left') dx = bounds.x - b.x;
        else if (mode === 'hcenter') dx = bounds.x + bounds.w / 2 - (b.x + b.w / 2);
        else if (mode === 'right') dx = bounds.x + bounds.w - (b.x + b.w);
        else if (mode === 'top') dy = bounds.y - b.y;
        else if (mode === 'vmiddle') dy = bounds.y + bounds.h / 2 - (b.y + b.h / 2);
        else if (mode === 'bottom') dy = bounds.y + bounds.h - (b.y + b.h);
        l.x = round1(l.x + dx); l.y = round1(l.y + dy);
      });
    });
  };

  ED.distribute = (axis) => {
    const ids = S.sel.filter((id) => ED.layer(id));
    if (ids.length < 3) { ED.toast('Selecciona al menos 3 capas para distribuir.'); return; }
    const boxes = ids.map((id) => Object.assign({ id }, ED.canvasBox(id)));
    const k = axis === 'h' ? ['x', 'w'] : ['y', 'h'];
    boxes.sort((a, b) => a[k[0]] - b[k[0]]);
    const first = boxes[0], last = boxes[boxes.length - 1];
    const total = (last[k[0]] + last[k[1]]) - first[k[0]];
    const sizes = boxes.reduce((n, b) => n + b[k[1]], 0);
    const gap = (total - sizes) / (boxes.length - 1);
    let pos = first[k[0]] + first[k[1]] + gap;
    ED.commit('Distribuir', () => {
      boxes.slice(1, -1).forEach((b) => {
        const l = ED.layer(b.id);
        l[k[0] === 'x' ? 'x' : 'y'] = round1(l[k[0] === 'x' ? 'x' : 'y'] + (pos - b[k[0]]));
        pos += b[k[1]] + gap;
      });
    });
  };

  ED.nudge = (dx, dy) => {
    const ids = S.sel.filter((id) => { const l = ED.layer(id); return l && !l.locked; });
    if (!ids.length) return;
    ED.commit('Mover', () => ids.forEach((id) => { const l = ED.layer(id); l.x = round1(l.x + dx); l.y = round1(l.y + dy); }), { key: 'nudge:' + ids.join('+') });
  };

  ED.toggle = (id, prop) => ED.commit('Capa', () => { const l = ED.layer(id); if (l) l[prop] = !l[prop]; });
  ED.rename = (id, name) => ED.commit('Renombrar capa', () => { const l = ED.layer(id); if (l && name.trim()) l.name = name.trim(); });

  // Copy the layout of one device to the other (centered, full-bleed layers stretched).
  ED.copyDevice = (from, to) => {
    const A = S.doc.artboards[from], B = S.doc.artboards[to];
    const off = Math.round((B.width - A.width) / 2);
    ED.commit('Copiar diseño de ' + from + ' a ' + to, () => {
      const copy = util.clone(A.layers);
      copy.forEach((l) => {
        if (l.x <= 1 && l.w >= A.width - 1) { l.x = 0; l.w = B.width; } else l.x = round1(l.x + off);
      });
      B.layers = copy; B.height = A.height; B.background = A.background;
    });
    ED.select([]);
  };

  // ---------- palette tool ----------
  // meta: { name, colors[], bgMode, bgCustom }. One undo step per apply/remix; theme tokens AND role-tagged template layers change together.
  ED.applyScheme = (scheme, meta, opts) => ED.commit((opts && opts.label) || 'Aplicar paleta', (d) => {
    VCS.scheme.applyToDoc(d, scheme);
    d.palette = { name: meta.name, colors: meta.colors.slice(0, 8), scheme: util.clone(scheme), bgMode: meta.bgMode || 'white', bgCustom: meta.bgCustom || '#FFFFFF' };
  }, opts && opts.key ? { key: opts.key } : undefined);
  ED.setPaletteMeta = (meta) => ED.commit('Paleta', (d) => {
    d.palette = Object.assign({ scheme: null, bgMode: 'white', bgCustom: '#FFFFFF' }, d.palette || {}, { name: meta.name, colors: meta.colors.slice(0, 8) });
  }, { key: 'palette-meta' });

  // ---------- products ----------
  ED.addProduct = (patch) => {
    let created = null;
    ED.commit('Nuevo producto', (d) => {
      const p = model.normalizeProduct(Object.assign({ id: util.uid('p'), sku: model.uniqueSku('SKU-' + String(d.products.length + 1).padStart(3, '0'), d.products), name: 'Producto nuevo', price: 0 }, patch || {}), new Set(d.products.map((x) => x.id)));
      d.products.push(p); created = p;
    });
    S.selProduct = created.id;
    ED.emit('selection');
    return created;
  };
  ED.updateProduct = (id, patch, key) => ED.commit('Editar producto', (d) => {
    const p = d.products.find((x) => x.id === id);
    if (p) Object.assign(p, typeof patch === 'function' ? patch(p) : patch);
  }, { key: key || ('prod:' + id + ':' + (typeof patch === 'function' ? 'fn' : Object.keys(patch).join(','))) });
  ED.duplicateProduct = (id) => {
    let created = null;
    ED.commit('Duplicar producto', (d) => {
      const i = d.products.findIndex((x) => x.id === id);
      if (i < 0) return;
      const c = util.clone(d.products[i]);
      c.id = util.uid('p'); c.sku = model.uniqueSku(c.sku || 'SKU', d.products); c.name = c.name + ' (copia)'; c.demo = false;
      d.products.splice(i + 1, 0, c); created = c;
    });
    if (created) { S.selProduct = created.id; ED.emit('selection'); }
  };
  ED.deleteProduct = (id) => {
    ED.commit('Eliminar producto', (d) => { d.products = d.products.filter((x) => x.id !== id); });
    if (S.selProduct === id) S.selProduct = null;
    ED.emit('selection');
  };
  ED.moveProduct = (id, toIndex) => ED.commit('Ordenar productos', (d) => {
    const i = d.products.findIndex((x) => x.id === id);
    if (i < 0) return;
    const [p] = d.products.splice(i, 1);
    d.products.splice(util.clamp(toIndex, 0, d.products.length), 0, p);
  });
  ED.removeDemoProducts = () => ED.commit('Quitar productos de ejemplo', (d) => { d.products = d.products.filter((p) => !p.demo); });
  ED.addCategory = (name) => {
    let id = null;
    ED.commit('Nueva categoría', (d) => { id = util.uid('c'); d.categories.push({ id, name: name || 'Nueva categoría' }); });
    return id;
  };
  ED.renameCategory = (id, name) => ED.commit('Renombrar categoría', (d) => { const c = d.categories.find((x) => x.id === id); if (c) c.name = name; }, { key: 'cat:' + id });
  ED.deleteCategory = (id) => ED.commit('Eliminar categoría', (d) => {
    d.categories = d.categories.filter((c) => c.id !== id);
    d.products.forEach((p) => { if (p.categoryId === id) p.categoryId = ''; });
  });
  ED.moveCategory = (id, dir) => ED.commit('Ordenar categorías', (d) => {
    const i = d.categories.findIndex((c) => c.id === id), j = i + dir;
    if (i < 0 || j < 0 || j >= d.categories.length) return;
    const [c] = d.categories.splice(i, 1); d.categories.splice(j, 0, c);
  });

  // Canvas geometry is provided by canvas.js (needs the DOM)
  ED.canvasBox = () => null;
  ED.boardHeight = () => ED.artboard().height;

  // ---------- boot ----------
  ED.init = async () => {
    await db.open();
    S.persistent = db.isPersistent();
    let list = await db.listProjects();
    let rec = null;
    try { const last = root.localStorage.getItem('vcs-last'); rec = list.find((p) => p.id === last) || null; } catch (e) { /* ignore */ }
    if (!rec) rec = list.find((p) => !p.isTemplate) || list[0] || null;
    if (!rec) { await ED.newProject('master', { name: 'Plantilla maestra' }); } else await loadProject(rec);
    setInterval(() => { if (S.dirtySinceSnap && Date.now() - S.lastSnapAt > 5 * 60 * 1000) ED.saveVersion('Autoguardado', true); }, 60 * 1000);
    root.addEventListener('pagehide', () => ED.flush());
    root.document.addEventListener('visibilitychange', () => { if (root.document.visibilityState === 'hidden') ED.flush(); });
  };
})(typeof window !== 'undefined' ? window : globalThis);
