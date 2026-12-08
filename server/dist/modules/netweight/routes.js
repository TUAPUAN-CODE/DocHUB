"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const http_1 = require("../../shared/http");
const service_1 = require("../pageAccess/service");
const service_2 = require("./service");
const router = (0, express_1.Router)();
router.use('/netweight', (0, service_1.requirePage)('netweightQc'));
const MAX_DAYS = 31;
const date = zod_1.z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'วันที่ต้องเป็นรูปแบบ yyyy-MM-dd');
const filter = zod_1.z.object({ from: date, to: date, line: zod_1.z.string().max(100).optional(), customer: zod_1.z.string().max(200).optional(), code: zod_1.z.string().max(100).optional() });
function checkRange(f) {
    const days = (Date.parse(f.to) - Date.parse(f.from)) / 86_400_000;
    if (!(days >= 0))
        throw (0, http_1.badRequest)('วันที่สิ้นสุดต้องไม่ก่อนวันที่เริ่ม');
    if (days + 1 > MAX_DAYS)
        throw (0, http_1.badRequest)(`เลือกได้ไม่เกิน ${MAX_DAYS} วันต่อครั้ง (ข้อมูลมีหลายล้านแถว)`);
}
const guard = () => { if (!(0, service_2.enabled)())
    throw (0, http_1.badRequest)('ยังไม่ได้ตั้งค่าฐานเครื่องชั่ง (DB_SERVER_WC / DB_DATABASE_WC / DB_USER_WC / DB_PASSWORD_WC ใน .env ของ server)'); };
router.get('/netweight/options', (0, http_1.ah)(async (_req, res) => { guard(); (0, http_1.ok)(res, await (0, service_2.options)()); }));
router.get('/netweight/summary', (0, http_1.ah)(async (req, res) => { guard(); const f = (0, http_1.parse)(filter, req.query); checkRange(f); (0, http_1.ok)(res, { rows: await (0, service_2.summary)(f) }); }));
router.get('/netweight/readings', (0, http_1.ah)(async (req, res) => {
    guard();
    const q = (0, http_1.parse)(filter.extend({ limit: zod_1.z.coerce.number().int().min(1).max(5000).default(1000), offset: zod_1.z.coerce.number().int().min(0).default(0) }), req.query);
    checkRange(q);
    (0, http_1.ok)(res, await (0, service_2.readings)(q, q.limit, q.offset));
}));
/** Defect Rate (LNW, OVF) of Cup 3 for the Mars customers: one row per day */
router.get('/defect-rate', (0, service_1.requirePage)('defectRate'), (0, http_1.ah)(async (req, res) => {
    guard();
    const q = (0, http_1.parse)(zod_1.z.object({ from: date, to: date }), req.query);
    const days = (Date.parse(q.to) - Date.parse(q.from)) / 86_400_000;
    if (!(days >= 0))
        throw (0, http_1.badRequest)('วันที่สิ้นสุดต้องไม่ก่อนวันที่เริ่ม');
    if (days + 1 > 122)
        throw (0, http_1.badRequest)('เลือกได้ไม่เกิน 122 วันต่อครั้ง');
    (0, http_1.ok)(res, { line: 'Cup 3', customer: 'Mars', rows: await (0, service_2.defectByDay)(q.from, q.to, 'Cup 3', 'Mars') });
}));
exports.default = router;
//# sourceMappingURL=routes.js.map