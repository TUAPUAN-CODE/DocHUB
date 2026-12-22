import assert from 'node:assert/strict';
import test from 'node:test';
import { F3_COLS, f3File, parseF3, qtyOf } from './f3DailyPlan';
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

test('file name is MM-YYYY', () => { assert.equal(f3File('2026-12'), '12-2026'); });

test('report: the daily production is the F3 rows only (old daily files are not counted)', () => {
  const lines = mergeRegistry([]);
  const inp: any = {
    pd: [], label: [], load: [], sap: [], targets: {},
    f3: [{ date: '2026-12-01', shift: 'DS', line: 'Cup1', pkg: 'Cup', plant: 'PF1', qty: 1000 }, { date: '2026-12-01', shift: 'NS', line: 'Cup1', pkg: 'Cup', plant: 'PF1', qty: 500 }],
    daily: [{ row: 1, date: '2026-12-01', shift: 'DS', sheet: 'CUP4', lineRaw: 'Cup1', received: 99999, code: null, description: null, order: null, toWarehouse: null }],
  };
  const total = JSON.stringify(buildReport(inp, lines, { source: 'daily', year: 2026, month: 12 }));
  assert.ok(total.includes('1500'));
  assert.ok(!total.includes('99999'));
});

test('daily summary: production and NRFT grouped per day / line / shift', async () => {
  const { summarize } = await import('./summary');
  const lines = mergeRegistry([]);
  const base: any = { row: 0, docCode: null, market: null, irNo: null, reportDate: null, reportShift: null, checkpoint: null, productCode: null, shotCode: null, holdQty: null, problem: null, detail: null, cause: null, status: null };
  const inp: any = {
    sap: [], daily: [], targets: {}, label: [], load: [],
    f3: [{ date: '2026-12-01', shift: 'DS', line: 'Cup1', pkg: 'Cup', plant: 'PF1', qty: 1000 }, { date: '2026-12-01', shift: 'DS', line: 'Cup1', pkg: 'Cup', plant: 'PF1', qty: 500 }],
    pd: [{ ...base, nrft: 'Y', plant: 'PF1', prodDate: '2026-12-01', prodShift: 'DS', nrftQty: 30, line: 'Cup1', pkg: 'Cup' }, { ...base, nrft: 'N', plant: 'PF1', prodDate: '2026-12-01', prodShift: 'DS', nrftQty: 99, line: 'Cup1', pkg: 'Cup' }],
  };
  const rows = summarize(inp, lines);
  assert.deepEqual(rows.map((r) => [r.kind, r.day, r.line, r.shift, r.qty, r.n]), [['f3', '2026-12-01', 'Cup1', 'DS', 1500, 2], ['pd', '2026-12-01', 'Cup1', 'DS', 30, 1]]);
});

test('report: production rows from the summary give the same numbers as the sheet rows', () => {
  const lines = mergeRegistry([]);
  const f3 = [{ date: '2026-12-01', shift: 'DS', line: 'Cup1', pkg: 'Cup', plant: 'PF1', qty: 1000 }, { date: '2026-12-01', shift: 'NS', line: 'Cup1', pkg: 'Cup', plant: 'PF1', qty: 500 }];
  const base: any = { pd: [], label: [], load: [], sap: [], daily: [], targets: {} };
  const a: any = buildReport({ ...base, f3 }, lines, { source: 'daily', year: 2026, month: 12 });
  const b: any = buildReport({ ...base, prodF3: [{ date: '2026-12-01', plant: 'PF1', pkg: 'Cup', qty: 1500, n: 2 }] }, lines, { source: 'daily', year: 2026, month: 12 });
  assert.deepEqual(b.kpi, a.kpi); assert.deepEqual(b.monthly, a.monthly); assert.deepEqual(b.daily, a.daily);
  assert.equal(b.productionRows, a.productionRows);
});
