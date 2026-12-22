"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ensureF3Daily = ensureF3Daily;
const db_1 = require("../../config/db");
const logger_1 = require("../../shared/logger");
const permissions_1 = require("../../shared/permissions");
const structure_1 = require("../../services/structure");
const f3DailyPlan_1 = require("./f3DailyPlan");
const linePkg_1 = require("./linePkg");
const linePkgPlan_1 = require("./linePkgPlan");
const years_1 = require("./years");
const yearsPlan_1 = require("./yearsPlan");
const lower = (s) => String(s).toLowerCase();
const COLORS = ['#1552F0', '#16A34A', '#F59E0B', '#E5484D'];
/**
 * Makes the folder "ยอดผลิตรายวัน F3QCPF02" (outermost) with <ปี> › <เดือน> › "F3QCPF02 <ปี>-<MM>" up to RFT_LAST_YEAR: structure only, no rows.
 * The Line column is a drop-down of "Line / PKG"; Packaging + Plant are filled from it when the Line is picked (validation.fillFrom) and stay editable.
 * Nothing is deleted or overwritten — a file that exists is skipped, so it is safe at every start.
 */
async function ensureF3Daily(last = Math.max(years_1.RFT_LAST_YEAR, new Date().getFullYear() + 1), first = 2026) {
    const by = await (0, years_1.owner)();
    const master = await (0, linePkg_1.linePkgSheet)();
    if (!by || !master)
        return 0; // the master must exist first (Line lookup)
    const all = (await (0, db_1.q)(`SELECT folder_id, parent_id, folder_name FROM Folders WHERE is_deleted = 0`))
        .map((r) => ({ id: lower(r.folder_id), parent: r.parent_id ? lower(r.parent_id) : null, name: String(r.folder_name) }));
    let top = all.find((f) => f.parent === null && f.name === f3DailyPlan_1.F3_FOLDER)?.id;
    if (!top) {
        top = lower((await (0, db_1.q1)(`INSERT INTO Folders (folder_name, parent_id, color, icon, description, created_by) OUTPUT inserted.folder_id VALUES (@n, NULL, N'#16A34A', N'folder', @d, @u)`, { n: f3DailyPlan_1.F3_FOLDER, d: db_1.T.text('ยอดผลิตรายวันจากแบบฟอร์ม F3QCPF02 — พนักงานเลือกไลน์ แล้ว Packaging / Plant มาเอง · ใช้เป็นยอดผลิตของ %RFT'), u: db_1.T.uuid(by) })).folder_id);
        all.push({ id: top, parent: null, name: f3DailyPlan_1.F3_FOLDER });
        (0, permissions_1.invalidateFolders)();
    }
    const inTree = `WITH t AS (SELECT folder_id FROM Folders WHERE folder_id = @r UNION ALL SELECT c.folder_id FROM Folders c JOIN t ON c.parent_id = t.folder_id WHERE c.is_deleted = 0)`;
    // files made by the first version were named "F3QCPF02 2026-12": renamed to MM-YYYY (only inside this folder, only the name)
    await (0, db_1.q)(`${inTree} UPDATE Files SET file_name = SUBSTRING(file_name, 21, 2) + N'-' + SUBSTRING(file_name, 16, 4) WHERE is_deleted = 0 AND folder_id IN (SELECT folder_id FROM t)
           AND file_name LIKE N'F3QCPF02 [0-9][0-9][0-9][0-9]-[0-9][0-9]' OPTION (MAXRECURSION 50)`, { r: db_1.T.uuid(top) });
    const names = new Set((await (0, db_1.q)(`${inTree} SELECT f.file_name FROM Files f WHERE f.is_deleted = 0 AND f.folder_id IN (SELECT folder_id FROM t) OPTION (MAXRECURSION 50)`, { r: db_1.T.uuid(top) })).map((r) => String(r.file_name)));
    let created = 0;
    for (let y = first; y <= last; y++) {
        const yf = await (0, years_1.ensureFolder)(top, String(y), by, all);
        for (let mm = 1; mm <= 12; mm++) {
            const name = (0, f3DailyPlan_1.f3File)(`${y}-${(0, yearsPlan_1.pad)(mm)}`);
            const mf = await (0, years_1.ensureFolder)(yf, `${(0, yearsPlan_1.pad)(mm)} ${yearsPlan_1.MONTHS[mm - 1]}`, by, all);
            if (names.has(name))
                continue;
            try {
                await (0, db_1.withTx)(async (tx) => {
                    const f = await (0, db_1.q1)(`INSERT INTO Files (file_name, folder_id, description, created_by) OUTPUT inserted.file_id VALUES (@n, @fo, @d, @u)`, { n: name, fo: db_1.T.uuid(mf), d: db_1.T.text(`ยอดผลิตรายวัน ${yearsPlan_1.MONTHS[mm - 1]} ${y} (F3QCPF02) — 1 แถวต่อสินค้าต่อไลน์ต่อกะ · เลือก Line แล้ว Packaging / Plant มาเอง (แก้ได้)`), u: db_1.T.uuid(by) }, tx);
                    const s = await (0, db_1.q1)(`INSERT INTO Sheets (file_id, sheet_name, sort_order, created_by) OUTPUT inserted.sheet_id VALUES (@f, @n, 0, @u)`, { f: db_1.T.uuid(f.file_id), n: f3DailyPlan_1.F3_SHEET, u: db_1.T.uuid(by) }, tx);
                    const sid = lower(s.sheet_id);
                    const ids = {};
                    for (const [i, c] of f3DailyPlan_1.F3_COLS.entries()) {
                        ids[c.name] = lower((await (0, structure_1.insertColumn)(tx, sid, {
                            name: c.name, dataType: c.type, width: c.width, isRequired: !!c.required,
                            ...(c.options ? { options: c.options.map((v, k) => ({ value: v, label: v, color: COLORS[k % COLORS.length] })) } : {}),
                            ...(c.role === 'line' ? { validation: { lookup: { sheetId: master.sheetId, columnId: master.name, parent: null } } } : {}),
                        }, i, by)).column_id);
                    }
                    for (const [col, resultColumnId] of [['Packaging', master.pkg], ['Plant', master.plant]]) {
                        const rule = JSON.stringify({ fillFrom: { localColumnId: ids['Line'], sheetId: master.sheetId, keyColumnId: master.name, resultColumnId } });
                        await (0, db_1.q)(`UPDATE Columns SET validation_rule = @v WHERE column_id = @c`, { v: db_1.T.text(rule), c: db_1.T.uuid(ids[col]) }, tx);
                    }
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
        logger_1.logger.info(`RFT: สร้างโฟลเดอร์ ${f3DailyPlan_1.F3_FOLDER} ${created} ไฟล์ (โครงสร้างเท่านั้น)`);
    }
    void linePkgPlan_1.LINE_PKG_COL;
    return created;
}
//# sourceMappingURL=f3Daily.js.map