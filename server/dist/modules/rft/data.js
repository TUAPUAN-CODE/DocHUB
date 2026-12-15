"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DATA_SHEETS = void 0;
exports.findSheets = findSheets;
exports.sheetAsRows = sheetAsRows;
exports.sheetObjects = sheetObjects;
const db_1 = require("../../config/db");
const cellWriter_1 = require("../../services/cellWriter");
const cellValue_1 = require("../../shared/cellValue");
const model_1 = require("./model");
/** sheet null = every sheet of the file (IR QC DATA files have one sheet per area: IR Seal / IR Packing / … — all hold the same columns) */
exports.DATA_SHEETS = [
    { key: 'pd', like: ['IR LINE %', 'NRFT %'], sheet: null, kind: 'ir_line' },
    { key: 'label', like: 'IR ปิดฉลาก %', sheet: null, kind: 'ir_wh' },
    { key: 'load', like: 'IR Load %', sheet: null, kind: 'ir_wh' },
    { key: 'sap', like: ['SAP Quantity %', 'Product Quantity % SAP'], sheet: 'SAP', kind: 'sap' },
    { key: 'daily', like: 'ยอดผลิตรายวัน %', sheet: 'ยอดผลิตรายวัน', kind: 'daily' },
];
/** every data sheet of a kind inside the RFT folder (optionally one year: names carry yyyy-MM) */
async function findSheets(def, year, opts = {}) {
    const nl = opts.nolock ? ' WITH (NOLOCK)' : '';
    const likes = Array.isArray(def.like) ? def.like : [def.like];
    const out = [];
    for (const like of likes) {
        const rows = await (0, db_1.q)(`WITH t AS (SELECT folder_id FROM Folders${nl} WHERE folder_name = @root AND parent_id IS NULL AND is_deleted = 0
                                   UNION ALL SELECT c.folder_id FROM Folders c${nl} JOIN t ON c.parent_id = t.folder_id WHERE c.is_deleted = 0)
                          SELECT f.file_name, s.sheet_id FROM Files f${nl} JOIN Sheets s${nl} ON s.file_id = f.file_id AND s.is_deleted = 0
                          WHERE f.is_deleted = 0 AND f.folder_id IN (SELECT folder_id FROM t) AND f.file_name LIKE @like AND (@sh IS NULL OR s.sheet_name = @sh)
                            AND (@yr IS NULL OR f.file_name LIKE @yr) ORDER BY f.file_name, s.sort_order`, { root: db_1.T.text(model_1.RFT_NAMES.root), like: db_1.T.text(like), sh: db_1.T.text(def.sheet), yr: db_1.T.text(year ? `%${year}-%` : null) });
        for (const r of rows)
            out.push({ fileName: String(r.file_name), sheetId: String(r.sheet_id).toLowerCase(), def });
    }
    return out;
}
/**
 * a sheet of DocHUB as rows (header = the column names, so the Excel parsers read it unchanged). One set-based query for the whole sheet:
 * paging 1,000 rows at a time (OFFSET + a cell query per page) took minutes for the ~190k SAP rows of a year and stopped at 30,000 rows.
 */
async function sheetAsRows(sheetId, opts = {}) {
    const nl = opts.nolock ? ' WITH (NOLOCK)' : '';
    const cols = await (0, cellWriter_1.loadColumns)(sheetId);
    const at = new Map(cols.map((c, i) => [String(c.column_id).toLowerCase(), i]));
    const out = [cols.map((c) => c.column_name)];
    const cells = await (0, db_1.q)(`SELECT r.row_id, c.column_id, c.value_text, c.value_int, c.value_float, c.value_date, c.value_bool, c.value_json
     FROM Rows r${nl} JOIN Cells c${nl} ON c.row_id = r.row_id
     WHERE r.sheet_id = @s AND r.is_deleted = 0
     ORDER BY r.row_order, r.row_id`, { s: db_1.T.uuid(sheetId) });
    let rowId = null;
    let row = [];
    for (const c of cells) {
        const id = String(c.row_id).toLowerCase();
        if (id !== rowId) {
            rowId = id;
            row = cols.map(() => null);
            out.push(row);
        }
        const i = at.get(String(c.column_id).toLowerCase());
        if (i === undefined)
            continue;
        const v = (0, cellValue_1.fromStorage)(cols[i].data_type, c);
        row[i] = v === undefined || v === '' ? null : v;
    }
    return out;
}
/** the rows of a sheet as {column name → value} (settings sheets: ไลน์ / Target …) */
async function sheetObjects(fileName, sheetName, opts = {}) {
    const nl = opts.nolock ? ' WITH (NOLOCK)' : '';
    const r = await (0, db_1.q)(`SELECT TOP 1 s.sheet_id FROM Sheets s${nl} JOIN Files f${nl} ON f.file_id = s.file_id
                     WHERE f.is_deleted = 0 AND s.is_deleted = 0 AND f.file_name = @f AND s.sheet_name = @s ORDER BY f.created_at`, { f: db_1.T.text(fileName), s: db_1.T.text(sheetName) });
    if (!r.length)
        return null;
    const rows = await sheetAsRows(String(r[0].sheet_id), opts);
    const head = (rows[0] ?? []);
    return rows.slice(1).map((row) => Object.fromEntries(head.map((h, i) => [h, row[i]])));
}
//# sourceMappingURL=data.js.map