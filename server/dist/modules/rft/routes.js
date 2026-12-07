"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.detectKind = detectKind;
const express_1 = require("express");
const multer_1 = __importDefault(require("multer"));
const zod_1 = require("zod");
const db_1 = require("../../config/db");
const http_1 = require("../../shared/http");
const service_1 = require("../pageAccess/service");
const diagnose_1 = require("./diagnose");
const lines_1 = require("./lines");
const router = (0, express_1.Router)();
router.use('/rft', (0, service_1.requirePage)('rftCheck'));
const upload = (0, multer_1.default)({ storage: multer_1.default.memoryStorage(), limits: { fileSize: 40 * 1024 * 1024, files: 10 } });
/** which layout a file is, from its name (the page lets the user pick when the name says nothing) */
function detectKind(name) {
    if (/quantity|sap/i.test(name))
        return 'sap';
    if (/IR-PD|NRFT.*WH|WH.*NRFT|load/i.test(name))
        return 'ir_wh';
    if (/NRFT/i.test(name))
        return 'ir_line';
    return null;
}
const KINDS = ['ir_line', 'ir_wh', 'sap'];
/** the line registry in use (start-up list; later: + the sheet "ไลน์" / DelayHUB) */
const registry = async () => new lines_1.LineRegistry(lines_1.DEFAULT_LINES);
/** Drop 1–10 Excel files: each is read exactly like the importer will, NOTHING is imported. The report is kept (newest per file). */
router.post('/rft/check', upload.array('files', 10), (0, http_1.ah)(async (req, res) => {
    const body = (0, http_1.parse)(zod_1.z.object({ kind: zod_1.z.enum(KINDS).optional() }), req.body);
    const files = req.files ?? [];
    if (!files.length)
        throw (0, http_1.badRequest)('ไม่พบไฟล์ที่อัปโหลด');
    const lines = await registry();
    const reports = [];
    for (const f of files) {
        const name = Buffer.from(f.originalname, 'latin1').toString('utf8'); // multer gives latin1; Thai names arrive as UTF-8 bytes
        const kind = body.kind ?? detectKind(name) ?? detectKind(f.originalname);
        if (!kind) {
            reports.push({ file: name, kind: 'ir_line', period: null, plant: null, status: 'error', sheets: [], usedSheet: null, headerRow: null, rowsRead: 0, rowsKept: 0, rowsSkipped: 0, columnsFound: [], columnsMissing: [],
                issues: [{ severity: 'error', code: 'kind_unknown', message: 'ดูจากชื่อไฟล์ไม่ออกว่าเป็นไฟล์ประเภทไหน', hint: 'เลือกประเภทไฟล์เอง หรือตั้งชื่อแบบ NRFT2026-11-PF1.xlsx · IR-PD2026-11-….xlsx · NRFT2026-11-WH.xlsx · Product Quantity2026-11-SAP.xlsx', count: 1, examples: [{ value: name }] }] });
            continue;
        }
        const r = (0, diagnose_1.checkFile)(f.buffer, name, kind, { lines });
        reports.push(r);
        await (0, db_1.q)(`DELETE FROM RftChecks WHERE file_name = @n AND kind = @k;
             INSERT INTO RftChecks (file_name, kind, period_year, period_month, plant, status, rows_read, rows_kept, report_json, checked_by)
             VALUES (@n, @k, @y, @m, @p, @s, @rr, @rk, @j, @u)`, {
            n: db_1.T.text(name), k: db_1.T.text(kind), y: db_1.T.int(r.period?.year), m: db_1.T.int(r.period?.month), p: db_1.T.text(r.plant), s: db_1.T.text(r.status),
            rr: db_1.T.int(r.rowsRead), rk: db_1.T.int(r.rowsKept), j: db_1.T.text(JSON.stringify(r)), u: db_1.T.uuid(req.user.id)
        });
    }
    (0, http_1.ok)(res, { reports });
}));
/** every report kept (newest first) and the month × source table of a year */
router.get('/rft/checks', (0, http_1.ah)(async (req, res) => {
    const year = Number(req.query.year) || new Date().getFullYear();
    const rows = await (0, db_1.q)(`SELECT report_json, checked_at FROM RftChecks ORDER BY checked_at DESC`);
    const all = rows.map((r) => ({ ...JSON.parse(r.report_json), checkedAt: r.checked_at }));
    (0, http_1.ok)(res, { year, reports: all.slice(0, 200), coverage: (0, diagnose_1.coverage)(all, year), years: [...new Set(all.map((r) => r.period?.year).filter(Boolean))].sort() });
}));
/** the registered lines (what a name in a file is compared with) */
router.get('/rft/lines', (0, http_1.ah)(async (_req, res) => {
    (0, http_1.ok)(res, { lines: lines_1.DEFAULT_LINES.map((l) => ({ ...l, type: l.typeId ? lines_1.LINE_TYPES[l.typeId] ?? null : null, plant: l.plantId ? lines_1.PLANT_OF_ID[l.plantId] ?? null : null })) });
}));
exports.default = router;
//# sourceMappingURL=routes.js.map