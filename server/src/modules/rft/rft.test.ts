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

import { dateOfDailyName, parseDaily } from './daily';
test('daily file: date of the file name, rows of a block, QC IT skipped, volume = รับเข้าสโตร์', () => {
  assert.equal(dateOfDailyName('F3PFPF06-02-11-26 DS.xlsx'), '2026-11-02');
  assert.equal(dateOfDailyName('F3PFPF01 02-11-26    NS.xlsx'), '2026-11-02');
  const rows = [
    ['F3PFPF06-2'], ['DAILY SUMMARY'],
    [null, null, null, null, null, null, null, null, null, null, null, null, null, null, 'กะ (SHIFT) : __', null, 'NS'],
    [null, null, null, null, null, null, null, null, null, null, null, null, null, null, 'วันที่ (DATE) : __', null, '02.11.2026'],
    ['โค๊ต', 'รายละเอียด', 'LINE', null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, 'Production Order'], [null, null, null, null, '(CAN IN PUT)'],
    ['6303 CTC', 'INK CODE', '1', '3.7', 46487, null, null, null, null, null, null, null, null, null, null, null, null, 46346, null, null, '2-1000154'],
    ['M248', 'QC IT', null, null, 6],
    ['x', 'INK', 'Y', null, '-', null],
  ];
  const r = parseDaily([{ name: 'CUP', rows }, { name: 'PO', rows: [['a']] }], 'F3PFPF01 03-11-26 NS.xlsx');
  assert.equal(r.rows.length, 1);
  assert.deepEqual([r.rows[0].date, r.rows[0].shift, r.rows[0].received, r.rows[0].toWarehouse, r.rows[0].order], ['2026-11-03', 'NS', 46487, 46346, '2-1000154']);
  assert.ok(r.problems.some((p) => /ไม่ตรงกับ/.test(p.message)));
  assert.equal(r.sheets.find((s) => s.name === 'PO')!.used, false);
});

import { buildReport, Inputs } from './report';
import { DEFAULT_LINES, LineRegistry } from './lines';
import { crossRuleError, crossRules, toColumnDef } from '../../shared/cellValue';
test('buildReport: production from SAP or daily, NRFT by plant/pkg, WH, targets', () => {
  const pd = { row: 1, nrft: 'Y', docCode: null, market: null, irNo: null, plant: null, prodDate: '2026-11-03', prodShift: null, reportDate: '2026-11-03', reportShift: null, checkpoint: null, productCode: null, shotCode: null, holdQty: null, nrftQty: 100, line: 'Can P', problem: 'รอยบุบ', detail: null, cause: null, status: null, pkg: null } as const;
  const label = { row: 1, nrft: 'Y', plant: null, reportDate: '2026-11-04', reportShift: null, packingLine: null, order: null, batch: null, prodDate: null, prodShift: null, pkgText: null, productCode: null, line: 'Can P', customer: null, brand: null, problem: 'ฉลากเบี้ยว', detail: null, rework: 50, disposition: null, irNo: null, pkg: null } as const;
  const load = { ...label, reportDate: '2026-11-05', rework: 30 } as const;
  const inp: Inputs = {
    pd: [pd], label: [label], load: [load],
    sap: [{ postingDate: '2026-11-03', plant: 'PF2', pkg: 'Can', quantity: 10000 } as any],
    daily: [{ row: 1, date: '2026-11-03', shift: 'DS', sheet: 'CAN', lineRaw: 'Can P', code: null, description: null, order: null, received: 5000, toWarehouse: null }],
    targets: { 2026: 0.98 },
  };
  const lines = new LineRegistry(DEFAULT_LINES);
  const sap = buildReport(inp, lines, { source: 'sap', year: 2026, month: 11 });
  assert.equal(sap.kpi.all.production, 10000);
  assert.equal(sap.kpi.all.nrftTotal, 150);
  assert.ok(Math.abs(sap.kpi.all.rftPct! - 0.985) < 1e-9);
  assert.ok(Math.abs(sap.kpi.all.rftWhPct! - 0.997) < 1e-9);
  assert.equal(sap.kpi['PF2|Can'].nrftTotal, 150);
  assert.equal(sap.kpi.PF1.nrftTotal, 0);
  assert.equal(sap.targets[2026], 0.98);
  assert.equal(sap.problemsPd.all[0].problem, 'รอยบุบ');
  const day = buildReport(inp, lines, { source: 'daily', year: 2026, month: 11 });
  assert.equal(day.kpi.all.production, 5000);
  assert.ok(Math.abs(day.kpi.all.rftPct! - 0.97) < 1e-9);
  assert.equal(day.daily.all.find((p) => p.bucket === '2026-11-03')!.production, 5000);
});

