import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { checkFile, checkSheets, coverage } from './diagnose';
import { periodOfFileName } from './parse';
import { LineRegistry, lineKey } from './lines';

const book = (sheets: Record<string, unknown[][]>) => {
  const wb = XLSX.utils.book_new();
  for (const [n, aoa] of Object.entries(sheets)) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), n);
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
};
const lines = new LineRegistry();
const find = (r: ReturnType<typeof checkFile>, code: string) => r.issues.find((i) => i.code === code);

test('line names: any spelling reaches the registered line, typos are suggested, never guessed', () => {
  assert.equal(lineKey('CAN - F.'), 'canf');
  assert.equal(lines.resolve('can  f').line?.name, 'Can F');
  assert.equal(lines.resolve('Cup14').line?.name, 'Cup 14');
  assert.equal(lines.resolve('AUTO E').plant, 'PF2');
  assert.equal(lines.resolve('F', 'Can').how, 'hint');
  assert.equal(lines.resolve('F', 'Can').line?.name, 'Can F');
  const typo = lines.resolve('Pouch Spuot 1');
  assert.equal(typo.how, 'none');                                     // 2 edits: not guessed
  assert.equal(lines.resolve('Can Q').how, 'none');                   // Can P is a real, different line: never suggested
  const near = lines.resolve('Pouch Spout1x');
  assert.equal(near.how, 'near'); assert.equal(near.suggestion?.name, 'Pouch Spout 1'); assert.equal(near.line, null);
  assert.equal(lines.resolve('Sachet').line?.name, 'Pouch Sachet');   // short names used in the IR logs
  assert.equal(lines.resolve('SPOUT2').line?.name, 'Pouch Spout 2');
  assert.equal(lines.resolve('Spout').how, 'group');
  assert.equal(lines.resolve('Spout').pkg, 'Spout');
  assert.equal(lines.resolve('Sachet').pkg, 'Sachet');
  assert.equal(lines.resolve('Big Spout').pkg, 'Spout');
  assert.equal(lines.resolve('Auto A').pkg, 'Pouch');
  assert.equal(lines.resolve('FREEZE DRY').line?.name, 'FD');
  assert.equal(lines.resolve('FD').pkg, 'Pouch');                     // Freeze Dry counts as Pouch
  assert.equal(lines.resolve('Dollop').pkg, 'Pouch');
  assert.equal(lines.resolve('S achet').line?.name, 'Pouch Sachet');
  assert.equal(lines.resolve('Dollop').plant, 'PF2');                  // owner's list: FD / Big Spout / Pouch Jerky / Dollop = PF2
  assert.equal(lines.resolve('FD').plant, 'PF2');
  assert.equal(lines.resolve('Big Spout').plant, 'PF2');
  assert.equal(lines.resolve('Pouch Jerky').plant, 'PF2');
  assert.equal(lines.resolve('Pouch PF3').line?.name, 'Pouch PF2');
  assert.equal(lines.resolve('Pouch PF3').plant, 'PF2');
  assert.equal(lines.resolve('').how, 'empty');
});

test('a file that is not Excel is an error report, not a crash', () => {
  const r = checkFile(Buffer.from('hello, not a workbook'), 'NRFT2026-11-PF1.xlsx', 'ir_line', { lines });
  assert.equal(r.status, 'error');
  assert.ok(find(r, 'file_open') || find(r, 'no_header'));
});

test('wrong sheet first: the sheet with the header is used and the others are listed', () => {
  const head = ['NRFT?', 'หมายเลข IR', 'โรง', 'วันผลิต', 'กะผลิต', 'วันรายงาน', 'โค๊ตผลิตภัณฑ์*', 'จำนวน', 'จำนวน2', 'ไลน์'];
  const buf = book({ Cover: [['รายงาน']], Data: [head, [null, null, null, null, null, null, null, 'กันของ', '(NRFT)'], ['Y', 'TSL-261102-001', 'PF1', '2026-11-02', 'DS', '2026-11-02', '2JCCX822R2DB3PWM00', 100, 10, 'Can F']] });
  const r = checkFile(buf, 'NRFT2026-11-PF1.xlsx', 'ir_line', { lines });
  assert.equal(r.usedSheet, 'Data'); assert.equal(r.rowsKept, 1); assert.equal(r.status, 'ok');
  assert.deepEqual(r.sheets.map((s) => [s.name, s.used]), [['Cover', false], ['Data', true]]);
  assert.ok(find(r, 'sheet_not_first'));
});

test('no header anywhere: tells what the sheets hold', () => {
  const r = checkFile(book({ A: [['x', 'y'], [1, 2]] }), 'NRFT2026-11-PF1.xlsx', 'ir_line', { lines });
  assert.equal(r.status, 'error');
  const i = find(r, 'no_header')!;
  assert.match(i.hint ?? '', /A: x \| y/);
});

