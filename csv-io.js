(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.CsvIO = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const FORMULA_PREFIX = /^(?:[\s\u0000-\u001f\u007f])*[=+\-@]/u;

  function normalizeCell(value) {
    return String(value ?? '').replace(/\r\n|\r|\n/g, ' ');
  }

  function escapeCell(value) {
    let cell = normalizeCell(value);
    if (FORMULA_PREFIX.test(cell)) cell = "'" + cell;
    return '"' + cell.replace(/"/g, '""') + '"';
  }

  function toCsv(headers, rows) {
    if (!Array.isArray(headers) || !Array.isArray(rows)) {
      throw new TypeError('headers and rows must be arrays');
    }
    return [headers.map(escapeCell).join(','), ...rows.map((row) => {
      if (!Array.isArray(row)) throw new TypeError('each CSV row must be an array');
      return row.map(escapeCell).join(',');
    })].join('\r\n');
  }

  function detectDelimiter(text) {
    let quoted = false;
    let commas = 0;
    let semicolons = 0;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === '"') {
        if (quoted && text[i + 1] === '"') i++;
        else quoted = !quoted;
      } else if (!quoted && (ch === '\r' || ch === '\n')) break;
      else if (!quoted && ch === ',') commas++;
      else if (!quoted && ch === ';') semicolons++;
    }
    return semicolons > commas ? ';' : ',';
  }

  function restoreGuard(value) {
    if (value.startsWith("'") && FORMULA_PREFIX.test(value.slice(1))) return value.slice(1);
    return value;
  }

  function parseCsv(input) {
    if (typeof input !== 'string') {
      return { headers: [], rows: [], errors: ['CSV content must be a string'] };
    }
    const text = input.replace(/^\uFEFF/, '');
    if (!text) return { headers: [], rows: [], errors: [] };

    const delimiter = detectDelimiter(text);
    const records = [];
    const errors = [];
    let record = [];
    let cell = '';
    let inQuotes = false;
    let afterQuote = false;
    let line = 1;
    let recordLine = 1;

    const finishCell = () => { record.push(cell); cell = ''; afterQuote = false; };
    const finishRecord = () => {
      finishCell();
      if (record.some((value) => value.trim() !== '')) records.push({ values: record, line: recordLine });
      record = [];
      recordLine = line + 1;
    };

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQuotes) {
        if (ch === '"') {
          if (text[i + 1] === '"') { cell += '"'; i++; }
          else { inQuotes = false; afterQuote = true; }
        } else {
          cell += ch;
          if (ch === '\n') line++;
        }
        continue;
      }
      if (afterQuote) {
        if (ch === delimiter) finishCell();
        else if (ch === '\r' || ch === '\n') {
          finishRecord();
          if (ch === '\r' && text[i + 1] === '\n') i++;
          line++;
          recordLine = line;
        } else if (ch !== ' ' && ch !== '\t') {
          errors.push(`Unexpected character after closing quote on line ${line}`);
          cell += ch;
          afterQuote = false;
        }
        continue;
      }
      if (ch === '"') {
        if (cell.length === 0) inQuotes = true;
        else { errors.push(`Unexpected quote inside an unquoted cell on line ${line}`); cell += ch; }
      } else if (ch === delimiter) finishCell();
      else if (ch === '\r' || ch === '\n') {
        finishRecord();
        if (ch === '\r' && text[i + 1] === '\n') i++;
        line++;
        recordLine = line;
      } else cell += ch;
    }

    if (inQuotes) errors.push(`Unclosed quoted cell starting before line ${line}`);
    if (cell.length || record.length || afterQuote) finishRecord();

    if (!records.length) return { headers: [], rows: [], errors };
    const headers = records[0].values.map(restoreGuard);
    const columnCount = records[0].values.length;
    const rows = [];
    for (const item of records.slice(1)) {
      if (item.values.length !== columnCount) {
        errors.push(`Expected ${columnCount} columns but found ${item.values.length} on line ${item.line}`);
        continue;
      }
      rows.push(item.values.map(restoreGuard));
    }
    return { headers, rows, errors };
  }

  function validateRecords(records) {
    return Array.isArray(records) && records.every((record) =>
      record !== null && typeof record === 'object' && !Array.isArray(record) &&
      (typeof record.id === 'number' || typeof record.id === 'string') &&
      typeof record.name === 'string' && typeof record.status === 'string' &&
      (record.notes === undefined || typeof record.notes === 'string')
    );
  }

  function cloneDefaults(defaults) {
    return Array.isArray(defaults) ? defaults.map((item) => ({ ...item })) : [];
  }

  function decideInitialData(result, defaults) {
    if (!result || result.ok !== true) {
      return { records: cloneDefaults(defaults), shouldPersist: false,
        error: result?.error ? String(result.error) : 'تعذر تحميل البيانات' };
    }
    if (result.data === null) return { records: cloneDefaults(defaults), shouldPersist: true, error: null };
    if (!validateRecords(result.data)) {
      return { records: cloneDefaults(defaults), shouldPersist: false, error: 'صيغة البيانات المحفوظة غير صالحة' };
    }
    return { records: result.data, shouldPersist: false, error: null };
  }

  return { toCsv, parseCsv, validateRecords, decideInitialData };
});
