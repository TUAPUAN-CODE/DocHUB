"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.linePkgSheet = linePkgSheet;
exports.readLinePkg = readLinePkg;
exports.ensureLinePkg = ensureLinePkg;
const db_1 = require("../../config/db");
const logger_1 = require("../../shared/logger");
const structure_1 = require("../../services/structure");
const rowCreate_1 = require("../../services/rowCreate");
const permissions_1 = require("../../shared/permissions");
const data_1 = require("./data");
const model_1 = require("./model");
const linePkgPlan_1 = require("./linePkgPlan");
const years_1 = require("./years");
const lower = (s) => String(s).toLowerCase();
const COLORS = ['#1552F0', '#16A34A', '#F59E0B', '#E5484D'];
const opts = (xs) => xs.map((v, i) => ({ value: v, label: v, color: COLORS[i % COLORS.length] }));
/** the sheet "Line / PKG › ไลน์" and its column ids (null when it was not made yet) */
async function linePkgSheet(nolock = false) {
    const nl = nolock ? ' WITH (NOLOCK)' : '';
    const s = await (0, db_1.q1)(`SELECT TOP 1 s.sheet_id, s.file_id FROM Sheets s${nl} JOIN Files f${nl} ON f.file_id = s.file_id JOIN Folders fo${nl} ON fo.folder_id = f.folder_id
                      WHERE f.is_deleted = 0 AND s.is_deleted = 0 AND fo.is_deleted = 0 AND fo.parent_id IS NULL AND fo.folder_name = @fo AND f.file_name = @f AND s.sheet_name = @s ORDER BY f.created_at`, { fo: db_1.T.text(linePkgPlan_1.LINE_PKG_FOLDER), f: db_1.T.text(linePkgPlan_1.LINE_PKG_FILE), s: db_1.T.text(linePkgPlan_1.LINE_PKG_SHEET) });
    if (!s)
        return null;
    const cols = await (0, db_1.q)(`SELECT column_id, column_name FROM Columns${nl} WHERE sheet_id = @s AND is_deleted = 0`, { s: db_1.T.uuid(s.sheet_id) });
    const id = (n) => { const c = cols.find((x) => x.column_name === n); return c ? lower(c.column_id) : null; };
    const [name, pkg, plant] = [id(linePkgPlan_1.LINE_PKG_COL.name), id(linePkgPlan_1.LINE_PKG_COL.pkg), id(linePkgPlan_1.LINE_PKG_COL.plant)];
    return name && pkg && plant ? { fileId: lower(s.file_id), sheetId: lower(s.sheet_id), name, pkg, plant } : null;
}
/** the lines typed in "Line / PKG" (the registry takes them over the start-up list) */
async function readLinePkg() {
    const rows = await (0, data_1.sheetObjects)(linePkgPlan_1.LINE_PKG_FILE, linePkgPlan_1.LINE_PKG_SHEET).catch(() => null);
    if (!rows || !(await linePkgSheet(true)))
        return null;
    const lines = rows.filter((r) => String(r[linePkgPlan_1.LINE_PKG_COL.name] ?? '').trim()).map((r, i) => ({
        id: 0 - (i + 1), name: String(r[linePkgPlan_1.LINE_PKG_COL.name]).trim(), typeId: null,
        plantId: r[linePkgPlan_1.LINE_PKG_COL.plant] === 'PF1' ? 1 : r[linePkgPlan_1.LINE_PKG_COL.plant] === 'PF2' ? 2 : null,
        pkg: r[linePkgPlan_1.LINE_PKG_COL.pkg] ? String(r[linePkgPlan_1.LINE_PKG_COL.pkg]) : null,
    }));
    return { lines, rows: lines.length };
}
/**
 * Makes "Line / PKG" (once: nothing is overwritten) with the owner's lines, then points every Line drop-down of the RFT files at it and retires the
 * old sheet "ไลน์" of "RFT ตั้งค่า" (hidden, not deleted from the database). Safe to run at every start.
 */
