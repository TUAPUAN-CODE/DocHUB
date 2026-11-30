"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const zod_1 = require("zod");
const env_1 = require("../../config/env");
const db_1 = require("../../config/db");
const auth_1 = require("../../middleware/auth");
const http_1 = require("../../shared/http");
const embedCheck_1 = require("./embedCheck");
const proxy_1 = require("./proxy");
/** Workspace (/w): หน้าเดียวรวมทุกโปรแกรม — การตั้งค่าหน้าที่เปิดหลังเข้าสู่ระบบ, สิทธิ์เข้าระบบภายใน (/x/…), ตรวจลิงก์ฝังได้ไหม */
const router = (0, express_1.Router)();
/** หน้าที่เปิดหลังเข้าสู่ระบบ: auto = แอปที่ติดตั้งบนเครื่อง → Workspace, เบราว์เซอร์ → แบบเดิม */
router.put('/workspace/ui-mode', (0, http_1.ah)(async (req, res) => {
    const { mode } = (0, http_1.parse)(zod_1.z.object({ mode: zod_1.z.enum(['auto', 'workspace', 'classic']) }), req.body);
    await (0, db_1.q)(`UPDATE Users SET ui_mode = @m, updated_at = SYSUTCDATETIME() WHERE user_id = @id`, { m: mode, id: db_1.T.uuid(req.user.id) });
    (0, http_1.ok)(res, { uiMode: mode });
}));
/** Workspace เรียกตอนเปิด (และทุก 30 นาที): cookie ให้เปิดระบบภายใน /x/<slug>/ ได้ + รายชื่อระบบภายในที่ตั้งไว้ */
router.post('/workspace/proxy-session', (0, http_1.ah)(async (req, res) => {
    const token = jsonwebtoken_1.default.sign({ sub: req.user.id, k: 'ws' }, env_1.env.jwt.secret, { expiresIn: proxy_1.PROXY_TTL_S });
    res.cookie(proxy_1.PROXY_COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: env_1.env.cookieSecure, path: '/x', maxAge: proxy_1.PROXY_TTL_S * 1000 });
    (0, http_1.ok)(res, { apps: (0, proxy_1.proxyTargets)().map((t) => ({ slug: t.slug, name: t.name, path: `/x/${t.slug}/` })) });
}));
/** แอดมินตรวจตอนเพิ่มแอปลิงก์เว็บ: แสดงตรงกลางได้ หรือต้องเปิดหน้าต่างแยก */
router.get('/workspace/embed-check', (0, http_1.ah)(async (req, res) => {
    if (!(0, auth_1.isAdminRole)(req.user.role))
        throw (0, http_1.forbidden)('เฉพาะ Admin / Root');
    const { url } = (0, http_1.parse)(zod_1.z.object({ url: zod_1.z.string().trim().min(1).max(1000) }), req.query);
    (0, http_1.ok)(res, await (0, embedCheck_1.checkEmbeddable)(url));
}));
exports.default = router;
//# sourceMappingURL=routes.js.map