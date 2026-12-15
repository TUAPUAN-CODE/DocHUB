import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FORM_COLUMNS, LINE_ORDER, REMOVED_LINE_COLUMNS } from './bootstrap';
import { buildMdInPipeTemplate, HEAD_COLUMNS, LINE_COLUMNS, MD_IN_PIPE } from './template';

const ids = {
  headSheetId: 'h', linesSheetId: 'l',
  head: Object.fromEntries(Object.values(HEAD_COLUMNS).map((n, i) => [n, `h${i}`])),
  lines: Object.fromEntries(LINE_COLUMNS.map(([n], i) => [n, `l${i}`])),
};
const tpl: any = buildMdInPipeTemplate(ids);
const table = tpl.blocks.find((b: any) => b.type === 'table');

test('F3QCPFB7 layout: A4 portrait, one page per document, the doc number of the Excel form', () => {
  assert.equal(tpl.page.size, 'A4');
  assert.equal(tpl.page.orientation, 'portrait');
  assert.equal(tpl.mode, 'perRow');
  assert.equal(tpl.perRow.sheetId, 'h');
  assert.equal(table.sheetId, 'l');
  assert.equal(table.minRows, MD_IN_PIPE.lineRows);
  assert.ok(JSON.stringify(tpl).includes('หมายเลขเอกสาร: F3QCPFB7'));
  assert.ok(JSON.stringify(tpl).includes('DAILY METAL IN PIPE DETECTOR SENSITIVITY TEST REPORT'));
});

test('table: group headers cover exactly the columns, widths fit the 198 mm line, every column has its id', () => {
  const n = table.columns.length;
  assert.equal(n, LINE_COLUMNS.length);
  for (const row of table.headerGroups) assert.equal(row.reduce((a: number, g: any) => a + g.span, 0), n);
  const fixed = table.columns.reduce((a: number, c: any) => a + (c.widthMm ?? 0), 0);
  assert.ok(fixed <= 198 - 15, `fixed widths ${fixed} mm leave less than 15 mm for the rest`);
  assert.equal(table.columns.filter((c: any) => !c.widthMm).length, 1);
  for (const c of table.columns) assert.ok(c.columnId);
});

test('the belt-only columns are not in the in-pipe table; MD Reject and Remark are', () => {
  const names = LINE_COLUMNS.map((c) => c[0]);
  for (const r of REMOVED_LINE_COLUMNS) assert.ok(!names.includes(r), r);
  assert.ok(names.includes('MD Reject') && names.includes('Remark') && names.includes('Object'));
});

test('column order covers the date / shift / machine of the header copy and every printed column; the form asks all but those three', () => {
  for (const [n] of LINE_COLUMNS) assert.ok(LINE_ORDER.includes(n), n);
  assert.deepEqual(LINE_ORDER.slice(0, 3), ['วันที่ (Date)', 'กะ (Shift)', 'หมายเลขเครื่อง']);
  assert.ok(!FORM_COLUMNS.includes('หมายเลขเครื่อง'));
  assert.equal(FORM_COLUMNS.length, LINE_COLUMNS.length);
});

test('a missing column is reported, not silently dropped', () => {
  assert.throws(() => buildMdInPipeTemplate({ ...ids, lines: { ...ids.lines, Remark: '' } }), /Remark/);
  assert.throws(() => buildMdInPipeTemplate({ ...ids, head: { ...ids.head, [HEAD_COLUMNS.date]: '' } }), /วันที่/);
});