test('row problems are grouped with counts, Excel row numbers and examples', () => {
  const head = ['NRFT?', 'หมายเลข IR', 'โรง', 'วันผลิต', 'กะผลิต', 'วันรายงาน', 'โค๊ตผลิตภัณฑ์*', 'จำนวน', 'จำนวน2', 'ไลน์'];
  const ok = '2JCCX822R2DB3PWM00';
  const buf = book({ S: [
    [null], head, [null, null, null, null, null, null, null, 'กันของ', '(NRFT)'],
    ['Y', 'TSL-261102-001', 'PF1', '2026-11-02', 'DS', '2026-11-02', ok, 100, 10, 'Can F'],
    ['Y', 'TSL-261102-002', 'PF1', 'ไม่ใช่วันที่', 'DS', '2026-11-02', ok, 100, 10, 'Can F'],             // row 5: unreadable date
    ['Y', 'TSL-261102-003', 'PF2', '2026-11-03', 'DS', '2026-11-02', ok, 100, 10, 'Can Q'],              // row 6: PF2 in a PF1 file + unknown line
    ['Y', 'TSL-261102-004', 'PF1', '2026-10-31', 'DS', '2026-11-02', '2JCCX822R2DB', 100, 0, 'Cup14'],   // row 7: 12th char 'B' not in table? + other month + NRFT qty 0
    ['Y', 'TSL-261102-001', 'PF1', '2026-11-02', 'DS', '2026-11-02', ok, 100, 10, 'Can F'],              // row 8: duplicate IR
  ] });
  const r = checkFile(buf, 'NRFT2026-11-PF1.xlsx', 'ir_line', { lines });
  assert.equal(r.status, 'warn'); assert.equal(r.rowsKept, 5);
  assert.deepEqual(find(r, 'date_prod')!.examples.map((e) => e.row), [5]);
  assert.equal(find(r, 'plant_vs_file')!.examples[0].row, 6);
  assert.equal(find(r, 'line_unknown')!.examples[0].value, 'Can Q');
  assert.equal(find(r, 'nrft_qty')!.examples[0].row, 7);
  assert.equal(find(r, 'nrft_qty')!.severity, 'info');
  assert.equal(find(r, 'ir_dup')!.examples[0].row, 8);
  assert.equal(find(r, 'date_out_วันผลิต')!.severity, 'info');
});

test('SAP: rows without date / quantity are explained one by one', () => {
  const buf = book({ S: [
    ['Posting Date', 'Material', 'Quantity', 'Plant', 'PKG'],
    ['2026-11-02', '22AOF822R45XRPEV00', 10, 'PF1', 'Pouch'],
    ['xx', '22AOF822R45XRPEV00', 10, 'PF1', 'Pouch'],
    ['2026-11-03', '22AOF822R45XRPEV00', 'abc', 'PF1', 'Pouch'],
    ['2026-11-04', '22AOF822R45XRPEV00', -5, 'PF1', 'Pouch'],
  ] });
  const r = checkFile(buf, 'Product Quantity2026-11-SAP.xlsx', 'sap', { lines });
  assert.equal(r.rowsRead, 4); assert.equal(r.rowsKept, 2); assert.equal(r.rowsSkipped, 2);
  assert.equal(find(r, 'sap_date')!.examples[0].row, 3);
  assert.equal(find(r, 'sap_qty')!.examples[0].row, 4);
  assert.ok(find(r, 'sap_negative'));
});

test('coverage: which month of which source has no file / has problems', () => {
  const mk = (file: string, kind: any, status: any, plant: any = null) => ({ file, kind, status, period: { year: 2026, month: +/-(\d\d)-/.exec(file)![1] }, plant }) as any;
  const c = coverage([mk('NRFT2026-01-PF1.xlsx', 'ir_line', 'ok', 'PF1'), mk('NRFT2026-02-PF1.xlsx', 'ir_line', 'warn', 'PF1'), mk('IR-PD2026-01-x.xlsx', 'ir_wh', 'ok'), mk('NRFT2026-01-WH.xlsx', 'ir_wh', 'error'), mk('Product Quantity2026-01-SAP.xlsx', 'sap', 'ok')], 2026);
  const row = (k: string) => c.find((x) => x.key === k)!.months.map((m) => m.status);
  assert.deepEqual(row('pf1').slice(0, 3), ['ok', 'warn', 'missing']);
  assert.equal(row('pf2')[0], 'missing');
  assert.equal(row('label')[0], 'ok'); assert.equal(row('load')[0], 'error'); assert.equal(row('sap')[0], 'ok');
});

test('a DocHUB sheet (rows already read) is checked like a file; file names of the DocHUB tree give the month', () => {
  const head = ['NRFT?', 'หมายเลข IR', 'โรง', 'วันผลิต', 'กะผลิต', 'วันรายงาน', 'โค๊ตผลิตภัณฑ์*', 'จำนวน กันของ', 'จำนวน (NRFT)', 'ไลน์'];
  const r = checkSheets([{ name: 'IR QC Line', firstRow: 0, rows: [head, ['Y', 'TSL-261102-001', 'PF1', '2026-11-02', 'DS', '2026-11-02', null, 10, 5, 'Sachet'], ['Y', 'TSL-261102-002', 'PF1', '2026-11-02', 'DS', '2026-11-02', null, 10, 5, 'Pouch PF9']] }], 'NRFT 2026-11 PF1', 'ir_line', { lines });
  assert.deepEqual([r.period, r.plant], [{ year: 2026, month: 11 }, 'PF1']);
  assert.equal(r.rowsKept, 2);
  assert.equal(find(r, 'line_unknown')!.examples[0].row, 3);
  assert.equal(find(r, 'code_empty')!.examples[0].row, 3);          // unknown line + no code = no container type; Sachet row (2) is fine
  assert.deepEqual(periodOfFileName('IR Load 2026-03'), { year: 2026, month: 3 });
  assert.deepEqual(periodOfFileName('IR ปิดฉลาก 2026-03'), { year: 2026, month: 3 });
});
