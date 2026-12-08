import { Router } from 'express';
import { z } from 'zod';
import { ah, badRequest, ok, parse } from '../../shared/http';
import { requirePage } from '../pageAccess/service';
import { defectByDay, enabled, options, readings, summary } from './service';

const router = Router();
router.use('/netweight', requirePage('netweightQc'));
const MAX_DAYS = 31;
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'วันที่ต้องเป็นรูปแบบ yyyy-MM-dd');
const filter = z.object({ from: date, to: date, line: z.string().max(100).optional(), customer: z.string().max(200).optional(), code: z.string().max(100).optional() });

function checkRange(f: { from: string; to: string }) {
  const days = (Date.parse(f.to) - Date.parse(f.from)) / 86_400_000;
  if (!(days >= 0)) throw badRequest('วันที่สิ้นสุดต้องไม่ก่อนวันที่เริ่ม');
  if (days + 1 > MAX_DAYS) throw badRequest(`เลือกได้ไม่เกิน ${MAX_DAYS} วันต่อครั้ง (ข้อมูลมีหลายล้านแถว)`);
}
const guard = () => { if (!enabled()) throw badRequest('ยังไม่ได้ตั้งค่าฐานเครื่องชั่ง (DB_SERVER_WC / DB_DATABASE_WC / DB_USER_WC / DB_PASSWORD_WC ใน .env ของ server)'); };

router.get('/netweight/options', ah(async (_req, res) => { guard(); ok(res, await options()); }));
router.get('/netweight/summary', ah(async (req, res) => { guard(); const f = parse(filter, req.query); checkRange(f); ok(res, { rows: await summary(f) }); }));
router.get('/netweight/readings', ah(async (req, res) => {
  guard();
  const q = parse(filter.extend({ limit: z.coerce.number().int().min(1).max(5000).default(1000), offset: z.coerce.number().int().min(0).default(0) }), req.query);
  checkRange(q);
  ok(res, await readings(q, q.limit, q.offset));
}));

/** Defect Rate (LNW, OVF) of Cup 3 for the Mars customers: one row per day */
router.get('/defect-rate', requirePage('defectRate'), ah(async (req, res) => {
  guard();
  const q = parse(z.object({ from: date, to: date }), req.query);
  const days = (Date.parse(q.to) - Date.parse(q.from)) / 86_400_000;
  if (!(days >= 0)) throw badRequest('วันที่สิ้นสุดต้องไม่ก่อนวันที่เริ่ม');
  if (days + 1 > 122) throw badRequest('เลือกได้ไม่เกิน 122 วันต่อครั้ง');
  ok(res, { line: 'Cup 3', customer: 'Mars', rows: await defectByDay(q.from, q.to, 'Cup 3', 'Mars') });
}));

export default router;
