"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ensureSapRaw = ensureSapRaw;
const db_1 = require("../../config/db");
const logger_1 = require("../../shared/logger");
const structure_1 = require("../../services/structure");
const permissions_1 = require("../../shared/permissions");
const model_1 = require("./model");
const years_1 = require("./years");
const sapRawPlan_1 = require("./sapRawPlan");
const yearsPlan_1 = require("./yearsPlan");
const lower = (s) => String(s).toLowerCase();
/**
 * "RFT Report ITC-SK / SAP Raw / <ปี> / <เดือน> / SAP Raw <ปี>-<MM>" (owner's request 2026-12-16): the place where the file SAP exports is put as it is
 * (20 columns, same names). The report reads these files next to "SAP Quantity": line, shift and plant are worked out from the batch code and the
 * sheet "SAP Line" (see sapRawPlan.ts), so nobody adds formula columns. Made at start-up for every year to RFT_LAST_YEAR; a folder or file that is
 * already there is left alone, nothing is deleted or changed.
 */
async function ensureSapRaw(last = Math.max(years_1.RFT_LAST_YEAR, new Date().getFullYear() + 1), first = 2026) {
    const root = await (0, db_1.q1)(`SELECT TOP 1 folder_id FROM Folders WHERE folder_name = @n AND parent_id IS NULL AND is_deleted = 0 ORDER BY created_at`, { n: model_1.RFT_NAMES.root });
    if (!root)
        return 0; // a server without the RFT Report
    const by = await (0, years_1.owner)();
    if (!by)
        return 0;
    const rootId = lower(root.folder_id);
    const tree = `WITH t AS (SELECT folder_id, parent_id, folder_name FROM Folders WHERE folder_id = @r
                UNION ALL SELECT c.folder_id, c.parent_id, c.folder_name FROM Folders c JOIN t ON c.parent_id = t.folder_id WHERE c.is_deleted = 0)`;
    const folders = (await (0, db_1.q)(`${tree} SELECT folder_id, parent_id, folder_name FROM t OPTION (MAXRECURSION 50)`, { r: db_1.T.uuid(rootId) }))
        .map((r) => ({ id: lower(r.folder_id), parent: r.parent_id ? lower(r.parent_id) : null, name: String(r.folder_name) }));
    const names = new Set((await (0, db_1.q)(`${tree} SELECT f.file_name FROM Files f WHERE f.is_deleted = 0 AND f.folder_id IN (SELECT folder_id FROM t) OPTION (MAXRECURSION 50)`, { r: db_1.T.uuid(rootId) }))
        .map((r) => String(r.file_name)));
    const hadTop = folders.some((f) => f.parent === rootId && f.name === sapRawPlan_1.SAP_RAW_FOLDER);
    const top = await (0, years_1.ensureFolder)(rootId, sapRawPlan_1.SAP_RAW_FOLDER, by, folders);
    if (!hadTop)
        await (0, db_1.q)(`UPDATE Folders SET description = @d WHERE folder_id = @f`, { d: db_1.T.text('วางไฟล์ SAP (Goods receipt 101/102) ที่ export มาไว้ในไฟล์ของเดือนนั้นได้เลย ไม่ต้องเพิ่มคอลัมน์ — ไลน์ กะ โรง ระบบคิดให้จากรหัส Batch'), f: db_1.T.uuid(top) });
    let created = 0;
    for (let y = first; y <= last; y++) {
        const yf = await (0, years_1.ensureFolder)(top, String(y), by, folders);
        for (let mm = 1; mm <= 12; mm++) {
            const name = (0, sapRawPlan_1.sapRawFile)(`${y}-${(0, yearsPlan_1.pad)(mm)}`);
            const mf = await (0, years_1.ensureFolder)(yf, `${(0, yearsPlan_1.pad)(mm)} ${yearsPlan_1.MONTHS[mm - 1]}`, by, folders);
            if (names.has(name))
                continue;
            try {
                await (0, db_1.withTx)(async (tx) => {
                    const f = await (0, db_1.q1)(`INSERT INTO Files (file_name, folder_id, description, created_by) OUTPUT inserted.file_id VALUES (@n, @fo, @d, @u)`, { n: name, fo: db_1.T.uuid(mf), d: db_1.T.text(`ข้อมูลดิบจาก SAP ${yearsPlan_1.MONTHS[mm - 1]} ${y} — วางไฟล์ที่ export จาก SAP ได้เลย (หัวคอลัมน์ตามไฟล์ SAP)`), u: db_1.T.uuid(by) }, tx);
                    const s = await (0, db_1.q1)(`INSERT INTO Sheets (file_id, sheet_name, sort_order, created_by) OUTPUT inserted.sheet_id VALUES (@f, @n, 0, @u)`, { f: db_1.T.uuid(f.file_id), n: sapRawPlan_1.SAP_RAW_SHEET, u: db_1.T.uuid(by) }, tx);
                    for (const [i, c] of sapRawPlan_1.SAP_RAW_COLS.entries())
                        await (0, structure_1.insertColumn)(tx, lower(s.sheet_id), { name: c.name, dataType: c.dataType, width: c.width, isRequired: !!c.required }, i, by);
                });
                names.add(name);
                created++;
            }
            catch (e) {
                logger_1.logger.warn(`RFT: สร้างไฟล์ "${name}" ไม่สำเร็จ — ${e.message}`);
            }
        }
    }
    if (created) {
        (0, permissions_1.invalidateFolders)();
        logger_1.logger.info(`RFT: สร้างโฟลเดอร์ ${sapRawPlan_1.SAP_RAW_FOLDER} ${created} ไฟล์ (โครงสร้างเท่านั้น ไม่มีข้อมูล)`);
    }
    return created;
}
//# sourceMappingURL=sapRaw.js.map