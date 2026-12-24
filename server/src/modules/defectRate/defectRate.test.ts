import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { normalizeValue, toColumnDef } from '../../shared/cellValue';
import { mergeDefectGroups, splitPeriod } from '../netweight/service';
import { compileFormula, evaluate, FValue, topoOrder } from '../formula';
import { fromF } from '../formula/service';
import { byCustomerKey, COLS, CUSTOMER_COL, CUSTOMER_KEYS, customerOf, CUSTOMERS, defaultPeriod, entryFile, sourcesOf, FILE, LINES, lineOf, OLD_CUP, options, spanOf, sumByDay, summaryOf } from './service';

/** The columns of the customer files (zz_defect_rate_v5_customers.sql), read back out of the SQL; the older seeds are checked for history only */
const seed = (f: string) => fs.readFileSync(path.resolve(__dirname, '../../../../database/seed', f), 'utf8');
const V5 = seed('zz_defect_rate_v5_customers.sql');
const V6 = seed('zz_defect_rate_v6_short_names.sql');
const SQL = V5;
const ROW = /\('([0-9a-f-]{36})', '([0-9a-f-]{36})', N'((?:[^']|'')*)', N'(\w+)', \d+, \d+, \d, (NULL|N'(?:[^']|'')*'),/g;
const unq = (s: string) => s.replace(/''/g, "'");
const allCols = [...SQL.matchAll(ROW)].map((m) => ({
  sheet: m[2], column_id: m[1], column_name: unq(m[3]), data_type: m[4], is_required: false,
  validation_rule: m[5] === 'NULL' ? null : unq(m[5].slice(2, -1)), select_options: null,
}));
const defsOf = (sheetId: string) => allCols.filter((c) => c.sheet === sheetId).map(toColumnDef);

/** What the engine stores for one row: formulas in dependency order, each result typed / rounded like the column itself (as recomputeRows does) */
function fill(sheetId: string, input: { pd?: number; lnw?: number; ovf?: number }) {
  const defs = defsOf(sheetId);
  const byName = new Map(defs.map((d) => [d.column_name, d]));
  const cur = new Map<string, FValue>();
  const set = (n: string, v: number | undefined) => { if (v !== undefined) cur.set(byName.get(n)!.column_id, v); };
  set('PD Quantity', input.pd); set('LNW', input.lnw); set('OVF', input.ovf);
  const refs = defs.map((d) => ({ id: d.column_id, name: d.column_name, dataType: d.data_type }));
  const items = defs.filter((d) => d.validation.formula?.expr).map((d) => ({ d, c: compileFormula(d.validation.formula!.expr, refs) }));
  const order = topoOrder(items.map((i) => ({ id: i.d.column_id, deps: i.c.deps })));
  const out: Record<string, number | null> = {};
  for (const id of order) {
    const it = items.find((i) => i.d.column_id === id)!;
    const r = evaluate(it.c.ast, { get: (x) => cur.get(x) ?? null, tzOffsetMinutes: 420 });
    const n = normalizeValue(it.d, fromF(r, it.d.data_type), { skipRequired: true });
    const v = n.ok ? (n.value as number | null) : null;
    cur.set(id, v);
    out[it.d.column_name] = v;
  }
  return out;
}
/** What the grid shows: % columns hold the ratio like Excel (0.01445) and are displayed as 1.445% — compare the displayed numbers with the Excel's */
const shown = (r: Record<string, number | null>) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, k.startsWith('%') && v !== null ? +(v * 100).toFixed(3) : v]));

const NAMES = ['Date', 'ลูกค้า', 'Code SAP', 'Short Code', 'Line', 'Shift', 'PD Quantity', 'LNW', 'OVF', 'Total Defect', 'PPM', '%LNW', '%Over NW', '%Defect rate'];

