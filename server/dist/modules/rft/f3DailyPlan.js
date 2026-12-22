"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.F3_COLS = exports.F3_FILE_LIKE = exports.f3File = exports.F3_SHEET = exports.F3_FOLDER = void 0;
exports.qtyOf = qtyOf;
exports.parseF3 = parseF3;
/**
 * "ยอดผลิตรายวัน F3QCPF02": the daily production of the QC form F3QCPF02 typed into DocHUB (owner's request 2026-12-22).
 * Folder (outermost) › <ปี> › <เดือน> › file "F3QCPF02 <ปี>-<MM>" › ONE sheet, one row per product per line per shift, columns as the form.
 * Pure helpers (no database); f3Daily.ts makes the folders / files, routes.ts reads the rows.
 */
const lines_1 = require("./lines");
exports.F3_FOLDER = 'ยอดผลิตรายวัน F3QCPF02';
exports.F3_SHEET = 'ยอดผลิตรายวัน F3QCPF02';
/** file name = MM-YYYY (owner's request 2026-12-22); the folder name already says F3QCPF02. ym = "2026-12" */
const f3File = (ym) => `${ym.slice(5, 7)}-${ym.slice(0, 4)}`;
exports.f3File = f3File;
exports.F3_FILE_LIKE = '__-____';
/** the 37 columns of the form F3QCPF02 (sheet "Sheet1", header row 6), in the same order and with the same names */
exports.F3_COLS = [
    { name: 'DATE', type: 'date', width: 120, required: true },
    { name: 'SHIFT', type: 'select', width: 80, options: ['DS', 'NS'], required: true },
    { name: 'PRODUCT CODE', type: 'varchar', width: 150 },
    { name: 'Packaging', type: 'select', width: 110, options: ['Cup', 'Can', 'Pouch'], role: 'pkg' },
    { name: 'Line', type: 'select', width: 140, required: true, role: 'line' },
    { name: 'Plant', type: 'select', width: 90, options: ['PF1', 'PF2'], role: 'plant' },
    { name: 'Raw mat', type: 'varchar', width: 130 },
    { name: 'QUANTITY (CAN)', type: 'float', width: 130, role: 'qty' },
    ...['FW TARGET', 'FW AVG.', 'FW RANGE MIN', 'FW RANGE MAX', 'NW TARGET', 'NW AVG.', 'NW RANGE MIN', 'NW RANGE MAX', 'GRAVY TARGET', 'GRAVY AVG', 'GRAVY MIN', 'GRAVY MAX']
        .map((name) => ({ name, type: 'float', width: 100 })),
    { name: 'CAN SIZE', type: 'varchar', width: 100 },
    { name: 'MATERIAL / BATCH NUMBER', type: 'varchar', width: 200 },
    { name: 'REMARK', type: 'varchar', width: 200 },
    { name: 'Customer', type: 'varchar', width: 130 },
    ...['Max F/W', 'FILL WEIGHT', 'GRAVY WEIGHT ตอน 1', 'GRAVY WEIGHT ตอน 2', 'TOPPING TARGET', 'TOPPING AVG.', 'TOPPING RANGE MIN', 'TOPPING RANGE MAX', 'ชิ้นใหญ่ TARGET', 'ชิ้นใหญ่ AVG.', 'ชิ้นใหญ่ MIN', 'ชิ้นใหญ่ MAX']
        .map((name) => ({ name, type: 'float', width: 100 })),
    { name: 'CHECKED BY', type: 'varchar', width: 130 },
];
/** QUANTITY: blank, "*" or any text = 0 (owner's rule); numbers may carry thousands commas */
function qtyOf(v) {
    if (typeof v === 'number')
        return Number.isFinite(v) ? v : 0;
    const s = String(v ?? '').replace(/[,\s]/g, '');
    if (!s || s === '*')
        return 0;
    const n = Number(s);
    return Number.isFinite(n) ? n : 0;
}
const text = (v) => { const s = String(v ?? '').trim(); return s || null; };
const plantOf = (v) => { const s = String(v ?? '').trim().toUpperCase(); return s === 'PF1' || s === 'PF2' ? s : null; };
/** rows of the sheet as objects keyed by the header (sheetObjects) → one row per record; empty rows (no date and no quantity) are left out */
function parseF3(rows) {
    const out = [];
    for (const o of rows) {
        const date = o['DATE'] ? String(o['DATE']).slice(0, 10) : null;
        const qty = qtyOf(o['QUANTITY (CAN)'] ?? o['QUANTITY']);
        const line = text(o['Line']);
        if (!date && !line && !qty)
            continue;
        out.push({ date, shift: text(o['SHIFT']), line: line ?? '', pkg: (0, lines_1.normPkg)(text(o['Packaging'])), plant: plantOf(o['Plant']), qty });
    }
    return out;
}
//# sourceMappingURL=f3DailyPlan.js.map