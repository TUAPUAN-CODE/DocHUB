"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.F3_WIDTHS = exports.F3_DOC = void 0;
exports.buildF3Template = buildF3Template;
/**
 * The PDF of form F3QCPF02 rev.2 as its Excel file: A4 landscape, code at the top right, company + title, the 36-column table (yellow headings,
 * "* GRAVY 2 STEP *" over its three columns) and the document box at the foot of every page. Pure function: the ids of the sheet and its columns go in.
 */
const f3DailyPlan_1 = require("./f3DailyPlan");
exports.F3_DOC = { no: 'F3QCPF02', rev: 2, code: 'F3QCPF02-2-04/01/27', lines: 44 };
/** widths on paper (mm), close to the Excel sheet (dates, QUANTITY and the long CK heading must fit); null = the rest */
exports.F3_WIDTHS = [
    10.5, 6, 6.2, 8, 8.5, 15, 8.6, 7, 7, 5.5, 5.5, 5.5, 7, 5.8, 5.5, 5.5, 7, 6.2, 6.2, 6.2, 7.5, 7.5, 7.5, 7.9, 7.9, 7.9, 7.9, 7, 6, 6, 6, 8, 10, 12, null, 9,
];
const STEP2 = 'FILL WEIGHT';
const text = (id, t, style, mb = 0) => ({ id, type: 'text', text: t, style: { align: 'left', ...style }, marginBottom: mb });
const box = (id, t) => ({ ...text(id, t, { fontSize: 7, lineHeight: 1.25 }), border: { color: '#111827', width: 0.6, padding: 1 } });
function buildF3Template(sheetId, ids) {
    const at = f3DailyPlan_1.F3_COLS_REV2.findIndex((c) => c.name === STEP2);
    const blank = (n) => Array.from({ length: n }, () => ({ label: '', span: 1 }));
    return {
        id: 'f3qcpf02-rev2-excel-a4-landscape', name: `${exports.F3_DOC.no} แก้ไขครั้งที่ ${exports.F3_DOC.rev} (แบบฟอร์ม Excel A4 แนวนอน)`, mode: 'table',
        page: { size: 'A4', orientation: 'landscape', margins: { top: 21, right: 4, bottom: 21, left: 4 } },
        base: { font: 'Sarabun', fontSize: 7, color: '#111827' },
        header: { enabled: true, blocks: [
                { ...text('code', exports.F3_DOC.code, { fontSize: 7, bold: true }), position: { x: 260, y: 3 } },
                text('c1', 'i-Tail Corporation Public Company Limited', { fontSize: 11, bold: true, align: 'center' }),
                text('c2', 'SUMMARY OF WEIGHT CHECK REPORT', { fontSize: 10, bold: true, align: 'center' }),
            ] },
        footer: { enabled: true, blocks: [{ id: 'dc', type: 'columns', gap: 0, marginBottom: 0, cols: [
                        { widthPct: 31, blocks: [] },
                        { widthPct: 19, blocks: [box('d1', 'ผู้จัดทำ:   (ศศิเพ็ญ  มานะกล้า)\nผู้อนุมัติ:   (ปิยวัจน์ รักช่วย)\nวันที่อนุมัติ:  26/12/26')] },
                        { widthPct: 19, blocks: [box('d2', `หมายเลขเอกสาร: ${exports.F3_DOC.no}\nแก้ไขครั้งที่  ${exports.F3_DOC.rev}          หน้าที่ {{page}}/{{pages}}\nวันที่เริ่มใช้ : 04/01/27`)] },
                        { widthPct: 31, blocks: [] },
                    ] }] },
        blocks: [{
                id: 'tb', type: 'table', sheetId, sheetName: f3DailyPlan_1.F3_SHEET,
                columns: f3DailyPlan_1.F3_COLS_REV2.map((c, i) => ({ columnId: ids[c.name], columnName: c.name, header: c.name, ...(exports.F3_WIDTHS[i] ? { widthMm: exports.F3_WIDTHS[i] } : {}), align: 'center' })),
                headerGroups: [[...blank(at), { label: '* GRAVY 2 STEP *', span: 3 }, ...blank(f3DailyPlan_1.F3_COLS_REV2.length - at - 3)]],
                minRows: exports.F3_DOC.lines, rowsPerPage: null, limit: null, widthPct: 100, align: 'left',
                header: { bg: '#FFFFCC', color: '#111827', bold: true, fontSize: 4.5, align: 'center' },
                body: { fontSize: 5, color: '#111827', zebra: null, lineHeight: 1 }, border: { color: '#111827', width: 0.4 }, padding: 0.5,
                showRowNumber: false, rowNumberHeader: '', repeatHeader: true, useCurrentFilters: true, imageSizeMm: 10, maxImagesPerCell: 1,
                summary: [], summaryLabel: '', marginBottom: 0,
            }],
        watermark: { enabled: false, text: '', color: '#9CA3AF', opacity: 0.15, size: 90, angle: -35 },
        lockEditing: false,
    };
}
//# sourceMappingURL=f3Template.js.map