(function (root) {
  'use strict';
  const VCS = (root.VCS = root.VCS || {});
  const money = VCS.money || (typeof require !== 'undefined' ? require('./money') : null);

  // wa.me wants country code + number, digits only. Returns '' when it can't be a real number.
  function normalizePhone(raw) {
    let d = String(raw == null ? '' : raw).replace(/\D+/g, '');
    if (d.startsWith('00')) d = d.slice(2);
    return d.length >= 8 && d.length <= 15 ? d : '';
  }

  function oneLine(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }

  // lines: cart.lines(); returns plain text with real newlines (encoded later by buildWaUrl).
  function buildOrderMessage(opts) {
    const fmt = (n) => money.formatMoney(n, { currency: opts.currency, locale: opts.locale, plain: true });
    const out = [];
    out.push(oneLine(opts.greeting) || 'Hola, quiero hacer este pedido:');
    out.push('');
    opts.lines.forEach((l, i) => {
      const sku = oneLine(l.product.sku);
      out.push((i + 1) + ') ' + oneLine(l.product.name) + (sku && opts.showSku !== false ? ' (SKU: ' + sku + ')' : ''));
      out.push('   ' + l.qty + ' x ' + fmt(l.unit) + ' = ' + fmt(l.line));
    });
    out.push('');
    out.push('Total: ' + fmt(opts.total));
    return out.join('\n');
  }

  function buildWaUrl(phone, message) {
    const p = normalizePhone(phone);
    if (!p) return '';
    return 'https://wa.me/' + p + '?text=' + encodeURIComponent(message);
  }

  const whatsapp = { normalizePhone, buildOrderMessage, buildWaUrl };
  VCS.whatsapp = whatsapp;
  if (typeof module !== 'undefined' && module.exports) module.exports = whatsapp;
})(typeof window !== 'undefined' ? window : globalThis);