for (const c of CUSTOMERS) {
  const cup = c.label;
  test(`${cup}: sheet has the 14 columns of the QC Excel in order, the names the dashboard reads, % columns shown as %`, () => {
    const defs = defsOf(c.sheetId);
    assert.deepEqual(defs.map((d) => d.column_name), NAMES);
    for (const n of Object.values(COLS)) assert.ok(defs.some((d) => d.column_name === n), n);
    for (const n of ['%LNW', '%Over NW', '%Defect rate']) assert.equal(defs.find((d) => d.column_name === n)!.validation.percent, true, n);
    assert.ok(SQL.includes(c.sheetId));
  });

  test(`${cup}: formulas give the Excel results (sheet 09.Sep of the QC file)`, () => {
    // 01.09 CW3: PD 2630, LNW 38, OVF 0 → Excel 38 · 14,448.7 · 1.445% · 0.000% · 1.445%
    assert.deepEqual(shown(fill(c.sheetId, { pd: 2630, lnw: 38, ovf: 0 })), { 'Total Defect': 38, PPM: 14448.7, '%LNW': 1.445, '%Over NW': 0, '%Defect rate': 1.445 });
    // 01.09 CW1: 41364 / 75 / 10 → 85 · 2,054.9 · 0.181% · 0.024% · 0.205%
    assert.deepEqual(shown(fill(c.sheetId, { pd: 41364, lnw: 75, ovf: 10 })), { 'Total Defect': 85, PPM: 2054.9, '%LNW': 0.181, '%Over NW': 0.024, '%Defect rate': 0.205 });
    // 10.09 spread joy: 14946 / 62 / 5 → 67 · 4,482.8 · 0.415% · 0.033% · 0.448%
    assert.deepEqual(shown(fill(c.sheetId, { pd: 14946, lnw: 62, ovf: 5 })), { 'Total Defect': 67, PPM: 4482.8, '%LNW': 0.415, '%Over NW': 0.033, '%Defect rate': 0.448 });
  });

  test(`${cup}: no defects → zeros; no PD Quantity → the ratios stay empty (no error); a blank OVF counts as 0`, () => {
    assert.deepEqual(shown(fill(c.sheetId, { pd: 687, lnw: 0, ovf: 0 })), { 'Total Defect': 0, PPM: 0, '%LNW': 0, '%Over NW': 0, '%Defect rate': 0 });
    assert.deepEqual(shown(fill(c.sheetId, { lnw: 5, ovf: 1 })), { 'Total Defect': 6, PPM: null, '%LNW': null, '%Over NW': null, '%Defect rate': null });
    assert.deepEqual(shown(fill(c.sheetId, { pd: 5916, lnw: 6 })), { 'Total Defect': 6, PPM: 1014.2, '%LNW': 0.101, '%Over NW': 0, '%Defect rate': 0.101 });
  });
}

