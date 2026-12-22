"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = __importDefault(require("node:test"));
const f3DailyPlan_1 = require("./f3DailyPlan");
const linePkgPlan_1 = require("./linePkgPlan");
const lines_1 = require("./lines");
const report_1 = require("./report");
(0, node_test_1.default)('QUANTITY: blank / * / text = 0, commas allowed', () => {
    strict_1.default.equal((0, f3DailyPlan_1.qtyOf)(''), 0);
    strict_1.default.equal((0, f3DailyPlan_1.qtyOf)('*'), 0);
    strict_1.default.equal((0, f3DailyPlan_1.qtyOf)(null), 0);
    strict_1.default.equal((0, f3DailyPlan_1.qtyOf)('1,250'), 1250);
    strict_1.default.equal((0, f3DailyPlan_1.qtyOf)(300), 300);
});
(0, node_test_1.default)('the form has 37 columns with Line / Packaging / Plant / QUANTITY', () => {
    strict_1.default.equal(f3DailyPlan_1.F3_COLS.length, 37);
    for (const r of ['line', 'pkg', 'plant', 'qty'])
        strict_1.default.ok(f3DailyPlan_1.F3_COLS.some((c) => c.role === r));
});
(0, node_test_1.default)('Line / PKG master: 45 lines, Packaging only Cup / Can / Pouch, plants as the owner list', () => {
    const rows = (0, linePkgPlan_1.defaultLinePkgRows)();
    strict_1.default.equal(rows.length, 45);
    strict_1.default.ok(rows.every((r) => ['Cup', 'Can', 'Pouch'].includes(r.pkg)));
    const get = (n) => rows.find((r) => r.name === n);
    strict_1.default.deepEqual([get('Cup6').plant, get('Cup7').plant, get('Cup1').plant], ['PF2', 'PF2', 'PF1']);
    strict_1.default.deepEqual([get('Can P').plant, get('Can F').plant], ['PF2', 'PF1']);
    strict_1.default.deepEqual([get('Auto A').plant, get('Auto B').plant, get('Freeze Dry').plant, get('Pouch Spout 1').plant, get('Big Spout').plant, get('Dollop').plant], ['PF2', 'PF1', 'PF2', 'PF1', 'PF2', 'PF2']);
    strict_1.default.equal((0, linePkgPlan_1.pkgOfLineName)('Pouch Sachet'), 'Pouch');
    strict_1.default.equal((0, linePkgPlan_1.pkgOfLineName)('Auto A'), 'Pouch');
    strict_1.default.equal((0, lines_1.normPkg)('Spout'), 'Pouch');
    strict_1.default.equal((0, lines_1.normPkg)('Sachet'), 'Pouch');
    strict_1.default.equal((0, lines_1.normPkg)('Can'), 'Can');
});
(0, node_test_1.default)('parseF3 sums nothing by itself, keeps shift / line, skips empty rows', () => {
    const rows = (0, f3DailyPlan_1.parseF3)([
        { DATE: '2026-12-01T00:00:00', SHIFT: 'DS', Line: 'Cup1', Packaging: 'Cup', Plant: 'PF1', 'QUANTITY (CAN)': 1000 },
        { DATE: '2026-12-01', SHIFT: 'DS', Line: 'Cup1', Packaging: 'Cup', Plant: 'PF1', 'QUANTITY (CAN)': '*' },
        { DATE: null, Line: null, 'QUANTITY (CAN)': null },
        { DATE: '2026-12-02', SHIFT: 'NS', Line: 'Pouch Sachet', Packaging: 'Sachet', Plant: 'PF1', 'QUANTITY (CAN)': 500 },
    ]);
    strict_1.default.equal(rows.length, 3);
    strict_1.default.deepEqual(rows.map((r) => r.qty), [1000, 0, 500]);
    strict_1.default.equal(rows[2].pkg, 'Pouch');
});
(0, node_test_1.default)('report: F3 rows are the daily production, the old daily rows count only for dates the F3 folder does not have', () => {
    const lines = (0, lines_1.mergeRegistry)([]);
    const inp = {
        pd: [], label: [], load: [], sap: [], targets: {},
        f3: [{ date: '2026-12-01', shift: 'DS', line: 'Cup1', pkg: 'Cup', plant: 'PF1', qty: 1000 }, { date: '2026-12-01', shift: 'NS', line: 'Cup1', pkg: 'Cup', plant: 'PF1', qty: 500 }],
        daily: [{ row: 1, date: '2026-12-01', shift: 'DS', sheet: 'CUP4', lineRaw: 'Cup1', received: 99999, code: null, description: null, order: null, toWarehouse: null },
            { row: 2, date: '2026-12-02', shift: 'DS', sheet: 'CUP4', lineRaw: 'Cup1', received: 700, code: null, description: null, order: null, toWarehouse: null }],
    };
    const rep = (0, report_1.buildReport)(inp, lines, { source: 'daily', year: 2026, month: 12 });
    const total = JSON.stringify(rep);
    strict_1.default.ok(total.includes('1500'), 'day 1 = 1000 + 500 from F3');
    strict_1.default.ok(!total.includes('99999'), 'the old row of a date F3 has is not counted');
    strict_1.default.ok(total.includes('700'), 'day 2 has no F3 rows: the old file counts');
});
//# sourceMappingURL=f3Daily.test.js.map