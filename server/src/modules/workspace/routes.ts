import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../../config/env';
import { q, T } from '../../config/db';
import { isAdminRole } from '../../middleware/auth';
import { ah, forbidden, ok, parse } from '../../shared/http';
import { checkEmbeddable } from './embedCheck';
import { PROXY_COOKIE, PROXY_TTL_S, proxyTargets } from './proxy';

/** Workspace (/w): หน้าเดียวรวมทุกโปรแกรม — การตั้งค่าหน้าที่เปิดหลังเข้าสู่ระบบ, สิทธิ์เข้าระบบภายใน (/x/…), ตรวจลิงก์ฝังได้ไหม */
const router = Router();

/** หน้าที่เปิดหลังเข้าสู่ระบบ: auto = แอปที่ติดตั้งบนเครื่อง → Workspace, เบราว์เซอร์ → แบบเดิม */
router.put('/workspace/ui-mode', ah(async (req, res) => {
  const { mode } = parse(z.object({ mode: z.enum(['auto', 'workspace', 'classic']) }), req.body);
  await q(`UPDATE Users SET ui_mode = @m, updated_at = SYSUTCDATETIME() WHERE user_id = @id`, { m: mode, id: T.uuid(req.user!.id) });
  ok(res, { uiMode: mode });
}));

/** Workspace เรียกตอนเปิด (และทุก 30 นาที): cookie ให้เปิดระบบภายใน /x/<slug>/ ได้ + รายชื่อระบบภายในที่ตั้งไว้ */
router.post('/workspace/proxy-session', ah(async (req, res) => {
  const token = jwt.sign({ sub: req.user!.id, k: 'ws' }, env.jwt.secret, { expiresIn: PROXY_TTL_S });
  res.cookie(PROXY_COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: env.cookieSecure, path: '/x', maxAge: PROXY_TTL_S * 1000 });
  ok(res, { apps: proxyTargets().map((t) => ({ slug: t.slug, name: t.name, path: `/x/${t.slug}/` })) });
}));

/** แอดมินตรวจตอนเพิ่มแอปลิงก์เว็บ: แสดงตรงกลางได้ หรือต้องเปิดหน้าต่างแยก */
router.get('/workspace/embed-check', ah(async (req, res) => {
  if (!isAdminRole(req.user!.role)) throw forbidden('เฉพาะ Admin / Root');
  const { url } = parse(z.object({ url: z.string().trim().min(1).max(1000) }), req.query);
  ok(res, await checkEmbeddable(url));
}));

export default router;
