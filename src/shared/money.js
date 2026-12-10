(function (root) {
  'use strict';
  const VCS = (root.VCS = root.VCS || {});

  const DECIMALS = { CLP: 0, COP: 0, PYG: 0, BOB: 2, USD: 2, EUR: 2, ARS: 2, MXN: 2, PEN: 2, UYU: 2, BRL: 2, GBP: 2 };
  const CURRENCIES = [
    ['CLP', 'es-CL', 'Peso chileno (CLP)'],
    ['BOB', 'es-BO', 'Boliviano (BOB)'],
    ['ARS', 'es-AR', 'Peso argentino (ARS)'],
    ['COP', 'es-CO', 'Peso colombiano (COP)'],
    ['MXN', 'es-MX', 'Peso mexicano (MXN)'],
    ['PEN', 'es-PE', 'Sol peruano (PEN)'],
    ['USD', 'en-US', 'Dólar (USD)'],
    ['EUR', 'es-ES', 'Euro (EUR)'],
  ];

  function decimalsFor(currency) { return Object.prototype.hasOwnProperty.call(DECIMALS, currency) ? DECIMALS[currency] : 2; }
  function toMinor(amount, currency) { return Math.round((Number(amount) || 0) * Math.pow(10, decimalsFor(currency))); }
  function fromMinor(minor, currency) { return minor / Math.pow(10, decimalsFor(currency)); }

  // "$ 3.992" style: symbol, space, number. `plain` swaps the non-breaking space for a normal one (WhatsApp text).
  function formatMoney(amount, opts) {
    opts = opts || {};
    const currency = opts.currency || 'CLP';
    const locale = opts.locale || 'es-CL';
    const d = decimalsFor(currency);
    const n = Number(amount) || 0;
    let out;
    try {
      const nf = new Intl.NumberFormat(locale, { style: 'currency', currency, currencyDisplay: 'narrowSymbol', minimumFractionDigits: d, maximumFractionDigits: d });
      const parts = nf.formatToParts(n);
      out = parts.map((p) => p.value).join('');
      if (parts[0] && parts[0].type === 'currency' && parts[1] && parts[1].type !== 'literal') {
        out = parts[0].value + ' ' + out.slice(parts[0].value.length);
      }
    } catch (e) {
      out = '$ ' + n.toFixed(d).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    }
    return opts.plain ? out.replace(/ /g, ' ') : out;
  }

  // Accepts "$ 3.992", "3992", "1.250.000", "12,50", "1.234,56", "1,234.56". Returns NaN when it can't be a valid price.
  function parsePrice(input, currency) {
    const d = decimalsFor(currency || 'CLP');
    if (typeof input === 'number') return Number.isFinite(input) && input >= 0 ? roundTo(input, d) : NaN;
    let s = String(input == null ? '' : input).trim();
    if (!s || /^\s*-/.test(s)) return NaN;
    s = s.replace(/[^\d.,]/g, '');
    if (!/\d/.test(s)) return NaN;
    const last = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','));
    if (last === -1) return roundTo(Number(s), d);
    const tail = s.slice(last + 1);
    const head = s.slice(0, last).replace(/[.,]/g, '');
    if (tail.length === 3) return roundTo(Number(head + tail), d); // thousands separator
    if (!tail.length) return roundTo(Number(head), d);
    return roundTo(Number(head + '.' + tail), d);
  }

  function roundTo(n, d) { const p = Math.pow(10, d); return Math.round(n * p) / p; }

  const money = { DECIMALS, CURRENCIES, decimalsFor, toMinor, fromMinor, formatMoney, parsePrice };
  VCS.money = money;
  if (typeof module !== 'undefined' && module.exports) module.exports = money;
})(typeof window !== 'undefined' ? window : globalThis);
