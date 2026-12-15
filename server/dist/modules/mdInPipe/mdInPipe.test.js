"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const bootstrap_1 = require("./bootstrap");
const template_1 = require("./template");
const ids = {
    headSheetId: 'h', linesSheetId: 'l',
    head: Object.fromEntries(Object.values(template_1.HEAD_COLUMNS).map((n, i) => [n, `h${i}`])),
    lines: Object.fromEntries(template_1.LINE_COLUMNS.map(([n], i) => [n, `l${i}`])),
};
const tpl = (0, template_1.buildMdInPipeTemplate)(ids);
const table = tpl.blocks.find((b) => b.type === 'table');
(0, node_test_1.test)('F3QCPFB7 layout: A4 portrait, one page per document, the doc number of the Excel form', () => {
    strict_1.default.equal(tpl.page.size, 'A4');
    strict_1.default.equal(tpl.page.orientation, 'portrait');
    strict_1.default.equal(tpl.mode, 'perRow');
    strict_1.default.equal(tpl.perRow.sheetId, 'h');
    strict_1.default.equal(table.sheetId, 'l');
    strict_1.default.equal(table.minRows, template_1.MD_IN_PIPE.lineRows);
    strict_1.default.ok(JSON.stringify(tpl).includes('หมายเลขเอกสาร: F3QCPFB7'));
    strict_1.default.ok(JSON.stringify(tpl).includes('DAILY METAL IN PIPE DETECTOR SENSITIVITY TEST REPORT'));
});
(0, node_test_1.test)('table: group headers cover exactly the columns, widths fit the 198 mm line, every column has its id', () => {
    const n = table.columns.length;
    strict_1.default.equal(n, template_1.LINE_COLUMNS.length);
    for (const row of table.headerGroups)
        strict_1.default.equal(row.reduce((a, g) => a + g.span, 0), n);
    const fixed = table.columns.reduce((a, c) => a + (c.widthMm ?? 0), 0);
    strict_1.default.ok(fixed <= 198 - 15, `fixed widths ${fixed} mm leave less than 15 mm for the rest`);
    strict_1.default.equal(table.columns.filter((c) => !c.widthMm).length, 1);
    for (const c of table.columns)
        strict_1.default.ok(c.columnId);
});
(0, node_test_1.test)('the belt-only columns are not in the in-pipe table; MD Reject and Remark are', () => {
    const names = template_1.LINE_COLUMNS.map((c) => c[0]);
    for (const r of bootstrap_1.REMOVED_LINE_COLUMNS)
        strict_1.default.ok(!names.includes(r), r);
    strict_1.default.ok(names.includes('MD Reject') && names.includes('Remark') && names.includes('Object'));
});
(0, node_test_1.test)('column order covers the date / shift / machine of the header copy and every printed column; the form asks all but those three', () => {
    for (const [n] of template_1.LINE_COLUMNS)
        strict_1.default.ok(bootstrap_1.LINE_ORDER.includes(n), n);
    strict_1.default.deepEqual(bootstrap_1.LINE_ORDER.slice(0, 3), ['วันที่ (Date)', 'กะ (Shift)', 'หมายเลขเครื่อง']);
    strict_1.default.ok(!bootstrap_1.FORM_COLUMNS.includes('หมายเลขเครื่อง'));
    strict_1.default.equal(bootstrap_1.FORM_COLUMNS.length, template_1.LINE_COLUMNS.length);
});
(0, node_test_1.test)('a missing column is reported, not silently dropped', () => {
    strict_1.default.throws(() => (0, template_1.buildMdInPipeTemplate)({ ...ids, lines: { ...ids.lines, Remark: '' } }), /Remark/);
    strict_1.default.throws(() => (0, template_1.buildMdInPipeTemplate)({ ...ids, head: { ...ids.head, [template_1.HEAD_COLUMNS.date]: '' } }), /วันที่/);
});
//# sourceMappingURL=mdInPipe.test.js.map