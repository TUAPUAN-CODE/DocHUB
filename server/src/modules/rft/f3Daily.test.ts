import assert from 'node:assert/strict';
import test from 'node:test';
import { F3_COLS, parseF3, qtyOf } from './f3DailyPlan';
import { defaultLinePkgRows, pkgOfLineName } from './linePkgPlan';
import { mergeRegistry, normPkg } from './lines';
import { buildReport } from './report';

test('QUANTITY: blank / * / text = 0, commas allowed', () => {
  assert.equal(qtyOf(''), 0); assert.equal(qtyOf('*'), 0); assert.equal(qtyOf(null), 0); assert.equal(qtyOf('1,250'), 1250); assert.equal(qtyOf(300), 300);
});

test('the form has 37 columns with Line / Packaging / Plant / QUANTITY', () => {
  assert.equal(F3_COLS.length, 37);
  for (const r of ['line', 'pkg', 'plant', 'qty']) assert.ok(F3_COLS.some((c) => c.role === r));
});

test('Line / PKG master: 45 lines, Packaging only Cup / Can / Pouch, plants as the owner list', () => {
  const rows = defaultLinePkgRows();
  assert.equal(rows.length, 45);
  assert.ok(rows.every((r) => ['Cup', 'Can', 'Pouch'].includes(r.pkg)));
  const get = (n: string) => rows.find((r) => r.name === n)!;
  assert.deepEqual([get('Cup6').plant, get('Cup7').plant, get('Cup1').plant], ['PF2', 'PF2', 'PF1']);
  assert.deepEqual([get('Can P').plant, get('Can F').plant], ['PF2', 'PF1']);
  assert.deepEqual([get('Auto A').plant, get('Auto B').plant, get('Freeze Dry').plant, get('Pouch Spout 1').plant, get('Big Spout').plant, get('Dollop').plant], ['PF2', 'PF1', 'PF2', 'PF1', 'PF2', 'PF2']);
  assert.equal(pkgOfLineName('Pouch Sachet'), 'Pouch'); assert.equal(pkgOfLineName('Auto A'), 'Pouch');
  assert.equal(normPkg('Spout'), 'Pouch'); assert.equal(normPkg('Sachet'), 'Pouch'); assert.equal(normPkg('Can'), 'Can');
});

test('parseF3 sums nothing by itself, keeps shift / line, skips empty rows', () => {
  const rows = parseF3([
    { DATE: '2026-12-01T00:00:00', SHIFT: 'DS', Line: 'Cup1', Packaging: 'Cup', Plant: 'PF1', 'QUANTITY (CAN)': 1000 },
    { DATE: '2026-12-01', SHIFT: 'DS', Line: 'Cup1', Packaging: 'Cup', Plant: 'PF1', 'QUANTITY (CAN)': '*' },
    { DATE: null, Line: null, 'QUANTITY (CAN)': null },
    { DATE: '2026-12-02', SHIFT: 'NS', Line: 'Pouch Sachet', Packaging: 'Sachet', Plant: 'PF1', 'QUANTITY (CAN)': 500 },
  ]);
  assert.equal(rows.length, 3);
  assert.deepEqual(rows.map((r) => r.qty), [1000, 0, 500]);
  assert.equal(rows[2].pkg, 'Pouch');
});

test('report: F3 rows are the daily production, the old daily rows count only for dates the F3 folder does not have', () => {
  const lines = mergeRegistry([]);
  const inp: any = {
    pd: [], label: [], load: [], sap: [], targets: {},
    f3: [{ date: '2026-12-01', shift: 'DS', line: 'Cup1', pkg: 'Cup', plant: 'PF1', qty: 1000 }, { date: '2026-12-01', shift: 'NS', line: 'Cup1', pkg: 'Cup', plant: 'PF1', qty: 500 }],
    daily: [{ row: 1, date: '2026-12-01', shift: 'DS', sheet: 'CUP4', lineRaw: 'Cup1', received: 99999, code: null, description: null, order: null, toWarehouse: null },
      { row: 2, date: '2026-12-02', shift: 'DS', sheet: 'CUP4', lineRaw: 'Cup1', received: 700, code: null, description: null, order: null, toWarehouse: null }],
  };
  const rep: any = buildReport(inp, lines, { source: 'daily', year: 2026, month: 12 });
  const total = JSON.stringify(rep);
  assert.ok(total.includes('1500'), 'day 1 = 1000 + 500 from F3');
  assert.ok(!total.includes('99999'), 'the old row of a date F3 has is not counted');
  assert.ok(total.includes('700'), 'day 2 has no F3 rows: the old file counts');
});