test('monthly IR files: names, kinds and targets', async () => {
  const { detectKind, targetOf } = await import('./naming');
  assert.deepEqual(periodOfFileName('IR LINE PF1 2026-01'), { year: 2026, month: 1 });
  assert.equal(detectKind('IR LINE PF2 2026-03'), 'ir_line');
  assert.equal(detectKind('IR Load 2026-03'), 'ir_wh');
  assert.deepEqual(targetOf('ir_line', 'NRFT2026-05-PF2.xlsx', 'PF2', null), { file: 'IR LINE PF2 2026-05', sheet: null });
  assert.deepEqual(targetOf('ir_wh', 'IR-PD2026-05-หลุดไป WH.xlsx', null, null), { file: 'IR ปิดฉลาก 2026-05', sheet: null });
  assert.deepEqual(targetOf('ir_wh', 'NRFT2026-05-WH.xlsx', null, null), { file: 'IR Load 2026-05', sheet: null });
});

test('per-line %RFT: SAP batch code → line via the SAP Line map, IR line names resolved', async () => {
  const { lineEvents, buildLineReport, NO_LINE, detailRows, pareto } = await import('./lineReport');
  const { DEFAULT_LINES, mergeRegistry } = await import('./lines');
  const lines = mergeRegistry(DEFAULT_LINES);
  const sap = [
    { postingDate: '2026-11-02', quantity: 1000, plant: 'PF1', pkg: 'Cup', line: '1_', shift: 'DS' },
    { postingDate: '2026-11-03', quantity: 500, plant: 'PF1', pkg: 'Cup', line: 'ZZ', shift: 'NS' },
  ] as any[];
  const pd = [{ nrft: 'Y', prodDate: '2026-11-02', plant: 'PF1', pkg: 'Cup', line: 'Cup 1', nrftQty: 20, prodShift: 'DS', problem: 'LNW', irNo: 'PPF-261102-001', checkpoint: 'บรรจุ' }] as any[];
  const label = [{ nrft: 'Y', reportDate: '2026-11-03', plant: 'PF1', pkg: 'Cup', line: '1', pkgText: 'CUP', rework: 30, reportShift: 'DS', problem: 'CO' }] as any[];
  const ev = lineEvents(pd, label, [], sap, [{ plant: 'PF1', pkg: 'Cup', code: '1_', line: 'Cup1' }], lines);
  const rep = buildLineReport(ev, { from: '2026-11-01', to: '2026-11-30' }, 'month');
  const cup1 = rep.lines.find((l) => l.line === 'Cup1')!;
  assert.equal(cup1.production, 1000);
  assert.equal(cup1.nrftTotal, 50);
  assert.equal(cup1.rftPct, 0.95);
  assert.equal(rep.lines.find((l) => l.line === NO_LINE)!.production, 500);
  assert.deepEqual(rep.buckets, ['2026-11']);
  assert.equal(rep.unmappedCodes[0].code, 'ZZ');
  const p = pareto(detailRows(pd, label, [], lines, 'all'), { from: '2026-11-01', to: '2026-11-30' }, 'problem');
  assert.deepEqual(p.map((x) => [x.key, x.qty]), [['CO', 30], ['LNW', 20]]);
  assert.equal(p[1].cum, 1);
});

