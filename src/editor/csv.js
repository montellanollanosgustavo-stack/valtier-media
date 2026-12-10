(function (root) {
  'use strict';
  const VCS = (root.VCS = root.VCS || {});

  const MAX_ROWS = 20000;

  function detectDelimiter(text) {
    const line = text.split(/\r?\n/, 1)[0] || '';
    let best = ',', bestN = -1;
    [',', ';', '\t', '|'].forEach((d) => {
      let n = 0, q = false;
      for (let i = 0; i < line.length; i++) {
        const c = line[i];
        if (c === '"') q = !q; else if (!q && c === d) n++;
      }
      if (n > bestN) { bestN = n; best = d; }
    });
    return best;
  }

  // RFC 4180 style parser: quoted fields, "" escapes, embedded newlines, BOM, auto delimiter.
  function parseCSV(input, delimiter) {
    const text = String(input == null ? '' : input).replace(/^﻿/, '');
    const delim = delimiter || detectDelimiter(text);
    const rows = [];
    let row = [], field = '', q = false;
    const endField = () => { row.push(field); field = ''; };
    const endRow = () => {
      endField();
      if (row.some((f) => String(f).trim() !== '')) rows.push(row);
      row = [];
    };
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; } else q = false;
        } else field += c;
      } else if (c === '"' && field === '') q = true;
      else if (c === delim) endField();
      else if (c === '\n') endRow();
      else if (c === '\r') { if (text[i + 1] === '\n') i++; endRow(); }
      else field += c;
      if (rows.length > MAX_ROWS) break;
    }
    if (field !== '' || row.length) endRow();
    return { rows: rows.slice(0, MAX_ROWS), delimiter: delim };
  }

  const csv = { parseCSV, detectDelimiter };
  VCS.csv = csv;
  if (typeof module !== 'undefined' && module.exports) module.exports = csv;
})(typeof window !== 'undefined' ? window : globalThis);
