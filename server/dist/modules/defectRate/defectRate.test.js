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
const service_1 = require("../netweight/service");
const formula_1 = require("../formula");
const service_2 = require("../formula/service");
const service_3 = require("./service");
/** The columns of the seeds (Cup2: defect_rate_cup2.sql; Cup3 / Cup9: zz_defect_rate_cups_sheets.sql; Cup10 / Cup11: zz_defect_rate_cups_v3_names.sql; Cup1, Cup4–8: zz_defect_rate_lines_v4.sql), read back out of the SQL */
const seed = (f) => node_fs_1.default.readFileSync(node_path_1.default.resolve(__dirname, '../../../../database/seed', f), 'utf8');
const SPLIT = seed('zz_defect_rate_cups_split.sql');
const V3 = seed('zz_defect_rate_cups_v3_names.sql');
const V4 = seed('zz_defect_rate_lines_v4.sql');
const SQL = seed('defect_rate_cup2.sql') + seed('zz_defect_rate_cups_sheets.sql') + V3 + V4;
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
        const n = (0, cellValue_1.normalizeValue)(it.d, (0, service_2.fromF)(r, it.d.data_type), { skipRequired: true });
        const v = n.ok ? n.value : null;
        cur.set(id, v);
        out[it.d.column_name] = v;
    }
    return out;
}
/** What the grid shows: % columns hold the ratio like Excel (0.01445) and are displayed as 1.445% — compare the displayed numbers with the Excel's */
const shown = (r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, k.startsWith('%') && v !== null ? +(v * 100).toFixed(3) : v]));
const NAMES = ['Date', 'ลูกค้า', 'Code SAP', 'Short Code', 'Line', 'Shift', 'PD Quantity', 'LNW', 'OVF', 'Total Defect', 'PPM', '%LNW', '%Over NW', '%Defect rate'];
for (const [cup, c] of Object.entries(service_3.SHEETS)) {
    (0, node_test_1.test)(`Cup${cup}: sheet has the 14 columns of the QC Excel in order, the names the dashboard reads, % columns shown as %`, () => {
        const defs = defsOf(c.sheetId);
        strict_1.default.deepEqual(defs.map((d) => d.column_name), NAMES);
        for (const n of Object.values(service_3.COLS))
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
(0, node_test_1.test)('the seeds give each line Cup1 … Cup11 its own file "Defect Rate (LNW, OVF) CupN" in the folder, holding the sheet CupN', () => {
    strict_1.default.ok(SQL.includes(service_3.FILE.id));
    strict_1.default.equal(new Set(Object.values(service_3.SHEETS).map((c) => c.sheetId)).size, 11);
    strict_1.default.equal(new Set(Object.values(service_3.SHEETS).map((c) => c.fileId)).size, 11);
    for (const l of service_3.LINES) {
        strict_1.default.ok(SQL.includes(`'${service_3.SHEETS[l].sheetId}'`), l);
        strict_1.default.ok((SQL + SPLIT).includes(`'${service_3.SHEETS[l].fileId}'`), `file of Cup${l}`);
        strict_1.default.ok(SQL.includes(`N'${(0, service_3.sheetName)(l)}'`), l);
    }
    // the split seed moves the Cup3 / Cup9 sheets (same ids) into files named after the cup
    strict_1.default.ok(SPLIT.includes(service_3.SHEETS['3'].sheetId) && SPLIT.includes(service_3.SHEETS['9'].sheetId));
    strict_1.default.ok(SPLIT.includes("N'Defect Rate (LNW, OVF) ' + @cup"));
    // v4 gives the v3 names back their plain "CupN" name, and adds the six new lines
    for (const [l, old] of Object.entries(service_3.V3_FILE_NAME))
        strict_1.default.ok(V4.includes(`N'${old}', N'${service_3.FILE.fileName(l)}'`), l);
    for (const l of ['1', '4', '5', '6', '7', '8'])
        strict_1.default.ok(V4.includes(`N'${service_3.FILE.fileName(l)}', folder_id`), l);
    for (const t of [SPLIT, V3, V4])
        strict_1.default.ok(!t.includes('DROP ') && !t.includes('DELETE '));
    // seeds run in file-name order
    const order = ['zz_defect_rate_cups_sheets.sql', 'zz_defect_rate_cups_split.sql', 'zz_defect_rate_cups_v3_names.sql', 'zz_defect_rate_lines_v4.sql'];
    strict_1.default.deepEqual([...order].sort(), order);
});
(0, node_test_1.test)('customers + lines: six customers, each with lines of Cup1 … Cup11; only Appetizer + Cup3 reads the scale database', () => {
    strict_1.default.deepEqual(service_3.CUSTOMERS.map((c) => c.label), ['Soup Cup', 'Appetizer', 'Selection', 'Greenies', 'Nutro', 'Trio']);
    for (const c of service_3.CUSTOMERS)
        for (const l of service_3.LINES_OF[c.key])
            strict_1.default.ok(service_3.LINES.includes(l));
    for (const c of service_3.CUSTOMERS)
        for (const l of service_3.LINES)
            strict_1.default.equal(!!(0, service_3.scaleOf)(c.key, l), c.key === 'appetizer' && l === '3', `${c.key} ${l}`);
    strict_1.default.deepEqual((0, service_3.scaleOf)('appetizer', '3'), ['Cup 3', 'Mars']);
    const o = (0, service_3.options)();
    strict_1.default.equal(o.customers.find((c) => c.key === 'appetizer').lines.find((x) => x.line === '3').source, 'db');
    strict_1.default.equal(o.customers.find((c) => c.key === 'soup').lines.find((x) => x.line === '3').source, 'entered');
    // old links: ?cup=3 was the scale database (now Appetizer Cup3), ?cup=3wh the typed Cup3 table
    strict_1.default.deepEqual(service_3.OLD_CUP['3'], { customer: 'appetizer', line: '3' });
    strict_1.default.deepEqual(service_3.OLD_CUP['3wh'], { customer: 'soup', line: '3' });
    for (const v of Object.values(service_3.OLD_CUP))
        strict_1.default.ok(service_3.LINES_OF[v.customer].includes(v.line));
});
(0, node_test_1.test)('customer of a row: read from the free text of the column ลูกค้า (spellings of the QC Cup2 file), else the main customer of the line', () => {
    const soup = ['Mars Sharejoy', 'Mars Sharejyo EU', 'Mars-Sharejoy  USA', 'MARS- Sharejoy  USA', 'Mars-Share joy USA', 'Mars-Spread joy EU', 'Mars-Spread ioy  EU',
        'MARS Spread EU', 'Mars-Spread UK', 'Mars-Warm  USA', 'Mars warm Korea', 'Mars-Marm USA'];
    for (const t of soup)
        strict_1.default.equal((0, service_3.customerOfText)(t), 'soup', t);
    for (const t of ['Mars Appetzer KOREA', 'Mars-Appetizer  KOREA', 'Mars Appetizer USA', 'Mars Appetzer HONGKONG'])
        strict_1.default.equal((0, service_3.customerOfText)(t), 'appetizer', t);
    strict_1.default.equal((0, service_3.customerOfText)('Nutro USA'), 'nutro');
    strict_1.default.equal((0, service_3.customerOfText)('Greenies'), 'greenies');
    strict_1.default.equal((0, service_3.customerOfText)('Selection EU'), 'selection');
    strict_1.default.equal((0, service_3.customerOfText)('Trio'), 'trio');
    // only a country: no customer in the text → the line's main customer (Cup2 = Soup Cup); a line with none → nobody
    for (const t of ['Mars EU', 'Mars-Australia', 'Mars Australia , New Zealand', 'Mars  Taiwan&Hongkong', 'Mars - KOREA', '', null]) {
        strict_1.default.equal((0, service_3.customerOfText)(t), null, String(t));
        strict_1.default.equal((0, service_3.customerOfRow)(t, '2'), 'soup', String(t));
        strict_1.default.equal((0, service_3.customerOfRow)(t, '5'), null, String(t));
    }
    strict_1.default.equal((0, service_3.customerOfRow)('Mars Appetzer USA', '2'), 'appetizer');
});
(0, node_test_1.test)('a line\'s rows are split per customer: each day adds up only the rows of the chosen customer', () => {
    const g = [
        { day: '2026-06-01', cust: 'Mars-Sharejoy EU', pd: 1000, lnw: 5, ovf: 1, n: 2 },
        { day: '2026-06-01', cust: 'Mars Appetzer USA', pd: 500, lnw: 3, ovf: 0, n: 1 },
        { day: '2026-06-01', cust: 'Mars EU', pd: 200, lnw: 1, ovf: 1, n: 1 },
        { day: '2026-06-02', cust: 'Mars Appetzer USA', pd: 100, lnw: 1, ovf: 1, n: 1 },
    ];
    strict_1.default.deepEqual((0, service_3.sumForCustomer)(g, 'soup', '2'), { days: [{ day: '2026-06-01', pd: 1200, lnw: 6, ovf: 2 }], unassigned: 0 });
    strict_1.default.deepEqual((0, service_3.sumForCustomer)(g, 'appetizer', '2'), { days: [{ day: '2026-06-01', pd: 500, lnw: 3, ovf: 0 }, { day: '2026-06-02', pd: 100, lnw: 1, ovf: 1 }], unassigned: 0 });
    strict_1.default.deepEqual((0, service_3.sumForCustomer)(g, 'trio', '2').days, []);
    // a line with no main customer: the country-only row is counted as unassigned
    strict_1.default.deepEqual((0, service_3.sumForCustomer)(g, 'soup', '5'), { days: [{ day: '2026-06-01', pd: 1000, lnw: 5, ovf: 1 }], unassigned: 1 });
});
(0, node_test_1.test)('scale database over a long period: read in pieces of at most 61 days that cover it exactly', () => {
    const p = (0, service_1.splitPeriod)('2026-01-01', '2026-12-31');
    strict_1.default.equal(p[0][0], '2026-01-01');
    strict_1.default.equal(p[p.length - 1][1], '2026-12-31');
    for (let i = 1; i < p.length; i++)
        strict_1.default.equal(Date.parse(p[i][0]) - Date.parse(p[i - 1][1]), 86_400_000);
    for (const [a, b] of p)
        strict_1.default.ok((Date.parse(b) - Date.parse(a)) / 86_400_000 + 1 <= 61);
    strict_1.default.deepEqual((0, service_1.splitPeriod)('2026-12-15', '2026-12-15'), [['2026-12-15', '2026-12-15']]);
});
(0, node_test_1.test)('scale database pieces merged: readings / LNW / OVF per day; a WO\'s quantity counted once, on its first day, even across pieces', () => {
    const g = [
        // piece 1: WO 7 weighed on 02-28 · piece 2: the same WO again on 03-01 (must not add its quantity twice)
        { d: '2026-02-28', pwo: 1, xwo: 7, readings: 100, lnw: 2, ovf: 1, qty: 5000 },
        { d: '2026-03-01', pwo: 1, xwo: 7, readings: 50, lnw: 1, ovf: 0, qty: 5000 },
        { d: '2026-03-01', pwo: 2, xwo: 8, readings: 20, lnw: 0, ovf: 1, qty: 800 },
    ];
    strict_1.default.deepEqual((0, service_1.mergeDefectGroups)(g), [
        { day: '2026-02-28', pd: 5000, lnw: 2, ovf: 1, readings: 100 },
        { day: '2026-03-01', pd: 800, lnw: 1, ovf: 1, readings: 70 },
    ]);
    // order of the pieces does not matter
    strict_1.default.deepEqual((0, service_1.mergeDefectGroups)([...g].reverse()), (0, service_1.mergeDefectGroups)(g));
});
//# sourceMappingURL=defectRate.test.js.map