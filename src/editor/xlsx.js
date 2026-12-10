(function (root) {
  'use strict';
  const VCS = (root.VCS = root.VCS || {});
  const zip = VCS.zip || (typeof require !== 'undefined' ? require('./zip') : null);

  const MAX_ROWS = 20000;

  function decodeEntities(s) {
    return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (m, e) => {
      switch (e.toLowerCase()) {
        case 'amp': return '&'; case 'lt': return '<'; case 'gt': return '>'; case 'quot': return '"'; case 'apos': return "'";
        default: {
          const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
          try { return String.fromCodePoint(code); } catch (err) { return ''; }
        }
      }
    });
  }

  function textOf(xml) {
    let out = '';
    const re = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g;
    let m;
    while ((m = re.exec(xml))) out += decodeEntities(m[1]);
    return out;
  }

  function colIndex(ref) {
    const letters = (ref.match(/^[A-Z]+/i) || [''])[0].toUpperCase();
    let n = 0;
    for (let i = 0; i < letters.length; i++) n = n * 26 + (letters.charCodeAt(i) - 64);
    return n - 1;
  }

  function attr(attrs, name) {
    const m = new RegExp('\\b' + name + '="([^"]*)"').exec(attrs);
    return m ? decodeEntities(m[1]) : '';
  }

  // First worksheet of an .xlsx as rows of strings. Native zip + regex only; no external libraries.
  async function parseXlsx(bytes) {
    const entries = zip.read(bytes);
    const byName = {};
    entries.forEach((e) => { byName[e.name] = e; });
    const dec = new TextDecoder();
    const readText = async (name) => (byName[name] ? dec.decode(await byName[name].read()) : '');

    const workbook = await readText('xl/workbook.xml');
    if (!workbook) throw new Error('El archivo no parece un .xlsx válido.');
    const firstSheet = /<sheet\b[^>]*>/.exec(workbook);
    let sheetPath = 'xl/worksheets/sheet1.xml';
    if (firstSheet) {
      const rid = attr(firstSheet[0], 'r:id');
      const rels = await readText('xl/_rels/workbook.xml.rels');
      const relRe = /<Relationship\b[^>]*>/g;
      let m;
      while ((m = relRe.exec(rels))) {
        if (attr(m[0], 'Id') === rid) {
          const target = attr(m[0], 'Target');
          sheetPath = target.charAt(0) === '/' ? target.slice(1) : 'xl/' + target.replace(/^\.\//, '');
          break;
        }
      }
    }
    const sheet = await readText(sheetPath);
    if (!sheet) throw new Error('No se encontró la primera hoja del .xlsx.');

    const sharedXml = (await readText('xl/sharedStrings.xml')).replace(/<rPh\b[\s\S]*?<\/rPh>/g, '');
    const shared = [];
    const siRe = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
    let sm;
    while ((sm = siRe.exec(sharedXml))) shared.push(textOf(sm[1]));

    const rows = [];
    const rowRe = /<row\b[^>]*>([\s\S]*?)<\/row>/g;
    let rm;
    while ((rm = rowRe.exec(sheet))) {
      const cells = [];
      const cellRe = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
      let cm;
      while ((cm = cellRe.exec(rm[1]))) {
        const attrs = cm[1], inner = cm[2] || '';
        const idx = colIndex(attr(attrs, 'r'));
        if (idx < 0 || idx > 200) continue;
        const t = attr(attrs, 't');
        const v = /<v>([\s\S]*?)<\/v>/.exec(inner);
        let val = '';
        if (t === 's') val = shared[parseInt(v ? v[1] : '', 10)] || '';
        else if (t === 'inlineStr') val = textOf(inner);
        else if (t === 'b') val = v && v[1] === '1' ? 'true' : 'false';
        else if (v) val = decodeEntities(v[1]);
        cells[idx] = val;
      }
      for (let i = 0; i < cells.length; i++) if (cells[i] === undefined) cells[i] = '';
      if (cells.some((c) => String(c).trim() !== '')) rows.push(cells);
      if (rows.length >= MAX_ROWS) break;
    }
    return rows;
  }

  const xlsx = { parseXlsx };
  VCS.xlsx = xlsx;
  if (typeof module !== 'undefined' && module.exports) module.exports = xlsx;
})(typeof window !== 'undefined' ? window : globalThis);
