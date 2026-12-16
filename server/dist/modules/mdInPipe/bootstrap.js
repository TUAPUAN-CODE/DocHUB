"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.FORM_COLUMNS = exports.LINE_ORDER = exports.REMOVED_LINE_COLUMNS = exports.MD_IN_PIPE_NAMES = void 0;
exports.ensureMdInPipe = ensureMdInPipe;
const db_1 = require("../../config/db");
const logger_1 = require("../../shared/logger");
const permissions_1 = require("../../shared/permissions");
const files_1 = require("../../routes/files");
const template_1 = require("./template");
/**
 * "DAILY METAL DETECTOR IN PIPE" — a second set of records for the in-pipe metal detectors (form F3QCPFB7), kept apart from
 * "DAILY METAL DETECTOR SENSITIVITY TEST REPORT" (F3QCPF06, the belt detectors) but built the same way:
 *   DAILY METAL DETECTOR IN PIPE/Data/DAILY METAL IN PIPE DETECTOR SENSITIVITY TEST REPORT (F3QCPFB7)   (sheets หัวเอกสาร + รายการตรวจ)
 * The file is a COPY of the F3QCPF06 file (so it has everything that file has: the drop-downs read from the same "Program และค่า Sensitivity
 * ของเครื่อง Metal Detector" sheet — machine → programs of that machine, people from tag MD —, the DelayHUB slip scan, defaults, one-document-per-file …)
 * and then adapted to the Excel form F3QCPFB7: the belt-only columns (Large test piece · Result · round A · round B · summary) are removed,
 * "MD Reject" and "Remark" are added, and the PDF layout is the in-pipe form. Made once per database (AppliedSeeds), at start-up after the seeds.
 */
