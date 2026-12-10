import { Router } from 'express';
import { z } from 'zod';
import { ah, badRequest, ok, parse } from '../../shared/http';
import { requirePage } from '../pageAccess/service';
import { CUP2, cup2ByDay } from './service';

const router = Router();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'วันที่ต้องเป็นรูปแบบ yyyy-MM-dd');

/** Defect Rate (LNW, OVF) Cup2: one row per day, added up from the file "Defect Rate (LNW, OVF) Cup2" */
router.get('/defect-rate-cup2', requirePage('defectRateCup2'), ah(async (req, res) => {
  const q = parse(z.object({ from: date, to: date }), req.query);
  const days = (Date.parse(q.to) - Date.parse(q.from)) / 86_400_000;
  if (!(days >= 0)) throw badRequest('วันที่สิ้นสุดต้องไม่ก่อนวันที่เริ่ม');
  if (days + 1 > 366) throw badRequest('เลือกได้ไม่เกิน 366 วันต่อครั้ง');
  const found = await cup2ByDay(q.from, q.to);
  if (!found) throw badRequest(`ไม่พบไฟล์ "${CUP2.fileName}" (ชีต ${CUP2.sheetName}) หรือคอลัมน์ Date / PD Quantity / LNW / OVF ถูกลบ — ตรวจในหน้าไฟล์ทั้งหมด`);
  ok(res, { line: 'Cup 2', fileId: found.fileId, rows: found.rows });
}));

export default router;
