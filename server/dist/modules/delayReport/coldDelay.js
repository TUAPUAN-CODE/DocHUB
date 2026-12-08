"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ensureColdDelayConnector = ensureColdDelayConnector;
const db_1 = require("../../config/db");
const logger_1 = require("../../shared/logger");
const secret_1 = require("../connectors/secret");
const bootstrap_1 = require("./bootstrap");
const coldColumns_1 = require("./coldColumns");
/**
 * Connector of the "Delay Cold Storage" file, from the same .env as the Delay report (DELAYHUB_URL / DELAYHUB_EXPORT_KEY):
 * every DELAYHUB_COLD_MIN minutes (default 10) it reads the QC Check records of the last 62 days and updates / adds them by qc_check_id
 * (so DCS keeps growing while the material is still in the cold room, and a record deleted in DelayHUB is marked here).
 */
async function ensureColdDelayConnector() {
    if (!(0, bootstrap_1.delayHubConfigured)())
        return null;
    const minutes = Math.min(Math.max(Math.round(Number(process.env.DELAYHUB_COLD_MIN)) || 10, 5), 1440);
    const sheet = await (0, db_1.q1)(`SELECT TOP 1 s.sheet_id FROM Sheets s JOIN Files f ON f.file_id = s.file_id
                          WHERE f.is_deleted = 0 AND s.is_deleted = 0 AND f.file_name = @f AND s.sheet_name = @s ORDER BY f.created_at`, { f: coldColumns_1.COLD_NAMES.file, s: coldColumns_1.COLD_NAMES.sheet });
    if (!sheet) {
        logger_1.logger.warn(`DelayHUB: ไม่พบไฟล์ "${coldColumns_1.COLD_NAMES.file}" (seed ยังไม่ลง?) — ยังไม่ตั้ง connector`);
        return null;
    }
    const sheetId = String(sheet.sheet_id).toLowerCase();
    const cols = await (0, db_1.q)(`SELECT column_id, column_name FROM Columns WHERE sheet_id = @s AND is_deleted = 0`, { s: db_1.T.uuid(sheetId) });
    const byName = new Map(cols.map((c) => [String(c.column_name), String(c.column_id).toLowerCase()]));
    const mapping = coldColumns_1.COLD_COLS.filter((c) => byName.has(c.name)).map((c) => ({ source: c.field, columnId: byName.get(c.name) }));
    const keyCol = byName.get('qc_check_id');
    if (!keyCol) {
        logger_1.logger.warn('DelayHUB: ชีต Delay Cold Storage ไม่มีคอลัมน์ qc_check_id — ยังไม่ตั้ง connector');
        return null;
    }
    const owner = await (0, db_1.q1)(`SELECT TOP 1 u.user_id FROM Users u JOIN UserRoles ur ON ur.user_id = u.user_id JOIN Roles r ON r.role_id = ur.role_id
                          WHERE r.role_name IN (N'admin', N'root') AND u.is_active = 1 ORDER BY CASE r.role_name WHEN N'admin' THEN 0 ELSE 1 END, u.created_at`);
    if (!owner)
        return null;
    const config = { url: `${(0, bootstrap_1.delayHubUrl)()}/api/export/cold-qc?days=62`, method: 'GET', headers: {}, format: 'json', jsonPath: 'rows' };
    const secret = (0, secret_1.encryptJson)({ type: 'header', headerName: 'x-export-key', token: String(process.env.DELAYHUB_EXPORT_KEY) });
    const p = { n: coldColumns_1.COLD_CONNECTOR_NAME, c: db_1.T.text(JSON.stringify(config)), t: db_1.T.uuid(sheetId), m: db_1.T.text(JSON.stringify(mapping)), kc: db_1.T.uuid(keyCol), sm: db_1.T.int(minutes), sec: db_1.T.text(secret) };
    const cur = await (0, db_1.q1)(`SELECT connector_id FROM Connectors WHERE is_deleted = 0 AND name = @n`, { n: coldColumns_1.COLD_CONNECTOR_NAME });
    if (cur) {
        await (0, db_1.q)(`UPDATE Connectors SET kind = 'http', config_json = @c, target_sheet_id = @t, mapping_json = @m, key_column_id = @kc, schedule_min = @sm, run_at = NULL, secret_enc = @sec WHERE connector_id = @i`, { ...p, i: db_1.T.uuid(cur.connector_id) });
        return String(cur.connector_id);
    }
    const r = await (0, db_1.q1)(`INSERT INTO Connectors (name, kind, config_json, secret_enc, target_sheet_id, mapping_json, key_column_id, schedule_min, run_at, created_by)
                      OUTPUT inserted.connector_id VALUES (@n, 'http', @c, @sec, @t, @m, @kc, @sm, NULL, @u)`, { ...p, u: db_1.T.uuid(owner.user_id) });
    logger_1.logger.info(`DelayHUB: ตั้ง connector "${coldColumns_1.COLD_CONNECTOR_NAME}" ดึงทุก ${minutes} นาที`);
    return String(r.connector_id);
}
//# sourceMappingURL=coldDelay.js.map