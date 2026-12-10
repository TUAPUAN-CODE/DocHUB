import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { normalizeValue, toColumnDef } from '../../shared/cellValue';
import { compileFormula, evaluate, FValue, topoOrder } from '../formula';
import { fromF } from '../formula/service';
import { CUP2 } from './service';

/** The columns of the seed database/seed/defect_rate_cup2.sql, read back out of the SQL */
const SEED = fs.readFileSync(path.resolve(__dirname, '../../../../database/seed/defect_rate_cup2.sql'), 'utf8');
const ROW = /\('([0-9a-f-]{36})', '[0-9a-f-]{36}', N'((?:[^']|'')*)', N'(\w+)', \d+, \d+, \d, (NULL|N'(?:[^']|'')*'),/g;
const unq = (s: string) => s.replace(/''/g, "'");
const cols = [...SEED.matchAll(ROW)].map((m) => ({
  column_id: m[1], column_name: unq(m[2]), data_type: m[3], is_required: false,
  validation_rule: m[4] === 'NULL' ? null : unq(m[4].slice(2, -1)), select_options: null,
}));
const defs = cols.map(toColumnDef);
const byName = new Map(defs.map((d) => [d.column_name, d]));

/** What the engine stores for one row: formulas in dependency order, each result typed / rounded like the column itself (as recomputeRows does) */
function fill(input: { pd?: number; lnw?: number; ovf?: number }) {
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

test('seed has the 14 columns of the QC Excel, in order, and the names the dashboard reads', () => {
  assert.deepEqual(defs.map((d) => d.column_name), ['Date', 'ลูกค้า', 'Code SAP', 'Short Code', 'Line', 'Shift', 'PD Quantity', 'LNW', 'OVF', 'Total Defect', 'PPM', '%LNW', '%Over NW', '%Defect rate']);
  for (const n of Object.values(CUP2.cols)) assert.ok(byName.has(n), n);
  assert.ok(SEED.includes(CUP2.fileId) && SEED.includes(CUP2.sheetId));
});

test('formulas give the Excel results (sheet 09.Sep of the QC file; % columns hold the ratio and show as %)', () => {
  // 01.09 CW3: PD 2630, LNW 38, OVF 0 → Excel 38 · 14,448.7 · 1.445% · 0.000% · 1.445%
  assert.deepEqual(shown(fill({ pd: 2630, lnw: 38, ovf: 0 })), { 'Total Defect': 38, PPM: 14448.7, '%LNW': 1.445, '%Over NW': 0, '%Defect rate': 1.445 });
  // 01.09 CW1: 41364 / 75 / 10 → 85 · 2,054.9 · 0.181% · 0.024% · 0.205%
  assert.deepEqual(shown(fill({ pd: 41364, lnw: 75, ovf: 10 })), { 'Total Defect': 85, PPM: 2054.9, '%LNW': 0.181, '%Over NW': 0.024, '%Defect rate': 0.205 });
  // 07.09 CW3: 46012 / 113 / 20 → 133 · 2,890.6 · 0.246% · 0.043% · 0.289%
  assert.deepEqual(shown(fill({ pd: 46012, lnw: 113, ovf: 20 })), { 'Total Defect': 133, PPM: 2890.6, '%LNW': 0.246, '%Over NW': 0.043, '%Defect rate': 0.289 });
  // 10.09 spread joy: 14946 / 62 / 5 → 67 · 4,482.8 · 0.415% · 0.033% · 0.448%
  assert.deepEqual(shown(fill({ pd: 14946, lnw: 62, ovf: 5 })), { 'Total Defect': 67, PPM: 4482.8, '%LNW': 0.415, '%Over NW': 0.033, '%Defect rate': 0.448 });
});

test('no defects → zeros; no PD Quantity → the ratios stay empty instead of an error; a blank OVF counts as 0', () => {
  assert.deepEqual(shown(fill({ pd: 687, lnw: 0, ovf: 0 })), { 'Total Defect': 0, PPM: 0, '%LNW': 0, '%Over NW': 0, '%Defect rate': 0 });
  assert.deepEqual(shown(fill({ lnw: 5, ovf: 1 })), { 'Total Defect': 6, PPM: null, "%LNW": null, "%Over NW": null, "%Defect rate": null });
  assert.deepEqual(shown(fill({ pd: 5916, lnw: 6 })), { 'Total Defect': 6, PPM: 1014.2, '%LNW': 0.101, '%Over NW': 0, '%Defect rate': 0.101 });
});
