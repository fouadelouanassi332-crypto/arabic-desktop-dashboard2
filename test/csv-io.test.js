const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../csv-io.js');

test('CSV round-trips Arabic, quotes, delimiters, and apostrophes', () => {
  const headers = ['المسار', 'الاسم', 'ملاحظة'];
  const rows = [
    ['F160133934', 'ساعد نبيل', 'عادي'],
    ['F160000037', 'بن "علي"', 'فيه, فاصلة'],
    ['F160000074', '=HYPERLINK("x")', '-5 ساعات'],
    ['F160000111', 'اسم; منقوط', 'سطر\nجديد'],
    ['F160000222', "O'Brien", 'لا تغيير']
  ];
  const back = C.parseCsv(C.toCsv(headers, rows));
  assert.deepEqual(back.errors, []);
  assert.deepEqual(back.headers, headers);
  assert.deepEqual(back.rows, [rows[0], rows[1], rows[2], ['F160000111', 'اسم; منقوط', 'سطر جديد'], rows[4]]);
});

test('export guards formula-like prefixes and restores original values', () => {
  for (const value of ['=1+1', '+1+1', '-1+1', '@SUM(A1:A2)', '  =1+1', '\t@SUM(A1:A2)']) {
    const csv = C.toCsv(['value'], [[value]]);
    assert.ok(csv.includes("'"), value);
    const parsed = C.parseCsv(csv);
    assert.deepEqual(parsed.errors, []);
    assert.equal(parsed.rows[0][0], value);
  }
});

test('ordinary negative text and apostrophes are preserved', () => {
  assert.equal(C.parseCsv(C.toCsv(['value'], [['-5 ساعات']])).rows[0][0], '-5 ساعات');
  assert.equal(C.parseCsv(C.toCsv(['name'], [["O'Brien"]])).rows[0][0], "O'Brien");
});

test('semicolon-delimited input keeps semicolons inside quoted cells', () => {
  const parsed = C.parseCsv('الاسم;ملاحظة\n"اسم; منقوط";جيد');
  assert.deepEqual(parsed.errors, []);
  assert.deepEqual(parsed.headers, ['الاسم', 'ملاحظة']);
  assert.deepEqual(parsed.rows, [['اسم; منقوط', 'جيد']]);
});

test('malformed quoted input and inconsistent columns are reported', () => {
  assert.ok(C.parseCsv('"name","notes\n"Ali","ok"').errors.length > 0);
  assert.ok(C.parseCsv('a,b\n1,2,3').errors.some((error) => error.includes('Expected 2 columns')));
});

test('non-string CSV is rejected', () => {
  assert.ok(C.parseCsv(null).errors.length > 0);
});

test('read errors use defaults but never persist them', () => {
  const defaults = [{ id: 1, name: 'افتراضي', status: 'جديد', notes: '' }];
  const result = C.decideInitialData({ ok: false, error: 'EACCES' }, defaults);
  assert.equal(result.shouldPersist, false);
  assert.equal(result.error, 'EACCES');
  assert.deepEqual(result.records, defaults);
});

test('missing data seeds defaults and asks the caller to persist them', () => {
  const defaults = [{ id: 1, name: 'افتراضي', status: 'جديد', notes: '' }];
  const result = C.decideInitialData({ ok: true, data: null }, defaults);
  assert.equal(result.shouldPersist, true);
  assert.equal(result.error, null);
  assert.deepEqual(result.records, defaults);
});

test('invalid data shape does not overwrite the saved data', () => {
  const defaults = [{ id: 1, name: 'افتراضي', status: 'جديد', notes: '' }];
  const result = C.decideInitialData({ ok: true, data: { x: 1 } }, defaults);
  assert.equal(result.shouldPersist, false);
  assert.ok(result.error);
  assert.deepEqual(result.records, defaults);
});

test('valid saved data is used as-is without persisting it again', () => {
  const saved = [{ id: 5, name: 'ملف 5', status: 'مكتمل', notes: '' }];
  const result = C.decideInitialData({ ok: true, data: saved }, []);
  assert.equal(result.shouldPersist, false);
  assert.equal(result.error, null);
  assert.deepEqual(result.records, saved);
});

test('invalid records are rejected by the persistence validator', () => {
  assert.equal(C.validateRecords([{ id: 1 }]), false);
  assert.equal(C.validateRecords([{ id: 1, name: 'ملف', status: 'جديد', notes: 7 }]), false);
  assert.equal(C.validateRecords([{ id: 1, name: 'ملف', status: 'جديد', notes: '' }]), true);
});
