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
/** The columns of the customer files (zz_defect_rate_v5_customers.sql), read back out of the SQL; the older seeds are checked for history only */
const seed = (f) => node_fs_1.default.readFileSync(node_path_1.default.resolve(__dirname, '../../../../database/seed', f), 'utf8');
const V5 = seed('zz_defect_rate_v5_customers.sql');
const V6 = seed('zz_defect_rate_v6_short_names.sql');
const SQL = V5;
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
for (const c of service_3.CUSTOMERS) {
    const cup = c.label;
    (0, node_test_1.test)(`${cup}: sheet has the 14 columns of the QC Excel in order, the names the dashboard reads, % columns shown as %`, () => {
        const defs = defsOf(c.sheetId);
        strict_1.default.deepEqual(defs.map((d) => d.column_name), NAMES);
        for (const n of Object.values(service_3.COLS))
            strict_1.default.ok(defs.some((d) => d.column_name === n), n);
        for (const n of ['%LNW', '%Over NW', '%Defect rate'])
            strict_1.default.equal(defs.find((d) => d.column_name === n).validation.percent, true, n);
        strict_1.default.ok(SQL.includes(c.sheetId));
    });
    (0, node_test_1.test)(`${cup}: formulas give the Excel results (sheet 09.Sep of the QC file)`, () => {
        // 01.09 CW3: PD 2630, LNW 38, OVF 0 → Excel 38 · 14,448.7 · 1.445% · 0.000% · 1.445%
        strict_1.default.deepEqual(shown(fill(c.sheetId, { pd: 2630, lnw: 38, ovf: 0 })), { 'Total Defect': 38, PPM: 14448.7, '%LNW': 1.445, '%Over NW': 0, '%Defect rate': 1.445 });
        // 01.09 CW1: 41364 / 75 / 10 → 85 · 2,054.9 · 0.181% · 0.024% · 0.205%
        strict_1.default.deepEqual(shown(fill(c.sheetId, { pd: 41364, lnw: 75, ovf: 10 })), { 'Total Defect': 85, PPM: 2054.9, '%LNW': 0.181, '%Over NW': 0.024, '%Defect rate': 0.205 });
        // 10.09 spread joy: 14946 / 62 / 5 → 67 · 4,482.8 · 0.415% · 0.033% · 0.448%
        strict_1.default.deepEqual(shown(fill(c.sheetId, { pd: 14946, lnw: 62, ovf: 5 })), { 'Total Defect': 67, PPM: 4482.8, '%LNW': 0.415, '%Over NW': 0.033, '%Defect rate': 0.448 });
    });
    (0, node_test_1.test)(`${cup}: no defects → zeros; no PD Quantity → the ratios stay empty (no error); a blank OVF counts as 0`, () => {
        strict_1.default.deepEqual(shown(fill(c.sheetId, { pd: 687, lnw: 0, ovf: 0 })), { 'Total Defect': 0, PPM: 0, '%LNW': 0, '%Over NW': 0, '%Defect rate': 0 });
        strict_1.default.deepEqual(shown(fill(c.sheetId, { lnw: 5, ovf: 1 })), { 'Total Defect': 6, PPM: null, '%LNW': null, '%Over NW': null, '%Defect rate': null });
        strict_1.default.deepEqual(shown(fill(c.sheetId, { pd: 5916, lnw: 6 })), { 'Total Defect': 6, PPM: 1014.2, '%LNW': 0.101, '%Over NW': 0, '%Defect rate': 0.101 });
    });
}
(0, node_test_1.test)('one file per customer "Defect Rate (LNW, OVF) <customer>" with one sheet named after it; the files per line go to the trash', () => {
    strict_1.default.deepEqual(service_3.CUSTOMERS.map((c) => c.label), ['Soup Cup', 'Appetizer', 'Selection', 'Greenies', 'Nutro', 'Trio']);
    strict_1.default.equal(new Set(service_3.CUSTOMERS.map((c) => c.sheetId)).size, 6);
    for (const c of service_3.CUSTOMERS) {
        strict_1.default.ok(V5.includes(`'${c.fileId}', N'${service_3.FILE.oldFileName(c.key)}', folder_id`), c.key);
        // v6: the file keeps only the customer's name
        strict_1.default.ok(V6.includes(`('${c.fileId}', N'${service_3.FILE.oldFileName(c.key)}', N'${service_3.FILE.fileName(c.key)}')`), c.key);
        strict_1.default.equal(service_3.FILE.fileName(c.key), c.label);
        strict_1.default.ok(V5.includes(`VALUES ('${c.sheetId}', '${c.fileId}', N'${c.label}', 0,`), c.key);
    }
    // the 11 sheets per line of the earlier seeds → their files are soft-deleted (restorable), nothing is dropped
    const old = [...seed('zz_defect_rate_lines_v4.sql').matchAll(/VALUES \('([0-9a-f-]{36})', '[0-9a-f-]{36}', N'Cup\d+'/g)].map((m) => m[1]);
    for (const id of [...old, '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b202', '2cf9edfa-3a09-57a3-895b-0e5a8fd5e624', '7ca98ae7-f60b-5240-8dd6-09c30c7cc86f'])
        strict_1.default.ok(V5.includes(`'${id}'`), id);
    strict_1.default.ok(V5.includes('SET is_deleted = 1'));
    strict_1.default.ok(!V5.includes('DROP ') && !V5.includes('DELETE '));
    const order = ['zz_defect_rate_cups_sheets.sql', 'zz_defect_rate_cups_split.sql', 'zz_defect_rate_cups_v3_names.sql', 'zz_defect_rate_lines_v4.sql', 'zz_defect_rate_v5_customers.sql', 'zz_defect_rate_v6_short_names.sql'];
    strict_1.default.deepEqual([...order].sort(), order);
    strict_1.default.deepEqual((0, service_3.options)().lines.map((l) => l.label), service_3.LINES.map((l) => `Cup${l}`));
});
(0, node_test_1.test)('the column Line: 2 / "Cup2" / "cup 2" / "CUP-02" / "2.0" → Cup2; empty or other text → no line', () => {
    for (const v of [2, '2', 'Cup2', 'cup 2', 'CUP-02', '2.0', ' Cup 2 '])
        strict_1.default.equal((0, service_3.lineOf)(v), '2', String(v));
    strict_1.default.equal((0, service_3.lineOf)('Cup11'), '11');
    for (const v of [null, '', 'Cup12', '0', 'Line A', 'M11', 'CW3'])
        strict_1.default.equal((0, service_3.lineOf)(v), null, String(v));
    for (const v of Object.values(service_3.OLD_CUP))
        strict_1.default.ok(service_3.LINES.includes(v));
});
(0, node_test_1.test)('customer view adds up every line; line view keeps only that line (rows without a line are counted in noLine)', () => {
    const g = [
        { day: '2026-06-01', line: '2', pd: 1000, lnw: 5, ovf: 1, n: 2 },
        { day: '2026-06-01', line: 'Cup3', pd: 500, lnw: 3, ovf: 0, n: 1 },
        { day: '2026-06-01', line: null, pd: 200, lnw: 1, ovf: 1, n: 1 },
        { day: '2026-06-02', line: 'cup 2', pd: 100, lnw: 1, ovf: 1, n: 1 },
    ];
    const rows = (x) => x.days.map(({ day, pd, lnw, ovf }) => ({ day, pd, lnw, ovf }));
    strict_1.default.deepEqual(rows((0, service_3.sumByDay)(g, null)), [{ day: '2026-06-01', pd: 1700, lnw: 9, ovf: 2 }, { day: '2026-06-02', pd: 100, lnw: 1, ovf: 1 }]);
    strict_1.default.deepEqual(rows((0, service_3.sumByDay)(g, '2')), [{ day: '2026-06-01', pd: 1000, lnw: 5, ovf: 1 }, { day: '2026-06-02', pd: 100, lnw: 1, ovf: 1 }]);
    strict_1.default.deepEqual(rows((0, service_3.sumByDay)(g, '3')), [{ day: '2026-06-01', pd: 500, lnw: 3, ovf: 0 }]);
    strict_1.default.equal((0, service_3.sumByDay)(g, '2').noLine, 1);
});
(0, node_test_1.test)('scale database over a long period (netweight module, kept for later): pieces of at most 61 days, WO quantity counted once', () => {
    const p = (0, service_1.splitPeriod)('2026-01-01', '2026-12-31');
    strict_1.default.equal(p[0][0], '2026-01-01');
    strict_1.default.equal(p[p.length - 1][1], '2026-12-31');
    for (let i = 1; i < p.length; i++)
        strict_1.default.equal(Date.parse(p[i][0]) - Date.parse(p[i - 1][1]), 86_400_000);
    const g = [
        { d: '2026-02-28', pwo: 1, xwo: 7, readings: 100, lnw: 2, ovf: 1, qty: 5000 },
        { d: '2026-03-01', pwo: 1, xwo: 7, readings: 50, lnw: 1, ovf: 0, qty: 5000 },
        { d: '2026-03-01', pwo: 2, xwo: 8, readings: 20, lnw: 0, ovf: 1, qty: 800 },
    ];
    strict_1.default.deepEqual((0, service_1.mergeDefectGroups)(g), [{ day: '2026-02-28', pd: 5000, lnw: 2, ovf: 1, readings: 100 }, { day: '2026-03-01', pd: 800, lnw: 1, ovf: 1, readings: 70 }]);
});
(0, node_test_1.test)('dates the typed rows cover (to point at them when the chosen period is empty): all lines, or only the chosen line', () => {
    const sp = [
        { line: '2', first: '2026-09-16', last: '2026-09-18', n: 8, future: 0 },
        { line: 'Cup3', first: '2026-09-18', last: '2027-09-18', n: 3, future: 1 },
        { line: null, first: '2026-08-01', last: '2026-08-01', n: 1, future: 0 },
    ];
    strict_1.default.deepEqual((0, service_3.spanOf)(sp, null), { first: '2026-08-01', last: '2027-09-18', rows: 12, future: 1 });
    strict_1.default.deepEqual((0, service_3.spanOf)(sp, '2'), { first: '2026-09-16', last: '2026-09-18', rows: 8, future: 0 });
    strict_1.default.equal((0, service_3.spanOf)(sp, '5'), null);
});
(0, node_test_1.test)('summary under the chart: a customer → one row per line, a line → one row per customer; one column per month of the period', () => {
    const soup = [
        { day: '2026-09-01', line: '2', pd: 1000, lnw: 2, ovf: 1, n: 1 },
        { day: '2026-09-15', line: 'Cup3', pd: 500, lnw: 1, ovf: 0, n: 1 },
        { day: '2026-10-02', line: '2', pd: 2000, lnw: 4, ovf: 0, n: 1 },
        { day: '2026-10-03', line: null, pd: 100, lnw: 1, ovf: 0, n: 1 },
    ];
    const trio = [{ day: '2026-10-05', line: '2', pd: 300, lnw: 0, ovf: 1, n: 1 }];
    const byLine = (0, service_3.summaryOf)([{ k: 'soup', groups: soup }], null, 'line', '2026-08-20', '2026-10-31');
    strict_1.default.deepEqual(byLine.months, ['2026-08', '2026-09', '2026-10']);
    strict_1.default.deepEqual(byLine.rows.map((r) => r.label), ['Cup2', 'Cup3', 'ไม่ระบุไลน์']);
    strict_1.default.deepEqual(byLine.rows[0].months, { '2026-09': { pd: 1000, lnw: 2, ovf: 1 }, '2026-10': { pd: 2000, lnw: 4, ovf: 0 } });
    strict_1.default.deepEqual(byLine.total.total, { pd: 3600, lnw: 8, ovf: 1 });
    // per day too (the chart with one line per row)
    strict_1.default.deepEqual(byLine.rows[0].days, { '2026-09-01': { pd: 1000, lnw: 2, ovf: 1 }, '2026-10-02': { pd: 2000, lnw: 4, ovf: 0 } });
    const byCustomer = (0, service_3.summaryOf)([{ k: 'soup', groups: soup }, { k: 'trio', groups: trio }], '2', 'customer', '2026-09-01', '2026-10-31');
    strict_1.default.deepEqual(byCustomer.rows.map((r) => [r.label, r.total]), [['Soup Cup', { pd: 3000, lnw: 6, ovf: 1 }], ['Trio', { pd: 300, lnw: 0, ovf: 1 }]]);
    strict_1.default.deepEqual(byCustomer.total.months['2026-10'], { pd: 2300, lnw: 4, ovf: 1 });
    strict_1.default.deepEqual((0, service_3.summaryOf)([], null, 'line', '2025-12-15', '2026-01-10').months, ['2025-12', '2026-01']);
});
(0, node_test_1.test)('several lines ticked (to compare them): the day rows add up only those lines, the summary per line keeps only those, the dates cover only those', () => {
    const g = [
        { day: '2026-09-01', line: '1', pd: 1000, lnw: 2, ovf: 1, n: 1 },
        { day: '2026-09-01', line: 'Cup3', pd: 500, lnw: 1, ovf: 0, n: 2 },
        { day: '2026-09-01', line: '5', pd: 700, lnw: 7, ovf: 0, n: 1 },
        { day: '2026-09-02', line: null, pd: 100, lnw: 1, ovf: 0, n: 1 },
    ];
    const picked = ['1', '3'];
    strict_1.default.deepEqual((0, service_3.sumByDay)(g, picked).days.map(({ day, pd, lnw, ovf }) => ({ day, pd, lnw, ovf })), [{ day: '2026-09-01', pd: 1500, lnw: 3, ovf: 1 }]);
    strict_1.default.equal((0, service_3.sumByDay)(g, picked).noLine, 1);
    strict_1.default.deepEqual((0, service_3.sumByDay)(g, []).days.length, 2); // none ticked = every line
    const byLine = (0, service_3.summaryOf)([{ k: 'soup', groups: g }], picked, 'line', '2026-09-01', '2026-09-30');
    strict_1.default.deepEqual(byLine.rows.map((r) => r.label), ['Cup1', 'Cup3']);
    strict_1.default.deepEqual(byLine.total.total, { pd: 1500, lnw: 3, ovf: 1 });
    const sp = [
        { line: '1', first: '2026-09-01', last: '2026-09-05', n: 4, future: 0 },
        { line: '3', first: '2026-08-20', last: '2026-09-02', n: 2, future: 0 },
        { line: '5', first: '2026-01-01', last: '2026-12-01', n: 9, future: 0 },
    ];
    strict_1.default.deepEqual((0, service_3.spanOf)(sp, picked), { first: '2026-08-20', last: '2026-09-05', rows: 6, future: 0 });
});
(0, node_test_1.test)('no period chosen: every date the rows cover, at most 366 days, not pushed past today by a mistyped future year', () => {
    const sp = (first, last) => ({ first, last, rows: 1, future: 0 });
    strict_1.default.deepEqual((0, service_3.defaultPeriod)(sp('2026-06-01', '2026-09-19'), '2026-12-17'), ['2026-06-01', '2026-09-19']);
    strict_1.default.deepEqual((0, service_3.defaultPeriod)(sp('2026-06-01', '2027-09-18'), '2026-12-17'), ['2026-06-01', '2026-12-17']);
    strict_1.default.deepEqual((0, service_3.defaultPeriod)(sp('2024-01-01', '2026-12-10'), '2026-12-17'), ['2025-12-10', '2026-12-10']);
    strict_1.default.deepEqual((0, service_3.defaultPeriod)(null, '2026-12-17'), ['2026-11-01', '2026-12-17']);
    strict_1.default.deepEqual((0, service_3.defaultPeriod)(null, '2026-01-20'), ['2025-12-01', '2026-01-20']);
});
const V7 = seed('zz_defect_rate_v7_months.sql');
/** the columns of a month sheet, with the ids the seed makes at run time (NEWID) replaced by test ids */
function monthDefs() {
    const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
    const vars = { pd: 7, lnw: 8, ovf: 9, total: 10 };
    return [...V7.matchAll(/^\s*\(@c(\d+), @sheet, N'([^']+)', N'(\w+)', \d+, \d+, 0, (NULL|N'.*?'), (NULL|N'\[.*?\]'), /gm)].map((m) => (0, cellValue_1.toColumnDef)({
        column_id: id(+m[1]), column_name: m[2], data_type: m[3], is_required: false,
        validation_rule: m[4] === 'NULL' ? null : m[4].slice(2, -1).replace(/' \+ @(\w+) \+ N'/g, (_, v) => id(vars[v])),
        select_options: m[5] === 'NULL' ? null : m[5].slice(2, -1),
    }));
}
(0, node_test_1.test)('month sheets (v7): Customer first, then the columns of the customer files; same formulas; the options are the customers', () => {
    const defs = monthDefs();
    strict_1.default.deepEqual(defs.map((d) => d.column_name), [service_3.CUSTOMER_COL, ...NAMES.map((n) => (n === 'ลูกค้า' ? 'ลูกค้าปลายทาง' : n))]);
    strict_1.default.deepEqual(defs[0].options.map((o) => o.value), service_3.CUSTOMERS.map((c) => c.label));
    for (const o of defs[0].options)
        strict_1.default.equal((0, service_3.customerOf)(o.value), service_3.CUSTOMERS.find((c) => c.label === o.value).key);
    const by = (n) => defs.find((d) => d.column_name === n);
    const refs = defs.map((d) => ({ id: d.column_id, name: d.column_name, dataType: d.data_type }));
    const cur = new Map([[by('PD Quantity').column_id, 2630], [by('LNW').column_id, 38]]);
    for (const n of ['Total Defect', 'PPM', '%LNW', '%Over NW', '%Defect rate']) {
        const d = by(n), r = (0, formula_1.evaluate)((0, formula_1.compileFormula)(d.validation.formula.expr, refs).ast, { get: (x) => cur.get(x) ?? null, tzOffsetMinutes: 420 });
        const v = (0, cellValue_1.normalizeValue)(d, (0, service_2.fromF)(r, d.data_type), { skipRequired: true });
        cur.set(d.column_id, v.ok ? v.value : null);
    }
    strict_1.default.equal(cur.get(by('Total Defect').column_id), 38);
    strict_1.default.equal(cur.get(by('PPM').column_id), 14448.7);
    strict_1.default.equal(+(Number(cur.get(by('%Defect rate').column_id)) * 100).toFixed(3), 1.445);
    // years 2026 … 2030, the customer files go to the trash, nothing is deleted from the data tables
    strict_1.default.ok(V7.includes('WHILE @y <= 2030') && V7.includes('WHILE @m <= 12'));
    strict_1.default.ok(V7.includes('SET is_deleted = 1'));
    strict_1.default.ok(!/DELETE FROM|DROP TABLE (?!#)/.test(V7));
    for (const c of service_3.CUSTOMERS)
        strict_1.default.ok(V7.includes(`'${c.sheetId}', N'${c.label}'`), c.key);
    strict_1.default.ok('zz_defect_rate_v6_short_names.sql' < 'zz_defect_rate_v7_months.sql');
});
(0, node_test_1.test)('the column Customer → customer; rows are split by it, empty or unknown ones apart', () => {
    for (const v of ['Soup Cup', 'soupcup', 'Sharejoy', 'Spread', 'WARW'])
        strict_1.default.equal((0, service_3.customerOf)(v), 'soup', v);
    strict_1.default.equal((0, service_3.customerOf)(' appetizer '), 'appetizer');
    for (const v of [null, '', 'Mars', 'ลูกค้า'])
        strict_1.default.equal((0, service_3.customerOf)(v), null, String(v));
    const g = (customer) => ({ day: '2026-09-01', line: '2', pd: 100, lnw: 1, ovf: 0, n: 1, customer });
    const parts = (0, service_3.byCustomerKey)([g('Trio'), g(null), g('Soup Cup'), g('Trio')]);
    strict_1.default.deepEqual(parts.map((p) => [p.k, p.groups.length]), [['soup', 1], ['trio', 2], [null, 1]]);
    const sum = (0, service_3.summaryOf)(parts, null, 'customer', '2026-09-01', '2026-09-30');
    strict_1.default.deepEqual(sum.rows.map((r) => r.label), ['Soup Cup', 'Trio', 'ไม่ระบุลูกค้า']);
    strict_1.default.equal(service_3.CUSTOMER_KEYS.length, 6);
});
(0, node_test_1.test)('which sheets are read: all the columns (and Customer, unless the sheet is one customer\'s); the file to type into is this month\'s', () => {
    const cols = (sheet, names) => names.map((n, i) => ({ sheet_id: sheet, file_id: `F${sheet}`, file_name: sheet, column_id: `C${i}`, column_name: n }));
    const all = [service_3.CUSTOMER_COL, ...Object.values(service_3.COLS)];
    const found = (0, service_3.sourcesOf)([...cols('A', all), ...cols('B', Object.values(service_3.COLS)), ...cols('C', all.filter((n) => n !== 'Line'))]);
    strict_1.default.deepEqual(found.map((s) => s.sheetId), ['a']);
    strict_1.default.equal(found[0].cu, 'c0');
    strict_1.default.deepEqual((0, service_3.sourcesOf)(cols('B', Object.values(service_3.COLS)), () => 'Trio').map((s) => [s.fixed, s.cu]), [['Trio', null]]);
    const m = (y, mm) => ({ sheetId: `defec000-${y}-4${mm}0-a000-000000000002` });
    const months = [m(2027, '01'), m(2026, '12'), m(2026, '01')];
    strict_1.default.equal((0, service_3.entryFile)(months, '2026-12-24'), months[1]);
    strict_1.default.equal((0, service_3.entryFile)(months, '2025-06-01'), months[2]);
    strict_1.default.equal((0, service_3.entryFile)(months, '2031-06-01'), months[0]);
    strict_1.default.equal((0, service_3.entryFile)([{ sheetId: 'x' }], '2026-12-24'), null);
});
//# sourceMappingURL=defectRate.test.js.map