test('batch code SRDCS002: date / shift / line of the three layouts', async () => {
  const { decodeBatch, lineOfBatch, lineOfCode } = await import('./batchCode');
  const a = decodeBatch('6S9KAS4KA1', 2026)!; // close system: plant S, month K (10), day A (10), seamer/sealer 4, shift 1
  assert.equal(a.prodDate, '2026-10-10'); assert.equal(a.plant, 'ITC SK'); assert.equal(a.shift, 'DS'); assert.equal(a.lineCode, '4'); assert.equal(a.digit6, 'S4');
  assert.equal(lineOfBatch('6S9KAS4KA1', 'Pouch'), 'Auto D');
  assert.equal(lineOfBatch('6S9MZSUMZB', 'Can'), 'Can U');
  assert.equal(decodeBatch('6S9MZSUMZB', 2026)!.prodDate, '2026-12-31');
  assert.equal(decodeBatch('6S9MZSUMZB', 2026)!.shift, 'NS');
  const c = decodeBatch('600001_BC1', 2026)!; // other layout: line before "_"
  assert.equal(c.lineCode, '1'); assert.equal(c.prodDate, '2026-02-12');
  assert.equal(lineOfBatch('600001_BC1', 'Cup'), 'Cup1');
  assert.equal(lineOfBatch('A_', 'Sachet'), 'Pouch Sachet');
  assert.equal(lineOfBatch('5B', 'Cup'), 'Cup11');
  assert.equal(lineOfBatch('66070E_L21', 'Cup'), 'Cup 14');
  assert.equal(lineOfBatch('E_', 'Cup'), 'Cup 14');
  assert.equal(lineOfCode('B', 'Spout'), 'Spout 1');
  assert.equal(lineOfCode('G', 'Spout'), 'Spout 2');
  assert.equal(lineOfCode('H', 'Spout'), 'Spout 3');
  assert.equal(lineOfCode('C', 'Spout'), null);
  for (const x of ['A', 'D', 'E', 'F']) assert.equal(lineOfBatch(`${x}_`, 'Pouch'), `Auto ${x}`);
  assert.equal(decodeBatch('6S9BZSUBZ1', 2026)!.prodDate, null); // 31 February
  assert.equal(decodeBatch('5S8AAS1AA1', 2026)!.year, 2025);
});

test('NRFT must not be more than กันของ (validation.notMoreThan)', () => {
  const def = (id: string, name: string, validation: object = {}) => toColumnDef({ column_id: id, column_name: name, data_type: 'int', validation_rule: JSON.stringify(validation), select_options: null });
  const rules = crossRules([def('a', 'จำนวน กันของ'), def('b', 'จำนวน (NRFT)', { notMoreThan: 'จำนวน กันของ' }), def('c', 'x', { notMoreThan: 'ไม่มีคอลัมน์นี้' })]);
  assert.equal(rules.length, 1);
  assert.equal(crossRuleError(rules[0], 100, 100), null);
  assert.equal(crossRuleError(rules[0], 50, 100), null);
  assert.equal(crossRuleError(rules[0], null, 100), null);
  assert.equal(crossRuleError(rules[0], 100, null), null);
  assert.match(crossRuleError(rules[0], 200, 100)!, /ต้องไม่เกิน/);
});

