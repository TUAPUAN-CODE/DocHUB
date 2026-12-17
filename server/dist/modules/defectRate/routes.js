"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const http_1 = require("../../shared/http");
const service_1 = require("../pageAccess/service");
const service_2 = require("./service");
const router = (0, express_1.Router)();
const date = zod_1.z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'วันที่ต้องเป็นรูปแบบ yyyy-MM-dd');
const none = (v) => (v === '' || v === '-' || v === 'all' ? undefined : v);
/** the customers and the lines (the page builds its buttons and dropdown from this) */
router.get('/defect-rate/options', (0, service_1.requirePage)('defectRate'), (0, http_1.ah)(async (_req, res) => (0, http_1.ok)(res, (0, service_2.options)())));
/** Defect Rate (LNW, OVF) per day of a customer and/or a line (none = all); without from/to: every date the chosen rows cover */
router.get('/defect-rate', (0, service_1.requirePage)('defectRate'), (0, http_1.ah)(async (req, res) => {
    const q = (0, http_1.parse)(zod_1.z.object({
        from: zod_1.z.preprocess(none, date.optional()), to: zod_1.z.preprocess(none, date.optional()),
        customer: zod_1.z.preprocess(none, zod_1.z.enum(service_2.CUSTOMER_KEYS).optional()),
        line: zod_1.z.preprocess(none, zod_1.z.enum(service_2.LINES).optional()),
    }), req.query);
    // no period: the server takes every date the chosen rows cover (defaultPeriod)
    if (q.from && q.to) {
        const days = (Date.parse(q.to) - Date.parse(q.from)) / 86_400_000;
        if (!(days >= 0))
            throw (0, http_1.badRequest)('วันที่สิ้นสุดต้องไม่ก่อนวันที่เริ่ม');
        if (days + 1 > 366)
            throw (0, http_1.badRequest)('เลือกได้ไม่เกิน 366 วันต่อครั้ง');
    }
    (0, http_1.ok)(res, await (0, service_2.defectRate)(q.customer ?? null, q.line ?? null, q.from && q.to ? q.from : null, q.from && q.to ? q.to : null));
}));
exports.default = router;
//# sourceMappingURL=routes.js.map