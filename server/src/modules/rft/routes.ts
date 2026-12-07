import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { q, T } from '../../config/db';
import { loadColumns } from '../../services/cellWriter';
import { queryRows } from '../../services/rowQuery';
import { ah, badRequest, ok, parse } from '../../shared/http';
import { requirePage } from '../pageAccess/service';
import { checkFile, checkSheets, coverage, FileReport, SourceKind } from './diagnose';
import { RFT_NAMES } from './model';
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
    await saveReport(r, req.user!.id);
  }
  ok(res, { reports });
}));

const SAVE = `DELETE FROM RftChecks WHERE file_name = @n AND kind = @k;
  INSERT INTO RftChecks (file_name, kind, period_year, period_month, plant, status, rows_read, rows_kept, report_json, checked_by)
  VALUES (@n, @k, @y, @m, @p, @s, @rr, @rk, @j, @u)`;
const saveReport = (r: FileReport, userId: string) => q(SAVE, {
  n: T.text(r.file), k: T.text(r.kind), y: T.int(r.period?.year), m: T.int(r.period?.month), p: T.text(r.plant), s: T.text(r.status),
  rr: T.int(r.rowsRead), rk: T.int(r.rowsKept), j: T.text(JSON.stringify(r)), u: T.uuid(userId) });

/** the sheets staff fill in DocHUB: (file name pattern, sheet name) → kind */
const DATA_SHEETS: { like: string; sheet: string; kind: SourceKind }[] = [
  { like: 'NRFT %', sheet: 'IR QC Line', kind: 'ir_line' },
  { like: 'IR ปิดฉลาก %', sheet: 'IR QC ปิดฉลาก', kind: 'ir_wh' },
  { like: 'IR Load %', sheet: 'IR QC Load', kind: 'ir_wh' },
  { like: 'Product Quantity % SAP', sheet: 'SAP', kind: 'sap' },
];
const MAX_PAGES = 30;                                    // 30,000 rows per sheet is far more than a month holds

/** a sheet of DocHUB as rows (header = the column names, so the Excel checker reads it unchanged) */
async function sheetAsRows(sheetId: string): Promise<unknown[][]> {
  const cols = await loadColumns(sheetId);
  const out: unknown[][] = [cols.map((c: any) => c.column_name)];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const r = await queryRows(sheetId, cols, { page, pageSize: 1000 });
    for (const row of r.rows) out.push(cols.map((c: any) => { const v = (row.values as Record<string, unknown>)[c.column_id]; return v === undefined || v === '' ? null : v; }));
    if (r.rows.length < 1000) break;
  }
  return out;
}

/** Checks what staff entered in DocHUB (folder RFT Report ITC-SK, every month file of the year) — nothing is changed */
router.post('/rft/check-data', ah(async (req, res) => {
  const { year } = parse(z.object({ year: z.number().int().min(2000).max(2100).optional() }), req.body ?? {});
  const y = year ?? new Date().getFullYear();
  const lines = await registry();
  const reports: FileReport[] = [];
  for (const d of DATA_SHEETS) {
    const files = await q(`WITH t AS (SELECT folder_id FROM Folders WHERE folder_name = @root AND parent_id IS NULL AND is_deleted = 0
                                    UNION ALL SELECT c.folder_id FROM Folders c JOIN t ON c.parent_id = t.folder_id WHERE c.is_deleted = 0)
                           SELECT f.file_name, s.sheet_id, s.sheet_name FROM Files f JOIN Sheets s ON s.file_id = f.file_id AND s.is_deleted = 0
                           WHERE f.is_deleted = 0 AND f.folder_id IN (SELECT folder_id FROM t) AND f.file_name LIKE @like AND f.file_name LIKE @yr AND s.sheet_name = @sh
                           ORDER BY f.file_name`, { root: T.text(RFT_NAMES.root), like: T.text(d.like), yr: T.text(`%${y}-%`), sh: T.text(d.sheet) });
    for (const f of files) {
      const rows = await sheetAsRows(f.sheet_id);
      const name = String(f.file_name);
      const r = rows.length <= 1
        ? { ...checkSheets([{ name: d.sheet, rows: [rows[0]], firstRow: 0 }], name, d.kind, { lines }), status: 'ok' as const, issues: [{ severity: 'info' as const, code: 'empty', message: 'ยังไม่มีข้อมูลกรอก', count: 1, examples: [] }] }
        : checkSheets([{ name: d.sheet, rows, firstRow: 0 }], name, d.kind, { lines });
      reports.push(r);
      await saveReport(r, req.user!.id);
    }
  }
  ok(res, { year: y, reports });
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
