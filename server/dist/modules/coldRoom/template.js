"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.COLUMNS = exports.COL = exports.fileName = exports.TEMPLATE_ID = exports.SHEET = exports.FOLDER = exports.DOC = void 0;
exports.buildTemplate = buildTemplate;
/**
 * The PDF of form F3QCRM02 as its Excel file: A4 portrait, company + title, the 10-column table with 46 lines, the document box at the foot
 * of every page. Pure function: the ids of the sheet and its columns go in.
 */
exports.DOC = { no: 'F3QCRM02', rev: 6, code: 'F3QCPF02-6-11/01/27', lines: 46 };
exports.FOLDER = 'F3QCRM02-Cold Room Temperature Check Report';
exports.SHEET = 'รายงานการตรวจสอบอุณหภูมิห้องเย็น';
exports.TEMPLATE_ID = 'f3qcrm02-excel-a4-portrait';
/** the file of a month ("2026-12"): F3QCRM02 12-2026 */
const fileName = (month) => `F3QCRM02 ${month.slice(5, 7)}-${month.slice(0, 4)}`;
exports.fileName = fileName;
exports.COL = {
    at: 'Date/Time', probe: 'Probe', setpoint: 'SetPoint', target: 'Target', result: 'ผลการตรวจสอบ', cause: 'สาเหตุ/การแก้ไข',
    checked: 'ตรวจสอบโดย', dept: 'ฝ่ายที่ตรวจสอบ', verified: 'ทวนสอบโดย', remark: 'หมายเหตุ',
};
/** order of the form: key, type, width in the grid (px), width on paper (mm, null = the rest) */
exports.COLUMNS = [
    ['at', 'datetime', 150, 22], ['probe', 'float', 90, 11], ['setpoint', 'float', 90, 14], ['target', 'float', 90, 12], ['result', 'select', 130, 20], ['cause', 'text', 330, 34],
    ['checked', 'varchar', 120, 17], ['dept', 'varchar', 130, 20], ['verified', 'varchar', 120, 17], ['remark', 'text', 260, null],
];
const text = (id, t, style, mb = 0) => ({ id, type: 'text', text: t, style: { align: 'left', ...style }, marginBottom: mb });
const box = (id, t) => ({ ...text(id, t, { fontSize: 7, lineHeight: 1.25 }), border: { color: '#111827', width: 0.6, padding: 1 } });
function buildTemplate(sheetId, ids) {
    return {
        id: exports.TEMPLATE_ID, name: `${exports.DOC.no} (แบบฟอร์ม Excel A4 แนวตั้ง)`, mode: 'table',
        page: { size: 'A4', orientation: 'portrait', margins: { top: 21, right: 6, bottom: 20, left: 6 } },
        base: { font: 'Sarabun', fontSize: 8, color: '#111827' },
        header: { enabled: true, blocks: [
                { ...text('code', exports.DOC.code, { fontSize: 7 }), position: { x: 174, y: 5 } },
                text('c1', 'บริษัท ไอ-เทล คอร์ปอเรชั่น จำกัด (มหาชน)', { fontSize: 11, bold: true, align: 'center' }),
                text('c2', exports.SHEET, { fontSize: 10, bold: true, align: 'center' }),
            ] },
        footer: { enabled: true, blocks: [{ id: 'dc', type: 'columns', gap: 0, marginBottom: 0, cols: [
                        { widthPct: 22, blocks: [] },
                        { widthPct: 28, blocks: [box('d1', 'ผู้จัดทำ (ภูมิพัฒน์  ต่อติด)\nผู้อนุมัติ  (ปิยวัจน์  รักช่วย)\nวันที่อนุมัติ  04/12/24')] },
                        { widthPct: 28, blocks: [box('d2', `หมายเลขเอกสาร   ${exports.DOC.no}\nแก้ไขครั้งที่   ${exports.DOC.rev}          หน้าที่ {{page}}/{{pages}}\nวันที่เริ่มใช้  11/12/24`)] },
                        { widthPct: 22, blocks: [] },
                    ] }] },
        blocks: [{
                id: 'tb', type: 'table', sheetId, sheetName: exports.SHEET,
                columns: exports.COLUMNS.map(([k, type, , w]) => ({ columnId: ids[k], columnName: exports.COL[k], header: exports.COL[k], ...(w ? { widthMm: w } : {}), align: type === 'text' ? 'left' : 'center' })),
                minRows: exports.DOC.lines, rowsPerPage: exports.DOC.lines, limit: null, widthPct: 100, align: 'left',
                header: { bg: '#FFFFFF', color: '#111827', bold: true, fontSize: 7, align: 'center' },
                body: { fontSize: 6.5, color: '#111827', zebra: null, lineHeight: 1 }, border: { color: '#111827', width: 0.5 }, padding: 0.8,
                showRowNumber: false, rowNumberHeader: '', repeatHeader: true, useCurrentFilters: true, imageSizeMm: 10, maxImagesPerCell: 1,
                summary: [], summaryLabel: '', marginBottom: 0,
            }],
        watermark: { enabled: false, text: '', color: '#9CA3AF', opacity: 0.15, size: 90, angle: -35 },
        lockEditing: false,
    };
}
//# sourceMappingURL=template.js.map