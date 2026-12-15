import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build, cellValue, CHECK_COLUMNS, DATE_COL, failures, FORM_INFO } from './service';
import { REMOVED_LINE_COLUMNS, LINE_ORDER } from '../mdInPipe/bootstrap';

const get = (v: Record<string, unknown>) => (n: string) => (v[n] ?? null) as any;

test('belt: x in a check column, สรุปผล NK or an MD Detect (NG) note fail the line', () => {
  assert.deepEqual(failures('belt', get({ Fe: '✓', 'Non Fe': '✓', SUS: '-', 'สรุปผล': 'OK' })), []);
  assert.deepEqual(failures('belt', get({ Fe: 'x', SUS: 'X', 'สรุปผล': 'NK' })), ['Fe = x', 'SUS = x', 'สรุปผล = NK']);
  assert.deepEqual(failures('belt', get({ 'MD Detect (NG)': 'ลวด 2 mm' })), ['MD Detect (NG)']);
  assert.deepEqual(failures('belt', get({ 'MD Detect (NG)': '-' })), []);
});

test('pipe: MD Reject / Object x fail; belt-only columns are ignored', () => {
  assert.deepEqual(failures('pipe', get({ 'MD Reject': 'x', 'สรุปผล': 'NK', Object: '✓' })), ['MD Reject = x']);
});

test('the in-pipe form keeps every check column it is judged by, and the belt-only ones are the ones removed', () => {
  for (const c of CHECK_COLUMNS.pipe) assert.ok((LINE_ORDER as readonly string[]).includes(c), c);
  for (const c of CHECK_COLUMNS.pipe) assert.ok(!(REMOVED_LINE_COLUMNS as readonly string[]).includes(c), c);
  assert.ok((REMOVED_LINE_COLUMNS as readonly string[]).includes(FORM_INFO.pipe.hasNot));
  assert.ok((LINE_ORDER as readonly string[]).includes(FORM_INFO.pipe.has));
});

test('cellValue reads each stored type', () => {
  const base = { value_text: null, value_int: null, value_float: null, value_day: null, value_bool: null, value_json: null };
  assert.equal(cellValue({ ...base, data_type: 'select', value_text: 'x' }), 'x');
  assert.deepEqual(cellValue({ ...base, data_type: 'multi_select', value_json: '["F0","F3"]' }), ['F0', 'F3']);
  assert.equal(cellValue({ ...base, data_type: 'date', value_day: '2026-12-01' }), '2026-12-01');
  assert.equal(cellValue({ ...base, data_type: 'float', value_float: 1.5 }), 1.5);
  assert.equal(cellValue({ ...base, data_type: 'multi_select', value_json: 'bad' }), null);
});

test('build: one row per line, header doc no + date fallback, empty lines dropped, newest first', () => {
  const columns = [DATE_COL, 'เวลา', 'Fe'];
  const idx = new Map(columns.map((n, i) => [n, i]));
  const fileOf = new Map([['s1', { fileId: 'f1', fileName: 'A' }], ['s2', { fileId: 'f2', fileName: 'B' }]]);
  const head = new Map([['f1', { docNo: 'MD-1', day: '2026-12-01' }], ['f2', { docNo: 'MD-2', day: '2026-12-02' }]]);
  const c = (row: string, sheet: string, name: string | null, type: string, v: Record<string, unknown>) =>
    ({ row_id: row, sheet_id: sheet, row_order: 0, column_name: name, data_type: type, value_text: null, value_int: null, value_float: null, value_day: null, value_bool: null, value_json: null, ...v });
  const out = build('belt', columns, idx, [
    c('r1', 's1', 'เวลา', 'varchar', { value_text: '08.00' }), c('r1', 's1', 'Fe', 'select', { value_text: 'x' }),
    c('r2', 's2', DATE_COL, 'date', { value_day: '2026-12-02' }), c('r2', 's2', 'Fe', 'select', { value_text: '✓' }),
    c('r3', 's2', null, 'varchar', {}),
  ], fileOf, head);
  assert.equal(out.rows.length, 2);
  assert.equal(out.documents, 2);
  assert.deepEqual(out.rows.map((r) => [r.id, r.docNo, r.day, r.ng]), [['r2', 'MD-2', '2026-12-02', []], ['r1', 'MD-1', '2026-12-01', ['Fe = x']]]);
  assert.equal(out.rows[1].cells[0], '2026-12-01');
});
