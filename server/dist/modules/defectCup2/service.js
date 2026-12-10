"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CUP2 = void 0;
exports.cup2Sheet = cup2Sheet;
exports.cup2ByDay = cup2ByDay;
const db_1 = require("../../config/db");
/**
 * Defect Rate (LNW, OVF) Cup2: the numbers are typed (or pasted from the QC Excel) into the file "Defect Rate (LNW, OVF) Cup2"
 * (seed database/seed/defect_rate_cup2.sql); this page only adds the rows of each day together.
 *   Total defect = LNW + OVF · %LNW = LNW / PD · %Over NW = OVF / PD · %Defect rate = Total / PD · PPM = Total / PD × 1,000,000
 * The sheet is found by its seeded id, or — when the seed was skipped because a file of that name already existed — by file / sheet name.
 */
exports.CUP2 = {
    fileId: '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b201',
    sheetId: '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b202',
    fileName: 'Defect Rate (LNW, OVF) Cup2',
    sheetName: 'Cup2',
    cols: { date: 'Date', pd: 'PD Quantity', lnw: 'LNW', ovf: 'OVF' },
};
async function cup2Sheet() {
    const r = await (0, db_1.q1)(`SELECT TOP 1 s.sheet_id, s.file_id FROM Sheets s JOIN Files f ON f.file_id = s.file_id
     WHERE f.is_deleted = 0 AND s.is_deleted = 0
       AND ((s.sheet_id = @sid) OR (f.file_name = @f AND s.sheet_name = @s))
     ORDER BY CASE WHEN s.sheet_id = @sid THEN 0 ELSE 1 END, f.created_at`, { sid: db_1.T.uuid(exports.CUP2.sheetId), f: exports.CUP2.fileName, s: exports.CUP2.sheetName });
    return r ? { sheetId: String(r.sheet_id).toLowerCase(), fileId: String(r.file_id).toLowerCase() } : null;
}
const addDay = (s) => new Date(Date.parse(`${s}T00:00:00Z`) + 86_400_000);
async function cup2ByDay(from, to) {
    const sheet = await cup2Sheet();
    if (!sheet)
        return null;
    const { sheetId, fileId } = sheet;
    const cols = await (0, db_1.q)(`SELECT column_id, column_name FROM Columns WHERE sheet_id = @s AND is_deleted = 0`, { s: db_1.T.uuid(sheetId) });
    const id = (name) => {
        const c = cols.find((x) => String(x.column_name).trim() === name);
        return c ? db_1.T.uuid(String(c.column_id)) : null;
    };
    const cd = id(exports.CUP2.cols.date), cp = id(exports.CUP2.cols.pd), cl = id(exports.CUP2.cols.lnw), co = id(exports.CUP2.cols.ovf);
    if (!cd || !cp || !cl || !co)
        return null;
    // Cells.value_int / value_float: a pasted "2,630.0" may be stored either way, so take whichever is filled
    const rows = await (0, db_1.q)(`SELECT CONVERT(varchar(10), d.value_date, 23) AS day,
            SUM(COALESCE(p.value_int, p.value_float, 0)) AS pd,
            SUM(COALESCE(l.value_int, l.value_float, 0)) AS lnw,
            SUM(COALESCE(o.value_int, o.value_float, 0)) AS ovf,
            COUNT_BIG(*) AS records
     FROM Rows r
     JOIN Cells d ON d.row_id = r.row_id AND d.column_id = @cd
     LEFT JOIN Cells p ON p.row_id = r.row_id AND p.column_id = @cp
     LEFT JOIN Cells l ON l.row_id = r.row_id AND l.column_id = @cl
     LEFT JOIN Cells o ON o.row_id = r.row_id AND o.column_id = @co
     WHERE r.sheet_id = @s AND r.is_deleted = 0 AND d.value_date >= @from AND d.value_date < @to
     GROUP BY CONVERT(varchar(10), d.value_date, 23)
     ORDER BY 1`, { s: db_1.T.uuid(sheetId), cd, cp, cl, co, from: db_1.T.dt(new Date(`${from}T00:00:00Z`)), to: db_1.T.dt(addDay(to)) });
    return { fileId, rows: rows.map((x) => ({ day: String(x.day), pd: Number(x.pd), lnw: Number(x.lnw), ovf: Number(x.ovf), records: Number(x.records) })) };
}
//# sourceMappingURL=service.js.map