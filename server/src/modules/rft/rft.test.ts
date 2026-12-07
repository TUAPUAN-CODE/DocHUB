import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { parseIrLine, parseIrWh, parseSap, periodOfFileName, toIsoDate } from './parse';
import { computeRft, rftSeries, sapToProd } from './metrics';
import { pkgOfMaterial, normShift } from './model';

const book = (aoa: unknown[][]) => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'Sheet1');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
};

test('dates and file names', () => {
  assert.equal(toIsoDate('16/11/2026'), '2026-11-16');
  assert.equal(toIsoDate('2026-02-11 00:00:00'), '2026-02-11');
  assert.deepEqual(periodOfFileName('NRFT24-2-PF2 01-29 Feb.xlsx'), { year: 2024, month: 2 });
  assert.deepEqual(periodOfFileName('Product Quantity2026-11-SAP (1).xlsx'), { year: 2026, month: 11 });
  assert.equal(periodOfFileName('hello.xlsx'), null);
  assert.equal(normShift('D/S'), 'DS');
  assert.equal(pkgOfMaterial('22AOF822R45XRPEV00'), 'Pouch'); // 12th char X
});

test('IR line layout: blank leading columns, 2nd header line skipped', () => {
  const buf = book([
    [null, null, 'SPR?', 'NRFT?', 'หมายเลข IR', 'โรง', 'วันผลิต', 'กะผลิต', 'วันรายงาน', 'โค๊ตผลิตภัณฑ์*', 'จำนวน', 'จำนวน2'],
    [null, null, null, null, null, null, null, null, null, null, 'กันของ', '(NRFT)'],
    [null, null, null, 'y', 'TSL-261102-009', 'PF 1', '2026-11-02', 'D/S', '2026-11-02', '2JCCX822R2DB3PWM00', 1720, 149],
  ]);
  const r = parseIrLine(buf);
  assert.equal(r.length, 1);
  assert.deepEqual([r[0].nrft, r[0].plant, r[0].prodShift, r[0].holdQty, r[0].nrftQty, r[0].pkg], ['Y', 'PF1', 'DS', 1720, 149, 'Sachet']);
});

test('WH layout and SAP layout', () => {
  const wh = parseIrWh(book([
    ['NRFT ?', 'โรงผลิต\n(Plant)', 'วันที่ออกรายงาน', 'จำนวน Rework', 'หมายเลข IR#\n(IR# Number)'],
    [null, null, null, null, null],
    ['Y', 'PF2', '2024-08-01', 17515, 'T-WH-A679/24'],
  ]));
  assert.deepEqual([wh.length, wh[0].plant, wh[0].rework, wh[0].irNo], [1, 'PF2', 17515, 'T-WH-A679/24']);
  const sap = parseSap(book([
    ['Posting Date', 'Material', 'Quantity', 'Plant', 'PKG'],
    ['2026-11-16', '22AOF822R45XRPEV00', 3025, 'PF1', 'Pouch'],
    [null, null, null, null, null],
  ]));
  assert.equal(sap.length, 1);
  assert.equal(sap[0].quantity, 3025);
});

test('%RFT = 1 - (NRFT PD + NRFT label) / production, by plant and month', () => {
  const sap = parseSap(book([
    ['Posting Date', 'Material', 'Quantity', 'Plant', 'PKG'],
    ['2026-11-02', 'x', 1000, 'PF1', 'Cup'], ['2026-11-03', 'x', 1000, 'PF1', 'Cup'], ['2026-11-03', 'x', 500, 'PF2', 'Can'],
  ]));
  const pd = [{ nrft: 'Y', prodDate: '2026-11-02', plant: 'PF1', pkg: 'Cup', nrftQty: 20 }] as any[];
  const label = [{ nrft: 'Y', reportDate: '2026-11-03', plant: 'PF1', pkg: 'Cup', rework: 30 }] as any[];
  const load = [{ nrft: 'Y', reportDate: '2026-11-03', plant: 'PF1', pkg: 'Cup', rework: 100 }] as any[];
  const prod = sapToProd(sap);
  const pf1 = computeRft(prod, pd, label, load, { plant: 'PF1' });
  assert.equal(pf1.production, 2000);
  assert.equal(pf1.nrftTotal, 50);
  assert.equal(pf1.rftPct, 1 - 50 / 2000);
  assert.equal(pf1.rftWhPct, 1 - 100 / 2000);
  assert.equal(computeRft(prod, pd, label, load, { plant: 'PF2' }).rftPct, 1);
  const day = rftSeries(prod, pd, label, load, 'day', { plant: 'PF1' });
  assert.deepEqual(day.map((d) => [d.bucket, d.production, d.nrftTotal]), [['2026-11-02', 1000, 20], ['2026-11-03', 1000, 30]]);
  assert.equal(rftSeries(prod, pd, label, load, 'month')[0].production, 2500);
});
