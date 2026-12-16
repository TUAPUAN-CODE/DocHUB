"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ROW_LIMIT = exports.CHECK_COLUMNS = exports.FORM_INFO = exports.DOC_COL = exports.DATE_COL = exports.HEAD_SHEET = exports.LINE_SHEET = exports.FORMS = void 0;
exports.failures = failures;
exports.cellValue = cellValue;
exports.mdAnalysis = mdAnalysis;
exports.build = build;
const db_1 = require("../../config/db");
/**
 * MD analysis (two apps of "Application"): every check line of the metal detector reports, read across ALL their documents.
 *   belt  = DAILY METAL DETECTOR SENSITIVITY TEST REPORT (F3QCPF06): line sheets "รายการตรวจ" that have the column "Result (Detect / Not detect)"
 *   pipe  = DAILY METAL IN PIPE DETECTOR SENSITIVITY TEST REPORT (F3QCPFB7): line sheets "รายการตรวจ" with "MD Reject" and no "Result (…)"
 * One file = one document (the header sheet "หัวเอกสาร" holds เลขที่ใบตรวจ + วันที่), so a standard dashboard (one sheet) cannot see them all.
 * The page does the charts (Pareto / pie / trend / histogram) and the sortable table from what this returns.
 */
exports.FORMS = ['belt', 'pipe'];
exports.LINE_SHEET = 'รายการตรวจ';
exports.HEAD_SHEET = 'หัวเอกสาร';
exports.DATE_COL = 'วันที่ (Date)';
exports.DOC_COL = 'เลขที่ใบตรวจ';
const RESULT = 'Result (Detect / Not detect)';
/** a column name no sheet has (the "must not have" of the belt form) */
const NONE = '\u0000none';
exports.FORM_INFO = {
    belt: { docNo: 'F3QCPF06', title: 'DAILY METAL DETECTOR SENSITIVITY TEST REPORT', has: RESULT, hasNot: NONE },
    pipe: { docNo: 'F3QCPFB7', title: 'DAILY METAL IN PIPE DETECTOR SENSITIVITY TEST REPORT', has: 'MD Reject', hasNot: RESULT },
};
/** the ✓ / x / - / ∙ columns of each form: "x" in any of them = the check did not pass */
exports.CHECK_COLUMNS = {
    belt: ['Fe', 'Non Fe', 'SUS', 'Large test piece', RESULT, 'รอบ A ครั้งที่ 1', 'รอบ A ครั้งที่ 2', 'Object', 'รอบ B ครั้งที่ 1', 'รอบ B ครั้งที่ 2', 'รอบ B ครั้งที่ 3'],
    pipe: ['Fe', 'Non Fe', 'SUS', 'MD Reject', 'Object'],
};
const isX = (v) => typeof v === 'string' && /^\s*[x×✗✘]\s*$/i.test(v);
const filled = (v) => v != null && String(v).trim() !== '' && !/^[-–∙·]$/.test(String(v).trim());
/** what did not pass on one line (empty = OK) */
function failures(form, get) {
    const out = exports.CHECK_COLUMNS[form].filter((n) => isX(get(n))).map((n) => `${n} = x`);
    if (form === 'belt') {
        if (String(get('สรุปผล') ?? '').trim().toUpperCase() === 'NK')
            out.push('สรุปผล = NK');
        if (filled(get('MD Detect (NG)')))
            out.push('MD Detect (NG)');
    }
    return out;
}
/** one stored cell → the value the page shows */
function cellValue(c) {
    switch (c.data_type) {
        case 'int': return c.value_int == null ? null : Number(c.value_int);
        case 'float': return c.value_float == null ? null : Number(c.value_float);
        case 'date':
        case 'datetime': return c.value_day;
        case 'boolean': return c.value_bool == null ? null : !!c.value_bool;
        case 'multi_select':
        case 'image': {
            try {
                const v = JSON.parse(c.value_json ?? 'null');
                return Array.isArray(v) ? v.map(String) : null;
            }
            catch {
                return null;
            }
        }
        default: return c.value_text == null ? null : String(c.value_text);
    }
}
/** the most lines one request returns (newest first); the page says so when there were more */
exports.ROW_LIMIT = 30000;
/** columns the page never needs (they repeat the date / the file) */
const SKIP = new Set();
const addDay = (s) => new Date(Date.parse(`${s}T00:00:00Z`) + 86_400_000);
const lower = (s) => String(s).toLowerCase();
async function mdAnalysis(form, from, to) {
    const info = exports.FORM_INFO[form];
    const sheets = await (0, db_1.q)(`SELECT s.sheet_id, f.file_id, f.file_name
     FROM Sheets s JOIN Files f ON f.file_id = s.file_id
     WHERE s.is_deleted = 0 AND f.is_deleted = 0 AND s.sheet_name = @ls
       AND EXISTS (SELECT 1 FROM Columns c WHERE c.sheet_id = s.sheet_id AND c.is_deleted = 0 AND c.column_name = @has)
       AND NOT EXISTS (SELECT 1 FROM Columns c WHERE c.sheet_id = s.sheet_id AND c.is_deleted = 0 AND c.column_name = @hasNot)`, { ls: db_1.T.text(exports.LINE_SHEET), has: db_1.T.text(info.has), hasNot: db_1.T.text(info.hasNot) });
    const empty = { form, docNo: info.docNo, title: info.title, from, to, documents: 0, columns: [], rows: [], truncated: false, limit: exports.ROW_LIMIT };
    if (!sheets.length)
        return empty;
    const sheetIds = sheets.map((s) => lower(s.sheet_id));
    const fileIds = [...new Set(sheets.map((s) => lower(s.file_id)))];
    const fileOf = new Map(sheets.map((s) => [lower(s.sheet_id), { fileId: lower(s.file_id), fileName: String(s.file_name) }]));
    const range = { from: db_1.T.dt(new Date(`${from}T00:00:00Z`)), to: db_1.T.dt(addDay(to)) };
    // the document header of each file: its number and date (a line without a date of its own takes the header's)
    const heads = await (0, db_1.q)(`SELECT hs.file_id,
            MAX(CASE WHEN c.column_name = @doc THEN CAST(ce.value_text AS NVARCHAR(200)) END) AS doc_no,
            MAX(CASE WHEN c.column_name = @date THEN CONVERT(varchar(10), ce.value_date, 23) END) AS day,
            MAX(CASE WHEN c.column_name = @date AND ce.value_date >= @from AND ce.value_date < @to THEN 1 ELSE 0 END) AS in_range
     FROM Sheets hs
     JOIN Rows hr ON hr.sheet_id = hs.sheet_id AND hr.is_deleted = 0
     JOIN Cells ce ON ce.row_id = hr.row_id
     JOIN Columns c ON c.column_id = ce.column_id AND c.is_deleted = 0 AND c.column_name IN (@doc, @date)
     WHERE hs.is_deleted = 0 AND hs.sheet_name = @hs AND hs.file_id IN ${(0, db_1.idList)('@files')}
     GROUP BY hs.file_id`, { doc: db_1.T.text(exports.DOC_COL), date: db_1.T.text(exports.DATE_COL), hs: db_1.T.text(exports.HEAD_SHEET), files: (0, db_1.jsonParam)(fileIds), ...range });
    const head = new Map(heads.map((h) => [lower(h.file_id), { docNo: h.doc_no == null ? null : String(h.doc_no), day: h.day == null ? null : String(h.day), inRange: Number(h.in_range) === 1 }]));
    const headInRange = sheetIds.filter((s) => head.get(fileOf.get(s).fileId)?.inRange);
    const cols = await (0, db_1.q)(`SELECT c.column_name, MIN(c.display_order) AS ord FROM Columns c
     WHERE c.is_deleted = 0 AND c.sheet_id IN ${(0, db_1.idList)('@ids')} GROUP BY c.column_name ORDER BY MIN(c.display_order), c.column_name`, { ids: (0, db_1.jsonParam)(sheetIds) });
    const columns = cols.map((c) => String(c.column_name)).filter((n) => !SKIP.has(n));
    const colIdx = new Map(columns.map((n, i) => [n, i]));
    // the lines in the range (newest first, at most ROW_LIMIT + 1 to know there were more), then all their cells
    const cells = await (0, db_1.q)(`WITH rr AS (
       SELECT TOP (@cap) r.row_id, r.sheet_id, r.row_order, d.value_date AS line_date
       FROM Rows r
       LEFT JOIN Columns dc ON dc.sheet_id = r.sheet_id AND dc.is_deleted = 0 AND dc.column_name = @date
       LEFT JOIN Cells d ON d.row_id = r.row_id AND d.column_id = dc.column_id
       WHERE r.is_deleted = 0 AND r.sheet_id IN ${(0, db_1.idList)('@ids')}
         AND ((d.value_date >= @from AND d.value_date < @to) OR (d.value_date IS NULL AND r.sheet_id IN ${(0, db_1.idList)('@headIn')}))
       ORDER BY d.value_date DESC, r.row_order
     )
     SELECT rr.row_id, rr.sheet_id, rr.row_order, c.column_name, c.data_type,
            CAST(ce.value_text AS NVARCHAR(4000)) AS value_text, ce.value_int, ce.value_float, CONVERT(varchar(10), ce.value_date, 23) AS value_day,
            ce.value_bool, CAST(ce.value_json AS NVARCHAR(4000)) AS value_json
     FROM rr
     LEFT JOIN Cells ce ON ce.row_id = rr.row_id
     LEFT JOIN Columns c ON c.column_id = ce.column_id AND c.is_deleted = 0`, { cap: db_1.T.int(exports.ROW_LIMIT + 1), date: db_1.T.text(exports.DATE_COL), ids: (0, db_1.jsonParam)(sheetIds), headIn: (0, db_1.jsonParam)(headInRange), ...range });
    return { ...empty, ...build(form, columns, colIdx, cells, fileOf, head) };
}
/** long rows (one per cell) → one row per line with its cells in the order of `columns` (exported for the tests) */
function build(form, columns, colIdx, cells, fileOf, head) {
    const byRow = new Map();
    const dateAt = colIdx.get(exports.DATE_COL);
    for (const c of cells) {
        const id = lower(c.row_id);
        let row = byRow.get(id);
        if (!row) {
            const f = fileOf.get(lower(c.sheet_id)) ?? { fileId: '', fileName: '' };
            row = { id, fileId: f.fileId, fileName: f.fileName, docNo: head.get(f.fileId)?.docNo ?? null, day: null, order: Number(c.row_order) || 0, cells: columns.map(() => null), ng: [] };
            byRow.set(id, row);
        }
        if (c.column_name == null)
            continue;
        const at = colIdx.get(String(c.column_name));
        if (at !== undefined)
            row.cells[at] = cellValue(c);
    }
    let rows = [...byRow.values()];
    for (const r of rows) {
        r.day = (dateAt !== undefined ? r.cells[dateAt] : null) ?? head.get(r.fileId)?.day ?? null;
        if (dateAt !== undefined && r.cells[dateAt] == null)
            r.cells[dateAt] = r.day;
        r.ng = failures(form, (n) => { const i = colIdx.get(n); return i === undefined ? null : r.cells[i]; });
    }
    // a line that is completely empty (added and never filled) is not a check
    rows = rows.filter((r) => r.cells.some((v, i) => i !== dateAt && v != null && !(Array.isArray(v) && !v.length) && String(v).trim() !== ''));
    const truncated = rows.length > exports.ROW_LIMIT;
    if (truncated)
        rows = rows.slice(0, exports.ROW_LIMIT);
    rows.sort((a, b) => (b.day ?? '').localeCompare(a.day ?? '') || (a.docNo ?? '').localeCompare(b.docNo ?? '') || a.order - b.order);
    return { columns, rows, truncated, documents: new Set(rows.map((r) => r.fileId)).size };
}
//# sourceMappingURL=service.js.map