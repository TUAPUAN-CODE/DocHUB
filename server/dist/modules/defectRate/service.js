"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.options = exports.COLS = exports.sheetName = exports.SHEETS = exports.V3_FILE_NAME = exports.FILE = exports.OLD_CUP = exports.scaleOf = exports.SCALE_DB = exports.LINES_OF = exports.CUSTOMER_KEYS = exports.CUSTOMERS = exports.LINES = void 0;
exports.lineSheet = lineSheet;
exports.enteredByDay = enteredByDay;
exports.defectRate = defectRate;
const db_1 = require("../../config/db");
const http_1 = require("../../shared/http");
const service_1 = require("../netweight/service");
/**
 * Defect Rate (LNW, OVF) dashboard: pick a customer, then one of its production lines (Cup1 … Cup11).
 *   customers: Soup Cup (Sharejoy, Spread, Warw) · Appetizer · Selection · Greenies · Nutro · Trio
 *   data of a line = the rows typed into the sheet CupN of the file "Defect Rate (LNW, OVF) CupN" (one file per line), added up per day;
 *   one exception, SCALE_DB: Appetizer + Cup3 reads the scale database (netweight) only, never the typed table.
 * Which lines a customer has is LINES_OF below (for now every customer has every line — the owner will say later which line belongs to whom;
 * change it here only: the page reads it from GET /api/defect-rate/options).
 *   Total defect = LNW + OVF · %LNW = LNW / PD · %Over NW = OVF / PD · %Defect rate = Total / PD · PPM = Total / PD × 1,000,000
 * A sheet is found by its seeded id, or — when the seed was skipped because a file of that name already existed — by file name + sheet name.
 */
exports.LINES = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11'];
exports.CUSTOMERS = [
    { key: 'soup', label: 'Soup Cup', note: 'Sharejoy, Spread, Warw' },
    { key: 'appetizer', label: 'Appetizer', note: '' },
    { key: 'selection', label: 'Selection', note: '' },
    { key: 'greenies', label: 'Greenies', note: '' },
    { key: 'nutro', label: 'Nutro', note: '' },
    { key: 'trio', label: 'Trio', note: '' },
];
exports.CUSTOMER_KEYS = exports.CUSTOMERS.map((c) => c.key);
/** the lines of each customer (in the order of the dropdown) */
exports.LINES_OF = {
    soup: exports.LINES, appetizer: exports.LINES, selection: exports.LINES, greenies: exports.LINES, nutro: exports.LINES, trio: exports.LINES,
};
/** customer + line read from the scale database: [line on the scale database, customer name prefix there] */
exports.SCALE_DB = { appetizer: { '3': ['Cup 3', 'Mars'] } };
const scaleOf = (c, l) => exports.SCALE_DB[c]?.[l] ?? null;
exports.scaleOf = scaleOf;
/** the links of the old dashboard (?cup=2 | 3 | 3wh | 9 | 10 | 11) */
exports.OLD_CUP = {
    '2': { customer: 'soup', line: '2' }, '3wh': { customer: 'soup', line: '3' }, '3': { customer: 'appetizer', line: '3' },
    '9': { customer: 'appetizer', line: '9' }, '10': { customer: 'soup', line: '10' }, '11': { customer: 'soup', line: '11' },
};
/**
 * one file per line in the folder "Defect Rate (LNW, OVF)": "Defect Rate (LNW, OVF) CupN" (zz_defect_rate_lines_v4.sql).
 * Older names are still recognised: "… Cup2 Sharejoy" etc. (zz_defect_rate_cups_v3_names.sql) and "Defect Rate (LNW, OVF)" (the sheets once shared one file)
 */
