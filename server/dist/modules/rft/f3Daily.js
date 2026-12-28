"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ensureF3Daily = ensureF3Daily;
const db_1 = require("../../config/db");
const logger_1 = require("../../shared/logger");
const permissions_1 = require("../../shared/permissions");
const structure_1 = require("../../services/structure");
const f3DailyPlan_1 = require("./f3DailyPlan");
const f3Template_1 = require("./f3Template");
const linePkg_1 = require("./linePkg");
const years_1 = require("./years");
const yearsPlan_1 = require("./yearsPlan");
const lower = (s) => String(s).toLowerCase();
const COLORS = ['#1552F0', '#16A34A', '#F59E0B', '#E5484D'];
const ABOUT_OLD = 'ยอดผลิตรายวันจากแบบฟอร์ม F3QCPF02 — พนักงานเลือกไลน์ แล้ว Packaging / Plant มาเอง · ใช้เป็นยอดผลิตของ %RFT';
const ABOUT = 'ยอดผลิตรายวันจากแบบฟอร์ม F3QCPF02 — พนักงานเลือกไลน์ แล้ว PKG. TYPE มาเอง · โรง (PF1 / PF2) ดูจากไฟล์ Line / PKG · ใช้เป็นยอดผลิตของ %RFT';
const columnInput = (c, master) => ({
    name: c.name, dataType: c.type, width: c.width, isRequired: !!c.required,
    ...(c.options ? { options: c.options.map((v, k) => ({ value: v, label: v, color: COLORS[k % COLORS.length] })) } : {}),
    ...(c.role === 'line' ? { validation: { lookup: { sheetId: master.sheetId, columnId: master.name, parent: null } } } : {}),
});
const saveTemplate = (tx, fileId, sheetId, ids) => (0, db_1.q)(`UPDATE Files SET pdf_templates = @t WHERE file_id = @f`, { t: db_1.T.text(JSON.stringify([(0, f3Template_1.buildF3Template)(sheetId, ids)])), f: db_1.T.uuid(fileId) }, tx);
const about = (ym) => {
    const m = `ยอดผลิตรายวัน ${yearsPlan_1.MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)} (F3QCPF02) — 1 แถวต่อสินค้าต่อไลน์ต่อกะ · `;
    return m + (ym >= f3DailyPlan_1.F3_REV2_FROM ? 'เลือก LINE แล้ว PKG. TYPE มาเอง (แก้ได้) · โรง (PF1 / PF2) ดูจากไฟล์ Line / PKG' : 'เลือก Line แล้ว Packaging / Plant มาเอง (แก้ได้)');
};
/**
 * Month files from F3_REV2_FROM that were already made with the old form get the form of rev.2: columns are renamed in place (typed values and the
 * column ids stay), the columns that are no longer on the form are hidden (soft delete), the new ones are added, and the PDF layout of the form is set.
 * Each file is changed once: only a sheet that still is exactly the old form qualifies.
 */
