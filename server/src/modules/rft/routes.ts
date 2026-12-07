import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { q, T } from '../../config/db';
import { ah, badRequest, ok, parse } from '../../shared/http';
import { requirePage } from '../pageAccess/service';
import { checkFile, coverage, FileReport, SourceKind } from './diagnose';
import { DEFAULT_LINES, LINE_TYPES, LineRegistry, PLANT_OF_ID } from './lines';

const router = Router();
router.use('/rft', requirePage('rftCheck'));
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 40 * 1024 * 1024, files: 10 } });

/** which layout a file is, from its name (the page lets the user pick when the name says nothing) */
export function detectKind(name: string): SourceKind | null {
  if (/quantity|sap/i.test(name)) return 'sap';
  if (/IR-PD|NRFT.*WH|WH.*NRFT|load/i.test(name)) return 'ir_wh';
  if (/NRFT/i.test(name)) return 'ir_line';
  return null;
}
const KINDS = ['ir_line', 'ir_wh', 'sap'] as const;

/** the line registry in use (start-up list; later: + the sheet "ไลน์" / DelayHUB) */
const registry = async () => new LineRegistry(DEFAULT_LINES);

/** Drop 1–10 Excel files: each is read exactly like the importer will, NOTHING is imported. The report is kept (newest per file). */
router.post('/rft/check', upload.array('files', 10), ah(async (req, res) => {
  const body = parse(z.object({ kind: z.enum(KINDS).optional() }), req.body);
  const files = (req.files as Express.Multer.File[] | undefined) ?? [];
  if (!files.length) throw badRequest('ไม่พบไฟล์ที่อัปโหลด');
  const lines = await registry();
  const reports: FileReport[] = [];
  for (const f of files) {
    const name = Buffer.from(f.originalname, 'latin1').toString('utf8');            // multer gives latin1; Thai names arrive as UTF-8 bytes
    const kind = body.kind ?? detectKind(name) ?? detectKind(f.originalname);
    if (!kind) {
      reports.push({ file: name, kind: 'ir_line', period: null, plant: null, status: 'error', sheets: [], usedSheet: null, headerRow: null, rowsRead: 0, rowsKept: 0, rowsSkipped: 0, columnsFound: [], columnsMissing: [],
        issues: [{ severity: 'error', code: 'kind_unknown', message: 'ดูจากชื่อไฟล์ไม่ออกว่าเป็นไฟล์ประเภทไหน', hint: 'เลือกประเภทไฟล์เอง หรือตั้งชื่อแบบ NRFT2026-11-PF1.xlsx · IR-PD2026-11-….xlsx · NRFT2026-11-WH.xlsx · Product Quantity2026-11-SAP.xlsx', count: 1, examples: [{ value: name }] }] });
      continue;
    }
    const r = checkFile(f.buffer, name, kind, { lines });
    reports.push(r);
    await q(`DELETE FROM RftChecks WHERE file_name = @n AND kind = @k;
             INSERT INTO RftChecks (file_name, kind, period_year, period_month, plant, status, rows_read, rows_kept, report_json, checked_by)
             VALUES (@n, @k, @y, @m, @p, @s, @rr, @rk, @j, @u)`, {
      n: T.text(name), k: T.text(kind), y: T.int(r.period?.year), m: T.int(r.period?.month), p: T.text(r.plant), s: T.text(r.status),
      rr: T.int(r.rowsRead), rk: T.int(r.rowsKept), j: T.text(JSON.stringify(r)), u: T.uuid(req.user!.id) });
  }
  ok(res, { reports });
}));

/** every report kept (newest first) and the month × source table of a year */
router.get('/rft/checks', ah(async (req, res) => {
  const year = Number(req.query.year) || new Date().getFullYear();
  const rows = await q(`SELECT report_json, checked_at FROM RftChecks ORDER BY checked_at DESC`);
  const all = rows.map((r: any) => ({ ...(JSON.parse(r.report_json) as FileReport), checkedAt: r.checked_at }));
  ok(res, { year, reports: all.slice(0, 200), coverage: coverage(all, year), years: [...new Set(all.map((r) => r.period?.year).filter(Boolean))].sort() });
}));

/** the registered lines (what a name in a file is compared with) */
router.get('/rft/lines', ah(async (_req, res) => {
  ok(res, { lines: DEFAULT_LINES.map((l) => ({ ...l, type: l.typeId ? LINE_TYPES[l.typeId] ?? null : null, plant: l.plantId ? PLANT_OF_ID[l.plantId] ?? null : null })) });
}));

export default router;