exports.FILE = {
    id: '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b201', folder: 'Defect Rate (LNW, OVF)', oneFileName: 'Defect Rate (LNW, OVF)',
    fileName: (line) => `Defect Rate (LNW, OVF) Cup${line}`,
};
/** names the v3 seed gave (only these lines had one) */
exports.V3_FILE_NAME = {
    '2': 'Defect Rate (LNW, OVF) Cup2 Sharejoy', '3': 'Defect Rate (LNW, OVF) Cup3 Sharejoy', '9': 'Defect Rate (LNW, OVF) Cup9 Appetizer',
    '10': 'Defect Rate (LNW, OVF) Cup10 Nuto-Selection', '11': 'Defect Rate (LNW, OVF) Cup11 Nuto-Selection',
};
exports.SHEETS = {
    '1': { fileId: '008c0703-cd72-5d7a-a79a-c6ddf3b95792', sheetId: '4d70fe6b-ebc5-586a-8fc8-9eb719ad55e5' },
    '2': { fileId: '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b201', sheetId: '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b202' },
    '3': { fileId: '4328b8c3-1ac2-568f-9958-e0cc2a8b6685', sheetId: '2cf9edfa-3a09-57a3-895b-0e5a8fd5e624' },
    '4': { fileId: '840cf0cd-1fe8-5d3b-bbf5-1fb69149c42b', sheetId: 'b32b6c83-1304-52b3-9a6e-694772012717' },
    '5': { fileId: 'b13a30df-66cc-5640-b64b-483d10d8d286', sheetId: 'ff3300e1-cf67-57ad-80e6-003012a3c770' },
    '6': { fileId: '96621111-c159-5a82-9fca-cb1622470c0b', sheetId: '25883b2a-111e-543d-94c5-23e89a0ad943' },
    '7': { fileId: '5e84eefe-e46f-5dec-9203-7594fb2da49a', sheetId: 'adb98d39-4a45-5578-89ab-2ac148d485b9' },
    '8': { fileId: 'f7231216-20ac-58e4-b430-a9be030746e6', sheetId: '5cb2b368-6e19-54fe-854d-5c2b3a814636' },
    '9': { fileId: '3e6d6487-79e1-5b17-a621-c19ed0f16bf8', sheetId: '7ca98ae7-f60b-5240-8dd6-09c30c7cc86f' },
    '10': { fileId: '2839b24f-85d8-51a2-9c40-04a954ed6597', sheetId: 'e1f93e17-e9ee-58bb-a36c-138602a595d2' },
    '11': { fileId: 'ece1b4f9-ea34-5bfa-8928-b394850ffecc', sheetId: '1079f3ae-f096-585d-a324-69608873d2b7' },
};
const sheetName = (line) => `Cup${line}`;
exports.sheetName = sheetName;
exports.COLS = { date: 'Date', pd: 'PD Quantity', lnw: 'LNW', ovf: 'OVF' };
async function lineSheet(line) {
    const r = await (0, db_1.q1)(`SELECT TOP 1 s.sheet_id, s.file_id FROM Sheets s JOIN Files f ON f.file_id = s.file_id
     WHERE f.is_deleted = 0 AND s.is_deleted = 0
       AND (s.sheet_id = @sid OR (f.file_name IN (@f1, @f2, @f3) AND s.sheet_name = @s))
     ORDER BY CASE WHEN s.sheet_id = @sid THEN 0 ELSE 1 END, f.created_at`, { sid: db_1.T.uuid(exports.SHEETS[line].sheetId), f1: exports.FILE.fileName(line), f2: exports.V3_FILE_NAME[line] ?? exports.FILE.fileName(line), f3: exports.FILE.oneFileName, s: (0, exports.sheetName)(line) });
    return r ? { sheetId: String(r.sheet_id).toLowerCase(), fileId: String(r.file_id).toLowerCase() } : null;
}
const addDay = (s) => new Date(Date.parse(`${s}T00:00:00Z`) + 86_400_000);
/** the rows typed into the sheet, added up per day (null: the sheet or one of its four columns is not there) */
async function enteredByDay(line, from, to) {
    const sheet = await lineSheet(line);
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
async function defectRate(customer, line, from, to) {
    const scale = (0, exports.scaleOf)(customer, line);
    if (scale) {
        if (!(0, service_1.enabled)())
            throw (0, http_1.badRequest)('ยังไม่ได้ตั้งค่าฐานเครื่องชั่ง — ติดต่อผู้ดูแลระบบ');
        const rows = await (0, service_1.defectByDay)(from, to, scale[0], scale[1]);
        return { customer, line, source: 'db', fileId: null, sheetId: null, rows: rows.map((x) => ({ ...x, src: 'db' })) };
    }
    const entered = await enteredByDay(line, from, to);
    if (!entered)
        throw (0, http_1.badRequest)(`ไม่พบชีต ${(0, exports.sheetName)(line)} ในไฟล์ "${exports.FILE.fileName(line)}" หรือคอลัมน์ Date / PD Quantity / LNW / OVF ถูกลบ — ตรวจในหน้าไฟล์ทั้งหมด`);
    return { customer, line, source: 'entered', fileId: entered.fileId, sheetId: entered.sheetId, rows: entered.rows.map((x) => ({ ...x, readings: x.pd, src: 'entered' })) };
}
/** what the page shows: the customers with their lines, which ones read the scale database, and the old ?cup= links */
const options = () => ({
    customers: exports.CUSTOMERS.map((c) => ({
        ...c, lines: exports.LINES_OF[c.key].map((l) => ({ line: l, label: `Cup${l}`, source: (0, exports.scaleOf)(c.key, l) ? 'db' : 'entered', fileName: exports.FILE.fileName(l) })),
    })),
    oldCup: exports.OLD_CUP,
});
exports.options = options;
//# sourceMappingURL=service.js.map