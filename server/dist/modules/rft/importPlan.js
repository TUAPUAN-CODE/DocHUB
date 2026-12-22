"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.unknownKind = exports.saveReport = exports.SAVE = void 0;
exports.checkDailyFile = checkDailyFile;
exports.sheetByNames = sheetByNames;
exports.splitNew = splitNew;
exports.planFile = planFile;
const db_1 = require("../../config/db");
const cellWriter_1 = require("../../services/cellWriter");
const data_1 = require("./data");
const daily_1 = require("./daily");
const diagnose_1 = require("./diagnose");
const mapRows_1 = require("./mapRows");
const model_1 = require("./model");
const naming_1 = require("./naming");
const parse_1 = require("./parse");
exports.SAVE = `DELETE FROM RftChecks WHERE file_name = @n AND kind = @k;
  INSERT INTO RftChecks (file_name, kind, period_year, period_month, plant, status, rows_read, rows_kept, report_json, checked_by)
  VALUES (@n, @k, @y, @m, @p, @s, @rr, @rk, @j, @u)`;
const saveReport = (r, userId) => (0, db_1.q)(exports.SAVE, {
    n: db_1.T.text(r.file), k: db_1.T.text(r.kind), y: db_1.T.int(r.period?.year), m: db_1.T.int(r.period?.month), p: db_1.T.text(r.plant), s: db_1.T.text(r.status),
    rr: db_1.T.int(r.rowsRead), rk: db_1.T.int(r.rowsKept), j: db_1.T.text(JSON.stringify(r)), u: db_1.T.uuid(userId)
});
exports.saveReport = saveReport;
const unknownKind = (name) => ({ file: name, kind: 'ir_line', period: null, plant: null, status: 'error', sheets: [], usedSheet: null, headerRow: null, rowsRead: 0, rowsKept: 0, rowsSkipped: 0, columnsFound: [], columnsMissing: [],
    issues: [{ severity: 'error', code: 'kind_unknown', message: 'ดูจากชื่อไฟล์ไม่ออกว่าเป็นไฟล์ประเภทไหน', hint: 'เลือกประเภทไฟล์เอง หรือตั้งชื่อแบบ NRFT2026-11-PF1.xlsx · IR-PD2026-11-….xlsx · NRFT2026-11-WH.xlsx · Product Quantity2026-11-SAP.xlsx · F3PFPF06-02-11-26 DS.xlsx', count: 1, examples: [{ value: name }] }] });
exports.unknownKind = unknownKind;
/** a daily production file (DS / NS): the product sheets are parsed, then the rows are checked like the DocHUB sheet of ยอดผลิตรายวัน */
function checkDailyFile(sheets, name, lines) {
    const p = (0, daily_1.parseDaily)(sheets, name);
    const head = ['วันที่', 'กะ', 'ไลน์', 'โค้ด', 'Production Order', 'รับเข้าสโตร์'];
    const rows = [head, ...p.rows.map((r) => [r.date, r.shift, r.lineRaw ? (lines.resolve(r.lineRaw, ['Auto', 'Pouch']).line?.name ?? r.lineRaw) : null, r.code, r.order, r.received])];
    const rep = (0, diagnose_1.checkSheets)([{ name: 'ยอดผลิตรายวัน', rows, firstRow: 0 }], 'ยอดผลิตรายวัน ' + (p.fileDate ?? '').slice(0, 7), 'daily', { lines });
    rep.file = name;
    rep.period = p.fileDate ? { year: +p.fileDate.slice(0, 4), month: +p.fileDate.slice(5, 7) } : null;
    rep.sheets = p.sheets.map((s) => ({ name: s.name, used: s.used, rows: 0, note: s.note }));
    rep.usedSheet = p.sheets.filter((s) => s.used).map((s) => s.name).join(', ') || null;
    for (const pr of p.problems)
        rep.issues.push({ severity: 'warn', code: 'daily_form', message: pr.message, sheet: pr.sheet, count: 1, examples: [{ row: pr.row, value: pr.value }] });
    if (!p.sheets.some((s) => s.used))
        rep.issues.unshift({ severity: 'error', code: 'no_product_sheet', message: 'ไม่พบชีตยอดผลิต (ชีตที่มีหัว "CAN IN PUT" / รับเข้าสโตร์)', hint: 'ตรวจว่าเป็นไฟล์ F3PFPF01 / F3PFPF06 ของ PF1 / PF2', count: 1, examples: [] });
    rep.status = rep.issues.some((i) => i.severity === 'error') ? 'error' : rep.issues.some((i) => i.severity === 'warn') ? 'warn' : 'ok';
    return rep;
}
async function sheetByNames(file, sheet) {
    const r = await (0, db_1.q)(`WITH t AS (SELECT folder_id FROM Folders WHERE folder_name = @root AND parent_id IS NULL AND is_deleted = 0
                              UNION ALL SELECT c.folder_id FROM Folders c JOIN t ON c.parent_id = t.folder_id WHERE c.is_deleted = 0)
                     SELECT TOP 1 s.sheet_id FROM Files f JOIN Sheets s ON s.file_id = f.file_id AND s.is_deleted = 0
                     WHERE f.is_deleted = 0 AND f.folder_id IN (SELECT folder_id FROM t) AND f.file_name = @f AND (@s IS NULL OR s.sheet_name = @s) ORDER BY s.sort_order`, { root: db_1.T.text(model_1.RFT_NAMES.root), f: db_1.T.text(file), s: db_1.T.text(sheet) });
    return r.length ? String(r[0].sheet_id).toLowerCase() : null;
}
/** the rows that are not in the sheet yet (and not twice in the file); the others are counted as duplicates — every row is looked at, a duplicate never ends the loop */
function splitNew(vals, seen, kind) {
    const fresh = [];
    let duplicates = 0;
    for (const v of vals) {
        const sig = (0, mapRows_1.signature)(kind, v);
        if (seen.has(sig)) {
            duplicates++;
            continue;
        }
        seen.add(sig);
        fresh.push(v);
    }
    return { fresh, duplicates };
}
/**
 * One Excel file → the rows for its DocHUB sheet (nothing is written here). Used by the upload page (POST /rft/import-plan) and by the daily
 * OneDrive sync, so both read a file exactly the same way. Rows already in the sheet are counted as duplicates and left out.
 */
