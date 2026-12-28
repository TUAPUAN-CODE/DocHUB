"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isOldF3Form = exports.f3Month = exports.f3ColsOf = exports.F3_REMOVED = exports.F3_RENAMED = exports.F3_COLS_REV2 = exports.F3_REV2_FROM = exports.F3_CK = exports.F3_COLS = exports.F3_FILE_LIKE = exports.f3File = exports.F3_SHEET = exports.F3_FOLDER = void 0;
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
/** the 37 columns of the form before rev.2 (files up to 12-2026): same order and names as the Excel of that time */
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
const num = (name) => ({ name, type: 'float', width: 100 });
/** the long heading of the form for the chicken raw materials */
exports.F3_CK = 'กรณีมี Raw mat อกไก่, สันในไก่, น่องไก่, TOPPING ไก่ให้ระบุคำว่า CK ลงในช่องด้านล่าง';
/** first month of the form F3QCPF02 rev.2 (F3QCPF02-2-04/01/27, in use from 04/01/27) — owner's decision 2026-12-28 */
exports.F3_REV2_FROM = '2027-01';
/** the 36 columns of rev.2, in the order and with the names of the Excel. No Plant column: the plant of a row comes from its LINE in "Line / PKG" */
exports.F3_COLS_REV2 = [
    { name: 'DATE', type: 'date', width: 120, required: true },
    { name: 'SHIFT', type: 'select', width: 80, options: ['DS', 'NS'], required: true },
    { name: 'PKG. TYPE', type: 'select', width: 110, options: ['Cup', 'Can', 'Pouch'], role: 'pkg' },
    { name: 'LINE', type: 'select', width: 140, required: true, role: 'line' },
    { name: 'DOC No.', type: 'varchar', width: 110 },
    { name: 'PRODUCT CODE', type: 'varchar', width: 150 },
    { name: 'QUANTITY', type: 'float', width: 130, role: 'qty' },
    ...['Max F/W', 'FW TARGET', 'FW AVG.', 'FW MIN', 'FW MAX', 'TARGET NW', 'AVG. NW', 'NW MIN', 'NW MAX', 'GRAVY TARGET', 'GRAVY AVG', 'GRAVY MIN', 'GRAVY MAX',
        'FILL WEIGHT', 'GRAVY WEIGHT ตอน 1', 'GRAVY WEIGHT ตอน 2', 'TOPPING TARGET', 'TOPPING AVG.', 'TOPPING RANGE MIN', 'TOPPING RANGE MAX',
        'ชิ้นใหญ่ TARGET', 'ชิ้นใหญ่ AVG.', 'ชิ้นใหญ่ MIN', 'ชิ้นใหญ่ MAX'].map(num),
    { name: 'CAN SIZE', type: 'varchar', width: 100 },
    { name: 'CUSTOMER', type: 'varchar', width: 130 },
    { name: 'REMARK', type: 'varchar', width: 200 },
    { name: exports.F3_CK, type: 'varchar', width: 220 },
    { name: 'CHECKED BY', type: 'varchar', width: 130 },
];
/** old heading → heading of rev.2 (the other columns keep their name); a file made with the old form is changed in place so typed values stay */
exports.F3_RENAMED = {
    Packaging: 'PKG. TYPE', Line: 'LINE', 'QUANTITY (CAN)': 'QUANTITY', Customer: 'CUSTOMER',
    'FW RANGE MIN': 'FW MIN', 'FW RANGE MAX': 'FW MAX', 'NW TARGET': 'TARGET NW', 'NW AVG.': 'AVG. NW', 'NW RANGE MIN': 'NW MIN', 'NW RANGE MAX': 'NW MAX',
};
/** not on the form of rev.2: hidden (soft delete), never erased */
exports.F3_REMOVED = ['Plant', 'Raw mat', 'MATERIAL / BATCH NUMBER'];
/** ym = "2027-01" */
const f3ColsOf = (ym) => (ym >= exports.F3_REV2_FROM ? exports.F3_COLS_REV2 : exports.F3_COLS);
exports.f3ColsOf = f3ColsOf;
/** "01-2027" → "2027-01" (null = not a month file) */
const f3Month = (file) => { const m = /^(\d{2})-(\d{4})$/.exec(file); return m ? `${m[2]}-${m[1]}` : null; };
exports.f3Month = f3Month;
/** true only when a sheet still is exactly the old form (a sheet somebody changed by hand is left alone) */
const isOldF3Form = (names) => names.length === exports.F3_COLS.length && exports.F3_COLS.every((c) => names.includes(c.name));
exports.isOldF3Form = isOldF3Form;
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
/** rows of the sheet (either form) as objects keyed by the header (sheetObjects) → one row per record; plant is null on rev.2 (report.ts takes it from the line); empty rows (no date and no quantity) are left out */
function parseF3(rows) {
    const out = [];
    for (const o of rows) {
        const date = o['DATE'] ? String(o['DATE']).slice(0, 10) : null;
        const qty = qtyOf(o['QUANTITY (CAN)'] ?? o['QUANTITY']);
        const line = text(o['LINE'] ?? o['Line']);
        if (!date && !line && !qty)
            continue;
        out.push({ date, shift: text(o['SHIFT']), line: line ?? '', pkg: (0, lines_1.normPkg)(text(o['PKG. TYPE'] ?? o['Packaging'])), plant: plantOf(o['Plant']), qty });
    }
    return out;
}
//# sourceMappingURL=f3DailyPlan.js.map