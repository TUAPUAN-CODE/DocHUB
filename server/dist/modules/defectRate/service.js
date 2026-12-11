"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.COLS = exports.CUPS = exports.FILE = void 0;
exports.cupSheet = cupSheet;
exports.enteredByDay = enteredByDay;
exports.mergeDays = mergeDays;
exports.defectRate = defectRate;
const db_1 = require("../../config/db");
const logger_1 = require("../../shared/logger");
const service_1 = require("../netweight/service");
/** one file per cup in the folder "Defect Rate (LNW, OVF)": "Defect Rate (LNW, OVF) Cup2" / "… Cup3" / "… Cup9" (before zz_defect_rate_cups_split.sql the three sheets shared the file "Defect Rate (LNW, OVF)") */
exports.FILE = { id: '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b201', folder: 'Defect Rate (LNW, OVF)', oneFileName: 'Defect Rate (LNW, OVF)', fileName: (cup) => `Defect Rate (LNW, OVF) Cup${cup}` };
exports.CUPS = {
    '2': { sheetId: '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b202', sheetName: 'Cup2' },
    '3': { sheetId: '2cf9edfa-3a09-57a3-895b-0e5a8fd5e624', sheetName: 'Cup3' },
    '9': { sheetId: '7ca98ae7-f60b-5240-8dd6-09c30c7cc86f', sheetName: 'Cup9' },
};
exports.COLS = { date: 'Date', pd: 'PD Quantity', lnw: 'LNW', ovf: 'OVF' };
async function cupSheet(cup) {
    const c = exports.CUPS[cup];
    const r = await (0, db_1.q1)(`SELECT TOP 1 s.sheet_id, s.file_id FROM Sheets s JOIN Files f ON f.file_id = s.file_id
     WHERE f.is_deleted = 0 AND s.is_deleted = 0
       AND (s.sheet_id = @sid OR (f.file_name IN (@f1, @f2) AND s.sheet_name = @s))
     ORDER BY CASE WHEN s.sheet_id = @sid THEN 0 ELSE 1 END, f.created_at`, { sid: db_1.T.uuid(c.sheetId), f1: exports.FILE.fileName(cup), f2: exports.FILE.oneFileName, s: c.sheetName });
    return r ? { sheetId: String(r.sheet_id).toLowerCase(), fileId: String(r.file_id).toLowerCase() } : null;
}
const addDay = (s) => new Date(Date.parse(`${s}T00:00:00Z`) + 86_400_000);
/** the rows typed into the sheet, added up per day (null: the sheet or one of its four columns is not there) */
async function enteredByDay(cup, from, to) {
    const sheet = await cupSheet(cup);
    if (!sheet)
        return null;
    const { sheetId, fileId } = sheet;
    const cols = await (0, db_1.q)(`SELECT column_id, column_name FROM Columns WHERE sheet_id = @s AND is_deleted = 0`, { s: db_1.T.uuid(sheetId) });
    const id = (name) => {
        const c = cols.find((x) => String(x.column_name).trim() === name);
        return c ? db_1.T.uuid(String(c.column_id)) : null;
    };
    const cd = id(exports.COLS.date), cp = id(exports.COLS.pd), cl = id(exports.COLS.lnw), co = id(exports.COLS.ovf);
    if (!cd || !cp || !cl || !co)
        return null;
    // Cells.value_int / value_float: a pasted "2,630.0" may be stored either way, so take whichever is filled
    const rows = await (0, db_1.q)(`SELECT CONVERT(varchar(10), d.value_date, 23) AS day,
            SUM(COALESCE(p.value_int, p.value_float, 0)) AS pd,
            SUM(COALESCE(l.value_int, l.value_float, 0)) AS lnw,
            SUM(COALESCE(o.value_int, o.value_float, 0)) AS ovf
     FROM Rows r
     JOIN Cells d ON d.row_id = r.row_id AND d.column_id = @cd
     LEFT JOIN Cells p ON p.row_id = r.row_id AND p.column_id = @cp
     LEFT JOIN Cells l ON l.row_id = r.row_id AND l.column_id = @cl
     LEFT JOIN Cells o ON o.row_id = r.row_id AND o.column_id = @co
     WHERE r.sheet_id = @s AND r.is_deleted = 0 AND d.value_date >= @from AND d.value_date < @to
     GROUP BY CONVERT(varchar(10), d.value_date, 23)
     ORDER BY 1`, { s: db_1.T.uuid(sheetId), cd, cp, cl, co, from: db_1.T.dt(new Date(`${from}T00:00:00Z`)), to: db_1.T.dt(addDay(to)) });
    return { fileId, sheetId, rows: rows.map((x) => ({ day: String(x.day), pd: Number(x.pd), lnw: Number(x.lnw), ovf: Number(x.ovf) })) };
}
/** Days of the scale database (Cup 3, Mars) and of the entered rows added together, oldest first. An entered row has one base (PD Quantity), used for both bases. */
function mergeDays(db, entered) {
    const m = new Map();
    for (const x of db)
        m.set(x.day, { day: x.day, pd: x.pd, lnw: x.lnw, ovf: x.ovf, readings: x.readings, src: 'db' });
    for (const x of entered) {
        const cur = m.get(x.day);
        if (!cur)
            m.set(x.day, { day: x.day, pd: x.pd, lnw: x.lnw, ovf: x.ovf, readings: x.pd, src: 'entered' });
        else {
            cur.pd += x.pd;
            cur.lnw += x.lnw;
            cur.ovf += x.ovf;
            cur.readings += x.pd;
            cur.src = 'both';
        }
    }
    return [...m.values()].sort((a, b) => a.day.localeCompare(b.day));
}
async function defectRate(cup, from, to) {
    const entered = await enteredByDay(cup, from, to);
    let db = 'none';
    let dbMessage = null;
    let dbRows = [];
    if (cup === '3') {
        if (!(0, service_1.enabled)()) {
            db = 'off';
            dbMessage = 'ยังไม่ได้ตั้งค่าฐานเครื่องชั่ง — แสดงเฉพาะข้อมูลที่กรอกในตาราง';
        }
        else {
            try {
                dbRows = await (0, service_1.defectByDay)(from, to, 'Cup 3', 'Mars');
                db = 'ok';
            }
            catch (e) {
                db = 'error';
                dbMessage = 'อ่านฐานเครื่องชั่งไม่สำเร็จ — แสดงเฉพาะข้อมูลที่กรอกในตาราง';
                logger_1.logger.warn(`defect rate Cup3: scale database failed: ${e.message}`);
            }
        }
    }
    return { cup, fileId: entered?.fileId ?? null, sheetId: entered?.sheetId ?? null, rows: mergeDays(dbRows, entered?.rows ?? []), db, dbMessage };
}
//# sourceMappingURL=service.js.map