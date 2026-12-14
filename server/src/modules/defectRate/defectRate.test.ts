import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { normalizeValue, toColumnDef } from '../../shared/cellValue';
import { compileFormula, evaluate, FValue, topoOrder } from '../formula';
import { fromF } from '../formula/service';
import { COLS, CUP_VALUES, CUPS, FILE, LABEL, sheetCupOf } from './service';

/** The columns of the seeds (Cup2: defect_rate_cup2.sql; Cup3 / Cup9: zz_defect_rate_cups_sheets.sql; Cup10 / Cup11: zz_defect_rate_cups_v3_names.sql), read back out of the SQL */
const seed = (f: string) => fs.readFileSync(path.resolve(__dirname, '../../../../database/seed', f), 'utf8');
const SPLIT = seed('zz_defect_rate_cups_split.sql');
const V3 = seed('zz_defect_rate_cups_v3_names.sql');
const SQL = seed('defect_rate_cup2.sql') + seed('zz_defect_rate_cups_sheets.sql') + V3;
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

for (const [cup, c] of Object.entries(CUPS)) {
  test(`Cup${cup}: sheet has the 14 columns of the QC Excel in order, the names the dashboard reads, % columns shown as %`, () => {
    const defs = defsOf(c.sheetId);
    assert.deepEqual(defs.map((d) => d.column_name), NAMES);
    for (const n of Object.values(COLS)) assert.ok(defs.some((d) => d.column_name === n), n);
    for (const n of ['%LNW', '%Over NW', '%Defect rate']) assert.equal(defs.find((d) => d.column_name === n)!.validation.percent, true, n);
    assert.ok(SQL.includes(c.sheetId));
  });

  test(`Cup${cup}: formulas give the Excel results (sheet 09.Sep of the QC file)`, () => {
    // 01.09 CW3: PD 2630, LNW 38, OVF 0 → Excel 38 · 14,448.7 · 1.445% · 0.000% · 1.445%
    assert.deepEqual(shown(fill(c.sheetId, { pd: 2630, lnw: 38, ovf: 0 })), { 'Total Defect': 38, PPM: 14448.7, '%LNW': 1.445, '%Over NW': 0, '%Defect rate': 1.445 });
    // 01.09 CW1: 41364 / 75 / 10 → 85 · 2,054.9 · 0.181% · 0.024% · 0.205%
    assert.deepEqual(shown(fill(c.sheetId, { pd: 41364, lnw: 75, ovf: 10 })), { 'Total Defect': 85, PPM: 2054.9, '%LNW': 0.181, '%Over NW': 0.024, '%Defect rate': 0.205 });
    // 10.09 spread joy: 14946 / 62 / 5 → 67 · 4,482.8 · 0.415% · 0.033% · 0.448%
    assert.deepEqual(shown(fill(c.sheetId, { pd: 14946, lnw: 62, ovf: 5 })), { 'Total Defect': 67, PPM: 4482.8, '%LNW': 0.415, '%Over NW': 0.033, '%Defect rate': 0.448 });
  });

  test(`Cup${cup}: no defects → zeros; no PD Quantity → the ratios stay empty (no error); a blank OVF counts as 0`, () => {
    assert.deepEqual(shown(fill(c.sheetId, { pd: 687, lnw: 0, ovf: 0 })), { 'Total Defect': 0, PPM: 0, '%LNW': 0, '%Over NW': 0, '%Defect rate': 0 });
    assert.deepEqual(shown(fill(c.sheetId, { lnw: 5, ovf: 1 })), { 'Total Defect': 6, PPM: null, '%LNW': null, '%Over NW': null, '%Defect rate': null });
    assert.deepEqual(shown(fill(c.sheetId, { pd: 5916, lnw: 6 })), { 'Total Defect': 6, PPM: 1014.2, '%LNW': 0.101, '%Over NW': 0, '%Defect rate': 0.101 });
  });
}

test('the seeds give each cup its own file "Defect Rate (LNW, OVF) CupN" in the folder, holding that cup\'s sheet', () => {
  assert.ok(SQL.includes(FILE.id));
  for (const c of Object.values(CUPS)) assert.ok(SQL.includes(`N'${c.sheetName}'`), c.sheetName);
  assert.equal(new Set(Object.values(CUPS).map((c) => c.sheetId)).size, 5);
  // the split seed moves the Cup3 / Cup9 sheets (same ids) into files named after the cup, and the Cup2 file gets its name back
  assert.ok(SPLIT.includes(CUPS['3'].sheetId) && SPLIT.includes(CUPS['9'].sheetId));
  assert.ok(SPLIT.includes(`N'${FILE.oldFileName('2')}'`));
  assert.ok(SPLIT.includes("N'Defect Rate (LNW, OVF) ' + @cup"));
  for (const c of ['Cup3', 'Cup9']) assert.ok(SPLIT.includes(`N'${c}'`), c);
  assert.ok(!SPLIT.includes('DROP ') && !SPLIT.includes('DELETE '));
  // seeds run in file-name order: the split must come after the one that created the sheets
  assert.ok(['zz_defect_rate_cups_sheets.sql', 'zz_defect_rate_cups_split.sql'].sort()[1] === 'zz_defect_rate_cups_split.sql');
});

test('six views: Cup3 Appetizer (3) reads the scale database only — no sheet; Cup3 Sharejoy (3wh) reads the typed Cup3 sheet only', () => {
  assert.equal(sheetCupOf('3'), null);
  assert.equal(sheetCupOf('3wh'), '3');
  for (const c of ['2', '9', '10', '11'] as const) assert.equal(sheetCupOf(c), c);
  assert.deepEqual(CUP_VALUES.map((c) => LABEL[c]), ['Cup2 Sharejoy', 'Cup3 Appetizer', 'Cup3 Sharejoy', 'Cup9 Appetizer', 'Cup10 Nuto/Selection', 'Cup11 Nuto/Selection']);
  assert.equal(FILE.fileName('3'), 'Defect Rate (LNW, OVF) Cup3 Sharejoy');
  assert.equal(FILE.oldFileName('3'), 'Defect Rate (LNW, OVF) Cup3');
});

test('v3 seed: renames only the default file names, adds the Cup10 / Cup11 files with their sheets, runs after the split, deletes nothing', () => {
  for (const c of ['2', '3', '9'] as const) {
    assert.ok(V3.includes(`'${CUPS[c].sheetId}', N'${FILE.oldFileName(c)}', N'${FILE.fileName(c)}'`), c);
  }
  for (const c of ['10', '11'] as const) {
    assert.ok(V3.includes(`N'${FILE.fileName(c)}'`), c);
    assert.ok(V3.includes(`VALUES ('${CUPS[c].sheetId}', `) && V3.includes(`N'${CUPS[c].sheetName}', 0`), c);
  }
  assert.ok(!V3.includes('DROP ') && !V3.includes('DELETE '));
  assert.ok(['zz_defect_rate_cups_split.sql', 'zz_defect_rate_cups_v3_names.sql'].sort()[1] === 'zz_defect_rate_cups_v3_names.sql');
});
