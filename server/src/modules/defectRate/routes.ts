import { Router } from 'express';
import { z } from 'zod';
import { ah, badRequest, ok, parse } from '../../shared/http';
import { requirePage } from '../pageAccess/service';
import { CUSTOMER_KEYS, defectRate, LINES, options } from './service';

const router = Router();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'วันที่ต้องเป็นรูปแบบ yyyy-MM-dd');
const none = (v: unknown) => (v === '' || v === '-' || v === 'all' ? undefined : v);

/** the customers and the lines (the page builds its buttons and dropdown from this) */
router.get('/defect-rate/options', requirePage('defectRate'), ah(async (_req, res) => ok(res, options())));

/** Defect Rate (LNW, OVF) per day of a customer and/or a line (none = all); without from/to: every date the chosen rows cover */
router.get('/defect-rate', requirePage('defectRate'), ah(async (req, res) => {
  const q = parse(z.object({
    from: z.preprocess(none, date.optional()), to: z.preprocess(none, date.optional()),
    customer: z.preprocess(none, z.enum(CUSTOMER_KEYS).optional()),
    line: z.preprocess(none, z.enum(LINES).optional()),
  }), req.query);
  // no period: the server takes every date the chosen rows cover (defaultPeriod)
  if (q.from && q.to) {
    const days = (Date.parse(q.to) - Date.parse(q.from)) / 86_400_000;
    if (!(days >= 0)) throw badRequest('วันที่สิ้นสุดต้องไม่ก่อนวันที่เริ่ม');
    if (days + 1 > 366) throw badRequest('เลือกได้ไม่เกิน 366 วันต่อครั้ง');
  }
  ok(res, await defectRate(q.customer ?? null, q.line ?? null, q.from && q.to ? q.from : null, q.from && q.to ? q.to : null));
}));

export default router;
