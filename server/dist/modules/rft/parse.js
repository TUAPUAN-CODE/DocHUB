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
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseSap = exports.parseIrWh = exports.parseIrLine = exports.pick = exports.key = exports.num = exports.text = void 0;
exports.toIsoDate = toIsoDate;
exports.readSheets = readSheets;
exports.headerIndex = headerIndex;
exports.parseIrLineRows = parseIrLineRows;
exports.parseIrWhRows = parseIrWhRows;
exports.parseSapRows = parseSapRows;
exports.periodOfFileName = periodOfFileName;
const XLSX = __importStar(require("xlsx"));
const model_1 = require("./model");
const pad = (n) => String(n).padStart(2, '0');
function toIsoDate(v) {
    if (v === null || v === undefined || v === '')
        return null;
    if (v instanceof Date)
        return isNaN(+v) ? null : `${v.getUTCFullYear()}-${pad(v.getUTCMonth() + 1)}-${pad(v.getUTCDate())}`;
    if (typeof v === 'number') { // Excel serial
        const d = XLSX.SSF.parse_date_code(v);
        return d ? `${d.y}-${pad(d.m)}-${pad(d.d)}` : null;
    }
    const s = String(v).trim();
    let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    if (m)
        return `${m[1]}-${m[2]}-${m[3]}`;
    m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s); // dd/mm/yyyy
    if (m)
        return `${m[3]}-${pad(+m[2])}-${pad(+m[1])}`;
    return null;
}
const text = (v) => { const s = v === null || v === undefined ? '' : String(v).replace(/\s+/g, ' ').trim(); return s || null; };
exports.text = text;
const num = (v) => {
    if (v === null || v === undefined || v === '')
        return null;
    const n = typeof v === 'number' ? v : Number(String(v).replace(/,/g, '').trim());
    return Number.isFinite(n) ? n : null;
};
exports.num = num;
const key = (h) => String(h ?? '').replace(/\s+/g, '').toLowerCase();
exports.key = key;
/** every sheet of a workbook as rows (the checker looks at all of them; the plain parsers use the first) */
function readSheets(buf) {
    const wb = XLSX.read(buf, { type: 'buffer', cellDates: true, dense: false });
    return wb.SheetNames.map((name) => {
        const ws = wb.Sheets[name];
        const firstRow = ws['!ref'] ? XLSX.utils.decode_range(ws['!ref']).s.r : 0; // Excel row of rows[0] = firstRow + 1
        return { name, firstRow, rows: XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, blankrows: true }) };
    });
}
const sheetRows = (buf) => readSheets(buf)[0]?.rows ?? [];
/** Finds the first row that holds every wanted header (Excel logs have blank leading rows / columns) */
function headerIndex(rows, must) {
    for (let r = 0; r < Math.min(rows.length, 30); r++) {
        const col = new Map();
        rows[r].forEach((h, i) => { const k = (0, exports.key)(h); if (k && !col.has(k))
            col.set(k, i); });
        if (must.every((m) => [...col.keys()].some((k) => k.includes((0, exports.key)(m)))))
            return { row: r, col };
    }
    throw new Error(`ไม่พบหัวตาราง: ${must.join(', ')}`);
}
const pick = (row, col, ...names) => {
    for (const n of names) {
        const i = col.get((0, exports.key)(n));
        if (i !== undefined)
            return row[i];
    }
    return undefined;
};
exports.pick = pick;
/** NRFT2026-xx-PF1/PF2.xlsx — the 2nd line under the header ("กันของ" / "(NRFT)") belongs to the quantity columns */
const parseIrLine = (buf, pkgTable) => parseIrLineRows(sheetRows(buf), pkgTable);
exports.parseIrLine = parseIrLine;
function parseIrLineRows(rows, pkgTable) {
    const { row: h, col } = headerIndex(rows, ['หมายเลข IR', 'วันผลิต']);
    const qtyCols = [...col.entries()].filter(([k]) => k.startsWith('จำนวน')).map(([, i]) => i).sort((a, b) => a - b);
    const [holdI, nrftI] = [qtyCols[0], qtyCols[1]];
    const out = [];
    for (const [ri, r] of rows.slice(h + 1).entries()) {
        const row = h + 1 + ri;
        const irNo = (0, exports.text)((0, exports.pick)(r, col, 'หมายเลข IR')) ?? (0, exports.text)((0, exports.pick)(r, col, 'หมายเลข IR เดิม'));
        const nrft = (0, model_1.normYN)((0, exports.pick)(r, col, 'NRFT?'));
        if (!irNo && !nrft)
            continue; // blank / sub-header line
        const code = (0, exports.text)((0, exports.pick)(r, col, 'โค๊ตผลิตภัณฑ์*', 'โค๊ตผลิตภัณฑ์'));
        out.push({
            row, nrft, docCode: (0, exports.text)((0, exports.pick)(r, col, 'รหัสเอกสาร')), market: (0, exports.text)((0, exports.pick)(r, col, 'ตลาด')), irNo,
            plant: (0, model_1.normPlant)((0, exports.pick)(r, col, 'โรง')), prodDate: toIsoDate((0, exports.pick)(r, col, 'วันผลิต')), prodShift: (0, model_1.normShift)((0, exports.pick)(r, col, 'กะผลิต')),
            reportDate: toIsoDate((0, exports.pick)(r, col, 'วันรายงาน')), reportShift: (0, model_1.normShift)((0, exports.pick)(r, col, 'กะรายงาน')), checkpoint: (0, exports.text)((0, exports.pick)(r, col, 'จุดตรวจสอบ')),
            productCode: code, shotCode: (0, exports.text)((0, exports.pick)(r, col, 'Shot Code')),
            holdQty: holdI === undefined ? null : (0, exports.num)(r[holdI]), nrftQty: nrftI === undefined ? null : (0, exports.num)(r[nrftI]),
            line: (0, exports.text)((0, exports.pick)(r, col, 'ไลน์')), problem: (0, exports.text)((0, exports.pick)(r, col, 'ปัญหา')), detail: (0, exports.text)((0, exports.pick)(r, col, 'รายละเอียดของปัญหา')),
            cause: (0, exports.text)((0, exports.pick)(r, col, 'สาเหตุของปัญหา')), status: (0, exports.text)((0, exports.pick)(r, col, 'Status')),
            pkg: code ? (0, model_1.pkgOfMaterial)(code, pkgTable) : null,
        });
    }
    return out;
}
/** IR-PDyyyy-mm-หลุดไป WH.xlsx (ปิดฉลาก) and NRFTyyyy-mm-WH.xlsx (Load) share one layout; blank leading lines are skipped */
const parseIrWh = (buf, pkgTable) => parseIrWhRows(sheetRows(buf), pkgTable);
exports.parseIrWh = parseIrWh;
function parseIrWhRows(rows, pkgTable) {
    const { row: h, col } = headerIndex(rows, ['จำนวน Rework', 'หมายเลข IR#']);
    const f = (r, name) => (0, exports.pick)(r, col, ...[...col.keys()].filter((k) => k.includes((0, exports.key)(name))));
    const out = [];
    for (const [ri, r] of rows.slice(h + 1).entries()) {
        const row = h + 1 + ri;
        const irNo = (0, exports.text)(f(r, 'หมายเลขIR#'));
        const nrft = (0, model_1.normYN)(f(r, 'NRFT?'));
        if (!irNo && !nrft)
            continue;
        const code = (0, exports.text)(f(r, 'โค๊ตผลิตภัณฑ์'));
        out.push({
            row, nrft, plant: (0, model_1.normPlant)(f(r, 'โรงผลิต')), reportDate: toIsoDate(f(r, 'วันที่ออกรายงาน')), reportShift: (0, model_1.normShift)(f(r, 'กะที่ออกรายงาน')),
            packingLine: (0, exports.text)(f(r, 'PACKINGLINE')), order: (0, exports.text)(f(r, 'ORDER')), batch: (0, exports.text)(f(r, '(Batchcode)')),
            prodDate: toIsoDate(f(r, 'วันผลิต')), prodShift: (0, model_1.normShift)(f(r, 'กะที่ผลิต')), pkgText: (0, exports.text)(f(r, 'ชนิดบรรจุภัณฑ์')), productCode: code,
            line: (0, exports.text)(f(r, 'ไลน์ผลิต')), customer: (0, exports.text)(f(r, 'ลูกค้า')), brand: (0, exports.text)(f(r, 'BRAND')), problem: (0, exports.text)(f(r, 'ปัญหา(')),
            detail: (0, exports.text)(f(r, 'รายละเอียด(')), rework: (0, exports.num)(f(r, 'จำนวนRework')), disposition: (0, exports.text)(f(r, 'สถานะ/การตัดสินใจ')), irNo,
            pkg: code ? (0, model_1.pkgOfMaterial)(code, pkgTable) : null,
        });
    }
    return out;
}
/** Product Quantityyyyy-mm-SAP.xlsx (SAP export + the helper columns the factory adds: digit 6 (Line), Shift, PKG, Plant) */
const parseSap = (buf, pkgTable) => parseSapRows(sheetRows(buf), pkgTable);
exports.parseSap = parseSap;
function parseSapRows(rows, pkgTable) {
    const { row: h, col } = headerIndex(rows, ['Posting Date', 'Material', 'Quantity']);
    const out = [];
    for (const [ri, r] of rows.slice(h + 1).entries()) {
        const row = h + 1 + ri;
        const posting = toIsoDate((0, exports.pick)(r, col, 'Posting Date'));
        const quantity = (0, exports.num)((0, exports.pick)(r, col, 'Quantity'));
        if (!posting || quantity === null)
            continue;
        const material = (0, exports.text)((0, exports.pick)(r, col, 'Material'));
        const pkg = (0, exports.text)((0, exports.pick)(r, col, 'PKG', 'PKG3')) ?? (material ? (0, model_1.pkgOfMaterial)(material, pkgTable) : null);
        out.push({
            row, postingDate: posting, entryDate: toIsoDate((0, exports.pick)(r, col, 'Entry Date')), movementType: (0, exports.num)((0, exports.pick)(r, col, 'Movement type')),
            materialDoc: (0, exports.text)((0, exports.pick)(r, col, 'Material Document')), order: (0, exports.text)((0, exports.pick)(r, col, 'Order')), material,
            description: (0, exports.text)((0, exports.pick)(r, col, 'Material description')), batch: (0, exports.text)((0, exports.pick)(r, col, 'Batch')), quantity,
            unit: (0, exports.text)((0, exports.pick)(r, col, 'Base Unit of Measure')), storageLocation: (0, exports.text)((0, exports.pick)(r, col, 'Storage location')),
            line: (0, exports.text)((0, exports.pick)(r, col, 'digit 6 (Line)')), shift: (0, model_1.normShift)((0, exports.pick)(r, col, 'Shift')), plant: (0, model_1.normPlant)((0, exports.pick)(r, col, 'Plant', 'Plant2')), pkg,
        });
    }
    return out;
}
/** yyyy / MM of an NRFT-style file name (NRFT2026-10-PF1.xlsx, NRFT24-2-PF2 01-29 Feb.xlsx, Product Quantity2026-11-SAP.xlsx, IR-PD2025-09-…) */
function periodOfFileName(name) {
    const m = /(?:NRFT|Quantity|IR-PD|IR\s*ปิดฉลาก|IR\s*Load|IR\s*LINE\s*PF[12]|ยอดผลิตรายวัน)\s*(\d{2,4})-(\d{1,2})(?!\d)/i.exec(name);
    if (!m)
        return null;
    const y = m[1].length === 2 ? 2000 + +m[1] : +m[1];
    const mo = +m[2];
    return mo >= 1 && mo <= 12 ? { year: y, month: mo } : null;
}
//# sourceMappingURL=parse.js.map