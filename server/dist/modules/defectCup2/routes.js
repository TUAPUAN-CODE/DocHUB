"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const http_1 = require("../../shared/http");
const service_1 = require("../pageAccess/service");
const service_2 = require("./service");
const router = (0, express_1.Router)();
const date = zod_1.z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'วันที่ต้องเป็นรูปแบบ yyyy-MM-dd');
/** Defect Rate (LNW, OVF) Cup2: one row per day, added up from the file "Defect Rate (LNW, OVF) Cup2" */
router.get('/defect-rate-cup2', (0, service_1.requirePage)('defectRateCup2'), (0, http_1.ah)(async (req, res) => {
    const q = (0, http_1.parse)(zod_1.z.object({ from: date, to: date }), req.query);
    const days = (Date.parse(q.to) - Date.parse(q.from)) / 86_400_000;
    if (!(days >= 0))
        throw (0, http_1.badRequest)('วันที่สิ้นสุดต้องไม่ก่อนวันที่เริ่ม');
    if (days + 1 > 366)
        throw (0, http_1.badRequest)('เลือกได้ไม่เกิน 366 วันต่อครั้ง');
    const found = await (0, service_2.cup2ByDay)(q.from, q.to);
    if (!found)
        throw (0, http_1.badRequest)(`ไม่พบไฟล์ "${service_2.CUP2.fileName}" (ชีต ${service_2.CUP2.sheetName}) หรือคอลัมน์ Date / PD Quantity / LNW / OVF ถูกลบ — ตรวจในหน้าไฟล์ทั้งหมด`);
    (0, http_1.ok)(res, { line: 'Cup 2', fileId: found.fileId, rows: found.rows });
}));
exports.default = router;
//# sourceMappingURL=routes.js.map