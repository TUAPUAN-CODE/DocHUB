import { q, T } from '../../config/db';
import { loadColumns } from '../../services/cellWriter';
import { sheetAsRows } from './data';
import { parseDaily } from './daily';
import { checkFile, checkSheets, FileReport, SourceKind } from './diagnose';
import type { LineRegistry } from './lines';
import { dailyVals, irLineVals, irWhVals, sapVals, signature, Vals } from './mapRows';
import { RFT_NAMES } from './model';
import { targetOf } from './naming';
import { parseIrLineRows, parseIrWhRows, parseSapRows, readSheets } from './parse';

export const SAVE = `DELETE FROM RftChecks WHERE file_name = @n AND kind = @k;
  INSERT INTO RftChecks (file_name, kind, period_year, period_month, plant, status, rows_read, rows_kept, report_json, checked_by)
  VALUES (@n, @k, @y, @m, @p, @s, @rr, @rk, @j, @u)`;
export const saveReport = (r: FileReport, userId: string) => q(SAVE, {
  n: T.text(r.file), k: T.text(r.kind), y: T.int(r.period?.year), m: T.int(r.period?.month), p: T.text(r.plant), s: T.text(r.status),
  rr: T.int(r.rowsRead), rk: T.int(r.rowsKept), j: T.text(JSON.stringify(r)), u: T.uuid(userId) });
export const unknownKind = (name: string): FileReport => ({ file: name, kind: 'ir_line', period: null, plant: null, status: 'error', sheets: [], usedSheet: null, headerRow: null, rowsRead: 0, rowsKept: 0, rowsSkipped: 0, columnsFound: [], columnsMissing: [],
  issues: [{ severity: 'error', code: 'kind_unknown', message: 'ดูจากชื่อไฟล์ไม่ออกว่าเป็นไฟล์ประเภทไหน', hint: 'เลือกประเภทไฟล์เอง หรือตั้งชื่อแบบ NRFT2026-11-PF1.xlsx · IR-PD2026-11-….xlsx · NRFT2026-11-WH.xlsx · Product Quantity2026-11-SAP.xlsx · F3PFPF06-02-11-26 DS.xlsx', count: 1, examples: [{ value: name }] }] });

/** a daily production file (DS / NS): the product sheets are parsed, then the rows are checked like the DocHUB sheet of ยอดผลิตรายวัน */
export function checkDailyFile(sheets: ReturnType<typeof readSheets>, name: string, lines: LineRegistry): FileReport {
  const p = parseDaily(sheets, name);
  const head = ['วันที่', 'กะ', 'ไลน์', 'โค้ด', 'Production Order', 'รับเข้าสโตร์'];
  const rows: unknown[][] = [head, ...p.rows.map((r) => [r.date, r.shift, r.lineRaw ? (lines.resolve(r.lineRaw, ['Auto', 'Pouch']).line?.name ?? r.lineRaw) : null, r.code, r.order, r.received])];
  const rep = checkSheets([{ name: 'ยอดผลิตรายวัน', rows, firstRow: 0 }], 'ยอดผลิตรายวัน ' + (p.fileDate ?? '').slice(0, 7), 'daily', { lines });
  rep.file = name; rep.period = p.fileDate ? { year: +p.fileDate.slice(0, 4), month: +p.fileDate.slice(5, 7) } : null;
  rep.sheets = p.sheets.map((s) => ({ name: s.name, used: s.used, rows: 0, note: s.note }));
  rep.usedSheet = p.sheets.filter((s) => s.used).map((s) => s.name).join(', ') || null;
  for (const pr of p.problems) rep.issues.push({ severity: 'warn', code: 'daily_form', message: pr.message, sheet: pr.sheet, count: 1, examples: [{ row: pr.row, value: pr.value }] });
  if (!p.sheets.some((s) => s.used)) rep.issues.unshift({ severity: 'error', code: 'no_product_sheet', message: 'ไม่พบชีตยอดผลิต (ชีตที่มีหัว "CAN IN PUT" / รับเข้าสโตร์)', hint: 'ตรวจว่าเป็นไฟล์ F3PFPF01 / F3PFPF06 ของ PF1 / PF2', count: 1, examples: [] });
  rep.status = rep.issues.some((i) => i.severity === 'error') ? 'error' : rep.issues.some((i) => i.severity === 'warn') ? 'warn' : 'ok';
  return rep;
}

export interface PlanItem {
  file: string; kind: SourceKind; targetFile: string | null; sheetId: string | null; report: FileReport; error?: string;
  rows: { rowNo: number; values: Record<string, unknown> }[]; duplicates: number; unresolvedLines: string[];
}

export async function sheetByNames(file: string, sheet: string | null): Promise<string | null> {
  const r = await q(`WITH t AS (SELECT folder_id FROM Folders WHERE folder_name = @root AND parent_id IS NULL AND is_deleted = 0
                              UNION ALL SELECT c.folder_id FROM Folders c JOIN t ON c.parent_id = t.folder_id WHERE c.is_deleted = 0)
                     SELECT TOP 1 s.sheet_id FROM Files f JOIN Sheets s ON s.file_id = f.file_id AND s.is_deleted = 0
                     WHERE f.is_deleted = 0 AND f.folder_id IN (SELECT folder_id FROM t) AND f.file_name = @f AND (@s IS NULL OR s.sheet_name = @s) ORDER BY s.sort_order`, { root: T.text(RFT_NAMES.root), f: T.text(file), s: T.text(sheet) });
  return r.length ? String(r[0].sheet_id).toLowerCase() : null;
}


