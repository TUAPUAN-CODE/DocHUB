"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const widgetData_1 = require("./widgetData");
(0, node_test_1.test)('daySpan: every day of the date filter, labelled 1, 2, 3 …', () => {
    const days = (0, widgetData_1.daySpan)(['2026-12-02', '2026-12-05'], [{ columnId: 'D', op: 'between', value: '2026-12-01', value2: '2026-12-08' }], 'd');
    strict_1.default.equal(days.length, 8);
    strict_1.default.deepEqual((0, widgetData_1.dayLabels)(days), ['1', '2', '3', '4', '5', '6', '7', '8']);
});
(0, node_test_1.test)('daySpan: no date filter = first to last day of the data; two months get d/m; blanks are not days', () => {
    const days = (0, widgetData_1.daySpan)(['2026-12-01', '(ว่าง)', '2026-11-29'], [], 'd');
    strict_1.default.deepEqual(days, ['2026-11-29', '2026-11-30', '2026-12-01']);
    strict_1.default.deepEqual((0, widgetData_1.dayLabels)(days), ['29/11', '30/11', '1/12']);
});
(0, node_test_1.test)('daySpan: nothing to show, and a very long range keeps the latest days', () => {
    strict_1.default.deepEqual((0, widgetData_1.daySpan)([], [], 'd'), []);
    const long = (0, widgetData_1.daySpan)(['2020-01-01', '2026-12-08'], [], 'd');
    strict_1.default.equal(long.length, 93);
    strict_1.default.equal(long[long.length - 1], '2026-12-08');
});
(0, node_test_1.test)('dayLabels: full = DD/MM/YYYY for every day', () => {
    strict_1.default.deepEqual((0, widgetData_1.dayLabels)(['2026-12-05', '2026-12-06'], true), ['05/12/2026', '06/12/2026']);
});
//# sourceMappingURL=widgetData.test.js.map