"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const node_test_1 = require("node:test");
const cellValue_1 = require("../../shared/cellValue");
const formula_1 = require("../formula");
const service_1 = require("../formula/service");
const service_2 = require("./service");
/** The columns of the seeds (Cup2: defect_rate_cup2.sql; Cup3 / Cup9: zz_defect_rate_cups_sheets.sql; Cup10 / Cup11: zz_defect_rate_cups_v3_names.sql), read back out of the SQL */
const seed = (f) => node_fs_1.default.readFileSync(node_path_1.default.resolve(__dirname, '../../../../database/seed', f), 'utf8');
const SPLIT = seed('zz_defect_rate_cups_split.sql');
const V3 = seed('zz_defect_rate_cups_v3_names.sql');
const SQL = seed('defect_rate_cup2.sql') + seed('zz_defect_rate_cups_sheets.sql') + V3;
const ROW = /\('([0-9a-f-]{36})', '([0-9a-f-]{36})', N'((?:[^']|'')*)', N'(\w+)', \d+, \d+, \d, (NULL|N'(?:[^']|'')*'),/g;
const unq = (s) => s.replace(/''/g, "'");
const allCols = [...SQL.matchAll(ROW)].map((m) => ({
    sheet: m[2], column_id: m[1], column_name: unq(m[3]), data_type: m[4], is_required: false,
    validation_rule: m[5] === 'NULL' ? null : unq(m[5].slice(2, -1)), select_options: null,
}));
const defsOf = (sheetId) => allCols.filter((c) => c.sheet === sheetId).map(cellValue_1.toColumnDef);
/** What the engine stores for one row: formulas in dependency order, each result typed / rounded like the column itself (as recomputeRows does) */
function fill(sheetId, input) {
    const defs = defsOf(sheetId);
    const byName = new Map(defs.map((d) => [d.column_name, d]));
    const cur = new Map();
    const set = (n, v) => { if (v !== undefined)
        cur.set(byName.get(n).column_id, v); };
    set('PD Quantity', input.pd);
    set('LNW', input.lnw);
    set('OVF', input.ovf);
    const refs = defs.map((d) => ({ id: d.column_id, name: d.column_name, dataType: d.data_type }));
    const items = defs.filter((d) => d.validation.formula?.expr).map((d) => ({ d, c: (0, formula_1.compileFormula)(d.validation.formula.expr, refs) }));
    const order = (0, formula_1.topoOrder)(items.map((i) => ({ id: i.d.column_id, deps: i.c.deps })));
    const out = {};
    for (const id of order) {
        const it = items.find((i) => i.d.column_id === id);
        const r = (0, formula_1.evaluate)(it.c.ast, { get: (x) => cur.get(x) ?? null, tzOffsetMinutes: 420 });
        const n = (0, cellValue_1.normalizeValue)(it.d, (0, service_1.fromF)(r, it.d.data_type), { skipRequired: true });
        const v = n.ok ? n.value : null;
        cur.set(id, v);
        out[it.d.column_name] = v;
    }
    return out;
}
/** What the grid shows: % columns hold the ratio like Excel (0.01445) and are displayed as 1.445% — compare the displayed numbers with the Excel's */
const shown = (r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, k.startsWith('%') && v !== null ? +(v * 100).toFixed(3) : v]));
const NAMES = ['Date', 'ลูกค้า', 'Code SAP', 'Short Code', 'Line', 'Shift', 'PD Quantity', 'LNW', 'OVF', 'Total Defect', 'PPM', '%LNW', '%Over NW', '%Defect rate'];
for (const [cup, c] of Object.entries(service_2.CUPS)) {
    (0, node_test_1.test)(`Cup${cup}: sheet has the 14 columns of the QC Excel in order, the names the dashboard reads, % columns shown as %`, () => {
        const defs = defsOf(c.sheetId);
        strict_1.default.deepEqual(defs.map((d) => d.column_name), NAMES);
        for (const n of Object.values(service_2.COLS))
            strict_1.default.ok(defs.some((d) => d.column_name === n), n);
        for (const n of ['%LNW', '%Over NW', '%Defect rate'])
            strict_1.default.equal(defs.find((d) => d.column_name === n).validation.percent, true, n);
        strict_1.default.ok(SQL.includes(c.sheetId));
    });
    (0, node_test_1.test)(`Cup${cup}: formulas give the Excel results (sheet 09.Sep of the QC file)`, () => {
        // 01.09 CW3: PD 2630, LNW 38, OVF 0 → Excel 38 · 14,448.7 · 1.445% · 0.000% · 1.445%
        strict_1.default.deepEqual(shown(fill(c.sheetId, { pd: 2630, lnw: 38, ovf: 0 })), { 'Total Defect': 38, PPM: 14448.7, '%LNW': 1.445, '%Over NW': 0, '%Defect rate': 1.445 });
        // 01.09 CW1: 41364 / 75 / 10 → 85 · 2,054.9 · 0.181% · 0.024% · 0.205%
        strict_1.default.deepEqual(shown(fill(c.sheetId, { pd: 41364, lnw: 75, ovf: 10 })), { 'Total Defect': 85, PPM: 2054.9, '%LNW': 0.181, '%Over NW': 0.024, '%Defect rate': 0.205 });
        // 10.09 spread joy: 14946 / 62 / 5 → 67 · 4,482.8 · 0.415% · 0.033% · 0.448%
        strict_1.default.deepEqual(shown(fill(c.sheetId, { pd: 14946, lnw: 62, ovf: 5 })), { 'Total Defect': 67, PPM: 4482.8, '%LNW': 0.415, '%Over NW': 0.033, '%Defect rate': 0.448 });
    });
    (0, node_test_1.test)(`Cup${cup}: no defects → zeros; no PD Quantity → the ratios stay empty (no error); a blank OVF counts as 0`, () => {
        strict_1.default.deepEqual(shown(fill(c.sheetId, { pd: 687, lnw: 0, ovf: 0 })), { 'Total Defect': 0, PPM: 0, '%LNW': 0, '%Over NW': 0, '%Defect rate': 0 });
        strict_1.default.deepEqual(shown(fill(c.sheetId, { lnw: 5, ovf: 1 })), { 'Total Defect': 6, PPM: null, '%LNW': null, '%Over NW': null, '%Defect rate': null });
        strict_1.default.deepEqual(shown(fill(c.sheetId, { pd: 5916, lnw: 6 })), { 'Total Defect': 6, PPM: 1014.2, '%LNW': 0.101, '%Over NW': 0, '%Defect rate': 0.101 });
    });
}
(0, node_test_1.test)('the seeds give each cup its own file "Defect Rate (LNW, OVF) CupN" in the folder, holding that cup\'s sheet', () => {
    strict_1.default.ok(SQL.includes(service_2.FILE.id));
    for (const c of Object.values(service_2.CUPS))
        strict_1.default.ok(SQL.includes(`N'${c.sheetName}'`), c.sheetName);
    strict_1.default.equal(new Set(Object.values(service_2.CUPS).map((c) => c.sheetId)).size, 5);
    // the split seed moves the Cup3 / Cup9 sheets (same ids) into files named after the cup, and the Cup2 file gets its name back
    strict_1.default.ok(SPLIT.includes(service_2.CUPS['3'].sheetId) && SPLIT.includes(service_2.CUPS['9'].sheetId));
    strict_1.default.ok(SPLIT.includes(`N'${service_2.FILE.oldFileName('2')}'`));
    strict_1.default.ok(SPLIT.includes("N'Defect Rate (LNW, OVF) ' + @cup"));
    for (const c of ['Cup3', 'Cup9'])
        strict_1.default.ok(SPLIT.includes(`N'${c}'`), c);
    strict_1.default.ok(!SPLIT.includes('DROP ') && !SPLIT.includes('DELETE '));
    // seeds run in file-name order: the split must come after the one that created the sheets
    strict_1.default.ok(['zz_defect_rate_cups_sheets.sql', 'zz_defect_rate_cups_split.sql'].sort()[1] === 'zz_defect_rate_cups_split.sql');
});
(0, node_test_1.test)('six views: Cup3 Appetizer (3) reads the scale database only — no sheet; Cup3 Sharejoy (3wh) reads the typed Cup3 sheet only', () => {
    strict_1.default.equal((0, service_2.sheetCupOf)('3'), null);
    strict_1.default.equal((0, service_2.sheetCupOf)('3wh'), '3');
    for (const c of ['2', '9', '10', '11'])
        strict_1.default.equal((0, service_2.sheetCupOf)(c), c);
    strict_1.default.deepEqual(service_2.CUP_VALUES.map((c) => service_2.LABEL[c]), ['Cup2 Sharejoy', 'Cup3 Appetizer', 'Cup3 Sharejoy', 'Cup9 Appetizer', 'Cup10 Nuto/Selection', 'Cup11 Nuto/Selection']);
    strict_1.default.equal(service_2.FILE.fileName('3'), 'Defect Rate (LNW, OVF) Cup3 Sharejoy');
    strict_1.default.equal(service_2.FILE.oldFileName('3'), 'Defect Rate (LNW, OVF) Cup3');
});
(0, node_test_1.test)('v3 seed: renames only the default file names, adds the Cup10 / Cup11 files with their sheets, runs after the split, deletes nothing', () => {
    for (const c of ['2', '3', '9']) {
        strict_1.default.ok(V3.includes(`'${service_2.CUPS[c].sheetId}', N'${service_2.FILE.oldFileName(c)}', N'${service_2.FILE.fileName(c)}'`), c);
    }
    for (const c of ['10', '11']) {
        strict_1.default.ok(V3.includes(`N'${service_2.FILE.fileName(c)}'`), c);
        strict_1.default.ok(V3.includes(`VALUES ('${service_2.CUPS[c].sheetId}', `) && V3.includes(`N'${service_2.CUPS[c].sheetName}', 0`), c);
    }
    strict_1.default.ok(!V3.includes('DROP ') && !V3.includes('DELETE '));
    strict_1.default.ok(['zz_defect_rate_cups_split.sql', 'zz_defect_rate_cups_v3_names.sql'].sort()[1] === 'zz_defect_rate_cups_v3_names.sql');
});
//# sourceMappingURL=defectRate.test.js.map