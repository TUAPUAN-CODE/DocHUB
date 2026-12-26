"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.firstSample = exports.monthFiles = exports.saveSettings = exports.getSettings = void 0;
exports.owner = owner;
exports.ensureMonth = ensureMonth;
exports.addSample = addSample;
exports.samplesOf = samplesOf;
exports.purgeSamples = purgeSamples;
const db_1 = require("../../config/db");
const permissions_1 = require("../../shared/permissions");
const logger_1 = require("../../shared/logger");
const structure_1 = require("../../services/structure");
const plan_1 = require("./plan");
const template_1 = require("./template");
const lower = (s) => String(s).toLowerCase();
async function readKey(key) {
    const r = await (0, db_1.q1)(`SELECT setting_value FROM SystemSettings WHERE setting_key = @k`, { k: key });
    try {
        return r ? JSON.parse(r.setting_value) : null;
    }
    catch {
        return null;
    }
}
async function writeKey(key, value, by, tx) {
    await (0, db_1.q)(`MERGE SystemSettings WITH (HOLDLOCK) AS t USING (SELECT @k AS setting_key) AS s ON t.setting_key = s.setting_key
           WHEN MATCHED THEN UPDATE SET setting_value = @v, updated_by = @by, updated_at = SYSUTCDATETIME()
           WHEN NOT MATCHED THEN INSERT (setting_key, setting_value, updated_by) VALUES (@k, @v, @by);`, { k: key, v: db_1.T.text(JSON.stringify(value)), by: db_1.T.uuid(by) }, tx);
}
// ---- settings (rooms, targets, names …) edited on the page
const SETTINGS = 'coldRoomSettings';
const getSettings = async () => ({ ...plan_1.DEFAULTS, ...((await readKey(SETTINGS)) ?? {}) });
exports.getSettings = getSettings;
const saveSettings = (s, by) => writeKey(SETTINGS, s, by);
exports.saveSettings = saveSettings;
// ---- the folder and the file of each month
const FILES = 'coldRoomFiles';
async function owner() {
    const r = await (0, db_1.q1)(`SELECT TOP 1 u.user_id FROM Users u JOIN UserRoles ur ON ur.user_id = u.user_id JOIN Roles r ON r.role_id = ur.role_id
                      WHERE r.role_name IN (N'admin', N'root') AND u.is_active = 1 ORDER BY CASE r.role_name WHEN N'admin' THEN 0 ELSE 1 END, u.created_at`);
    return r ? String(r.user_id) : null;
}
const monthFiles = async () => (await readKey(FILES))?.months ?? {};
exports.monthFiles = monthFiles;
async function ensureFolder(have, by) {
    const live = await (0, db_1.q1)(`SELECT TOP 1 folder_id FROM Folders WHERE is_deleted = 0 AND (folder_id = @id OR (parent_id IS NULL AND folder_name = @n)) ORDER BY CASE WHEN folder_id = @id THEN 0 ELSE 1 END, created_at`, { id: db_1.T.uuid(have ?? null), n: template_1.FOLDER });
    if (live)
        return lower(live.folder_id);
    const r = await (0, db_1.q1)(`INSERT INTO Folders (folder_name, parent_id, color, icon, description, created_by) OUTPUT inserted.folder_id VALUES (@n, NULL, N'#0891B2', N'folder', @d, @u)`, { n: template_1.FOLDER, d: db_1.T.text('รายงานการตรวจสอบอุณหภูมิห้องเย็น F3QCRM02 — ระบบอ่านค่าจาก XWEB แล้วบันทึกให้ทุก 4 ชั่วโมง 1 ไฟล์ต่อเดือน'), u: db_1.T.uuid(by) });
    (0, permissions_1.invalidateFolders)();
    return lower(r.folder_id);
}
/** The file of a month: found again by its id (it may be renamed or moved), made when it is not there. Nothing is ever deleted or overwritten. */
async function ensureMonth(month, by) {
    const saved = (await readKey(FILES)) ?? { folderId: '', months: {} };
    const have = saved.months[month];
    if (have && await (0, db_1.q1)(`SELECT 1 AS x FROM Sheets s JOIN Files f ON f.file_id = s.file_id WHERE s.sheet_id = @s AND s.is_deleted = 0 AND f.is_deleted = 0`, { s: db_1.T.uuid(have.sheetId) }))
        return have;
    const folderId = await ensureFolder(saved.folderId || undefined, by);
    const made = await (0, db_1.withTx)(async (tx) => {
        const f = await (0, db_1.q1)(`INSERT INTO Files (file_name, folder_id, description, color, created_by) OUTPUT inserted.file_id VALUES (@n, @fo, @d, N'#0891B2', @u)`, { n: (0, template_1.fileName)(month), fo: db_1.T.uuid(folderId), d: db_1.T.text('ค่าจาก XWEB บันทึกอัตโนมัติทุก 4 ชั่วโมง (00 04 08 12 16 20 น.) · ส่งออก PDF ตามแบบฟอร์ม F3QCRM02'), u: db_1.T.uuid(by) }, tx);
        const s = await (0, db_1.q1)(`INSERT INTO Sheets (file_id, sheet_name, sort_order, created_by) OUTPUT inserted.sheet_id VALUES (@f, @n, 0, @u)`, { f: db_1.T.uuid(f.file_id), n: template_1.SHEET, u: db_1.T.uuid(by) }, tx);
        const sheetId = lower(s.sheet_id), cols = {};
        for (const [i, [key, dataType, width]] of template_1.COLUMNS.entries()) {
            cols[key] = lower((await (0, structure_1.insertColumn)(tx, sheetId, {
                name: template_1.COL[key], dataType, width, isRequired: false,
                ...(dataType === 'float' ? { validation: { decimals: 1 } } : {}),
                ...(key === 'result' ? { options: [{ value: 'Pass', label: 'Pass', color: '#16A34A' }, { value: 'Not Pass', label: 'Not Pass', color: '#E5484D' }] } : {}),
            }, i, by)).column_id);
        }
        await (0, db_1.q)(`UPDATE Files SET pdf_templates = @t WHERE file_id = @f`, { t: db_1.T.text(JSON.stringify([(0, template_1.buildTemplate)(sheetId, cols)])), f: db_1.T.uuid(f.file_id) }, tx);
        const out = { fileId: lower(f.file_id), sheetId, cols };
        await writeKey(FILES, { folderId, months: { ...saved.months, [month]: out } }, by, tx);
        return out;
    });
    logger_1.logger.info(`F3QCRM02: สร้างไฟล์ "${(0, template_1.fileName)(month)}" แล้ว`);
    return made;
}
async function addSample(roomKey, s) {
    await (0, db_1.q)(`IF NOT EXISTS (SELECT 1 FROM ColdRoomSamples WHERE room_key = @r AND sampled_at = @t)
             INSERT INTO ColdRoomSamples (room_key, sampled_at, temp, setpoint, defrost) VALUES (@r, @t, @v, @sp, @d)`, { r: roomKey, t: db_1.T.dt(new Date(s.t)), v: db_1.T.float(s.v), sp: db_1.T.float(s.sp), d: db_1.T.bit(s.defrost) });
}
async function samplesOf(roomKey, from, to) {
    return (await (0, db_1.q)(`SELECT sampled_at, temp, setpoint, defrost FROM ColdRoomSamples WHERE room_key = @r AND sampled_at >= @a AND sampled_at <= @b ORDER BY sampled_at`, { r: roomKey, a: db_1.T.dt(new Date(from)), b: db_1.T.dt(new Date(to)) })).map((r) => ({ t: +new Date(r.sampled_at), v: r.temp ?? null, sp: r.setpoint ?? null, defrost: r.defrost ?? null }));
}
const firstSample = async (roomKey) => {
    const r = await (0, db_1.q1)(`SELECT MIN(sampled_at) AS t FROM ColdRoomSamples WHERE room_key = @r`, { r: roomKey });
    return r?.t ? +new Date(r.t) : null;
};
exports.firstSample = firstSample;
/** the graph is kept a little over a year; the report itself is never touched */
async function purgeSamples(days = 400) {
    let n = 0;
    for (let i = 0; i < 200; i++) {
        const r = await (0, db_1.q1)(`DELETE TOP (5000) FROM ColdRoomSamples WHERE sampled_at < DATEADD(DAY, @d, SYSUTCDATETIME()); SELECT @@ROWCOUNT AS n`, { d: db_1.T.int(-days) });
        n += Number(r?.n ?? 0);
        if (!r?.n)
            break;
    }
    return n;
}
//# sourceMappingURL=store.js.map