async function planFile(f, lines, userId) {
    const name = f.name;
    const kind = f.kindHint;
    if (!kind)
        return { file: name, kind: 'ir_line', targetFile: null, sheetId: null, report: (0, exports.unknownKind)(name), error: 'ไม่รู้ประเภทไฟล์', rows: [], duplicates: 0, unresolvedLines: [] };
    const unresolved = new Set();
    let sheets;
    try {
        sheets = (0, parse_1.readSheets)(f.buffer);
    }
    catch {
        return { file: name, kind, targetFile: null, sheetId: null, report: { ...(0, exports.unknownKind)(name), kind }, error: 'เปิดไฟล์ไม่ได้', rows: [], duplicates: 0, unresolvedLines: [] };
    }
    const report = kind === 'daily' ? checkDailyFile(sheets, name, lines) : (0, diagnose_1.checkFile)(f.buffer, name, kind, { lines });
    await (0, exports.saveReport)(report, userId);
    const item = { file: name, kind, targetFile: null, sheetId: null, report, rows: [], duplicates: 0, unresolvedLines: [] };
    if (report.status === 'error') {
        item.error = 'ไฟล์มีปัญหาที่ทำให้นำเข้าไม่ได้ — ดูรายงาน';
        return item;
    }
    // read the rows by the layout of the file
    let vals = [];
    let plant = report.plant, fileDate = null;
    const sh = sheets.find((s) => s.name === report.usedSheet) ?? sheets[0];
    if (kind === 'ir_line')
        vals = (0, parse_1.parseIrLineRows)(sh.rows, undefined).map((r) => (0, mapRows_1.irLineVals)(r, lines, unresolved));
    else if (kind === 'ir_wh')
        vals = (0, parse_1.parseIrWhRows)(sh.rows, undefined).map((r) => (0, mapRows_1.irWhVals)(r, lines, unresolved));
    else if (kind === 'sap')
        vals = (0, parse_1.parseSapRows)(sh.rows, undefined).map(mapRows_1.sapVals);
    else {
        const p = (0, daily_1.parseDaily)(sheets, name);
        fileDate = p.fileDate;
        plant = null;
        vals = p.rows.map((r) => (0, mapRows_1.dailyVals)(r, name, lines, unresolved));
    }
    const t = (0, naming_1.targetOf)(kind, name, plant, fileDate);
    if (!t) {
        item.error = kind === 'daily' ? 'อ่านวันที่จากชื่อไฟล์ไม่ได้ (ต้องเป็นแบบ F3PFPF06-02-11-26 DS.xlsx)' : 'บอกเดือน/โรงจากชื่อไฟล์ไม่ได้ — ตั้งชื่อแบบ NRFT2026-11-PF1.xlsx';
        return item;
    }
    item.targetFile = t.file;
    const sheetId = await sheetByNames(t.file, t.sheet);
    if (!sheetId) {
        item.error = `ไม่พบไฟล์ "${t.file}" (ชีต ${t.sheet}) ในโฟลเดอร์ ${model_1.RFT_NAMES.root} — ให้ผู้ดูแลรัน scripts/buildRft.ts สำหรับปีนี้ก่อน`;
        return item;
    }
    item.sheetId = sheetId;
    // rows already there are skipped (the same file sent twice)
    const sigKind = kind === 'daily' ? 'daily' : kind;
    const existing = await (0, data_1.sheetAsRows)(sheetId);
    const head = (existing[0] ?? []);
    const seen = new Set(existing.slice(1).map((r) => (0, mapRows_1.signature)(sigKind, Object.fromEntries(head.map((h, i) => [h, r[i]])))));
    const cols = new Map((await (0, cellWriter_1.loadColumns)(sheetId)).map((c) => [String(c.column_name), String(c.column_id).toLowerCase()]));
    let no = existing.length;
    const { fresh, duplicates } = splitNew(vals, seen, sigKind);
    item.duplicates = duplicates;
    for (const v of fresh) {
        const values = {};
        for (const [k, val] of Object.entries(v)) {
            const id = cols.get(k);
            if (id && val !== null && val !== undefined && val !== '')
                values[id] = val;
        }
        item.rows.push({ rowNo: no++, values });
    }
    item.unresolvedLines = [...unresolved];
    return item;
}
//# sourceMappingURL=importPlan.js.map