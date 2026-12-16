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
const node_test_1 = __importDefault(require("node:test"));
const strict_1 = __importDefault(require("node:assert/strict"));
const XLSX = __importStar(require("xlsx"));
const diagnose_1 = require("./diagnose");
const parse_1 = require("./parse");
const lines_1 = require("./lines");
const book = (sheets) => {
    const wb = XLSX.utils.book_new();
    for (const [n, aoa] of Object.entries(sheets))
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), n);
    return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
};
const lines = new lines_1.LineRegistry();
const find = (r, code) => r.issues.find((i) => i.code === code);
(0, node_test_1.default)('line names: any spelling reaches the registered line, typos are suggested, never guessed', () => {
    strict_1.default.equal((0, lines_1.lineKey)('CAN - F.'), 'canf');
    strict_1.default.equal(lines.resolve('can  f').line?.name, 'Can F');
    strict_1.default.equal(lines.resolve('Cup14').line?.name, 'Cup 14');
    strict_1.default.equal(lines.resolve('AUTO E').plant, 'PF2');
    strict_1.default.equal(lines.resolve('F', 'Can').how, 'hint');
    strict_1.default.equal(lines.resolve('F', 'Can').line?.name, 'Can F');
    const typo = lines.resolve('Pouch Spuot 1');
    strict_1.default.equal(typo.how, 'none'); // 2 edits: not guessed
    strict_1.default.equal(lines.resolve('Can Q').how, 'none'); // Can P is a real, different line: never suggested
    const near = lines.resolve('Pouch Spout1x');
    strict_1.default.equal(near.how, 'near');
    strict_1.default.equal(near.suggestion?.name, 'Pouch Spout 1');
    strict_1.default.equal(near.line, null);
    strict_1.default.equal(lines.resolve('Sachet').line?.name, 'Pouch Sachet'); // short names used in the IR logs
    strict_1.default.equal(lines.resolve('SPOUT2').line?.name, 'Pouch Spout 2');
    strict_1.default.equal(lines.resolve('Spout').how, 'group');
    strict_1.default.equal(lines.resolve('Spout').pkg, 'Spout');
    strict_1.default.equal(lines.resolve('Sachet').pkg, 'Sachet');
    strict_1.default.equal(lines.resolve('Big Spout').pkg, 'Spout');
    strict_1.default.equal(lines.resolve('Auto A').pkg, 'Pouch');
    strict_1.default.equal(lines.resolve('FREEZE DRY').line?.name, 'FD');
    strict_1.default.equal(lines.resolve('FD').pkg, 'Pouch'); // Freeze Dry counts as Pouch
    strict_1.default.equal(lines.resolve('Dollop').pkg, 'Pouch');
    strict_1.default.equal(lines.resolve('S achet').line?.name, 'Pouch Sachet');
    strict_1.default.equal(lines.resolve('Dollop').plant, 'PF2'); // owner's list: FD / Big Spout / Pouch Jerky / Dollop = PF2
    strict_1.default.equal(lines.resolve('FD').plant, 'PF2');
    strict_1.default.equal(lines.resolve('Big Spout').plant, 'PF2');
    strict_1.default.equal(lines.resolve('Pouch Jerky').plant, 'PF2');
    strict_1.default.equal(lines.resolve('Pouch PF3').line?.name, 'Pouch PF2');
    strict_1.default.equal(lines.resolve('Pouch PF3').plant, 'PF2');
    strict_1.default.equal(lines.resolve('').how, 'empty');
});
(0, node_test_1.default)('a file that is not Excel is an error report, not a crash', () => {
    const r = (0, diagnose_1.checkFile)(Buffer.from('hello, not a workbook'), 'NRFT2026-11-PF1.xlsx', 'ir_line', { lines });
    strict_1.default.equal(r.status, 'error');
    strict_1.default.ok(find(r, 'file_open') || find(r, 'no_header'));
});
(0, node_test_1.default)('wrong sheet first: the sheet with the header is used and the others are listed', () => {
    const head = ['NRFT?', 'หมายเลข IR', 'โรง', 'วันผลิต', 'กะผลิต', 'วันรายงาน', 'โค๊ตผลิตภัณฑ์*', 'จำนวน', 'จำนวน2', 'ไลน์'];
    const buf = book({ Cover: [['รายงาน']], Data: [head, [null, null, null, null, null, null, null, 'กันของ', '(NRFT)'], ['Y', 'TSL-261102-001', 'PF1', '2026-11-02', 'DS', '2026-11-02', '2JCCX822R2DB3PWM00', 100, 10, 'Can F']] });
    const r = (0, diagnose_1.checkFile)(buf, 'NRFT2026-11-PF1.xlsx', 'ir_line', { lines });
    strict_1.default.equal(r.usedSheet, 'Data');
    strict_1.default.equal(r.rowsKept, 1);
    strict_1.default.equal(r.status, 'ok');
    strict_1.default.deepEqual(r.sheets.map((s) => [s.name, s.used]), [['Cover', false], ['Data', true]]);
    strict_1.default.ok(find(r, 'sheet_not_first'));
});
(0, node_test_1.default)('no header anywhere: tells what the sheets hold', () => {
    const r = (0, diagnose_1.checkFile)(book({ A: [['x', 'y'], [1, 2]] }), 'NRFT2026-11-PF1.xlsx', 'ir_line', { lines });
    strict_1.default.equal(r.status, 'error');
    const i = find(r, 'no_header');
    strict_1.default.match(i.hint ?? '', /A: x \| y/);
});
(0, node_test_1.default)('row problems are grouped with counts, Excel row numbers and examples', () => {
    const head = ['NRFT?', 'หมายเลข IR', 'โรง', 'วันผลิต', 'กะผลิต', 'วันรายงาน', 'โค๊ตผลิตภัณฑ์*', 'จำนวน', 'จำนวน2', 'ไลน์'];
    const ok = '2JCCX822R2DB3PWM00';
    const buf = book({ S: [
            [null], head, [null, null, null, null, null, null, null, 'กันของ', '(NRFT)'],
            ['Y', 'TSL-261102-001', 'PF1', '2026-11-02', 'DS', '2026-11-02', ok, 100, 10, 'Can F'],
            ['Y', 'TSL-261102-002', 'PF1', 'ไม่ใช่วันที่', 'DS', '2026-11-02', ok, 100, 10, 'Can F'], // row 5: unreadable date
            ['Y', 'TSL-261102-003', 'PF2', '2026-11-03', 'DS', '2026-11-02', ok, 100, 10, 'Can Q'], // row 6: PF2 in a PF1 file + unknown line
            ['Y', 'TSL-261102-004', 'PF1', '2026-10-31', 'DS', '2026-11-02', '2JCCX822R2DB', 100, 0, 'Cup14'], // row 7: 12th char 'B' not in table? + other month + NRFT qty 0
            ['Y', 'TSL-261102-001', 'PF1', '2026-11-02', 'DS', '2026-11-02', ok, 100, 10, 'Can F'], // row 8: duplicate IR
        ] });
    const r = (0, diagnose_1.checkFile)(buf, 'NRFT2026-11-PF1.xlsx', 'ir_line', { lines });
    strict_1.default.equal(r.status, 'warn');
    strict_1.default.equal(r.rowsKept, 5);
    strict_1.default.deepEqual(find(r, 'date_prod').examples.map((e) => e.row), [5]);
    strict_1.default.equal(find(r, 'plant_vs_file').examples[0].row, 6);
    strict_1.default.equal(find(r, 'line_unknown').examples[0].value, 'Can Q');
    strict_1.default.equal(find(r, 'nrft_qty').examples[0].row, 7);
    strict_1.default.equal(find(r, 'nrft_qty').severity, 'info');
    strict_1.default.equal(find(r, 'ir_dup').examples[0].row, 8);
    strict_1.default.equal(find(r, 'date_out_วันผลิต').severity, 'info');
});
(0, node_test_1.default)('SAP: rows without date / quantity are explained one by one', () => {
    const buf = book({ S: [
            ['Posting Date', 'Material', 'Quantity', 'Plant', 'PKG'],
            ['2026-11-02', '22AOF822R45XRPEV00', 10, 'PF1', 'Pouch'],
            ['xx', '22AOF822R45XRPEV00', 10, 'PF1', 'Pouch'],
            ['2026-11-03', '22AOF822R45XRPEV00', 'abc', 'PF1', 'Pouch'],
            ['2026-11-04', '22AOF822R45XRPEV00', -5, 'PF1', 'Pouch'],
        ] });
    const r = (0, diagnose_1.checkFile)(buf, 'Product Quantity2026-11-SAP.xlsx', 'sap', { lines });
    strict_1.default.equal(r.rowsRead, 4);
    strict_1.default.equal(r.rowsKept, 2);
    strict_1.default.equal(r.rowsSkipped, 2);
    strict_1.default.equal(find(r, 'sap_date').examples[0].row, 3);
    strict_1.default.equal(find(r, 'sap_qty').examples[0].row, 4);
    strict_1.default.ok(find(r, 'sap_negative'));
});
(0, node_test_1.default)('coverage: which month of which source has no file / has problems', () => {
    const mk = (file, kind, status, plant = null) => ({ file, kind, status, period: { year: 2026, month: +/-(\d\d)-/.exec(file)[1] }, plant });
    const c = (0, diagnose_1.coverage)([mk('NRFT2026-01-PF1.xlsx', 'ir_line', 'ok', 'PF1'), mk('NRFT2026-02-PF1.xlsx', 'ir_line', 'warn', 'PF1'), mk('IR-PD2026-01-x.xlsx', 'ir_wh', 'ok'), mk('NRFT2026-01-WH.xlsx', 'ir_wh', 'error'), mk('Product Quantity2026-01-SAP.xlsx', 'sap', 'ok')], 2026);
    const row = (k) => c.find((x) => x.key === k).months.map((m) => m.status);
    strict_1.default.deepEqual(row('pf1').slice(0, 3), ['ok', 'warn', 'missing']);
    strict_1.default.equal(row('pf2')[0], 'missing');
    strict_1.default.equal(row('label')[0], 'ok');
    strict_1.default.equal(row('load')[0], 'error');
    strict_1.default.equal(row('sap')[0], 'ok');
});
(0, node_test_1.default)('a DocHUB sheet (rows already read) is checked like a file; file names of the DocHUB tree give the month', () => {
    const head = ['NRFT?', 'หมายเลข IR', 'โรง', 'วันผลิต', 'กะผลิต', 'วันรายงาน', 'โค๊ตผลิตภัณฑ์*', 'จำนวน กันของ', 'จำนวน (NRFT)', 'ไลน์'];
    const r = (0, diagnose_1.checkSheets)([{ name: 'IR QC Line', firstRow: 0, rows: [head, ['Y', 'TSL-261102-001', 'PF1', '2026-11-02', 'DS', '2026-11-02', null, 10, 5, 'Sachet'], ['Y', 'TSL-261102-002', 'PF1', '2026-11-02', 'DS', '2026-11-02', null, 10, 5, 'Pouch PF9']] }], 'NRFT 2026-11 PF1', 'ir_line', { lines });
    strict_1.default.deepEqual([r.period, r.plant], [{ year: 2026, month: 11 }, 'PF1']);
    strict_1.default.equal(r.rowsKept, 2);
    strict_1.default.equal(find(r, 'line_unknown').examples[0].row, 3);
    strict_1.default.equal(find(r, 'code_empty').examples[0].row, 3); // unknown line + no code = no container type; Sachet row (2) is fine
    strict_1.default.deepEqual((0, parse_1.periodOfFileName)('IR Load 2026-03'), { year: 2026, month: 3 });
    strict_1.default.deepEqual((0, parse_1.periodOfFileName)('IR ปิดฉลาก 2026-03'), { year: 2026, month: 3 });
});
//# sourceMappingURL=diagnose.test.js.map