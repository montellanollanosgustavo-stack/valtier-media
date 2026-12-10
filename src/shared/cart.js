(function (root) {
  'use strict';
  const VCS = (root.VCS = root.VCS || {});
  const money = VCS.money || (typeof require !== 'undefined' ? require('./money') : null);

  const MAX_QTY = 99;

  // Framework-free cart. Quantities keyed by product id; totals computed in minor units so they never drift.
  function createCart(opts) {
    const storageKey = opts.storageKey;
    const getProduct = opts.getProduct;
    const currency = opts.currency || 'CLP';
    const storage = opts.storage || null;
    const items = new Map();
    const listeners = new Set();

    function load() {
      items.clear();
      try {
        const raw = storage && storage.getItem(storageKey);
        if (!raw) return;
        const data = JSON.parse(raw);
        if (!data || data.v !== 1 || !Array.isArray(data.items)) return;
        data.items.forEach((pair) => {
          const id = pair && pair[0];
          const q = Math.floor(Number(pair && pair[1]));
          if (typeof id === 'string' && q > 0) items.set(id, Math.min(q, MAX_QTY));
        });
      } catch (e) { /* corrupt or unavailable storage: start empty */ }
    }
    function save() {
      try { if (storage) storage.setItem(storageKey, JSON.stringify({ v: 1, items: Array.from(items.entries()) })); } catch (e) { /* ignore */ }
    }
    function emit() { listeners.forEach((fn) => { try { fn(api); } catch (e) { /* listener errors never break the cart */ } }); }
    function purchasable(id) { const p = getProduct(id); return !!p && p.stock !== 'out'; }

    const api = {
      MAX_QTY,
      add(id, qty) {
        if (!purchasable(id)) return false;
        const add = Math.max(1, Math.floor(Number(qty) || 1));
        items.set(id, Math.min(MAX_QTY, (items.get(id) || 0) + add));
        save(); emit();
        return true;
      },
      setQty(id, qty) {
        qty = Math.floor(Number(qty));
        if (!(qty > 0)) return api.remove(id);
        if (!purchasable(id)) return false;
        items.set(id, Math.min(MAX_QTY, qty));
        save(); emit();
        return true;
      },
      remove(id) {
        const had = items.delete(id);
        if (had) { save(); emit(); }
        return had;
      },
      clear() { if (items.size) { items.clear(); save(); emit(); } },
      qty(id) { return items.get(id) || 0; },
      // Drops lines whose product disappeared or sold out (catalog republished). Call after data refresh.
      prune() {
        let changed = false;
        Array.from(items.keys()).forEach((id) => { if (!purchasable(id)) { items.delete(id); changed = true; } });
        if (changed) { save(); emit(); }
      },
      lines() {
        const out = [];
        items.forEach((qty, id) => {
          const product = getProduct(id);
          if (!product || product.stock === 'out') return;
          const lineMinor = money.toMinor(product.price, currency) * qty;
          out.push({ id, product, qty, unit: product.price, lineMinor, line: money.fromMinor(lineMinor, currency) });
        });
        return out;
      },
      count() { return api.lines().reduce((n, l) => n + l.qty, 0); },
      subtotalMinor() { return api.lines().reduce((n, l) => n + l.lineMinor, 0); },
      subtotal() { return money.fromMinor(api.subtotalMinor(), currency); },
      onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
      reload() { load(); emit(); },
    };

    load();
    return api;
  }

  const cart = { createCart, MAX_QTY };
  VCS.cart = cart;
  if (typeof module !== 'undefined' && module.exports) module.exports = cart;
})(typeof window !== 'undefined' ? window : globalThis);
