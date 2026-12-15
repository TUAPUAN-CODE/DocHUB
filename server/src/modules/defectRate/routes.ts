import { Router } from 'express';
import { z } from 'zod';
import { ah, badRequest, ok, parse } from '../../shared/http';
import { requirePage } from '../pageAccess/service';
import { CUSTOMER_KEYS, defectRate, LINES, LINES_OF, options, scaleOf } from './service';

const router = Router();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'วันที่ต้องเป็นรูปแบบ yyyy-MM-dd');

/** the customers and their lines (the page builds its buttons and dropdown from this) */
router.get('/defect-rate/options', requirePage('defectRate'), ah(async (_req, res) => ok(res, options())));

/** Defect Rate (LNW, OVF) of one customer + line: one row per day (typed table of the line, or the scale database for SCALE_DB) */
router.get('/defect-rate', requirePage('defectRate'), ah(async (req, res) => {
  const q = parse(z.object({ from: date, to: date, customer: z.enum(CUSTOMER_KEYS), line: z.enum(LINES) }), req.query);
  if (!LINES_OF[q.customer].includes(q.line)) throw badRequest(`ลูกค้านี้ไม่มีไลน์ Cup${q.line}`);
  const days = (Date.parse(q.to) - Date.parse(q.from)) / 86_400_000;
  if (!(days >= 0)) throw badRequest('วันที่สิ้นสุดต้องไม่ก่อนวันที่เริ่ม');
  // the scale database has millions of rows: it keeps its old limit
  const max = scaleOf(q.customer, q.line) ? 122 : 366;
  if (days + 1 > max) throw badRequest(`เลือกได้ไม่เกิน ${max} วันต่อครั้ง`);
  ok(res, await defectRate(q.customer, q.line, q.from, q.to));
}));

export default router;