const SEED_KEY = 'code:md-in-pipe-f3qcpfb7';
exports.MD_IN_PIPE_NAMES = {
    folder: 'DAILY METAL DETECTOR IN PIPE',
    sub: 'Data',
    file: 'DAILY METAL IN PIPE DETECTOR SENSITIVITY TEST REPORT (F3QCPFB7)',
    source: 'DAILY METAL DETECTOR SENSITIVITY TEST REPORT (F3QCPF06)',
    topSource: 'DAILY METAL DETECTOR SENSITIVITY TEST REPORT',
    description: 'ใบตรวจ F3QCPFB7-1-01/08/25 (เครื่อง Metal Detector in pipe) · 1 ไฟล์ = 1 ใบ · ชีต รายการตรวจ บันทึกการตรวจแต่ละครั้ง · ตัวเลือกเครื่อง / โปรแกรม ดึงจากไฟล์ "Program และค่า Sensitivity ของเครื่อง Metal Detector" ชุดเดียวกับใบตรวจ F3QCPF06',
};
/** columns of the belt form that the in-pipe form does not have */
exports.REMOVED_LINE_COLUMNS = ['Large test piece', 'Result (Detect / Not detect)', 'รอบ A ครั้งที่ 1', 'รอบ A ครั้งที่ 2', 'รอบ B ครั้งที่ 1', 'รอบ B ครั้งที่ 2', 'รอบ B ครั้งที่ 3', 'สรุปผล', 'MD Detect (NG)'];
/** order of the line sheet's columns: the three the header already says (hidden in the grid), then the form's order */
exports.LINE_ORDER = ['วันที่ (Date)', 'กะ (Shift)', 'หมายเลขเครื่อง', ...template_1.LINE_COLUMNS.map((c) => c[0])];
/** what the "add a line" form asks, in order (date / shift / machine are copied from the header) */
exports.FORM_COLUMNS = template_1.LINE_COLUMNS.map((c) => c[0]);
const lower = (s) => String(s).toLowerCase();
async function owner() {
    const r = await (0, db_1.q1)(`SELECT TOP 1 u.user_id FROM Users u JOIN UserRoles ur ON ur.user_id = u.user_id JOIN Roles r ON r.role_id = ur.role_id
                      WHERE r.role_name IN (N'admin', N'root') AND u.is_active = 1 ORDER BY CASE r.role_name WHEN N'admin' THEN 0 ELSE 1 END, u.created_at`);
    return r ? String(r.user_id) : null;
}
async function ensureFolder(parentId, name, by) {
    const have = await (0, db_1.q1)(`SELECT TOP 1 folder_id FROM Folders WHERE is_deleted = 0 AND folder_name = @n AND ((@p IS NULL AND parent_id IS NULL) OR parent_id = @p) ORDER BY created_at`, { n: name, p: db_1.T.uuid(parentId) });
    if (have)
        return String(have.folder_id);
    const row = await (0, db_1.q1)(`INSERT INTO Folders (folder_name, parent_id, created_by) OUTPUT inserted.folder_id VALUES (@n, @p, @u)`, { n: name, p: db_1.T.uuid(parentId), u: db_1.T.uuid(by) });
    (0, permissions_1.invalidateFolders)();
    return String(row.folder_id);
}
/** Adapts the copy to the in-pipe form. Throws when the source is not what it should be (the caller then removes the copy and tries again at the next start). */
async function adapt(fileId) {
    const sheets = await (0, db_1.q)(`SELECT sheet_id, sheet_name FROM Sheets WHERE file_id = @f AND is_deleted = 0`, { f: db_1.T.uuid(fileId) });
    const head = sheets.find((s) => s.sheet_name === 'หัวเอกสาร');
    const lines = sheets.find((s) => s.sheet_name === 'รายการตรวจ');
    if (!head || !lines)
        throw new Error('ไฟล์ต้นฉบับไม่มีชีต หัวเอกสาร / รายการตรวจ');
    const colsOf = async (sheetId) => (await (0, db_1.q)(`SELECT column_id, column_name, data_type, select_options, display_order FROM Columns WHERE sheet_id = @s AND is_deleted = 0`, { s: db_1.T.uuid(sheetId) }));
    let lc = await colsOf(lines.sheet_id);
    const byName = (list) => new Map(list.map((c) => [String(c.column_name), String(c.column_id)]));
    let ln = byName(lc);
    for (const need of ['Object', 'Code', 'Batch 2X', 'โปรแกรม / Sensitivity', 'หมายเลขเครื่อง', 'เวลา', 'Cause / Corrective action', 'Checked By']) {
        if (!ln.has(need))
            throw new Error(`ไฟล์ต้นฉบับยังไม่มีคอลัมน์ "${need}" (seed ของใบตรวจ F3QCPF06 ยังไม่ครบ)`);
    }
    // 1) the belt-only columns go (soft delete — restorable from the sheet's trash)
    const gone = exports.REMOVED_LINE_COLUMNS.map((n) => ln.get(n)).filter(Boolean);
    if (gone.length)
        await (0, db_1.q)(`UPDATE Columns SET is_deleted = 1, deleted_at = SYSUTCDATETIME(), updated_at = SYSUTCDATETIME() WHERE sheet_id = @s AND column_id IN (SELECT TRY_CAST([value] AS UNIQUEIDENTIFIER) FROM OPENJSON(@ids))`, { s: db_1.T.uuid(lines.sheet_id), ids: db_1.T.text(JSON.stringify(gone)) });
    // 2) "MD Reject" (same ✓ / x / - / ∙ answers as Object) and "Remark"
    const objectOptions = lc.find((c) => c.column_name === 'Object').select_options ?? null;
    if (!ln.has('MD Reject')) {
        await (0, db_1.q)(`INSERT INTO Columns (sheet_id, column_name, data_type, display_order, width, default_value, select_options, validation_rule, created_by)
             SELECT @s, N'MD Reject', N'select', 99, 90, N'"-"', @opt, N'{"formGroup":"ผลการตรวจ"}', created_by FROM Sheets WHERE sheet_id = @s`, { s: db_1.T.uuid(lines.sheet_id), opt: db_1.T.text(objectOptions) });
    }
    if (!ln.has('Remark')) {
        await (0, db_1.q)(`INSERT INTO Columns (sheet_id, column_name, data_type, display_order, width, created_by) SELECT @s, N'Remark', N'text', 100, 200, created_by FROM Sheets WHERE sheet_id = @s`, { s: db_1.T.uuid(lines.sheet_id) });
    }
    lc = await colsOf(lines.sheet_id);
    ln = byName(lc);
    // 3) order of the columns
    const order = exports.LINE_ORDER.map((n, i) => ({ id: ln.get(n), ord: i })).filter((x) => x.id);
    const rest = lc.filter((c) => !exports.LINE_ORDER.includes(c.column_name)).map((c, i) => ({ id: String(c.column_id), ord: exports.LINE_ORDER.length + i }));
    await (0, db_1.q)(`UPDATE c SET display_order = j.ord, updated_at = SYSUTCDATETIME() FROM Columns c
           JOIN OPENJSON(@j) WITH (id UNIQUEIDENTIFIER '$.id', ord INT '$.ord') j ON j.id = c.column_id WHERE c.sheet_id = @s`, { s: db_1.T.uuid(lines.sheet_id), j: db_1.T.text(JSON.stringify([...order, ...rest])) });
    // 4) the program drop-down follows the machine column OF THIS SHEET (a copy keeps the id of the source's column)
    await (0, db_1.q)(`UPDATE Columns SET validation_rule = JSON_MODIFY(validation_rule, '$.lookup.parent.localColumnId', @m), updated_at = SYSUTCDATETIME()
           WHERE column_id = @c AND ISJSON(validation_rule) = 1 AND JSON_VALUE(validation_rule, '$.lookup.parent.localColumnId') IS NOT NULL`, { c: db_1.T.uuid(ln.get('โปรแกรม / Sensitivity')), m: ln.get('หมายเลขเครื่อง') });
    // 5) the row form of the header sheet (settings.lines) asks the in-pipe columns, in the order of the form
    const form = exports.FORM_COLUMNS.map((n) => ln.get(n)).filter(Boolean);
    const ls = await (0, db_1.q1)(`SELECT settings_json FROM Sheets WHERE sheet_id = @h`, { h: db_1.T.uuid(head.sheet_id) });
    const settings = (() => { try {
        return JSON.parse(String(ls?.settings_json ?? '{}')) ?? {};
    }
    catch {
        return {};
    } })();
    const next = { ...(settings.lines ?? { entry: 'form', actions: [] }), lineSheetId: lower(lines.sheet_id), displayColumnIds: form };
    await (0, db_1.q)(`UPDATE Sheets SET settings_json = CASE WHEN settings_json IS NULL OR ISJSON(settings_json) = 0 THEN N'{}' ELSE settings_json END WHERE sheet_id = @h;
           UPDATE Sheets SET settings_json = JSON_MODIFY(settings_json, '$.lines', JSON_QUERY(@l)), updated_at = SYSUTCDATETIME() WHERE sheet_id = @h`, { h: db_1.T.uuid(head.sheet_id), l: db_1.T.text(JSON.stringify(next)) });
    // 6) the PDF layout of the in-pipe form (and no master: its own layout, not the belt form's)
    const hc = byName(await colsOf(head.sheet_id));
    for (const n of Object.values(template_1.HEAD_COLUMNS))
        if (!hc.has(n))
            throw new Error(`ชีตหัวเอกสารไม่มีคอลัมน์ "${n}"`); // the fields the form prints must all exist
    const tpl = (0, template_1.buildMdInPipeTemplate)({
        headSheetId: lower(head.sheet_id), linesSheetId: lower(lines.sheet_id),
        head: Object.fromEntries([...hc].map(([k, v]) => [k, lower(v)])), lines: Object.fromEntries([...ln].map(([k, v]) => [k, lower(v)])),
    });
    await (0, db_1.q)(`UPDATE Files SET pdf_templates = @t, pdf_master_id = NULL, description = @d, updated_at = SYSUTCDATETIME() WHERE file_id = @f`, { t: db_1.T.text(JSON.stringify([tpl])), d: db_1.T.text(exports.MD_IN_PIPE_NAMES.description), f: db_1.T.uuid(fileId) });
}
async function ensureMdInPipe() {
    if (await (0, db_1.q1)(`SELECT 1 AS x FROM AppliedSeeds WHERE seed_name = @n`, { n: SEED_KEY }))
        return null;
    const live = await (0, db_1.q1)(`SELECT TOP 1 file_id FROM Files WHERE is_deleted = 0 AND file_name = @n`, { n: exports.MD_IN_PIPE_NAMES.file });
    if (live) {
        await (0, db_1.q)(`INSERT INTO AppliedSeeds (seed_name, result) VALUES (@n, N'skipped (already there)')`, { n: SEED_KEY });
        return String(live.file_id);
    }
    const src = await (0, db_1.q1)(`SELECT TOP 1 file_id FROM Files WHERE is_deleted = 0 AND file_name = @n ORDER BY created_at`, { n: exports.MD_IN_PIPE_NAMES.source });
    if (!src) {
        logger_1.logger.info(`MD in pipe: ยังไม่มีไฟล์ "${exports.MD_IN_PIPE_NAMES.source}" (seed ยังไม่ลง) — ลองใหม่ตอนเปิดระบบครั้งหน้า`);
        return null;
    }
    const by = await owner();
    if (!by)
        return null;
    const top = await ensureFolder(null, exports.MD_IN_PIPE_NAMES.folder, by);
    const sub = await ensureFolder(top, exports.MD_IN_PIPE_NAMES.sub, by);
    // the people of tag MD fill the form in, like the belt form's folder
    await (0, db_1.q)(`IF NOT EXISTS (SELECT 1 FROM FolderTagAccess a JOIN Tags t ON t.tag_id = a.tag_id WHERE a.folder_id = @f AND t.tag_name = N'MD')
             INSERT INTO FolderTagAccess (folder_id, tag_id, permission, granted_by) SELECT @f, tag_id, N'write', @u FROM Tags WHERE tag_name = N'MD'`, { f: db_1.T.uuid(top), u: db_1.T.uuid(by) });
    const fileId = await (0, files_1.duplicateFile)({ id: by }, await (0, permissions_1.getFileRow)(String(src.file_id)), sub, exports.MD_IN_PIPE_NAMES.file, false);
    try {
        await adapt(fileId);
    }
    catch (e) {
        await (0, db_1.q)(`UPDATE Files SET is_deleted = 1, deleted_at = SYSUTCDATETIME() WHERE file_id = @f`, { f: db_1.T.uuid(fileId) }).catch(() => undefined);
        throw e;
    }
    await (0, db_1.q)(`INSERT INTO AppliedSeeds (seed_name, result) VALUES (@n, N'inserted')`, { n: SEED_KEY });
    logger_1.logger.info(`MD in pipe: สร้างโฟลเดอร์ "${exports.MD_IN_PIPE_NAMES.folder}" และไฟล์ "${exports.MD_IN_PIPE_NAMES.file}" แล้ว`);
    return fileId;
}
//# sourceMappingURL=bootstrap.js.map