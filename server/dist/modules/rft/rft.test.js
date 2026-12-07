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
const parse_1 = require("./parse");
const metrics_1 = require("./metrics");
const model_1 = require("./model");
const book = (aoa) => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'Sheet1');
    return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
};
(0, node_test_1.default)('dates and file names', () => {
    strict_1.default.equal((0, parse_1.toIsoDate)('16/11/2026'), '2026-11-16');
    strict_1.default.equal((0, parse_1.toIsoDate)('2026-02-11 00:00:00'), '2026-02-11');
    strict_1.default.deepEqual((0, parse_1.periodOfFileName)('NRFT24-2-PF2 01-29 Feb.xlsx'), { year: 2024, month: 2 });
    strict_1.default.deepEqual((0, parse_1.periodOfFileName)('Product Quantity2026-11-SAP (1).xlsx'), { year: 2026, month: 11 });
    strict_1.default.equal((0, parse_1.periodOfFileName)('hello.xlsx'), null);
    strict_1.default.equal((0, model_1.normShift)('D/S'), 'DS');
    strict_1.default.equal((0, model_1.pkgOfMaterial)('22AOF822R45XRPEV00'), 'Pouch'); // 12th char X
});
(0, node_test_1.default)('IR line layout: blank leading columns, 2nd header line skipped', () => {
    const buf = book([
        [null, null, 'SPR?', 'NRFT?', 'หมายเลข IR', 'โรง', 'วันผลิต', 'กะผลิต', 'วันรายงาน', 'โค๊ตผลิตภัณฑ์*', 'จำนวน', 'จำนวน2'],
        [null, null, null, null, null, null, null, null, null, null, 'กันของ', '(NRFT)'],
        [null, null, null, 'y', 'TSL-261102-009', 'PF 1', '2026-11-02', 'D/S', '2026-11-02', '2JCCX822R2DB3PWM00', 1720, 149],
    ]);
    const r = (0, parse_1.parseIrLine)(buf);
    strict_1.default.equal(r.length, 1);
    strict_1.default.deepEqual([r[0].nrft, r[0].plant, r[0].prodShift, r[0].holdQty, r[0].nrftQty, r[0].pkg], ['Y', 'PF1', 'DS', 1720, 149, 'Sachet']);
});
(0, node_test_1.default)('WH layout and SAP layout', () => {
    const wh = (0, parse_1.parseIrWh)(book([
        ['NRFT ?', 'โรงผลิต\n(Plant)', 'วันที่ออกรายงาน', 'จำนวน Rework', 'หมายเลข IR#\n(IR# Number)'],
        [null, null, null, null, null],
        ['Y', 'PF2', '2024-08-01', 17515, 'T-WH-A679/24'],
    ]));
    strict_1.default.deepEqual([wh.length, wh[0].plant, wh[0].rework, wh[0].irNo], [1, 'PF2', 17515, 'T-WH-A679/24']);
    const sap = (0, parse_1.parseSap)(book([
        ['Posting Date', 'Material', 'Quantity', 'Plant', 'PKG'],
        ['2026-11-16', '22AOF822R45XRPEV00', 3025, 'PF1', 'Pouch'],
        [null, null, null, null, null],
    ]));
    strict_1.default.equal(sap.length, 1);
    strict_1.default.equal(sap[0].quantity, 3025);
});
(0, node_test_1.default)('%RFT = 1 - (NRFT PD + NRFT label) / production, by plant and month', () => {
    const sap = (0, parse_1.parseSap)(book([
        ['Posting Date', 'Material', 'Quantity', 'Plant', 'PKG'],
        ['2026-11-02', 'x', 1000, 'PF1', 'Cup'], ['2026-11-03', 'x', 1000, 'PF1', 'Cup'], ['2026-11-03', 'x', 500, 'PF2', 'Can'],
    ]));
    const pd = [{ nrft: 'Y', prodDate: '2026-11-02', plant: 'PF1', pkg: 'Cup', nrftQty: 20 }];
    const label = [{ nrft: 'Y', reportDate: '2026-11-03', plant: 'PF1', pkg: 'Cup', rework: 30 }];
    const load = [{ nrft: 'Y', reportDate: '2026-11-03', plant: 'PF1', pkg: 'Cup', rework: 100 }];
    const prod = (0, metrics_1.sapToProd)(sap);
    const pf1 = (0, metrics_1.computeRft)(prod, pd, label, load, { plant: 'PF1' });
    strict_1.default.equal(pf1.production, 2000);
    strict_1.default.equal(pf1.nrftTotal, 50);
    strict_1.default.equal(pf1.rftPct, 1 - 50 / 2000);
    strict_1.default.equal(pf1.rftWhPct, 1 - 100 / 2000);
    strict_1.default.equal((0, metrics_1.computeRft)(prod, pd, label, load, { plant: 'PF2' }).rftPct, 1);
    const day = (0, metrics_1.rftSeries)(prod, pd, label, load, 'day', { plant: 'PF1' });
    strict_1.default.deepEqual(day.map((d) => [d.bucket, d.production, d.nrftTotal]), [['2026-11-02', 1000, 20], ['2026-11-03', 1000, 30]]);
    strict_1.default.equal((0, metrics_1.rftSeries)(prod, pd, label, load, 'month')[0].production, 2500);
});
//# sourceMappingURL=rft.test.js.map