async function ensureLinePkg() {
    const by = await (0, years_1.owner)();
    if (!by)
        return false;
    let made = false;
    if (!(await linePkgSheet())) {
        let folderId = (await (0, db_1.q1)(`SELECT TOP 1 folder_id FROM Folders WHERE folder_name = @n AND parent_id IS NULL AND is_deleted = 0 ORDER BY created_at`, { n: linePkgPlan_1.LINE_PKG_FOLDER }))?.folder_id;
        if (!folderId) {
            folderId = (await (0, db_1.q1)(`INSERT INTO Folders (folder_name, parent_id, color, icon, description, created_by) OUTPUT inserted.folder_id VALUES (@n, NULL, N'#16A34A', N'folder', @d, @u)`, { n: linePkgPlan_1.LINE_PKG_FOLDER, d: db_1.T.text('ไลน์ผลิตทั้งหมด + Packaging + โรง — ที่แก้ที่เดียว ใช้ทุกช่อง Line ของ RFT (IR / WH / ยอดผลิตรายวัน)'), u: db_1.T.uuid(by) })).folder_id;
            (0, permissions_1.invalidateFolders)();
        }
        await (0, db_1.withTx)(async (tx) => {
            const have = await (0, db_1.q1)(`SELECT TOP 1 file_id FROM Files WHERE folder_id = @f AND file_name = @n AND is_deleted = 0`, { f: db_1.T.uuid(folderId), n: linePkgPlan_1.LINE_PKG_FILE }, tx);
            const file = have ?? (await (0, db_1.q1)(`INSERT INTO Files (file_name, folder_id, description, created_by) OUTPUT inserted.file_id VALUES (@n, @f, @d, @u)`, { n: linePkgPlan_1.LINE_PKG_FILE, f: db_1.T.uuid(folderId), d: db_1.T.text('ชื่อไลน์ · Packaging (Cup / Can / Pouch) · โรง (PF1 / PF2)'), u: db_1.T.uuid(by) }, tx));
            const sheet = await (0, db_1.q1)(`INSERT INTO Sheets (file_id, sheet_name, sort_order, created_by) OUTPUT inserted.sheet_id VALUES (@f, @n, 0, @u)`, { f: db_1.T.uuid(file.file_id), n: linePkgPlan_1.LINE_PKG_SHEET, u: db_1.T.uuid(by) }, tx);
            const sid = lower(sheet.sheet_id);
            const col = {};
            const specs = [
                { name: linePkgPlan_1.LINE_PKG_COL.name, dataType: 'varchar', width: 170, isRequired: true, description: 'ชื่อมาตรฐานของไลน์ — ช่อง Line ทุกที่เลือกจากรายการนี้' },
                { name: linePkgPlan_1.LINE_PKG_COL.pkg, dataType: 'select', width: 120, isRequired: true, options: opts(linePkgPlan_1.PKG_CHOICES), description: 'Cup / Can / Pouch (Spout · Sachet · Auto · Freeze Dry · Dollop นับเป็น Pouch)' },
                { name: linePkgPlan_1.LINE_PKG_COL.plant, dataType: 'select', width: 100, isRequired: true, options: opts(linePkgPlan_1.PLANT_CHOICES) },
            ];
            for (const [i, c] of specs.entries())
                col[c.name] = lower((await (0, structure_1.insertColumn)(tx, sid, c, i, by)).column_id);
            const user = { id: by };
            for (const r of (0, linePkgPlan_1.defaultLinePkgRows)())
                await (0, rowCreate_1.createRowTx)(tx, user, { file_id: file.file_id }, sid, { [col[linePkgPlan_1.LINE_PKG_COL.name]]: r.name, [col[linePkgPlan_1.LINE_PKG_COL.pkg]]: r.pkg, [col[linePkgPlan_1.LINE_PKG_COL.plant]]: r.plant }, 'seed');
        });
        made = true;
        logger_1.logger.info(`RFT: สร้าง ${linePkgPlan_1.LINE_PKG_FOLDER} (${(0, linePkgPlan_1.defaultLinePkgRows)().length} ไลน์)`);
    }
    const master = await linePkgSheet();
    if (master)
        await repointLineLookups(master);
    return made;
}
/** every Line drop-down that read the sheet "ไลน์" of "RFT ตั้งค่า" now reads "Line / PKG"; then the old sheet is hidden */
async function repointLineLookups(master) {
    const old = await (0, db_1.q1)(`SELECT TOP 1 s.sheet_id FROM Sheets s JOIN Files f ON f.file_id = s.file_id
                        WHERE f.is_deleted = 0 AND s.is_deleted = 0 AND f.file_name = @f AND s.sheet_name = @s AND s.sheet_id <> @m ORDER BY f.created_at`, { f: db_1.T.text(model_1.RFT_NAMES.settingsFile), s: db_1.T.text('ไลน์'), m: db_1.T.uuid(master.sheetId) });
    if (!old)
        return;
    const oldSheet = lower(old.sheet_id);
    const oldName = (await (0, db_1.q1)(`SELECT column_id FROM Columns WHERE sheet_id = @s AND column_name = @n AND is_deleted = 0`, { s: db_1.T.uuid(oldSheet), n: linePkgPlan_1.LINE_PKG_COL.name }))?.column_id;
    if (!oldName)
        return;
    const like = db_1.T.text(`%${oldSheet}%`);
    const n = Number((await (0, db_1.q1)(`SELECT COUNT(*) AS n FROM Columns WHERE validation_rule LIKE @like AND is_deleted = 0`, { like }))?.n ?? 0);
    await (0, db_1.q)(`UPDATE Columns SET validation_rule = REPLACE(REPLACE(validation_rule, @os, @ns), @oc, @nc), updated_at = SYSUTCDATETIME() WHERE validation_rule LIKE @like AND is_deleted = 0`, { os: db_1.T.text(oldSheet), ns: db_1.T.text(master.sheetId), oc: db_1.T.text(lower(oldName)), nc: db_1.T.text(master.name), like });
    await (0, db_1.q)(`UPDATE Sheets SET is_deleted = 1, updated_at = SYSUTCDATETIME() WHERE sheet_id = @s`, { s: db_1.T.uuid(oldSheet) });
    logger_1.logger.info(`RFT: ช่อง Line ${n} คอลัมน์ ชี้ไปที่ ${linePkgPlan_1.LINE_PKG_FOLDER} แล้ว · ซ่อนชีต "ไลน์" เดิมของ ${model_1.RFT_NAMES.settingsFile}`);
}
//# sourceMappingURL=linePkg.js.map