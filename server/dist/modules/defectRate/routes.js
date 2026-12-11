"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const http_1 = require("../../shared/http");
const service_1 = require("../pageAccess/service");
const service_2 = require("./service");
const router = (0, express_1.Router)();
const date = zod_1.z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'วันที่ต้องเป็นรูปแบบ yyyy-MM-dd');
/** Defect Rate (LNW, OVF) of Cup 2 / 3 / 9: one row per day. Cup 3 = the scale database + the rows typed into its sheet; the others = the rows typed into their sheet. */
router.get('/defect-rate', (0, service_1.requirePage)('defectRate'), (0, http_1.ah)(async (req, res) => {
    const q = (0, http_1.parse)(zod_1.z.object({ from: date, to: date, cup: zod_1.z.enum(['2', '3', '9']).default('3') }), req.query);
    const days = (Date.parse(q.to) - Date.parse(q.from)) / 86_400_000;
    if (!(days >= 0))
        throw (0, http_1.badRequest)('วันที่สิ้นสุดต้องไม่ก่อนวันที่เริ่ม');
    // the scale database has millions of rows: Cup 3 keeps its old limit
    const max = q.cup === '3' ? 122 : 366;
    if (days + 1 > max)
        throw (0, http_1.badRequest)(`เลือกได้ไม่เกิน ${max} วันต่อครั้ง`);
    const r = await (0, service_2.defectRate)(q.cup, q.from, q.to);
    // no sheet (or a deleted column) and no scale database to fall back on: say what is missing
    if (!r.sheetId && r.db !== 'ok')
        throw (0, http_1.badRequest)(`ไม่พบชีต Cup${q.cup} ในไฟล์ "Defect Rate (LNW, OVF) Cup${q.cup}" หรือคอลัมน์ Date / PD Quantity / LNW / OVF ถูกลบ — ตรวจในหน้าไฟล์ทั้งหมด`);
    (0, http_1.ok)(res, { ...r, line: `Cup ${q.cup}` });
}));
exports.default = router;
//# sourceMappingURL=routes.js.map