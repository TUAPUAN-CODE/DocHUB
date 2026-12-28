"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = __importDefault(require("node:test"));
const f3DailyPlan_1 = require("./f3DailyPlan");
const f3Template_1 = require("./f3Template");
const f3Read_1 = require("./f3Read");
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
(0, node_test_1.default)('file name is MM-YYYY', () => { strict_1.default.equal((0, f3DailyPlan_1.f3File)('2026-12'), '12-2026'); });
(0, node_test_1.default)('report: the daily production is the F3 rows only (old daily files are not counted)', () => {
    const lines = (0, lines_1.mergeRegistry)([]);
    const inp = {
        pd: [], label: [], load: [], sap: [], targets: {},
        f3: [{ date: '2026-12-01', shift: 'DS', line: 'Cup1', pkg: 'Cup', plant: 'PF1', qty: 1000 }, { date: '2026-12-01', shift: 'NS', line: 'Cup1', pkg: 'Cup', plant: 'PF1', qty: 500 }],
        daily: [{ row: 1, date: '2026-12-01', shift: 'DS', sheet: 'CUP4', lineRaw: 'Cup1', received: 99999, code: null, description: null, order: null, toWarehouse: null }],
    };
    const total = JSON.stringify((0, report_1.buildReport)(inp, lines, { source: 'daily', year: 2026, month: 12 }));
    strict_1.default.ok(total.includes('1500'));
    strict_1.default.ok(!total.includes('99999'));
});
(0, node_test_1.default)('daily summary: production and NRFT grouped per day / line / shift', async () => {
    const { summarize } = await Promise.resolve().then(() => __importStar(require('./summary')));
    const lines = (0, lines_1.mergeRegistry)([]);
    const base = { row: 0, docCode: null, market: null, irNo: null, reportDate: null, reportShift: null, checkpoint: null, productCode: null, shotCode: null, holdQty: null, problem: null, detail: null, cause: null, status: null };
    const inp = {
        sap: [], daily: [], targets: {}, label: [], load: [],
        f3: [{ date: '2026-12-01', shift: 'DS', line: 'Cup1', pkg: 'Cup', plant: 'PF1', qty: 1000 }, { date: '2026-12-01', shift: 'DS', line: 'Cup1', pkg: 'Cup', plant: 'PF1', qty: 500 }],
        pd: [{ ...base, nrft: 'Y', plant: 'PF1', prodDate: '2026-12-01', prodShift: 'DS', nrftQty: 30, line: 'Cup1', pkg: 'Cup' }, { ...base, nrft: 'N', plant: 'PF1', prodDate: '2026-12-01', prodShift: 'DS', nrftQty: 99, line: 'Cup1', pkg: 'Cup' }],
    };
    const rows = summarize(inp, lines);
    strict_1.default.deepEqual(rows.map((r) => [r.kind, r.day, r.line, r.shift, r.qty, r.n]), [['f3', '2026-12-01', 'Cup1', 'DS', 1500, 2], ['pd', '2026-12-01', 'Cup1', 'DS', 30, 1]]);
});
(0, node_test_1.default)('report: production rows from the summary give the same numbers as the sheet rows', () => {
    const lines = (0, lines_1.mergeRegistry)([]);
    const f3 = [{ date: '2026-12-01', shift: 'DS', line: 'Cup1', pkg: 'Cup', plant: 'PF1', qty: 1000 }, { date: '2026-12-01', shift: 'NS', line: 'Cup1', pkg: 'Cup', plant: 'PF1', qty: 500 }];
    const base = { pd: [], label: [], load: [], sap: [], daily: [], targets: {} };
    const a = (0, report_1.buildReport)({ ...base, f3 }, lines, { source: 'daily', year: 2026, month: 12 });
    const b = (0, report_1.buildReport)({ ...base, prodF3: [{ date: '2026-12-01', plant: 'PF1', pkg: 'Cup', qty: 1500, n: 2 }] }, lines, { source: 'daily', year: 2026, month: 12 });
    strict_1.default.deepEqual(b.kpi, a.kpi);
    strict_1.default.deepEqual(b.monthly, a.monthly);
    strict_1.default.deepEqual(b.daily, a.daily);
    strict_1.default.equal(b.productionRows, a.productionRows);
});
(0, node_test_1.default)('rev.2 (from 01-2027): 36 columns in the order of the Excel, no Plant / Raw mat / batch', () => {
    strict_1.default.equal((0, f3DailyPlan_1.f3ColsOf)('2026-12'), f3DailyPlan_1.F3_COLS);
    strict_1.default.equal((0, f3DailyPlan_1.f3ColsOf)('2027-01'), f3DailyPlan_1.F3_COLS_REV2);
    strict_1.default.equal((0, f3DailyPlan_1.f3Month)('01-2027'), '2027-01');
    strict_1.default.equal((0, f3DailyPlan_1.f3Month)('x'), null);
    const names = f3DailyPlan_1.F3_COLS_REV2.map((c) => c.name);
    strict_1.default.equal(names.length, 36);
    strict_1.default.equal(new Set(names.map((n) => n.toLowerCase())).size, 36);
    strict_1.default.deepEqual(names.slice(0, 8), ['DATE', 'SHIFT', 'PKG. TYPE', 'LINE', 'DOC No.', 'PRODUCT CODE', 'QUANTITY', 'Max F/W']);
    strict_1.default.ok(f3DailyPlan_1.F3_REMOVED.every((n) => !names.includes(n)));
    // every old column is kept (same name or renamed) or removed on purpose; the new ones are DOC No. and the CK column
    const kept = f3DailyPlan_1.F3_COLS.filter((c) => !f3DailyPlan_1.F3_REMOVED.includes(c.name)).map((c) => f3DailyPlan_1.F3_RENAMED[c.name] ?? c.name);
    strict_1.default.ok(kept.every((n) => names.includes(n)));
    strict_1.default.equal(names.filter((n) => !kept.includes(n)).length, 2);
    strict_1.default.ok((0, f3DailyPlan_1.isOldF3Form)(f3DailyPlan_1.F3_COLS.map((c) => c.name)));
    strict_1.default.ok(!(0, f3DailyPlan_1.isOldF3Form)(names));
    strict_1.default.ok(!(0, f3DailyPlan_1.isOldF3Form)([...f3DailyPlan_1.F3_COLS.map((c) => c.name), 'x']));
});
(0, node_test_1.default)('rev.2: the plant of a row comes from its line in "Line / PKG"', () => {
    const f3 = (0, f3DailyPlan_1.parseF3)([{ DATE: '2027-01-04', SHIFT: 'DS', LINE: 'Cup6', 'PKG. TYPE': 'Cup', QUANTITY: 700 }, { DATE: '2027-01-04', SHIFT: 'DS', LINE: 'Cup1', 'PKG. TYPE': 'Cup', QUANTITY: 300 }]);
    strict_1.default.deepEqual(f3.map((r) => [r.line, r.pkg, r.plant, r.qty]), [['Cup6', 'Cup', null, 700], ['Cup1', 'Cup', null, 300]]);
    const base = { pd: [], label: [], load: [], sap: [], daily: [], targets: {}, f3 };
    strict_1.default.deepEqual((0, report_1.enrich)(base, (0, lines_1.mergeRegistry)([])).dailyProd.map((r) => r.plant), ['PF2', 'PF1']);
    // the owner moves Cup1 to PF2 in the file "Line / PKG"
    strict_1.default.deepEqual((0, report_1.enrich)(base, (0, lines_1.mergeRegistry)([{ id: -1, name: 'Cup1', typeId: null, plantId: 2, pkg: 'Cup' }])).dailyProd.map((r) => r.plant), ['PF2', 'PF2']);
});
(0, node_test_1.default)('rev.2 PDF: every column has an id and a width, the heading spans add up, the table fits A4 landscape', () => {
    const t = (0, f3Template_1.buildF3Template)('s', Object.fromEntries(f3DailyPlan_1.F3_COLS_REV2.map((c) => [c.name, `id-${c.name}`])));
    const b = t.blocks[0];
    strict_1.default.ok(b.columns.every((c) => c.columnId));
    strict_1.default.equal(f3Template_1.F3_WIDTHS.length, 36);
    strict_1.default.equal(b.headerGroups[0].reduce((n, g) => n + g.span, 0), 36);
    strict_1.default.ok(f3Template_1.F3_WIDTHS.reduce((n, w) => n + (w ?? 0), 0) < 289 - 20);
});
(0, node_test_1.default)('the files of a year are found by their name MM-YYYY', () => {
    const like = f3Read_1.F3_DEF.yearLike(2027);
    const re = new RegExp(`^${like.replace(/_/g, '.')}$`);
    strict_1.default.ok(re.test((0, f3DailyPlan_1.f3File)('2027-01')));
    strict_1.default.ok(!re.test((0, f3DailyPlan_1.f3File)('2026-12')));
});
//# sourceMappingURL=f3Daily.test.js.map