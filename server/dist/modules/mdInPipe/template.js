"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.HEAD_COLUMNS = exports.LINE_COLUMNS = exports.MD_IN_PIPE = void 0;
exports.buildMdInPipeTemplate = buildMdInPipeTemplate;
/**
 * The PDF layout of form F3QCPFB7 (DAILY METAL IN PIPE DETECTOR SENSITIVITY TEST REPORT, rev.1) as the Excel form: A4 portrait,
 * one page per document (a row of "หัวเอกสาร") with the document's own check lines ("รายการตรวจ") and 29 lines to write on.
 * Built from the layout of F3QCPF06 (server/scripts/mdPdfTemplate.cjs) — the in-pipe form has no Large test piece / Result / round A / round B /
 * summary columns, and has "MD Reject" · "Remark" instead. Pure function: the ids of the new file's sheets / columns go in, the layout comes out.
 */
exports.MD_IN_PIPE = {
    docNo: 'F3QCPFB7',
    rev: 1,
    title: 'DAILY METAL IN PIPE DETECTOR SENSITIVITY TEST REPORT',
    templateId: 'f3qcpfb7-excel-a4-portrait',
    templateName: 'ใบตรวจ F3QCPFB7 (แบบฟอร์ม Excel A4 แนวตั้ง)',
    lineRows: 29,
};
/** Columns of the line table in the order of the Excel form: [column name, printed header, width mm (null = the rest of the line), first word only] */
exports.LINE_COLUMNS = [
    ['เวลา', 'เวลา', 10],
    ['Fe', 'Fe', 8], ['Non Fe', 'Non Fe', 9], ['SUS', 'SUS', 8],
    ['ความถี่ (F)', '(F)', 11, true],
    ['โปรแกรม / Sensitivity', '/ Sensitivity', 24],
    ['Code', 'Code', 10], ['วัตถุดิบ', 'วัตถุดิบ', 12], ['วัตถุดิบ 2X', 'วัตถุดิบ 2X', 12], ['Batch', 'Batch', 12], ['Batch 2X', 'Batch 2X', 12],
    ['MD Reject', 'MD Reject', 13],
    ['Object', 'Object', 12],
    ['Cause / Corrective action', 'Cause/ Corrective action', null],
    ['Remark', 'Remark', 12],
    ['Checked By', 'Checked by', 13],
];
/** Header-sheet fields the printed form uses */
exports.HEAD_COLUMNS = {
    doc: 'เลขที่ใบตรวจ', date: 'วันที่ (Date)', shift: 'กะ (Shift)', machine: 'หมายเลขเครื่อง', lock: 'ฝาล็อคหน้าจอ', speed: 'Speed สายพาน (m/min)',
    fe: 'Fe (mm)', feNo: 'Fe หมายเลข', nfe: 'Non Fe (mm)', nfeNo: 'Non Fe หมายเลข', sus: 'SUS (mm)', susNo: 'SUS หมายเลข',
    belt: 'Belt stop', alarm: 'Alarm', pieces: 'Test pieces จำนวน (ชิ้น)', piecesOk: 'Test pieces ครบ', operator: 'พนักงานคุมเครื่อง',
    qc: 'Checked By (QC staff)', reviewer: 'Reviewed By (QC Section Manager)', note: 'หมายเหตุ',
};
const text = (id, t, style, mb = 1) => ({ id, type: 'text', text: t, style: { align: 'left', ...style }, marginBottom: mb });
const info = (id, items, extra = {}) => ({
    id, type: 'infoRow', underline: true, gapMm: 3, lineColor: '#374151', marginBottom: 1.6,
    labelStyle: { fontSize: 8 }, valueStyle: { fontSize: 8.5, bold: true },
    items: items.map(([label, value, widthPct], i) => ({ id: `${id}${i}`, label, value, widthPct })), ...extra,
});
const box = (id, t) => ({ ...text(id, t, { fontSize: 7, lineHeight: 1.2 }, 0), border: { color: '#111827', width: 0.6, padding: 0.8 } });
function buildMdInPipeTemplate(ids) {
    const need = (m, name) => {
        const id = m[name];
        if (!id)
            throw new Error(`F3QCPFB7: ไม่พบคอลัมน์ "${name}"`);
        return id;
    };
    const tok = (k) => { need(ids.head, exports.HEAD_COLUMNS[k]); return `{{${exports.HEAD_COLUMNS[k]}}}`; };
    const cols = exports.LINE_COLUMNS.map(([columnName, header, w, firstWord]) => ({
        columnId: need(ids.lines, columnName), columnName, header,
        ...(w ? { widthMm: w } : {}), align: w && w <= 11 ? 'center' : 'left',
        ...(firstWord ? { firstWord: true } : {}), ...(columnName === 'เวลา' ? { timeOnly: true } : {}),
    }));
    const idx = (name) => exports.LINE_COLUMNS.findIndex((c) => c[0] === name);
    const upToProgram = idx('โปรแกรม / Sensitivity') + 1; // columns of the first group (the standard pieces test)
    const rest = exports.LINE_COLUMNS.length - upToProgram; // columns of the second group (raw material)
    return {
        id: exports.MD_IN_PIPE.templateId, name: exports.MD_IN_PIPE.templateName, mode: 'perRow',
        perRow: { sheetId: ids.headSheetId, sheetName: 'หัวเอกสาร', onlySelected: true },
        page: { size: 'A4', orientation: 'portrait', margins: { top: 6, right: 6, bottom: 7, left: 6 } },
        base: { font: 'Sarabun', fontSize: 8.5, color: '#111827' },
        header: { enabled: false, blocks: [] },
        footer: { enabled: true, blocks: [text('ft', `${exports.MD_IN_PIPE.docNo} · พิมพ์ {{date}} {{time}} โดย {{user}} · หน้า {{page}} / {{pages}}`, { fontSize: 6.5, color: '#6B7280', align: 'right' }, 0)] },
        blocks: [
            { ...text('no', 'เลขที่ใบตรวจ: {{เลขที่ใบตรวจ}}', { fontSize: 7.5, bold: true, align: 'right' }, 0), position: { x: 150, y: 5 } },
            text('c1', 'i-Tail Corporation Public Company Limited', { fontSize: 12, bold: true, align: 'center' }, 0),
            text('c2', '333 Moo 2, Karnjanavanich Road,  Pavong Sub-district, Mueang Songkhla District, Songkhla 90100, Thailand ; TEL: 66 (0) 7430 0700 - 8  FAX: 66(0) 7430 0709', { fontSize: 7, bold: true, align: 'center' }, 0),
            text('c3', exports.MD_IN_PIPE.title, { fontSize: 10.5, bold: true, align: 'center' }, 2.5),
            info('i1', [['วันที่ (Date):', tok('date'), 17], ['กะ (Shift):', tok('shift'), 15], ['หมายเลขเครื่อง:', tok('machine'), 22], ['ฝาล็อคหน้าจอ:', tok('lock'), 20], ['Speed สายพาน:', `${tok('speed')} m/min`, 20]]),
            info('i2', [['ขนาด / หมายเลข (test piece size and No.):  Fe', `${tok('fe')} mm / ${tok('feNo')}`, 40], ['Non Fe', `${tok('nfe')} mm / ${tok('nfeNo')}`, 17], ['SUS', `${tok('sus')} mm / ${tok('susNo')}`, 15], ['Belt stop (OK/Not OK)', tok('belt'), 14], ['Alarm (OK/Not OK)', tok('alarm'), 14]], { labelStyle: { fontSize: 7.5 } }),
            text('fq', 'ความถี่การตรวจสอบ (Frequency):  F0 : SENSITIVITY TEST ,  F1 : MEMORY TEST ,  F2 : เริ่มงาน ,  F3 : ทดสอบทุกชั่วโมง (CONSECUTIVE TEST) ,  F4 : หยุดเครื่องชั่วคราว ,  F5 : เปลี่ยนโปรแกรม ,  F6 : เครื่องเสีย ,  F7 : เลิกงาน', { fontSize: 7 }, 1.2),
            {
                id: 'tb', type: 'table', sheetId: ids.linesSheetId, sheetName: 'รายการตรวจ', rowLines: true,
                columns: cols,
                headerGroups: [
                    [{ label: 'การตรวจสอบการทำงานของเครื่อง METAL DETECTOR ด้วยวัตถุมาตรฐาน', span: upToProgram }, { label: 'การตรวจจับวัตถุดิบของเครื่อง METAL DETECTOR เมื่อผ่านวัตถุดิบ บันทึกกรณีเครื่องมีการตรวจจับโลหะ', span: rest }],
                    [{ label: '', span: 1 }, { label: 'ผลการทดสอบ', span: 3 }, { label: 'ความถี่', span: 1 }, { label: 'โปรแกรม', span: 1 }, { label: 'Code / วัตถุดิบ / Batch no.', span: 5 }, ...Array.from({ length: rest - 5 }, () => ({ label: '', span: 1 }))],
                ],
                minRows: exports.MD_IN_PIPE.lineRows, rowsPerPage: exports.MD_IN_PIPE.lineRows, limit: null, widthPct: 100, align: 'left',
                header: { bg: '#FFFFFF', color: '#111827', bold: true, fontSize: 6.5, align: 'center' },
                body: { fontSize: 7, color: '#111827', zebra: null, lineHeight: 1 }, border: { color: '#111827', width: 0.5 }, padding: 0.9,
                showRowNumber: false, rowNumberHeader: '', repeatHeader: true, useCurrentFilters: false, imageSizeMm: 10, maxImagesPerCell: 1,
                summary: [], summaryLabel: '', marginBottom: 1.5,
            },
            { id: 'n0', type: 'columns', gap: 3, marginBottom: 0.8, cols: [
                    { widthPct: 50, blocks: [text('n1', 'หมายเหตุ    ✓ = ผลผ่าน    x = ผลไม่ผ่าน    - = ไม่พบปัญหา    ∙ = ไม่ใช่รอบการตรวจ', { fontSize: 7.5, bold: true }, 0)] },
                    { widthPct: 24, blocks: [text('n2', `**Test pieces จำนวน  ${tok('pieces')}  ชิ้น   ครบ  ${tok('piecesOk')}`, { fontSize: 7.5, bold: true }, 0)] },
                    { widthPct: 26, blocks: [text('n3', `พนักงานคุมเครื่อง :  ${tok('operator')}`, { fontSize: 7.5, bold: true }, 0)] },
                ] },
            text('r1', '"MD Reject" หมายถึง กรณีที่เครื่อง MD เกิด Detect และมีการ reject เนื้อวัตถุดิบออกมา จะต้องนำเนื้อวัตถุดิบนั้น มากลิ้งด้วย Magnetic roller เพื่อตรวจหาสิ่งปลอมปน', { fontSize: 6.8, lineHeight: 1.2 }, 0.4),
            text('r2', '(สิ่งปลอมปนที่พบ ให้นำไปติดในช่อง "Object" ส่วนวัตถุดิบที่กลิ้งด้วย Magnetic roller แล้ว ให้นำกลับไปใส่ใน monopump เพื่อผ่าน MD in pipe อีกครั้ง)', { fontSize: 6.8, lineHeight: 1.2 }, 0.4),
            text('r3', '"-" (เครื่องหมาย "-" "ขีด") หมายถึง ไม่พบปัญหา / "∙" (เครื่องหมาย "." "จุด") หมายถึง ไม่ใช่รอบการตรวจ', { fontSize: 6.8, lineHeight: 1.2 }, 1.2),
            info('nt', [['หมายเหตุเพิ่มเติม:', tok('note'), 100]], { marginBottom: 2.5 }),
            info('sg', [['Checked By:', `${tok('qc')}   (QC staff)`, 50], ['Reviewed By:', `${tok('reviewer')}   (QC Section Leader / Senior Section Manager / Section Manager)`, 50]], { gapMm: 12, marginBottom: 3 }),
            { id: 'dc', type: 'columns', gap: 0, marginBottom: 0, cols: [
                    { widthPct: 22, blocks: [] },
                    { widthPct: 26, blocks: [box('d1', 'ผู้จัดทำ: (รัฐจินันท์  คงรินทร์)\nผู้อนุมัติ: (ปิยวัจน์  รักช่วย)\nวันที่อนุมัติ:   26/07/25')] },
                    { widthPct: 26, blocks: [box('d2', `หมายเลขเอกสาร: ${exports.MD_IN_PIPE.docNo}\nแก้ไขครั้งที่:   ${exports.MD_IN_PIPE.rev}\nวันที่เริ่มใช้:   01/08/25`)] },
                    { widthPct: 12, blocks: [box('d3', ' \nหน้าที่: 1/1\n ')] },
                    { widthPct: 14, blocks: [] },
                ] },
        ],
        watermark: { enabled: false, text: '', color: '#9CA3AF', opacity: 0.15, size: 90, angle: -35 },
        lockEditing: false,
    };
}
//# sourceMappingURL=template.js.map