import { Router } from 'express';
import { z } from 'zod';
import { ah, badRequest, ok, parse } from '../../shared/http';
import { requirePage } from '../pageAccess/service';
import { defectRate } from './service';

const router = Router();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'วันที่ต้องเป็นรูปแบบ yyyy-MM-dd');

/** Defect Rate (LNW, OVF) of Cup 2 / 3 / 9: one row per day. Cup 3 = the scale database + the rows typed into its sheet; the others = the rows typed into their sheet. */
router.get('/defect-rate', requirePage('defectRate'), ah(async (req, res) => {
  const q = parse(z.object({ from: date, to: date, cup: z.enum(['2', '3', '9']).default('3') }), req.query);
  const days = (Date.parse(q.to) - Date.parse(q.from)) / 86_400_000;
  if (!(days >= 0)) throw badRequest('วันที่สิ้นสุดต้องไม่ก่อนวันที่เริ่ม');
  // the scale database has millions of rows: Cup 3 keeps its old limit
  const max = q.cup === '3' ? 122 : 366;
  if (days + 1 > max) throw badRequest(`เลือกได้ไม่เกิน ${max} วันต่อครั้ง`);
  const r = await defectRate(q.cup, q.from, q.to);
  // no sheet (or a deleted column) and no scale database to fall back on: say what is missing
  if (!r.sheetId && r.db !== 'ok') throw badRequest(`ไม่พบชีต Cup${q.cup} ในไฟล์ "Defect Rate (LNW, OVF) Cup${q.cup}" หรือคอลัมน์ Date / PD Quantity / LNW / OVF ถูกลบ — ตรวจในหน้าไฟล์ทั้งหมด`);
  ok(res, { ...r, line: `Cup ${q.cup}` });
}));

export default router;
