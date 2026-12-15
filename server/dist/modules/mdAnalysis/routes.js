"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MAX_DAYS = void 0;
const express_1 = require("express");
const zod_1 = require("zod");
const http_1 = require("../../shared/http");
const service_1 = require("../pageAccess/service");
const service_2 = require("./service");
const router = (0, express_1.Router)();
const date = zod_1.z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'วันที่ต้องเป็นรูปแบบ yyyy-MM-dd');
const query = zod_1.z.object({ from: date, to: date });
/** at most this many days per request (the page loads the whole range into the browser) */
exports.MAX_DAYS = 366;
function range(raw) {
    const q = (0, http_1.parse)(query, raw);
    const days = (Date.parse(q.to) - Date.parse(q.from)) / 86_400_000;
    if (!(days >= 0))
        throw (0, http_1.badRequest)('วันที่สิ้นสุดต้องไม่ก่อนวันที่เริ่ม');
    if (days + 1 > exports.MAX_DAYS)
        throw (0, http_1.badRequest)(`เลือกได้ไม่เกิน ${exports.MAX_DAYS} วันต่อครั้ง`);
    return q;
}
/** every check line of the belt reports (F3QCPF06) in the range */
router.get('/md-analysis/belt', (0, service_1.requirePage)('mdBeltAnalysis'), (0, http_1.ah)(async (req, res) => {
    const q = range(req.query);
    (0, http_1.ok)(res, await (0, service_2.mdAnalysis)('belt', q.from, q.to));
}));
/** every check line of the in-pipe reports (F3QCPFB7) in the range */
router.get('/md-analysis/pipe', (0, service_1.requirePage)('mdPipeAnalysis'), (0, http_1.ah)(async (req, res) => {
    const q = range(req.query);
    (0, http_1.ok)(res, await (0, service_2.mdAnalysis)('pipe', q.from, q.to));
}));
exports.default = router;
//# sourceMappingURL=routes.js.map