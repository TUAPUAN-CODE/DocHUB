"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const service_1 = require("./service");
const bootstrap_1 = require("../mdInPipe/bootstrap");
const get = (v) => (n) => (v[n] ?? null);
(0, node_test_1.test)('belt: x in a check column, สรุปผล NK or an MD Detect (NG) note fail the line', () => {
    strict_1.default.deepEqual((0, service_1.failures)('belt', get({ Fe: '✓', 'Non Fe': '✓', SUS: '-', 'สรุปผล': 'OK' })), []);
    strict_1.default.deepEqual((0, service_1.failures)('belt', get({ Fe: 'x', SUS: 'X', 'สรุปผล': 'NK' })), ['Fe = x', 'SUS = x', 'สรุปผล = NK']);
    strict_1.default.deepEqual((0, service_1.failures)('belt', get({ 'MD Detect (NG)': 'ลวด 2 mm' })), ['MD Detect (NG)']);
    strict_1.default.deepEqual((0, service_1.failures)('belt', get({ 'MD Detect (NG)': '-' })), []);
});
(0, node_test_1.test)('pipe: MD Reject / Object x fail; belt-only columns are ignored', () => {
    strict_1.default.deepEqual((0, service_1.failures)('pipe', get({ 'MD Reject': 'x', 'สรุปผล': 'NK', Object: '✓' })), ['MD Reject = x']);
});
(0, node_test_1.test)('the in-pipe form keeps every check column it is judged by, and the belt-only ones are the ones removed', () => {
    for (const c of service_1.CHECK_COLUMNS.pipe)
        strict_1.default.ok(bootstrap_1.LINE_ORDER.includes(c), c);
    for (const c of service_1.CHECK_COLUMNS.pipe)
        strict_1.default.ok(!bootstrap_1.REMOVED_LINE_COLUMNS.includes(c), c);
    strict_1.default.ok(bootstrap_1.REMOVED_LINE_COLUMNS.includes(service_1.FORM_INFO.pipe.hasNot));
    strict_1.default.ok(bootstrap_1.LINE_ORDER.includes(service_1.FORM_INFO.pipe.has));
});
(0, node_test_1.test)('cellValue reads each stored type', () => {
    const base = { value_text: null, value_int: null, value_float: null, value_day: null, value_bool: null, value_json: null };
    strict_1.default.equal((0, service_1.cellValue)({ ...base, data_type: 'select', value_text: 'x' }), 'x');
    strict_1.default.deepEqual((0, service_1.cellValue)({ ...base, data_type: 'multi_select', value_json: '["F0","F3"]' }), ['F0', 'F3']);
    strict_1.default.equal((0, service_1.cellValue)({ ...base, data_type: 'date', value_day: '2026-12-01' }), '2026-12-01');
    strict_1.default.equal((0, service_1.cellValue)({ ...base, data_type: 'float', value_float: 1.5 }), 1.5);
    strict_1.default.equal((0, service_1.cellValue)({ ...base, data_type: 'multi_select', value_json: 'bad' }), null);
});
(0, node_test_1.test)('build: one row per line, header doc no + date fallback, empty lines dropped, newest first', () => {
    const columns = [service_1.DATE_COL, 'เวลา', 'Fe'];
    const idx = new Map(columns.map((n, i) => [n, i]));
    const fileOf = new Map([['s1', { fileId: 'f1', fileName: 'A' }], ['s2', { fileId: 'f2', fileName: 'B' }]]);
    const head = new Map([['f1', { docNo: 'MD-1', day: '2026-12-01' }], ['f2', { docNo: 'MD-2', day: '2026-12-02' }]]);
    const c = (row, sheet, name, type, v) => ({ row_id: row, sheet_id: sheet, row_order: 0, column_name: name, data_type: type, value_text: null, value_int: null, value_float: null, value_day: null, value_bool: null, value_json: null, ...v });
    const out = (0, service_1.build)('belt', columns, idx, [
        c('r1', 's1', 'เวลา', 'varchar', { value_text: '08.00' }), c('r1', 's1', 'Fe', 'select', { value_text: 'x' }),
        c('r2', 's2', service_1.DATE_COL, 'date', { value_day: '2026-12-02' }), c('r2', 's2', 'Fe', 'select', { value_text: '✓' }),
        c('r3', 's2', null, 'varchar', {}),
    ], fileOf, head);
    strict_1.default.equal(out.rows.length, 2);
    strict_1.default.equal(out.documents, 2);
    strict_1.default.deepEqual(out.rows.map((r) => [r.id, r.docNo, r.day, r.ng]), [['r2', 'MD-2', '2026-12-02', []], ['r1', 'MD-1', '2026-12-01', ['Fe = x']]]);
    strict_1.default.equal(out.rows[1].cells[0], '2026-12-01');
});
//# sourceMappingURL=mdAnalysis.test.js.map