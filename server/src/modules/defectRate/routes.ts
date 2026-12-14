import { Router } from 'express';
import { z } from 'zod';
import { ah, badRequest, ok, parse } from '../../shared/http';
import { requirePage } from '../pageAccess/service';
import { CUP_VALUES, defectRate } from './service';

const router = Router();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'วันที่ต้องเป็นรูปแบบ yyyy-MM-dd');

/** Defect Rate (LNW, OVF): one row per day. cup=3 → Cup3 Appetizer (scale database only) · 3wh → Cup3 Sharejoy (typed table only) · 2 / 9 / 10 / 11 → typed tables. */
router.get('/defect-rate', requirePage('defectRate'), ah(async (req, res) => {
  const q = parse(z.object({ from: date, to: date, cup: z.enum(CUP_VALUES).default('3') }), req.query);
  const days = (Date.parse(q.to) - Date.parse(q.from)) / 86_400_000;
  if (!(days >= 0)) throw badRequest('วันที่สิ้นสุดต้องไม่ก่อนวันที่เริ่ม');
  // the scale database has millions of rows: the Line view keeps its old limit
  const max = q.cup === '3' ? 122 : 366;
  if (days + 1 > max) throw badRequest(`เลือกได้ไม่เกิน ${max} วันต่อครั้ง`);
  ok(res, { ...(await defectRate(q.cup, q.from, q.to)), line: `Cup ${q.cup === '3wh' ? '3' : q.cup}` });
}));

export default router;