import { groupNumbers, sumNumbers } from './lineReport';
test('groupNumbers: NRFT and production by shift, blank shift kept apart, period + plant respected', () => {
  const ev = {
    prod: [
      { date: '2026-11-02', line: 'Can A', plant: 'PF1', pkg: 'Can', shift: 'DS', qty: 1000 },
      { date: '2026-11-02', line: 'Can A', plant: 'PF1', pkg: 'Can', shift: 'NS', qty: 500 },
      { date: '2026-11-03', line: 'Cup1', plant: 'PF2', pkg: 'Cup', shift: null, qty: 200 },
      { date: '2026-12-01', line: 'Can A', plant: 'PF1', pkg: 'Can', shift: 'DS', qty: 9999 },
    ],
    pd: [{ date: '2026-11-02', line: 'Can A', plant: 'PF1', pkg: 'Can', shift: 'DS', qty: 10 }],
    label: [{ date: '2026-11-02', line: 'Can A', plant: 'PF1', pkg: 'Can', shift: 'DS', qty: 5 }],
    load: [{ date: '2026-11-03', line: 'Cup1', plant: 'PF2', pkg: 'Cup', shift: null, qty: 4 }],
    unmapped: [],
  };
  const all = groupNumbers(ev, { from: '2026-11-01', to: '2026-11-31' }, (e) => e.shift ?? '');
  assert.equal(all.get('DS')!.production, 1000);
  assert.equal(all.get('DS')!.nrftTotal, 15);
  assert.equal(all.get('DS')!.rftPct, 1 - 15 / 1000);
  assert.equal(all.get('NS')!.nrftTotal, 0);
  assert.equal(all.get('')!.nrftWh, 4);
  assert.equal(sumNumbers([...all.values()]).production, 1700);
  const pf1 = groupNumbers(ev, { from: '2026-11-01', to: '2026-11-31', plant: 'PF1' }, (e) => `${e.shift ?? ''}|${e.pkg}`);
  assert.deepEqual([...pf1.keys()].sort(), ['DS|Can', 'NS|Can']);
});

import { kindsOf, retitle } from './yearsPlan';
test('RFT years: the kinds of monthly file of a year and the description of a copy', () => {
  const k = kindsOf(2026, [
    { mm: 1, files: [{ id: 'a', name: 'IR LINE PF1 2026-01' }, { id: 'x', name: 'บันทึก' }] },
    { mm: 2, files: [{ id: 'b', name: 'IR LINE PF1 2026-02' }, { id: 'c', name: 'SAP Quantity 2026-02' }, { id: 'd', name: 'IR LINE PF1 2026-01 (สำเนา)' }] },
  ]);
  assert.deepEqual([...k.keys()].sort(), ['IR LINE PF1 {ym}', 'SAP Quantity {ym}']);
  assert.deepEqual(k.get('IR LINE PF1 {ym}'), { fileId: 'a', mm: 1 });
  assert.equal(retitle('ยอดผลิตจาก SAP (Goods receipt 101/102) มกราคม 2026 — ใช้คิด %RFT', { y: 2026, mm: 1 }, { y: 2027, mm: 3 }), 'ยอดผลิตจาก SAP (Goods receipt 101/102) มีนาคม 2027 — ใช้คิด %RFT');
  assert.equal(retitle('IR QC Line PF1 2026-01 — กรอก', { y: 2026, mm: 1 }, { y: 2028, mm: 12 }), 'IR QC Line PF1 2028-12 — กรอก');
  assert.equal(retitle(null, { y: 2026, mm: 1 }, { y: 2027, mm: 1 }), null);
});

import { buddhistToAd } from './daily';
test('RFT daily: Thai (Buddhist) years are read as AD', () => {
  assert.equal(buddhistToAd('2569-11-02'), '2026-11-02');
  assert.equal(buddhistToAd('2026-11-02'), '2026-11-02');
  assert.equal(dateOfDailyName('F3PFPF06-02-11-2569 DS.xlsx'), '2026-11-02');
  assert.equal(dateOfDailyName('F3PFPF01 02-11-26 DS.xlsx'), '2026-11-02');
});

