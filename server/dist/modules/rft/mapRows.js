"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.irLineVals = irLineVals;
exports.irWhVals = irWhVals;
exports.sapVals = sapVals;
exports.dailyVals = dailyVals;
exports.signature = signature;
const docNumber_1 = require("../../services/docNumber");
const daily_1 = require("./daily");
const columns_1 = require("./columns");
const model_1 = require("./model");
const parse_1 = require("./parse");
const yn = (v) => (v === 'Y' || v === 'N' ? v : null);
const plant = (v) => (v === 'PF1' || v === 'PF2' ? v : null);
const shift = (v) => (v === 'DS' || v === 'NS' ? v : null);
/** a line name that is in the registry is written as the registered name; one that is not is left empty and kept in the note */
function lineValue(raw, lines, hint, notes, unresolved) {
    if (!raw)
        return null;
    const r = lines.resolve(raw, hint);
    if (r.line)
        return r.line.name;
    if (r.how === 'group') {
        notes.push(`ไลน์เดิม: ${raw}`);
        return null;
    }
    unresolved.add(raw);
    notes.push(`ไลน์เดิม: ${raw}`);
    return null;
}
/** the checkpoint typed in the old files → one of the 5 areas of the drop-down; anything else is kept in the note */
const area = (v, notes) => {
    if (!v)
        return null;
    const hit = columns_1.AREAS.find((a) => a.toLowerCase() === v.replace(/\s+/g, '').toLowerCase());
    if (!hit)
        notes.push(`จุดตรวจสอบเดิม: ${v}`);
    return hit ?? null;
};
const note = (n) => (n.length ? n.join(' · ') : null);
function irLineVals(r, lines, unresolved) {
    const notes = [];
    const irOk = !!r.irNo && (0, docNumber_1.looksLikeTemplate)(model_1.IR_TEMPLATE, r.irNo);
    return {
        'NRFT?': yn(r.nrft), 'รหัสเอกสาร': r.docCode, 'ตลาด': r.market, 'หมายเลข IR': irOk ? r.irNo : null, 'หมายเลข IR เดิม': irOk ? null : r.irNo,
        'โรง': plant(r.plant), 'วันผลิต': r.prodDate, 'กะผลิต': shift(r.prodShift), 'วันรายงาน': r.reportDate, 'กะรายงาน': shift(r.reportShift),
        'จุดตรวจสอบ': area(r.checkpoint, notes), 'โค๊ตผลิตภัณฑ์*': r.productCode, 'Shot Code': r.shotCode, 'จำนวน กันของ': r.holdQty, 'จำนวน (NRFT)': r.nrftQty,
        'ไลน์': lineValue(r.line, lines, ['Pouch'], notes, unresolved), 'ปัญหา': r.problem, 'รายละเอียดของปัญหา': r.detail, 'สาเหตุของปัญหา': r.cause, 'Status': r.status,
        'หมายเหตุนำเข้า': note(notes),
    };
}
function irWhVals(r, lines, unresolved) {
    const notes = [];
    return {
        'NRFT ?': yn(r.nrft), 'โรงผลิต (Plant)': plant(r.plant), 'วันที่ออกรายงาน': r.reportDate, 'กะที่ออกรายงาน': shift(r.reportShift), 'PACKING LINE': r.packingLine, 'ORDER': r.order,
        '(Batch code)': r.batch, 'วันผลิต': r.prodDate, 'กะที่ผลิต': shift(r.prodShift), 'ชนิดบรรจุภัณฑ์': r.pkgText, 'โค๊ตผลิตภัณฑ์': r.productCode,
        'ไลน์ผลิต': lineValue(r.line, lines, ['Pouch'], notes, unresolved), 'ลูกค้า': r.customer, 'BRAND': r.brand, 'ปัญหา (Problem)': r.problem, 'รายละเอียด (Detail)': r.detail,
        'จำนวน Rework': r.rework, 'สถานะ/การตัดสินใจ': r.disposition, 'หมายเลข IR# (IR# Number)': r.irNo, 'หมายเหตุนำเข้า': note(notes),
    };
}
function sapVals(r) {
    return {
        'Posting Date': r.postingDate, 'Entry Date': r.entryDate, 'Movement type': r.movementType, 'Material Document': r.materialDoc, 'Order': r.order, 'Material': r.material,
        'Material description': r.description, 'Batch': r.batch, 'Quantity': r.quantity, 'Base Unit of Measure': r.unit, 'Storage location': r.storageLocation,
        'digit 6 (Line)': r.line, 'Shift': shift(r.shift), 'PKG': r.pkg, 'Plant': plant(r.plant),
    };
}
function dailyVals(r, file, lines, unresolved) {
    const notes = [];
    return {
        'วันที่': r.date, 'กะ': shift(r.shift), 'ไลน์': lineValue(r.lineRaw, lines, (0, daily_1.sheetLineHint)(r.sheet), notes, unresolved), 'โค้ด': r.code, 'รายละเอียด': r.description,
        'Production Order': r.order, 'รับเข้าสโตร์': r.received, 'ที่ส่งเข้าโกดัง': r.toWarehouse, 'ไฟล์ต้นทาง': file, 'ชีตต้นทาง': r.sheet, 'หมายเหตุนำเข้า': note(notes),
    };
}
/** a row that is already in the sheet is skipped when the same file is imported again: the same key is made from the values to write and from the rows read back */
const nz = (x) => (x === undefined || x === null || x === '' ? null : typeof x === 'number' ? x : String(x).trim());
const dz = (x) => (0, parse_1.toIsoDate)(x);
function signature(kind, v) {
    if (kind === 'ir_line')
        return JSON.stringify([nz(v['หมายเลข IR'] ?? v['หมายเลข IR เดิม']), dz(v['วันผลิต']), nz(v['ไลน์']), nz(v['จำนวน (NRFT)']), nz(v['ปัญหา'])]);
    if (kind === 'ir_wh')
        return JSON.stringify([nz(v['หมายเลข IR# (IR# Number)']), dz(v['วันที่ออกรายงาน']), nz(v['ไลน์ผลิต']), nz(v['จำนวน Rework']), nz(v['ปัญหา (Problem)']), nz(v['ORDER'])]);
    if (kind === 'sap')
        return JSON.stringify([nz(v['Material Document']), nz(v['Material']), dz(v['Posting Date']), nz(v['Quantity']), nz(v['Batch'])]);
    return JSON.stringify([dz(v['วันที่']), nz(v['กะ']), nz(v['ไลน์']), nz(v['Production Order']), nz(v['โค้ด']), nz(v['รับเข้าสโตร์'])]);
}
//# sourceMappingURL=mapRows.js.map