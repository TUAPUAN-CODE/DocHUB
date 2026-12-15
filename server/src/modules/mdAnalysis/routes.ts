import { Router } from 'express';
import { z } from 'zod';
import { ah, badRequest, ok, parse } from '../../shared/http';
import { requirePage } from '../pageAccess/service';
import { mdAnalysis } from './service';

const router = Router();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'วันที่ต้องเป็นรูปแบบ yyyy-MM-dd');
const query = z.object({ from: date, to: date });
/** at most this many days per request (the page loads the whole range into the browser) */
export const MAX_DAYS = 366;

function range(raw: unknown) {
  const q = parse(query, raw);
  const days = (Date.parse(q.to) - Date.parse(q.from)) / 86_400_000;
  if (!(days >= 0)) throw badRequest('วันที่สิ้นสุดต้องไม่ก่อนวันที่เริ่ม');
  if (days + 1 > MAX_DAYS) throw badRequest(`เลือกได้ไม่เกิน ${MAX_DAYS} วันต่อครั้ง`);
  return q;
}

/** every check line of the belt reports (F3QCPF06) in the range */
router.get('/md-analysis/belt', requirePage('mdBeltAnalysis'), ah(async (req, res) => {
  const q = range(req.query);
  ok(res, await mdAnalysis('belt', q.from, q.to));
}));

/** every check line of the in-pipe reports (F3QCPFB7) in the range */
router.get('/md-analysis/pipe', requirePage('mdPipeAnalysis'), ah(async (req, res) => {
  const q = range(req.query);
  ok(res, await mdAnalysis('pipe', q.from, q.to));
}));

export default router;
