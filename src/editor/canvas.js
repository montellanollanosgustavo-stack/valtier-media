(function (root) {
  'use strict';
  const VCS = (root.VCS = root.VCS || {});
  const ED = VCS.ed, S = ED.S, R = VCS.render, util = VCS.util, money = VCS.money;
  const doc = root.document;

  const PAD = 80;
  const C = (ED.canvas = { offX: PAD });
  let viewport, stage, board, overlay, zoomLabel, ctx = null;
  let hoverId = null, drag = null, spaceDown = false, guides = [], marquee = null, creating = null;
  const round1 = (n) => Math.round(n * 10) / 10;

  // ---------- rendering ----------
  function fontStyleTag() {
    let tag = doc.getElementById('vcs-fonts');
    if (!tag) { tag = doc.createElement('style'); tag.id = 'vcs-fonts'; doc.head.appendChild(tag); }
    const cf = S.doc.theme.customFonts || {};
    const urls = {};
    Object.keys(cf).forEach((k) => { if (cf[k] && cf[k].assetId) urls[cf[k].assetId] = ED.assetUrl(cf[k].assetId); });
    const css = R.fontFaceCss({ theme: S.doc.theme, assetUrls: urls });
    if (tag.textContent !== css) tag.textContent = css;
  }

  function render() {
    if (!S.doc || !board) return;
    const data = S.doc;
    board.className = 'vcs-root vcs-edit';
    R.applyTheme(board, data.theme);
    fontStyleTag();
    const fmt = (n) => money.formatMoney(n, { currency: data.settings.currency, locale: data.settings.locale });
    ctx = {
      live: false, edit: true, data, state: { category: '' }, cart: null, fmt, els: null,
      assetUrl: ED.assetUrl, productsFor: (l) => R.selectProducts(data, l, ''), categoryLabel: () => R.STR.allProducts,
      setCategory() {}, onLink() {}, onAdded() {},
    };
    const r = R.renderBoard(board, data, S.device, ctx);
    ctx.els.forEach((e, id) => { const l = ED.layer(id); if (l && l.locked) e.classList.add('is-locked'); });
    syncFromDom(r);
    layoutStage();
    drawOverlay();
  }

  // Derived geometry flows back into the document (text height, grid growth) without creating undo steps.
  function syncFromDom(r) {
    const ab = ED.artboard();
    const textFix = [];
    model().walkLayers(ab.layers, (l) => {
      if (l.type !== 'text') return;
      const e = ctx.els.get(l.id);
      if (e && Math.abs(e.offsetHeight - l.h) > 0.05) textFix.push([l.id, round1(e.offsetHeight)]);
    });
    const has = textFix.length || r.total || Object.keys(r.offsets).length || Object.keys(r.stretch).length;
    if (!has) return;
    ED.silent(() => {
      ab.layers.forEach((l) => {
        if (r.offsets[l.id]) l.y = round1(l.y + r.offsets[l.id]);
        if (r.stretch[l.id]) l.h = round1(l.h + r.stretch[l.id]);
      });
      r.smart.forEach((s) => { const l = ED.layer(s.id); if (l) l.h = round1(r.measured[s.id]); });
      ab.height = round1(ab.height + r.total);
      textFix.forEach((t) => { const l = ED.layer(t[0]); if (l) l.h = t[1]; });
    });
  }
  const model = () => VCS.model;

  C.boardHeight = () => parseFloat(board.style.height) || ED.artboard().height;
  ED.boardHeight = C.boardHeight;

  function layoutStage() {
    const ab = ED.artboard();
    const z = S.zoom, bw = ab.width, bh = C.boardHeight();
    const vw = viewport.clientWidth;
    C.offX = Math.max(PAD, (vw - bw * z) / 2);
    stage.style.width = Math.ceil(C.offX * 2 + bw * z) + 'px';
    stage.style.height = Math.ceil(bh * z + PAD * 2) + 'px';
    board.style.left = C.offX + 'px';
    board.style.top = PAD + 'px';
    board.style.transform = 'scale(' + z + ')';
    zoomLabel.textContent = Math.round(z * 100) + '%';
  }

  // ---------- geometry ----------
  C.box = function (id) {
    if (!ctx) return null;
    const e = ctx.els.get(id), l = ED.layer(id);
    if (!e || !l) return null;
    const br = board.getBoundingClientRect(), z = S.zoom;
    if (l.type === 'group') {
      const boxes = l.children.map((c) => C.box(c.id)).filter(Boolean);
      if (!boxes.length) return { x: (e.getBoundingClientRect().left - br.left) / z, y: (e.getBoundingClientRect().top - br.top) / z, w: 0, h: 0 };
      const x0 = Math.min.apply(null, boxes.map((b) => b.x)), y0 = Math.min.apply(null, boxes.map((b) => b.y));
      return { x: x0, y: y0, w: Math.max.apply(null, boxes.map((b) => b.x + b.w)) - x0, h: Math.max.apply(null, boxes.map((b) => b.y + b.h)) - y0 };
    }
    const r = e.getBoundingClientRect();
    return { x: (r.left - br.left) / z, y: (r.top - br.top) / z, w: r.width / z, h: r.height / z };
  };
  ED.canvasBox = C.box;

  const toDesign = (cx, cy) => { const r = board.getBoundingClientRect(); return { x: (cx - r.left) / S.zoom, y: (cy - r.top) / S.zoom }; };
  const toStage = (b) => ({ left: C.offX + b.x * S.zoom, top: PAD + b.y * S.zoom, w: b.w * S.zoom, h: b.h * S.zoom });

  // ---------- zoom / pan ----------
  C.setZoom = function (z, cx, cy) {
    z = util.clamp(z, 0.1, 4);
    const vr = viewport.getBoundingClientRect();
    const ax = cx == null ? vr.left + vr.width / 2 : cx, ay = cy == null ? vr.top + vr.height / 2 : cy;
    const before = toDesign(ax, ay);
    S.zoom = z;
    layoutStage();
    const br = board.getBoundingClientRect();
    viewport.scrollLeft += br.left + before.x * z - ax;
    viewport.scrollTop += br.top + before.y * z - ay;
    drawOverlay();
  };
  C.fit = function () {
    const ab = ED.artboard();
    const z = util.clamp((viewport.clientWidth - PAD * 1.2) / ab.width, 0.1, 1);
    S.zoom = z;
    layoutStage();
    viewport.scrollLeft = 0; viewport.scrollTop = 0;
    drawOverlay();
  };
  C.actual = () => { S.zoom = 1; layoutStage(); drawOverlay(); };
  C.zoomBy = (f) => C.setZoom(S.zoom * f);
  C.scrollToLayer = (id) => {
    const b = C.box(id);
    if (!b) return;
    viewport.scrollTo({ top: Math.max(0, PAD + b.y * S.zoom - viewport.clientHeight / 3), behavior: 'smooth' });
  };

  // ---------- hit testing ----------
  function chainFor(el) {
    const chain = [];
    let e = el;
    while (e && e !== board) { if (e.dataset && e.dataset.lid) chain.push(e.dataset.lid); e = e.parentElement; }
    return chain;
  }
  function hit(ev) {
    const els = doc.elementsFromPoint(ev.clientX, ev.clientY);
    for (const el of els) {
      if (el === board || !board.contains(el)) continue;
      const chain = chainFor(el);
      if (!chain.length) continue;
      let target;
      if (ev.metaKey || ev.ctrlKey) target = chain[0];
      else if (S.enter && chain.indexOf(S.enter) !== -1) { const i = chain.indexOf(S.enter); target = i > 0 ? chain[i - 1] : null; }
      else target = chain[chain.length - 1];
      if (!target) continue;
      const l = ED.layer(target);
      if (!l || l.locked) continue;
      return target;
    }
    return null;
  }

  // ---------- overlay ----------
  function ov(cls, b, extra) {
    const s = toStage(b);
    const d = doc.createElement('div');
    d.className = 'ov ' + cls;
    d.style.cssText = 'left:' + s.left + 'px;top:' + s.top + 'px;width:' + s.w + 'px;height:' + s.h + 'px';
    if (extra) extra(d, s);
    overlay.appendChild(d);
    return d;
  }
  function handleDirs(l) {
    if (l.type === 'text') return ['w', 'e', 'nw', 'ne', 'sw', 'se'];
    if (l.type === 'products' || l.type === 'categories') return ['w', 'e'];
    if (l.type === 'group') return ['nw', 'ne', 'sw', 'se'];
    return ['n', 's', 'e', 'w', 'nw', 'ne', 'sw', 'se'];
  }
  const HPOS = { n: [0.5, 0], s: [0.5, 1], e: [1, 0.5], w: [0, 0.5], nw: [0, 0], ne: [1, 0], sw: [0, 1], se: [1, 1] };

  function drawOverlay() {
    if (!overlay || !ctx) return;
    overlay.textContent = '';
    const ab = ED.artboard();
    if (S.enter) { const b = C.box(S.enter); if (b) ov('ov-scope', b); }
    if (hoverId && S.sel.indexOf(hoverId) === -1 && !drag) { const b = C.box(hoverId); if (b) ov('ov-hover', b); }
    const boxes = S.sel.map((id) => ({ id, b: C.box(id), l: ED.layer(id) })).filter((x) => x.b && x.l);
    boxes.forEach((x) => ov(x.l.type === 'group' ? 'ov-sel ov-group' : 'ov-sel', x.b));
    if (boxes.length === 1 && !boxes[0].l.locked && !(drag && drag.type === 'move')) {
      const x = boxes[0];
      ov('ov-frame', x.b, (d) => {
        handleDirs(x.l).forEach((dir) => {
          const h = doc.createElement('div');
          h.className = 'handle h-' + dir; h.dataset.h = dir;
          h.style.left = HPOS[dir][0] * 100 + '%'; h.style.top = HPOS[dir][1] * 100 + '%';
          d.appendChild(h);
        });
        const lab = doc.createElement('div');
        lab.className = 'ov-size';
        lab.textContent = Math.round(x.b.w) + ' × ' + Math.round(x.b.h);
        d.appendChild(lab);
      });
    } else if (boxes.length > 1) {
      const x0 = Math.min.apply(null, boxes.map((x) => x.b.x)), y0 = Math.min.apply(null, boxes.map((x) => x.b.y));
      ov('ov-multi', { x: x0, y: y0, w: Math.max.apply(null, boxes.map((x) => x.b.x + x.b.w)) - x0, h: Math.max.apply(null, boxes.map((x) => x.b.y + x.b.h)) - y0 });
    }
    guides.forEach((g) => {
      const d = doc.createElement('div');
      if (g.axis === 'x') { d.className = 'guide guide-v'; d.style.left = C.offX + g.v * S.zoom + 'px'; d.style.top = PAD + 'px'; d.style.height = C.boardHeight() * S.zoom + 'px'; }
      else { d.className = 'guide guide-h'; d.style.top = PAD + g.v * S.zoom + 'px'; d.style.left = C.offX + 'px'; d.style.width = ab.width * S.zoom + 'px'; }
      overlay.appendChild(d);
    });
    if (marquee) ov('ov-marquee', marquee);
    if (creating && creating.box) ov('ov-draw', creating.box);
  }
  C.drawOverlay = drawOverlay;

  // ---------- snapping ----------
  function snapTargets(excludeIds) {
    const ab = ED.artboard(), bh = C.boardHeight();
    const xs = [0, ab.width / 2, ab.width], ys = [0, bh / 2, bh];
    ED.scope().forEach((l) => {
      if (excludeIds.indexOf(l.id) !== -1 || l.visible === false) return;
      const b = C.box(l.id);
      if (!b) return;
      xs.push(b.x, b.x + b.w / 2, b.x + b.w); ys.push(b.y, b.y + b.h / 2, b.y + b.h);
    });
    return { xs, ys };
  }
  function snap1D(cands, targets, thr) {
    let best = null;
    cands.forEach((c) => targets.forEach((t) => { const d = t - c; if (Math.abs(d) <= thr && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, v: t }; }));
    return best;
  }

  // ---------- drag: move ----------
  function startMove(ev) {
    const ids = S.sel.filter((id) => { const l = ED.layer(id); return l && !l.locked; });
    if (!ids.length) return;
    const items = ids.map((id) => { const l = ED.layer(id); return { id, l, x0: l.x, y0: l.y, el: ctx.els.get(id), box: C.box(id) }; }).filter((i) => i.el && i.box);
    if (!items.length) return;
    const x0 = Math.min.apply(null, items.map((i) => i.box.x)), y0 = Math.min.apply(null, items.map((i) => i.box.y));
    const ub = { x: x0, y: y0, w: Math.max.apply(null, items.map((i) => i.box.x + i.box.w)) - x0, h: Math.max.apply(null, items.map((i) => i.box.y + i.box.h)) - y0 };
    const targets = snapTargets(ids);
    drag = { type: 'move', sx: ev.clientX, sy: ev.clientY, moved: false, dx: 0, dy: 0 };
    drag.move = (e) => {
      let dx = (e.clientX - drag.sx) / S.zoom, dy = (e.clientY - drag.sy) / S.zoom;
      if (!drag.moved && Math.hypot(dx * S.zoom, dy * S.zoom) < 3) return;
      drag.moved = true;
      if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      guides = [];
      if (S.snap && !(e.ctrlKey || e.metaKey)) {
        const thr = 6 / S.zoom;
        const sx = snap1D([ub.x + dx, ub.x + ub.w / 2 + dx, ub.x + ub.w + dx], targets.xs, thr);
        const sy = snap1D([ub.y + dy, ub.y + ub.h / 2 + dy, ub.y + ub.h + dy], targets.ys, thr);
        if (sx) { dx += sx.d; guides.push({ axis: 'x', v: sx.v }); }
        if (sy) { dy += sy.d; guides.push({ axis: 'y', v: sy.v }); }
      }
      drag.dx = dx; drag.dy = dy;
      items.forEach((i) => { i.el.style.left = i.x0 + dx + 'px'; i.el.style.top = i.y0 + dy + 'px'; });
      drawOverlayMoving(items, dx, dy);
    };
    drag.end = (e, self) => {
      guides = [];
      if (self.moved) ED.commit('Mover', () => items.forEach((i) => { i.l.x = round1(i.x0 + self.dx); i.l.y = round1(i.y0 + self.dy); }));
      else drawOverlay();
    };
  }
  function drawOverlayMoving(items, dx, dy) {
    overlay.textContent = '';
    items.forEach((i) => ov('ov-sel', { x: i.box.x + dx, y: i.box.y + dy, w: i.box.w, h: i.box.h }));
    guides.forEach((g) => {
      const d = doc.createElement('div');
      if (g.axis === 'x') { d.className = 'guide guide-v'; d.style.left = C.offX + g.v * S.zoom + 'px'; d.style.top = PAD + 'px'; d.style.height = C.boardHeight() * S.zoom + 'px'; }
      else { d.className = 'guide guide-h'; d.style.top = PAD + g.v * S.zoom + 'px'; d.style.left = C.offX + 'px'; d.style.width = ED.artboard().width * S.zoom + 'px'; }
      overlay.appendChild(d);
    });
  }

  // ---------- drag: resize ----------
  function scaleTree(layer, s) {
    layer.children.forEach((c) => {
      c.x = round1(c.x * s); c.y = round1(c.y * s);
      if (c.type === 'group') { scaleTree(c, s); return; }
      c.w = round1(c.w * s);
      if (c.type === 'text') { c.size = round1(c.size * s); c.lineHeight = round1(c.lineHeight * s); c.letterSpacing = round1(c.letterSpacing * s); c.h = round1(c.h * s); } else c.h = round1(c.h * s);
      if (c.type === 'button') { c.size = round1(c.size * s); c.letterSpacing = round1(c.letterSpacing * s); }
      if (c.radius) c.radius = round1(c.radius * s);
      if (c.border) c.border.w = round1(c.border.w * s);
      if (c.shadow) { c.shadow.x = round1(c.shadow.x * s); c.shadow.y = round1(c.shadow.y * s); c.shadow.blur = round1(c.shadow.blur * s); }
    });
  }

  function startResize(ev, dir) {
    const id = S.sel[0];
    const l = ED.layer(id);
    if (!l || l.locked) return;
    const box0 = C.box(id), el = ctx.els.get(id);
    const corner = dir.length === 2;
    const keepAspect = l.type === 'group' || (l.type === 'text' && corner);
    const pAbsDelta = (() => { const abs = ED.absPos(id); return { x: abs.x - l.x, y: abs.y - l.y }; })();
    const origin = ED.absPos(id);
    const l0 = util.clone(l);
    const targets = snapTargets([id]);
    drag = { type: 'resize', moved: false, sx: ev.clientX, sy: ev.clientY };
    let res = null;
    drag.move = (e) => {
      const dx = (e.clientX - drag.sx) / S.zoom, dy = (e.clientY - drag.sy) / S.zoom;
      if (!drag.moved && Math.hypot(dx * S.zoom, dy * S.zoom) < 2) return;
      drag.moved = true;
      let L = box0.x, T = box0.y, Rt = box0.x + box0.w, B = box0.y + box0.h;
      guides = [];
      const doSnap = S.snap && !(e.ctrlKey || e.metaKey);
      const thr = 6 / S.zoom;
      if (dir.indexOf('e') !== -1) { Rt += dx; if (doSnap) { const s = snap1D([Rt], targets.xs, thr); if (s) { Rt += s.d; guides.push({ axis: 'x', v: s.v }); } } }
      if (dir.indexOf('w') !== -1) { L += dx; if (doSnap) { const s = snap1D([L], targets.xs, thr); if (s) { L += s.d; guides.push({ axis: 'x', v: s.v }); } } }
      if (dir.indexOf('s') !== -1) { B += dy; if (doSnap) { const s = snap1D([B], targets.ys, thr); if (s) { B += s.d; guides.push({ axis: 'y', v: s.v }); } } }
      if (dir.indexOf('n') !== -1) { T += dy; if (doSnap) { const s = snap1D([T], targets.ys, thr); if (s) { T += s.d; guides.push({ axis: 'y', v: s.v }); } } }
      let w = Math.max(8, Rt - L), h = Math.max(8, B - T);
      if (keepAspect || (e.shiftKey && corner)) {
        const s = Math.max(w / box0.w, box0.h ? h / box0.h : 0);
        w = Math.max(8, box0.w * s); h = Math.max(8, box0.h * s);
      }
      L = dir.indexOf('w') !== -1 ? box0.x + box0.w - w : box0.x;
      T = dir.indexOf('n') !== -1 ? box0.y + box0.h - h : box0.y;
      res = { L, T, w, h, s: box0.w ? w / box0.w : 1 };
      // live preview directly on the element
      if (l.type === 'group') {
        const s = res.s;
        const tx = (res.L - origin.x) + s * (origin.x - box0.x), ty = (res.T - origin.y) + s * (origin.y - box0.y);
        el.style.transformOrigin = '0 0';
        el.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + s + ')';
      } else {
        el.style.left = res.L - pAbsDelta.x + 'px';
        el.style.top = res.T - pAbsDelta.y + 'px';
        el.style.width = w + 'px';
        if (l.type === 'text' && corner) { el.style.fontSize = l0.size * res.s + 'px'; el.style.lineHeight = l0.lineHeight * res.s + 'px'; el.style.letterSpacing = l0.letterSpacing * res.s + 'px'; } else if (l.type !== 'text' && l.type !== 'products' && l.type !== 'categories') el.style.height = h + 'px';
      }
      overlay.textContent = '';
      ov('ov-sel', { x: res.L, y: res.T, w, h }, (d) => {
        const lab = doc.createElement('div'); lab.className = 'ov-size'; lab.textContent = Math.round(w) + ' × ' + Math.round(h); d.appendChild(lab);
      });
      drawGuidesOnly();
    };
    drag.end = (e, self) => {
      guides = [];
      if (!self.moved || !res) { drawOverlay(); return; }
      ED.commit('Redimensionar', () => {
        const ly = ED.layer(id);
        if (ly.type === 'group') {
          const s = res.s;
          const gAbs = ED.absPos(id);
          scaleTree(ly, s);
          const nx = res.L - s * (box0.x - gAbs.x), ny = res.T - s * (box0.y - gAbs.y);
          ly.x = round1(ly.x + (nx - gAbs.x)); ly.y = round1(ly.y + (ny - gAbs.y));
          return;
        }
        ly.x = round1(res.L - pAbsDelta.x); ly.y = round1(res.T - pAbsDelta.y);
        ly.w = round1(res.w);
        if (ly.type === 'text') {
          if (corner) { ly.size = round1(l0.size * res.s); ly.lineHeight = round1(l0.lineHeight * res.s); ly.letterSpacing = round1(l0.letterSpacing * res.s); }
        } else if (ly.type !== 'products' && ly.type !== 'categories') ly.h = round1(res.h);
      });
    };
  }
  function drawGuidesOnly() {
    guides.forEach((g) => {
      const d = doc.createElement('div');
      if (g.axis === 'x') { d.className = 'guide guide-v'; d.style.left = C.offX + g.v * S.zoom + 'px'; d.style.top = PAD + 'px'; d.style.height = C.boardHeight() * S.zoom + 'px'; }
      else { d.className = 'guide guide-h'; d.style.top = PAD + g.v * S.zoom + 'px'; d.style.left = C.offX + 'px'; d.style.width = ED.artboard().width * S.zoom + 'px'; }
      overlay.appendChild(d);
    });
  }

  // ---------- drag: marquee / pan / create ----------
  function startMarquee(ev) {
    const start = toDesign(ev.clientX, ev.clientY);
    const additive = ev.shiftKey;
    const base = additive ? S.sel.slice() : [];
    drag = { type: 'marquee', moved: false, sx: ev.clientX, sy: ev.clientY };
    drag.move = (e) => {
      const p = toDesign(e.clientX, e.clientY);
      if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 4) return;
      drag.moved = true;
      marquee = { x: Math.min(start.x, p.x), y: Math.min(start.y, p.y), w: Math.abs(p.x - start.x), h: Math.abs(p.y - start.y) };
      const ids = ED.scope().filter((l) => l.visible !== false && !l.locked).filter((l) => {
        const b = C.box(l.id);
        return b && b.x < marquee.x + marquee.w && b.x + b.w > marquee.x && b.y < marquee.y + marquee.h && b.y + b.h > marquee.y;
      }).map((l) => l.id);
      S.sel = Array.from(new Set(base.concat(ids)));
      ED.emit('selection');
    };
    drag.end = (e, self) => {
      marquee = null;
      if (!self.moved && !additive) ED.select([]);
      drawOverlay();
    };
  }

  function startPan(ev) {
    drag = { type: 'pan', sx: ev.clientX, sy: ev.clientY, l0: viewport.scrollLeft, t0: viewport.scrollTop };
    viewport.classList.add('is-panning');
    drag.move = (e) => { viewport.scrollLeft = drag.l0 - (e.clientX - drag.sx); viewport.scrollTop = drag.t0 - (e.clientY - drag.sy); };
    drag.end = () => viewport.classList.remove('is-panning');
  }

  function startCreate(ev) {
    const tool = S.tool;
    const p0 = toDesign(ev.clientX, ev.clientY);
    const scopeAbs = S.enter ? ED.absPos(S.enter) : { x: 0, y: 0 };
    creating = { box: null };
    drag = { type: 'create', moved: false, sx: ev.clientX, sy: ev.clientY };
    drag.move = (e) => {
      const p = toDesign(e.clientX, e.clientY);
      if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 4) return;
      drag.moved = true;
      if (tool === 'text' || tool === 'button') return;
      creating.box = { x: Math.min(p0.x, p.x), y: Math.min(p0.y, p.y), w: Math.abs(p.x - p0.x), h: Math.abs(p.y - p0.y) };
      drawOverlay();
    };
    drag.end = (e) => {
      const b = creating.box;
      creating = null;
      let layer = null;
      const at = (x, y) => ({ x: round1(x - scopeAbs.x), y: round1(y - scopeAbs.y) });
      if (tool === 'rect') {
        layer = b && b.w > 6 && b.h > 6 ? Object.assign(at(b.x, b.y), { w: round1(b.w), h: round1(b.h) }) : Object.assign(at(p0.x, p0.y), { w: 200, h: 120 });
        ED.addLayer('rect', layer);
      } else if (tool === 'text') {
        ED.addLayer('text', Object.assign(at(p0.x, p0.y), { text: 'Texto nuevo', w: 240, h: 24 }));
      } else if (tool === 'button') {
        ED.addLayer('button', Object.assign(at(p0.x, p0.y), { label: 'Botón' }));
      }
      ED.emit('tool-done');
      if (tool === 'text' && S.sel[0]) { const id = S.sel[0]; requestAnimationFrame(() => requestAnimationFrame(() => C.editText(id))); }
    };
  }

  // ---------- inline text editing ----------
  C.editText = function (id) {
    const l = ED.layer(id), e = ctx && ctx.els.get(id);
    if (!l || !e || (l.type !== 'text' && l.type !== 'button')) return;
    const target = l.type === 'button' ? e.querySelector('.vcs-btn-label') : e;
    if (!target) return;
    S.editing = id;
    try { target.contentEditable = 'plaintext-only'; } catch (err) { target.contentEditable = 'true'; }
    if (target.contentEditable !== 'plaintext-only') target.contentEditable = 'true';
    target.classList.add('is-editing');
    target.focus();
    const range = doc.createRange(); range.selectNodeContents(target);
    const sel = root.getSelection(); sel.removeAllRanges(); sel.addRange(range);
    const onPaste = (ev) => { ev.preventDefault(); doc.execCommand('insertText', false, (ev.clipboardData || root.clipboardData).getData('text/plain')); };
    const finish = (save) => {
      if (S.editing !== id) return;
      S.editing = null;
      target.removeEventListener('blur', onBlur); target.removeEventListener('keydown', onKey); target.removeEventListener('paste', onPaste);
      const text = target.innerText.replace(/\n$/, '');
      target.contentEditable = 'false'; target.classList.remove('is-editing');
      const cur = ED.layer(id);
      const prev = cur ? (cur.type === 'button' ? cur.label : cur.text) : null;
      if (save && cur && text !== prev) ED.commit('Editar texto', () => { if (cur.type === 'button') cur.label = text; else cur.text = text; });
      else render();
    };
    const onBlur = () => finish(true);
    const onKey = (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); finish(false); } else if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); finish(true); } else if (l.type === 'button' && ev.key === 'Enter') { ev.preventDefault(); finish(true); } ev.stopPropagation(); };
    target.addEventListener('blur', onBlur); target.addEventListener('keydown', onKey); target.addEventListener('paste', onPaste);
  };

  // ---------- pointer wiring ----------
  function onDown(ev) {
    if (S.editing) { if (ev.target.closest && ev.target.closest('.is-editing')) return; doc.activeElement && doc.activeElement.blur && doc.activeElement.blur(); }
    if (ev.button === 1 || (ev.button === 0 && (S.tool === 'hand' || spaceDown))) { ev.preventDefault(); startPan(ev); attach(ev); return; }
    if (ev.button !== 0) return;
    const hd = ev.target.closest && ev.target.closest('[data-h]');
    if (hd) { startResize(ev, hd.dataset.h); attach(ev); ev.preventDefault(); return; }
    if (S.tool === 'text' || S.tool === 'rect' || S.tool === 'button') { startCreate(ev); attach(ev); ev.preventDefault(); return; }
    const id = hit(ev);
    if (id) {
      if (ev.shiftKey) { ED.select([id], { toggle: true }); if (S.sel.indexOf(id) === -1) return; } else if (S.sel.indexOf(id) === -1) ED.select([id]);
      startMove(ev);
      if (drag) { attach(ev); ev.preventDefault(); }
    } else { startMarquee(ev); attach(ev); }
  }
  function attach(ev) {
    const target = viewport;
    try { target.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
    const move = (e) => { if (drag && drag.move) drag.move(e); };
    const up = (e) => {
      target.removeEventListener('pointermove', move); target.removeEventListener('pointerup', up); target.removeEventListener('pointercancel', up);
      try { target.releasePointerCapture(ev.pointerId); } catch (err) { /* ignore */ }
      const d = drag; drag = null;
      if (d && d.end) d.end(e, d);
    };
    target.addEventListener('pointermove', move); target.addEventListener('pointerup', up); target.addEventListener('pointercancel', up);
  }
  function onHover(ev) {
    if (drag || S.editing) return;
    const id = (ev.target.closest && ev.target.closest('[data-h]')) ? null : hit(ev);
    if (id !== hoverId) { hoverId = id; drawOverlay(); }
  }
  function onDbl(ev) {
    if (S.tool !== 'move') return;
    const id = hit(ev);
    if (!id) return;
    const l = ED.layer(id);
    if (l.type === 'group') {
      S.enter = id; S.sel = [];
      const child = hit(ev);
      ED.select(child && child !== id ? [child] : [], { keepEnter: true });
      S.enter = id;
      ED.emit('selection');
    } else if (l.type === 'text' || l.type === 'button') { ED.select([id]); C.editText(id); }
    else if (l.type === 'image') ED.emit('replace-image', id);
  }

  // ---------- keyboard ----------
  const typing = (t) => t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
  function onKey(ev) {
    if (ev.key === ' ' && !typing(ev.target)) { spaceDown = true; viewport.classList.add('is-space'); if (ev.target === doc.body || viewport.contains(ev.target)) ev.preventDefault(); return; }
    if (typing(ev.target) || S.editing) return;
    if (doc.querySelector('dialog[open]')) return;
    const mod = ev.ctrlKey || ev.metaKey, k = ev.key.toLowerCase();
    const run = (fn) => { ev.preventDefault(); fn(); };
    if (mod && k === 'z') return run(ev.shiftKey ? ED.redo : ED.undo);
    if (mod && k === 'y') return run(ED.redo);
    if (mod && k === 's') return run(() => { ED.saveNow().then(() => ED.toast('Guardado')); });
    if (mod && k === 'd') return run(ED.duplicateSelection);
    if (mod && k === 'g') return run(ev.shiftKey ? ED.ungroup : ED.group);
    if (mod && k === 'c') return run(ED.copy);
    if (mod && k === 'v') return run(ED.paste);
    if (mod && k === 'a') return run(() => ED.select(ED.scope().filter((l) => l.visible !== false && !l.locked).map((l) => l.id), { keepEnter: true }));
    if (mod && k === ']') return run(() => ED.reorder(ev.shiftKey ? 'front' : 'forward'));
    if (mod && k === '[') return run(() => ED.reorder(ev.shiftKey ? 'back' : 'backward'));
    if (mod && k === '0') return run(C.fit);
    if (mod && k === '1') return run(C.actual);
    if (mod && (k === '=' || k === '+')) return run(() => C.zoomBy(1.25));
    if (mod && k === '-') return run(() => C.zoomBy(0.8));
    if (mod && ev.shiftKey && k === 'h') return run(() => S.sel.forEach((id) => ED.toggle(id, 'visible')));
    if (mod && ev.shiftKey && k === 'l') return run(() => S.sel.forEach((id) => ED.toggle(id, 'locked')));
    if (mod) return;
    if (k === 'delete' || k === 'backspace') return run(ED.deleteSelection);
    const step = ev.shiftKey ? 10 : 1;
    if (k === 'arrowleft') return run(() => ED.nudge(-step, 0));
    if (k === 'arrowright') return run(() => ED.nudge(step, 0));
    if (k === 'arrowup') return run(() => ED.nudge(0, -step));
    if (k === 'arrowdown') return run(() => ED.nudge(0, step));
    if (k === 'enter') {
      if (S.sel.length === 1) { const l = ED.layer(S.sel[0]); if (l && (l.type === 'text' || l.type === 'button')) return run(() => C.editText(l.id)); if (l && l.type === 'group') return run(() => { S.enter = l.id; ED.select([], { keepEnter: true }); S.enter = l.id; ED.emit('selection'); }); }
      return;
    }
    if (k === 'escape') return run(() => { if (S.sel.length) ED.select([], { keepEnter: true }); else if (S.enter) { const g = S.enter; S.enter = null; ED.select([g]); } else if (S.tool !== 'move') ED.emit('tool', 'move'); });
    const tools = { v: 'move', t: 'text', u: 'rect', b: 'button', h: 'hand' };
    if (tools[k]) return run(() => ED.emit('tool', tools[k]));
    if (k === 'i') return run(() => ED.emit('tool', 'image'));
    if (k === '?') return run(() => ED.emit('help'));
  }
  function onKeyUp(ev) { if (ev.key === ' ') { spaceDown = false; viewport.classList.remove('is-space'); } }

  C.init = function () {
    viewport = doc.getElementById('viewport'); stage = doc.getElementById('stage'); board = doc.getElementById('board');
    overlay = doc.getElementById('overlay'); zoomLabel = doc.getElementById('zoom-label');
    viewport.addEventListener('pointerdown', onDown);
    viewport.addEventListener('pointermove', onHover);
    viewport.addEventListener('dblclick', onDbl);
    viewport.addEventListener('pointerleave', () => { if (hoverId) { hoverId = null; drawOverlay(); } });
    viewport.addEventListener('wheel', (ev) => { if (ev.ctrlKey || ev.metaKey) { ev.preventDefault(); C.setZoom(S.zoom * (ev.deltaY < 0 ? 1.1 : 0.9), ev.clientX, ev.clientY); } }, { passive: false });
    viewport.addEventListener('scroll', () => drawOverlay(), { passive: true });
    doc.addEventListener('keydown', onKey);
    doc.addEventListener('keyup', onKeyUp);
    if (root.ResizeObserver) new ResizeObserver(() => { if (S.doc && ctx) { layoutStage(); drawOverlay(); } }).observe(viewport);

    let pending = false;
    const schedule = () => {
      if (pending) return;
      pending = true;
      let done = false;
      const run = () => { if (done) return; done = true; pending = false; render(); };
      requestAnimationFrame(run);
      setTimeout(run, 80); // hidden tabs throttle rAF; never leave the canvas stale
    };
    ED.on('doc', (o) => { schedule(); if (o && (o.project || o.device)) requestAnimationFrame(() => requestAnimationFrame(C.fit)); });
    ED.on('selection', () => { drawOverlay(); });
    ED.on('tool', (t) => { if (t === 'image') return; S.tool = t; viewport.dataset.tool = t; ED.emit('tool-changed'); });
    ED.on('tool-done', () => { S.tool = 'move'; viewport.dataset.tool = 'move'; ED.emit('tool-changed'); });
    viewport.dataset.tool = 'move';
  };
  C.render = render;
})(typeof window !== 'undefined' ? window : globalThis);