async function upgradeF3Files(topId, by, master) {
    const files = await (0, db_1.q)(`WITH t AS (SELECT folder_id FROM Folders WHERE folder_id = @r UNION ALL SELECT c.folder_id FROM Folders c JOIN t ON c.parent_id = t.folder_id WHERE c.is_deleted = 0)
    SELECT f.file_id, f.file_name, f.pdf_templates, s.sheet_id FROM Files f JOIN Sheets s ON s.file_id = f.file_id AND s.is_deleted = 0 AND s.sheet_name = @s
     WHERE f.is_deleted = 0 AND f.folder_id IN (SELECT folder_id FROM t) OPTION (MAXRECURSION 50)`, { r: db_1.T.uuid(topId), s: db_1.T.text(f3DailyPlan_1.F3_SHEET) });
    let done = 0;
    for (const f of files) {
        const ym = (0, f3DailyPlan_1.f3Month)(String(f.file_name));
        if (!ym || ym < f3DailyPlan_1.F3_REV2_FROM)
            continue;
        const sid = lower(f.sheet_id);
        try {
            const changed = await (0, db_1.withTx)(async (tx) => {
                const cols = await (0, db_1.q)(`SELECT column_id, column_name FROM Columns WITH (UPDLOCK) WHERE sheet_id = @s AND is_deleted = 0`, { s: db_1.T.uuid(sid) }, tx);
                if (!(0, f3DailyPlan_1.isOldF3Form)(cols.map((c) => String(c.column_name))))
                    return false;
                const ids = {};
                for (const c of cols) {
                    const old = String(c.column_name);
                    if (f3DailyPlan_1.F3_REMOVED.includes(old)) {
                        await (0, db_1.q)(`UPDATE Columns SET is_deleted = 1, deleted_at = SYSUTCDATETIME(), updated_at = SYSUTCDATETIME() WHERE column_id = @c`, { c: db_1.T.uuid(c.column_id) }, tx);
                        continue;
                    }
                    ids[f3DailyPlan_1.F3_RENAMED[old] ?? old] = lower(c.column_id);
                }
                for (const [i, c] of (0, f3DailyPlan_1.f3ColsOf)(ym).entries()) {
                    if (ids[c.name])
                        await (0, db_1.q)(`UPDATE Columns SET column_name = @n, display_order = @o, updated_at = SYSUTCDATETIME() WHERE column_id = @c`, { n: db_1.T.text(c.name), o: db_1.T.int(i), c: db_1.T.uuid(ids[c.name]) }, tx);
                    else
                        ids[c.name] = lower((await (0, structure_1.insertColumn)(tx, sid, columnInput(c, master), i, by)).column_id);
                }
                if (!f.pdf_templates || f.pdf_templates === '[]')
                    await saveTemplate(tx, f.file_id, sid, ids); // a layout somebody made is kept
                await (0, db_1.q)(`UPDATE Files SET description = @d, updated_at = SYSUTCDATETIME() WHERE file_id = @f`, { d: db_1.T.text(about(ym)), f: db_1.T.uuid(f.file_id) }, tx);
                return true;
            });
            if (changed)
                done++;
        }
        catch (e) {
            logger_1.logger.warn(`RFT: เปลี่ยนไฟล์ "${f.file_name}" เป็นฟอร์ม F3QCPF02 แก้ไขครั้งที่ 2 ไม่สำเร็จ — ${e.message}`);
        }
    }
    if (done)
        logger_1.logger.info(`RFT: ${f3DailyPlan_1.F3_FOLDER} ${done} ไฟล์ (ตั้งแต่ ${f3DailyPlan_1.F3_REV2_FROM}) เปลี่ยนเป็นฟอร์มแก้ไขครั้งที่ 2 แล้ว`);
    return done;
}
/**
 * Makes the folder "ยอดผลิตรายวัน F3QCPF02" (outermost) with <ปี> › <เดือน> › "F3QCPF02 <ปี>-<MM>" up to RFT_LAST_YEAR: structure only, no rows.
 * The Line column is a drop-down of "Line / PKG"; Packaging (and Plant on the old form) are filled from it when the Line is picked (validation.fillFrom) and stay editable.
 * Files from F3_REV2_FROM have the form of rev.2 with its PDF layout; the ones made earlier with the old form are changed once (upgradeF3Files). Nothing is deleted or overwritten — a file that exists is skipped, so it is safe at every start.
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
        top = lower((await (0, db_1.q1)(`INSERT INTO Folders (folder_name, parent_id, color, icon, description, created_by) OUTPUT inserted.folder_id VALUES (@n, NULL, N'#16A34A', N'folder', @d, @u)`, { n: f3DailyPlan_1.F3_FOLDER, d: db_1.T.text(ABOUT), u: db_1.T.uuid(by) })).folder_id);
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
            const ym = `${y}-${(0, yearsPlan_1.pad)(mm)}`;
            const name = (0, f3DailyPlan_1.f3File)(ym);
            const mf = await (0, years_1.ensureFolder)(yf, `${(0, yearsPlan_1.pad)(mm)} ${yearsPlan_1.MONTHS[mm - 1]}`, by, all);
            if (names.has(name))
                continue;
            try {
                await (0, db_1.withTx)(async (tx) => {
                    const f = await (0, db_1.q1)(`INSERT INTO Files (file_name, folder_id, description, created_by) OUTPUT inserted.file_id VALUES (@n, @fo, @d, @u)`, { n: name, fo: db_1.T.uuid(mf), d: db_1.T.text(about(ym)), u: db_1.T.uuid(by) }, tx);
                    const s = await (0, db_1.q1)(`INSERT INTO Sheets (file_id, sheet_name, sort_order, created_by) OUTPUT inserted.sheet_id VALUES (@f, @n, 0, @u)`, { f: db_1.T.uuid(f.file_id), n: f3DailyPlan_1.F3_SHEET, u: db_1.T.uuid(by) }, tx);
                    const sid = lower(s.sheet_id);
                    const ids = {};
                    const cols = (0, f3DailyPlan_1.f3ColsOf)(ym);
                    for (const [i, c] of cols.entries())
                        ids[c.name] = lower((await (0, structure_1.insertColumn)(tx, sid, columnInput(c, master), i, by)).column_id);
                    const line = ids[cols.find((c) => c.role === 'line').name];
                    for (const [role, resultColumnId] of [['pkg', master.pkg], ['plant', master.plant]]) {
                        const col = cols.find((c) => c.role === role);
                        if (!col)
                            continue; // rev.2 has no Plant column
                        const rule = JSON.stringify({ fillFrom: { localColumnId: line, sheetId: master.sheetId, keyColumnId: master.name, resultColumnId } });
                        await (0, db_1.q)(`UPDATE Columns SET validation_rule = @v WHERE column_id = @c`, { v: db_1.T.text(rule), c: db_1.T.uuid(ids[col.name]) }, tx);
                    }
                    if (ym >= f3DailyPlan_1.F3_REV2_FROM)
                        await saveTemplate(tx, f.file_id, sid, ids);
                });
                names.add(name);
                created++;
            }
            catch (e) {
                logger_1.logger.warn(`RFT: สร้างไฟล์ "${name}" ไม่สำเร็จ — ${e.message}`);
            }
        }
    }
    await (0, db_1.q)(`UPDATE Folders SET description = @n WHERE folder_id = @f AND description = @o`, { n: db_1.T.text(ABOUT), o: db_1.T.text(ABOUT_OLD), f: db_1.T.uuid(top) }); // a text somebody wrote is kept
    await upgradeF3Files(top, by, master);
    if (created) {
        (0, permissions_1.invalidateFolders)();
        logger_1.logger.info(`RFT: สร้างโฟลเดอร์ ${f3DailyPlan_1.F3_FOLDER} ${created} ไฟล์ (โครงสร้างเท่านั้น)`);
    }
    return created;
}
//# sourceMappingURL=f3Daily.js.map