/** the rows that are not in the sheet yet (and not twice in the file); the others are counted as duplicates — every row is looked at, a duplicate never ends the loop */
export function splitNew(vals: Vals[], seen: Set<string>, kind: Parameters<typeof signature>[0]): { fresh: Vals[]; duplicates: number } {
  const fresh: Vals[] = [];
  let duplicates = 0;
  for (const v of vals) {
    const sig = signature(kind, v);
    if (seen.has(sig)) { duplicates++; continue; }
    seen.add(sig);
    fresh.push(v);
  }
  return { fresh, duplicates };
}

/**
 * One Excel file → the rows for its DocHUB sheet (nothing is written here). Used by the upload page (POST /rft/import-plan) and by the daily
 * OneDrive sync, so both read a file exactly the same way. Rows already in the sheet are counted as duplicates and left out.
 */
export async function planFile(f: { name: string; buffer: Buffer; kindHint: SourceKind | null }, lines: LineRegistry, userId: string): Promise<PlanItem> {
  const name = f.name;
  const kind = f.kindHint;
  if (!kind) return { file: name, kind: 'ir_line', targetFile: null, sheetId: null, report: unknownKind(name), error: 'ไม่รู้ประเภทไฟล์', rows: [], duplicates: 0, unresolvedLines: [] };
  const unresolved = new Set<string>();
  let sheets: ReturnType<typeof readSheets>;
  try { sheets = readSheets(f.buffer); } catch { return { file: name, kind, targetFile: null, sheetId: null, report: { ...unknownKind(name), kind }, error: 'เปิดไฟล์ไม่ได้', rows: [], duplicates: 0, unresolvedLines: [] }; }
  const report = kind === 'daily' ? checkDailyFile(sheets, name, lines) : checkFile(f.buffer, name, kind, { lines });
  await saveReport(report, userId);
  const item: PlanItem = { file: name, kind, targetFile: null, sheetId: null, report, rows: [], duplicates: 0, unresolvedLines: [] };
  if (report.status === 'error') { item.error = 'ไฟล์มีปัญหาที่ทำให้นำเข้าไม่ได้ — ดูรายงาน'; return item; }

  // read the rows by the layout of the file
  let vals: Vals[] = [];
  let plant: string | null = report.plant, fileDate: string | null = null;
  const sh = sheets.find((s) => s.name === report.usedSheet) ?? sheets[0];
  if (kind === 'ir_line') vals = parseIrLineRows(sh.rows, undefined).map((r) => irLineVals(r, lines, unresolved));
  else if (kind === 'ir_wh') vals = parseIrWhRows(sh.rows, undefined).map((r) => irWhVals(r, lines, unresolved));
  else if (kind === 'sap') vals = parseSapRows(sh.rows, undefined).map(sapVals);
  else { const p = parseDaily(sheets, name); fileDate = p.fileDate; plant = null; vals = p.rows.map((r) => dailyVals(r, name, lines, unresolved)); }
  const t = targetOf(kind, name, plant, fileDate);
  if (!t) { item.error = kind === 'daily' ? 'อ่านวันที่จากชื่อไฟล์ไม่ได้ (ต้องเป็นแบบ F3PFPF06-02-11-26 DS.xlsx)' : 'บอกเดือน/โรงจากชื่อไฟล์ไม่ได้ — ตั้งชื่อแบบ NRFT2026-11-PF1.xlsx'; return item; }
  item.targetFile = t.file;
  const sheetId = await sheetByNames(t.file, t.sheet);
  if (!sheetId) { item.error = `ไม่พบไฟล์ "${t.file}" (ชีต ${t.sheet}) ในโฟลเดอร์ ${RFT_NAMES.root} — ให้ผู้ดูแลรัน scripts/buildRft.ts สำหรับปีนี้ก่อน`; return item; }
  item.sheetId = sheetId;

  // rows already there are skipped (the same file sent twice)
  const sigKind = kind === 'daily' ? 'daily' : kind;
  const existing = await sheetAsRows(sheetId);
  const head = (existing[0] ?? []) as string[];
  const seen = new Set(existing.slice(1).map((r) => signature(sigKind, Object.fromEntries(head.map((h, i) => [h, r[i]])))));
  const cols = new Map<string, string>((await loadColumns(sheetId)).map((c: any) => [String(c.column_name), String(c.column_id).toLowerCase()]));
  let no = existing.length;
  const { fresh, duplicates } = splitNew(vals, seen, sigKind);
  item.duplicates = duplicates;
  for (const v of fresh) {
    const values: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v)) { const id = cols.get(k); if (id && val !== null && val !== undefined && val !== '') values[id] = val; }
    item.rows.push({ rowNo: no++, values });
  }
  item.unresolvedLines = [...unresolved];
  return item;
}