test('one file per customer "Defect Rate (LNW, OVF) <customer>" with one sheet named after it; the files per line go to the trash', () => {
  assert.deepEqual(CUSTOMERS.map((c) => c.label), ['Soup Cup', 'Appetizer', 'Selection', 'Greenies', 'Nutro', 'Trio']);
  assert.equal(new Set(CUSTOMERS.map((c) => c.sheetId)).size, 6);
  for (const c of CUSTOMERS) {
    assert.ok(V5.includes(`'${c.fileId}', N'${FILE.oldFileName(c.key)}', folder_id`), c.key);
    // v6: the file keeps only the customer's name
    assert.ok(V6.includes(`('${c.fileId}', N'${FILE.oldFileName(c.key)}', N'${FILE.fileName(c.key)}')`), c.key);
    assert.equal(FILE.fileName(c.key), c.label);
    assert.ok(V5.includes(`VALUES ('${c.sheetId}', '${c.fileId}', N'${c.label}', 0,`), c.key);
  }
  // the 11 sheets per line of the earlier seeds → their files are soft-deleted (restorable), nothing is dropped
  const old = [...seed('zz_defect_rate_lines_v4.sql').matchAll(/VALUES \('([0-9a-f-]{36})', '[0-9a-f-]{36}', N'Cup\d+'/g)].map((m) => m[1]);
  for (const id of [...old, '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b202', '2cf9edfa-3a09-57a3-895b-0e5a8fd5e624', '7ca98ae7-f60b-5240-8dd6-09c30c7cc86f']) assert.ok(V5.includes(`'${id}'`), id);
  assert.ok(V5.includes('SET is_deleted = 1'));
  assert.ok(!V5.includes('DROP ') && !V5.includes('DELETE '));
  const order = ['zz_defect_rate_cups_sheets.sql', 'zz_defect_rate_cups_split.sql', 'zz_defect_rate_cups_v3_names.sql', 'zz_defect_rate_lines_v4.sql', 'zz_defect_rate_v5_customers.sql', 'zz_defect_rate_v6_short_names.sql'];
  assert.deepEqual([...order].sort(), order);
  assert.deepEqual(options().lines.map((l) => l.label), LINES.map((l) => `Cup${l}`));
});

test('the column Line: 2 / "Cup2" / "cup 2" / "CUP-02" / "2.0" → Cup2; empty or other text → no line', () => {
  for (const v of [2, '2', 'Cup2', 'cup 2', 'CUP-02', '2.0', ' Cup 2 ']) assert.equal(lineOf(v), '2', String(v));
  assert.equal(lineOf('Cup11'), '11');
  for (const v of [null, '', 'Cup12', '0', 'Line A', 'M11', 'CW3']) assert.equal(lineOf(v as never), null, String(v));
  for (const v of Object.values(OLD_CUP)) assert.ok(LINES.includes(v));
});

test('customer view adds up every line; line view keeps only that line (rows without a line are counted in noLine)', () => {
  const g = [
    { day: '2026-06-01', line: '2', pd: 1000, lnw: 5, ovf: 1, n: 2 },
    { day: '2026-06-01', line: 'Cup3', pd: 500, lnw: 3, ovf: 0, n: 1 },
    { day: '2026-06-01', line: null, pd: 200, lnw: 1, ovf: 1, n: 1 },
    { day: '2026-06-02', line: 'cup 2', pd: 100, lnw: 1, ovf: 1, n: 1 },
  ];
  const rows = (x: ReturnType<typeof sumByDay>) => x.days.map(({ day, pd, lnw, ovf }) => ({ day, pd, lnw, ovf }));
  assert.deepEqual(rows(sumByDay(g, null)), [{ day: '2026-06-01', pd: 1700, lnw: 9, ovf: 2 }, { day: '2026-06-02', pd: 100, lnw: 1, ovf: 1 }]);
  assert.deepEqual(rows(sumByDay(g, '2')), [{ day: '2026-06-01', pd: 1000, lnw: 5, ovf: 1 }, { day: '2026-06-02', pd: 100, lnw: 1, ovf: 1 }]);
  assert.deepEqual(rows(sumByDay(g, '3')), [{ day: '2026-06-01', pd: 500, lnw: 3, ovf: 0 }]);
  assert.equal(sumByDay(g, '2').noLine, 1);
});

test('scale database over a long period (netweight module, kept for later): pieces of at most 61 days, WO quantity counted once', () => {
  const p = splitPeriod('2026-01-01', '2026-12-31');
  assert.equal(p[0][0], '2026-01-01');
  assert.equal(p[p.length - 1][1], '2026-12-31');
  for (let i = 1; i < p.length; i++) assert.equal(Date.parse(p[i][0]) - Date.parse(p[i - 1][1]), 86_400_000);
  const g = [
    { d: '2026-02-28', pwo: 1, xwo: 7, readings: 100, lnw: 2, ovf: 1, qty: 5000 },
    { d: '2026-03-01', pwo: 1, xwo: 7, readings: 50, lnw: 1, ovf: 0, qty: 5000 },
    { d: '2026-03-01', pwo: 2, xwo: 8, readings: 20, lnw: 0, ovf: 1, qty: 800 },
  ];
  assert.deepEqual(mergeDefectGroups(g), [{ day: '2026-02-28', pd: 5000, lnw: 2, ovf: 1, readings: 100 }, { day: '2026-03-01', pd: 800, lnw: 1, ovf: 1, readings: 70 }]);
});

test('dates the typed rows cover (to point at them when the chosen period is empty): all lines, or only the chosen line', () => {
  const sp = [
    { line: '2', first: '2026-09-16', last: '2026-09-18', n: 8, future: 0 },
    { line: 'Cup3', first: '2026-09-18', last: '2027-09-18', n: 3, future: 1 },
    { line: null, first: '2026-08-01', last: '2026-08-01', n: 1, future: 0 },
  ];
  assert.deepEqual(spanOf(sp, null), { first: '2026-08-01', last: '2027-09-18', rows: 12, future: 1 });
  assert.deepEqual(spanOf(sp, '2'), { first: '2026-09-16', last: '2026-09-18', rows: 8, future: 0 });
  assert.equal(spanOf(sp, '5'), null);
});

test('summary under the chart: a customer → one row per line, a line → one row per customer; one column per month of the period', () => {
  const soup = [
    { day: '2026-09-01', line: '2', pd: 1000, lnw: 2, ovf: 1, n: 1 },
    { day: '2026-09-15', line: 'Cup3', pd: 500, lnw: 1, ovf: 0, n: 1 },
    { day: '2026-10-02', line: '2', pd: 2000, lnw: 4, ovf: 0, n: 1 },
    { day: '2026-10-03', line: null, pd: 100, lnw: 1, ovf: 0, n: 1 },
  ];
  const trio = [{ day: '2026-10-05', line: '2', pd: 300, lnw: 0, ovf: 1, n: 1 }];
  const byLine = summaryOf([{ k: 'soup', groups: soup }], null, 'line', '2026-08-20', '2026-10-31');
  assert.deepEqual(byLine.months, ['2026-08', '2026-09', '2026-10']);
  assert.deepEqual(byLine.rows.map((r) => r.label), ['Cup2', 'Cup3', 'ไม่ระบุไลน์']);
  assert.deepEqual(byLine.rows[0].months, { '2026-09': { pd: 1000, lnw: 2, ovf: 1 }, '2026-10': { pd: 2000, lnw: 4, ovf: 0 } });
  assert.deepEqual(byLine.total.total, { pd: 3600, lnw: 8, ovf: 1 });
  // per day too (the chart with one line per row)
  assert.deepEqual(byLine.rows[0].days, { '2026-09-01': { pd: 1000, lnw: 2, ovf: 1 }, '2026-10-02': { pd: 2000, lnw: 4, ovf: 0 } });
  const byCustomer = summaryOf([{ k: 'soup', groups: soup }, { k: 'trio', groups: trio }], '2', 'customer', '2026-09-01', '2026-10-31');
  assert.deepEqual(byCustomer.rows.map((r) => [r.label, r.total]), [['Soup Cup', { pd: 3000, lnw: 6, ovf: 1 }], ['Trio', { pd: 300, lnw: 0, ovf: 1 }]]);
  assert.deepEqual(byCustomer.total.months['2026-10'], { pd: 2300, lnw: 4, ovf: 1 });
  assert.deepEqual(summaryOf([], null, 'line', '2025-12-15', '2026-01-10').months, ['2025-12', '2026-01']);
});

test('several lines ticked (to compare them): the day rows add up only those lines, the summary per line keeps only those, the dates cover only those', () => {
  const g = [
    { day: '2026-09-01', line: '1', pd: 1000, lnw: 2, ovf: 1, n: 1 },
    { day: '2026-09-01', line: 'Cup3', pd: 500, lnw: 1, ovf: 0, n: 2 },
    { day: '2026-09-01', line: '5', pd: 700, lnw: 7, ovf: 0, n: 1 },
    { day: '2026-09-02', line: null, pd: 100, lnw: 1, ovf: 0, n: 1 },
  ];
  const picked = ['1', '3'] as const;
  assert.deepEqual(sumByDay(g, picked).days.map(({ day, pd, lnw, ovf }) => ({ day, pd, lnw, ovf })), [{ day: '2026-09-01', pd: 1500, lnw: 3, ovf: 1 }]);
  assert.equal(sumByDay(g, picked).noLine, 1);
  assert.deepEqual(sumByDay(g, []).days.length, 2); // none ticked = every line
  const byLine = summaryOf([{ k: 'soup', groups: g }], picked, 'line', '2026-09-01', '2026-09-30');
  assert.deepEqual(byLine.rows.map((r) => r.label), ['Cup1', 'Cup3']);
  assert.deepEqual(byLine.total.total, { pd: 1500, lnw: 3, ovf: 1 });
  const sp = [
    { line: '1', first: '2026-09-01', last: '2026-09-05', n: 4, future: 0 },
    { line: '3', first: '2026-08-20', last: '2026-09-02', n: 2, future: 0 },
    { line: '5', first: '2026-01-01', last: '2026-12-01', n: 9, future: 0 },
  ];
  assert.deepEqual(spanOf(sp, picked), { first: '2026-08-20', last: '2026-09-05', rows: 6, future: 0 });
});

test('no period chosen: every date the rows cover, at most 366 days, not pushed past today by a mistyped future year', () => {
  const sp = (first: string, last: string) => ({ first, last, rows: 1, future: 0 });
  assert.deepEqual(defaultPeriod(sp('2026-06-01', '2026-09-19'), '2026-12-17'), ['2026-06-01', '2026-09-19']);
  assert.deepEqual(defaultPeriod(sp('2026-06-01', '2027-09-18'), '2026-12-17'), ['2026-06-01', '2026-12-17']);
  assert.deepEqual(defaultPeriod(sp('2024-01-01', '2026-12-10'), '2026-12-17'), ['2025-12-10', '2026-12-10']);
  assert.deepEqual(defaultPeriod(null, '2026-12-17'), ['2026-11-01', '2026-12-17']);
  assert.deepEqual(defaultPeriod(null, '2026-01-20'), ['2025-12-01', '2026-01-20']);
});

const V7 = seed('zz_defect_rate_v7_months.sql');
/** the columns of a month sheet, with the ids the seed makes at run time (NEWID) replaced by test ids */
function monthDefs() {
  const id = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
  const vars: Record<string, number> = { pd: 7, lnw: 8, ovf: 9, total: 10 };
  return [...V7.matchAll(/^\s*\(@c(\d+), @sheet, N'([^']+)', N'(\w+)', \d+, \d+, 0, (NULL|N'.*?'), (NULL|N'\[.*?\]'), /gm)].map((m) => toColumnDef({
    column_id: id(+m[1]), column_name: m[2], data_type: m[3], is_required: false,
    validation_rule: m[4] === 'NULL' ? null : m[4].slice(2, -1).replace(/' \+ @(\w+) \+ N'/g, (_, v: string) => id(vars[v])),
    select_options: m[5] === 'NULL' ? null : m[5].slice(2, -1),
  }));
}