// ---- daily OneDrive pull (sync.ts) ----
import { addDays, folderWanted, localToday, shareId, validRunAt, wantedFile, windowOf } from './sync';
test('sync: sharing link id is "u!" + base64url', () => {
  const id = shareId('https://thaiunion-my.sharepoint.com/:f:/g/personal/x/EqAb?e=1');
  assert.ok(id.startsWith('u!'));
  assert.ok(!/[=+/]/.test(id));
  assert.equal(Buffer.from(id.slice(2).replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString(), 'https://thaiunion-my.sharepoint.com/:f:/g/personal/x/EqAb?e=1');
});
test('sync: window = yesterday back N days, a full pull from 1 January', () => {
  assert.equal(localToday(new Date('2026-12-16T18:30:00Z'), 420), '2026-12-17');           // 01:30 in Bangkok is already the next day
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  assert.deepEqual(windowOf({ today: '2026-12-16', lookbackDays: 3 }), { from: '2026-12-13', to: '2026-12-15' });
  assert.deepEqual(windowOf({ today: '2026-12-16', lookbackDays: 3, full: true }), { from: '2026-01-01', to: '2026-12-15' });
});
test('sync: only daily production files dated inside the window are taken', () => {
  const win = { from: '2026-12-13', to: '2026-12-15' };
  assert.equal(wantedFile('F3PFPF01 14-12-26 DS.xlsx', win), true);
  assert.equal(wantedFile('F3PFPF06-15-12-26 NS.xlsm', win), true);
  assert.equal(wantedFile('F3PFPF06-15-12-2569 NS.xlsx', win), true);                         // Thai year in the name
  assert.equal(wantedFile('F3PFPF01 16-12-26 DS.xlsx', win), false);                         // today: still being filled
  assert.equal(wantedFile('F3PFPF01 10-12-26 DS.xlsx', win), false);                         // before the window
  assert.equal(wantedFile('~$F3PFPF01 14-12-26 DS.xlsx', win), false);                       // Excel lock file
  assert.equal(wantedFile('F3PFPF01 14-12-26 DS.pdf', win), false);
  assert.equal(wantedFile('สรุปยอด 14-12-26.xlsx', win), false);                              // not the form
});
test('sync: year folders outside the window are not opened; run time is HH:mm', () => {
  const win = { from: '2026-12-30', to: '2027-01-02' };
  assert.equal(folderWanted('2026', win), true);
  assert.equal(folderWanted('2027', win), true);
  assert.equal(folderWanted('2025', win), false);
  assert.equal(folderWanted('12 ธันวาคม', win), true);
  assert.equal(validRunAt('07:30'), true);
  assert.equal(validRunAt('7:30'), false);
  assert.equal(validRunAt('24:00'), false);
});

import { splitNew } from './importPlan';
import { signature } from './mapRows';
test('import: a repeated row is skipped, the new rows after it are still taken (a file sent again with more rows)', () => {
  const row = (doc: string, qty: number) => ({ 'Material Document': doc, Material: 'M1', 'Posting Date': '2026-11-02', Quantity: qty, Batch: 'B1' });
  const seen = new Set([signature('sap', row('1', 10)), signature('sap', row('2', 20))]);
  const { fresh, duplicates } = splitNew([row('1', 10), row('3', 30), row('2', 20), row('4', 40), row('4', 40)], seen, 'sap');
  assert.equal(duplicates, 3);
  assert.deepEqual(fresh.map((r) => r['Material Document']), ['3', '4']);
});

import { deriveFromBatch, fillPlants, fillPlantsByLine, fillPlantsByMaterial, withoutKnown, SAP_RAW_COLS } from './sapRawPlan';
import type { SapRow } from './parse';
const sapRow = (o: Partial<SapRow>): SapRow => ({ row: 1, postingDate: '2026-11-02', entryDate: null, movementType: 101, materialDoc: '1', order: null, material: 'M1', description: null, batch: null,
  quantity: 100, unit: 'BAG', storageLocation: null, line: null, shift: null, plant: null, pkg: 'Pouch', ...o });
test('SAP Raw: line and shift come from the batch code, typed values stay', () => {
  // invented codes of the SRDCS002 shape: chars 6–7 = line code ("3_"), last char 1 = day shift, A = night
  assert.equal(deriveFromBatch(sapRow({ batch: '6S2MN3_LB1' })).line, '3_');
  assert.equal(deriveFromBatch(sapRow({ batch: '6S2MN3_LB1' })).shift, 'DS');
  assert.equal(deriveFromBatch(sapRow({ batch: '6S2MN3_LBA' })).shift, 'NS');
  assert.equal(deriveFromBatch(sapRow({ batch: '6S2MN3_LBZ' })).shift, 'DS');            // 1–9 / X / Y / Z = DS
  assert.equal(deriveFromBatch(sapRow({ batch: '6S2MN3_LBS' })).shift, null);            // S = both shifts: not guessed
  const typed = deriveFromBatch(sapRow({ batch: '6S2MN3_LB1', line: '9_', shift: 'NS' }));
  assert.deepEqual([typed.line, typed.shift], ['9_', 'NS']);
  assert.equal(deriveFromBatch(sapRow({ batch: null })).line, null);
});
test('SAP Raw: plant from "SAP Line" when one plant uses the code, else from the product of the other rows', () => {
  const map = [{ plant: 'PF1', pkg: 'Cup', code: '1_', line: 'Cup1' }, { plant: 'PF1', pkg: 'Pouch', code: '9_', line: 'Auto A' }, { plant: 'PF2', pkg: 'Pouch', code: '9_', line: 'Pouch PF2' }];
  const rows = [sapRow({ pkg: 'Cup', line: '1_' }), sapRow({ pkg: 'Pouch', line: '9_', material: 'P1' }), sapRow({ pkg: 'Pouch', line: '9_', material: 'NEW' })];
  const a = fillPlants(rows, map);
  assert.deepEqual(a.map((r) => r.plant), ['PF1', null, null]);                           // 9_ is in both plants
  const b = fillPlantsByMaterial(a, [sapRow({ material: 'P1', plant: 'PF2' }), sapRow({ material: 'P1', plant: 'PF2' }), sapRow({ material: 'P1', plant: 'PF1' })]);
  assert.deepEqual(b.map((r) => r.plant), ['PF1', 'PF2', null]);                           // P1 is PF2 in 2 of 3 rows; NEW was never seen
});
test('SAP Raw: a row that SAP Quantity already has is counted once; the raw sheet has the columns of the SAP export', () => {
  const known = [sapRow({ materialDoc: '10', quantity: 5 })];
  const raw = [sapRow({ materialDoc: '10', quantity: 5 }), sapRow({ materialDoc: '11', quantity: 5 })];
  assert.deepEqual(withoutKnown(raw, known).map((r) => r.materialDoc), ['11']);
  assert.equal(SAP_RAW_COLS.length, 20);
  assert.equal(SAP_RAW_COLS[0].name, 'Posting Date');
  assert.equal(SAP_RAW_COLS[19].name, 'Text');
});

test('SAP Raw: plant from the history of PKG + line code (majority), a tie or an unseen code stays open', () => {
  const hist = [
    ...Array.from({ length: 9 }, () => sapRow({ pkg: 'Pouch', line: '9_', plant: 'PF1' })), sapRow({ pkg: 'Pouch', line: '9_', plant: 'PF2' }),
    sapRow({ pkg: 'Pouch', line: 'E_', plant: 'PF1' }), sapRow({ pkg: 'Pouch', line: 'E_', plant: 'PF2' }),
    sapRow({ pkg: 'Cup', line: '9_', plant: 'PF2' }),
  ];
  const rows = [sapRow({ pkg: 'Pouch', line: '9_' }), sapRow({ pkg: 'Cup', line: '9_' }), sapRow({ pkg: 'Pouch', line: 'E_' }), sapRow({ pkg: 'Pouch', line: 'Z_' }), sapRow({ pkg: 'Pouch', line: '9_', plant: 'PF2' })];
  assert.deepEqual(fillPlantsByLine(rows, hist).map((r) => r.plant), ['PF1', 'PF2', null, null, 'PF2']);   // the same code means another plant for another PKG; a typed plant stays
});
