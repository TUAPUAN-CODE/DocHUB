"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DATA_SHEETS = void 0;
exports.findSheets = findSheets;
exports.sheetAsRows = sheetAsRows;
exports.sheetObjects = sheetObjects;
const db_1 = require("../../config/db");
const cellWriter_1 = require("../../services/cellWriter");
const rowQuery_1 = require("../../services/rowQuery");
const model_1 = require("./model");
exports.DATA_SHEETS = [
    { key: 'pd', like: 'IR LINE %', sheet: 'IR QC Line', kind: 'ir_line' },
    { key: 'label', like: 'IR ปิดฉลาก %', sheet: 'IR QC ปิดฉลาก', kind: 'ir_wh' },
    { key: 'load', like: 'IR Load %', sheet: 'IR QC Load', kind: 'ir_wh' },
    { key: 'sap', like: 'Product Quantity % SAP', sheet: 'SAP', kind: 'sap' },
    { key: 'daily', like: 'ยอดผลิตรายวัน %', sheet: 'ยอดผลิตรายวัน', kind: 'daily' },
];
const MAX_PAGES = 30; // 30,000 rows per sheet is far more than a month holds
/** every data sheet of a kind inside the RFT folder (optionally one year: names carry yyyy-MM) */
async function findSheets(def, year) {
    const rows = await (0, db_1.q)(`WITH t AS (SELECT folder_id FROM Folders WHERE folder_name = @root AND parent_id IS NULL AND is_deleted = 0
                                 UNION ALL SELECT c.folder_id FROM Folders c JOIN t ON c.parent_id = t.folder_id WHERE c.is_deleted = 0)
                        SELECT f.file_name, s.sheet_id FROM Files f JOIN Sheets s ON s.file_id = f.file_id AND s.is_deleted = 0
                        WHERE f.is_deleted = 0 AND f.folder_id IN (SELECT folder_id FROM t) AND f.file_name LIKE @like AND s.sheet_name = @sh
                          AND (@yr IS NULL OR f.file_name LIKE @yr) ORDER BY f.file_name`, { root: db_1.T.text(model_1.RFT_NAMES.root), like: db_1.T.text(def.like), sh: db_1.T.text(def.sheet), yr: db_1.T.text(year ? `%${year}-%` : null) });
    return rows.map((r) => ({ fileName: String(r.file_name), sheetId: String(r.sheet_id).toLowerCase(), def }));
}
/** a sheet of DocHUB as rows (header = the column names, so the Excel parsers read it unchanged) */
async function sheetAsRows(sheetId) {
    const cols = await (0, cellWriter_1.loadColumns)(sheetId);
    const out = [cols.map((c) => c.column_name)];
    for (let page = 1; page <= MAX_PAGES; page++) {
        const r = await (0, rowQuery_1.queryRows)(sheetId, cols, { page, pageSize: 1000 });
        for (const row of r.rows)
            out.push(cols.map((c) => { const v = row.values[c.column_id]; return v === undefined || v === '' ? null : v; }));
        if (r.rows.length < 1000)
            break;
    }
    return out;
}
/** the rows of a sheet as {column name → value} (settings sheets: ไลน์ / Target …) */
async function sheetObjects(fileName, sheetName) {
    const r = await (0, db_1.q)(`SELECT TOP 1 s.sheet_id FROM Sheets s JOIN Files f ON f.file_id = s.file_id
                     WHERE f.is_deleted = 0 AND s.is_deleted = 0 AND f.file_name = @f AND s.sheet_name = @s ORDER BY f.created_at`, { f: db_1.T.text(fileName), s: db_1.T.text(sheetName) });
    if (!r.length)
        return null;
    const rows = await sheetAsRows(String(r[0].sheet_id));
    const head = (rows[0] ?? []);
    return rows.slice(1).map((row) => Object.fromEntries(head.map((h, i) => [h, row[i]])));
}
//# sourceMappingURL=data.js.map