test('month sheets (v7): Customer first, then the columns of the customer files; same formulas; the options are the customers', () => {
  const defs = monthDefs();
  assert.deepEqual(defs.map((d) => d.column_name), [CUSTOMER_COL, ...NAMES.map((n) => (n === 'ลูกค้า' ? 'ลูกค้าปลายทาง' : n))]);
  assert.deepEqual(defs[0].options.map((o) => o.value), CUSTOMERS.map((c) => c.label));
  for (const o of defs[0].options) assert.equal(customerOf(o.value), CUSTOMERS.find((c) => c.label === o.value)!.key);
  const by = (n: string) => defs.find((d) => d.column_name === n)!;
  const refs = defs.map((d) => ({ id: d.column_id, name: d.column_name, dataType: d.data_type }));
  const cur = new Map<string, FValue>([[by('PD Quantity').column_id, 2630], [by('LNW').column_id, 38]]);
  for (const n of ['Total Defect', 'PPM', '%LNW', '%Over NW', '%Defect rate']) {
    const d = by(n), r = evaluate(compileFormula(d.validation.formula!.expr, refs).ast, { get: (x) => cur.get(x) ?? null, tzOffsetMinutes: 420 });
    const v = normalizeValue(d, fromF(r, d.data_type), { skipRequired: true });
    cur.set(d.column_id, v.ok ? (v.value as number) : null);
  }
  assert.equal(cur.get(by('Total Defect').column_id), 38);
  assert.equal(cur.get(by('PPM').column_id), 14448.7);
  assert.equal(+(Number(cur.get(by('%Defect rate').column_id)) * 100).toFixed(3), 1.445);
  // years 2026 … 2030, the customer files go to the trash, nothing is deleted from the data tables
  assert.ok(V7.includes('WHILE @y <= 2030') && V7.includes('WHILE @m <= 12'));
  assert.ok(V7.includes('SET is_deleted = 1'));
  assert.ok(!/DELETE FROM|DROP TABLE (?!#)/.test(V7));
  for (const c of CUSTOMERS) assert.ok(V7.includes(`'${c.sheetId}', N'${c.label}'`), c.key);
  assert.ok('zz_defect_rate_v6_short_names.sql' < 'zz_defect_rate_v7_months.sql');
});

test('the column Customer → customer; rows are split by it, empty or unknown ones apart', () => {
  for (const v of ['Soup Cup', 'soupcup', 'Sharejoy', 'Spread', 'WARW']) assert.equal(customerOf(v), 'soup', v);
  assert.equal(customerOf(' appetizer '), 'appetizer');
  for (const v of [null, '', 'Mars', 'ลูกค้า']) assert.equal(customerOf(v), null, String(v));
  const g = (customer: string | null) => ({ day: '2026-09-01', line: '2', pd: 100, lnw: 1, ovf: 0, n: 1, customer });
  const parts = byCustomerKey([g('Trio'), g(null), g('Soup Cup'), g('Trio')]);
  assert.deepEqual(parts.map((p) => [p.k, p.groups.length]), [['soup', 1], ['trio', 2], [null, 1]]);
  const sum = summaryOf(parts, null, 'customer', '2026-09-01', '2026-09-30');
  assert.deepEqual(sum.rows.map((r) => r.label), ['Soup Cup', 'Trio', 'ไม่ระบุลูกค้า']);
  assert.equal(CUSTOMER_KEYS.length, 6);
});

test('which sheets are read: all the columns (and Customer, unless the sheet is one customer\'s); the file to type into is this month\'s', () => {
  const cols = (sheet: string, names: string[]) => names.map((n, i) => ({ sheet_id: sheet, file_id: `F${sheet}`, file_name: sheet, column_id: `C${i}`, column_name: n }));
  const all = [CUSTOMER_COL, ...Object.values(COLS)];
  const found = sourcesOf([...cols('A', all), ...cols('B', Object.values(COLS)), ...cols('C', all.filter((n) => n !== 'Line'))]);
  assert.deepEqual(found.map((s) => s.sheetId), ['a']);
  assert.equal(found[0].cu, 'c0');
  assert.deepEqual(sourcesOf(cols('B', Object.values(COLS)), () => 'Trio').map((s) => [s.fixed, s.cu]), [['Trio', null]]);
  const m = (y: number, mm: string) => ({ sheetId: `defec000-${y}-4${mm}0-a000-000000000002` });
  const months = [m(2027, '01'), m(2026, '12'), m(2026, '01')];
  assert.equal(entryFile(months, '2026-12-24'), months[1]);
  assert.equal(entryFile(months, '2025-06-01'), months[2]);
  assert.equal(entryFile(months, '2031-06-01'), months[0]);
  assert.equal(entryFile([{ sheetId: 'x' }], '2026-12-24'), null);
});
