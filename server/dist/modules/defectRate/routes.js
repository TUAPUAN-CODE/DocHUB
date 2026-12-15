"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const http_1 = require("../../shared/http");
const service_1 = require("../pageAccess/service");
const service_2 = require("./service");
const router = (0, express_1.Router)();
const date = zod_1.z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'วันที่ต้องเป็นรูปแบบ yyyy-MM-dd');
/** the customers and their lines (the page builds its buttons and dropdown from this) */
router.get('/defect-rate/options', (0, service_1.requirePage)('defectRate'), (0, http_1.ah)(async (_req, res) => (0, http_1.ok)(res, (0, service_2.options)())));
/** Defect Rate (LNW, OVF) of one customer + line: one row per day (typed table of the line, or the scale database for SCALE_DB) */
router.get('/defect-rate', (0, service_1.requirePage)('defectRate'), (0, http_1.ah)(async (req, res) => {
    const q = (0, http_1.parse)(zod_1.z.object({ from: date, to: date, customer: zod_1.z.enum(service_2.CUSTOMER_KEYS), line: zod_1.z.enum(service_2.LINES) }), req.query);
    if (!service_2.LINES_OF[q.customer].includes(q.line))
        throw (0, http_1.badRequest)(`ลูกค้านี้ไม่มีไลน์ Cup${q.line}`);
    const days = (Date.parse(q.to) - Date.parse(q.from)) / 86_400_000;
    if (!(days >= 0))
        throw (0, http_1.badRequest)('วันที่สิ้นสุดต้องไม่ก่อนวันที่เริ่ม');
    // the scale database has millions of rows: it keeps its old limit
    const max = (0, service_2.scaleOf)(q.customer, q.line) ? 122 : 366;
    if (days + 1 > max)
        throw (0, http_1.badRequest)(`เลือกได้ไม่เกิน ${max} วันต่อครั้ง`);
    (0, http_1.ok)(res, await (0, service_2.defectRate)(q.customer, q.line, q.from, q.to));
}));
exports.default = router;
//# sourceMappingURL=routes.js.map