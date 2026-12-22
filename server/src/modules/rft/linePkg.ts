import { q, q1, T, withTx } from '../../config/db';
import { logger } from '../../shared/logger';
import { insertColumn } from '../../services/structure';
import { createRowTx } from '../../services/rowCreate';
import { invalidateFolders } from '../../shared/permissions';
import type { AuthUser } from '../../middleware/auth';
import { sheetObjects } from './data';
import type { LineDef } from './lines';
import { RFT_NAMES } from './model';
import { defaultLinePkgRows, LINE_PKG_COL, LINE_PKG_FILE, LINE_PKG_FOLDER, LINE_PKG_SHEET, PKG_CHOICES, PLANT_CHOICES } from './linePkgPlan';
import { owner } from './years';

const lower = (s: unknown) => String(s).toLowerCase();
const COLORS = ['#1552F0', '#16A34A', '#F59E0B', '#E5484D'];
const opts = (xs: readonly string[]) => xs.map((v, i) => ({ value: v, label: v, color: COLORS[i % COLORS.length] }));

export interface LinePkgSheet { fileId: string; sheetId: string; name: string; pkg: string; plant: string }

/** the sheet "Line / PKG › ไลน์" and its column ids (null when it was not made yet) */
export async function linePkgSheet(nolock = false): Promise<LinePkgSheet | null> {
  const nl = nolock ? ' WITH (NOLOCK)' : '';
  const s = await q1(`SELECT TOP 1 s.sheet_id, s.file_id FROM Sheets s${nl} JOIN Files f${nl} ON f.file_id = s.file_id JOIN Folders fo${nl} ON fo.folder_id = f.folder_id
                      WHERE f.is_deleted = 0 AND s.is_deleted = 0 AND fo.is_deleted = 0 AND fo.parent_id IS NULL AND fo.folder_name = @fo AND f.file_name = @f AND s.sheet_name = @s ORDER BY f.created_at`,
    { fo: T.text(LINE_PKG_FOLDER), f: T.text(LINE_PKG_FILE), s: T.text(LINE_PKG_SHEET) });
  if (!s) return null;
  const cols = await q(`SELECT column_id, column_name FROM Columns${nl} WHERE sheet_id = @s AND is_deleted = 0`, { s: T.uuid(s.sheet_id) });
  const id = (n: string) => { const c = cols.find((x: any) => x.column_name === n); return c ? lower(c.column_id) : null; };
  const [name, pkg, plant] = [id(LINE_PKG_COL.name), id(LINE_PKG_COL.pkg), id(LINE_PKG_COL.plant)];
  return name && pkg && plant ? { fileId: lower(s.file_id), sheetId: lower(s.sheet_id), name, pkg, plant } : null;
}

/** the lines typed in "Line / PKG" (the registry takes them over the start-up list) */
export async function readLinePkg(): Promise<{ lines: LineDef[]; rows: number } | null> {
  const rows = await sheetObjects(LINE_PKG_FILE, LINE_PKG_SHEET).catch(() => null);
  if (!rows || !(await linePkgSheet(true))) return null;
  const lines: LineDef[] = rows.filter((r) => String(r[LINE_PKG_COL.name] ?? '').trim()).map((r, i) => ({
    id: 0 - (i + 1), name: String(r[LINE_PKG_COL.name]).trim(), typeId: null,
    plantId: r[LINE_PKG_COL.plant] === 'PF1' ? 1 : r[LINE_PKG_COL.plant] === 'PF2' ? 2 : null,
    pkg: r[LINE_PKG_COL.pkg] ? String(r[LINE_PKG_COL.pkg]) : null,
  }));
  return { lines, rows: lines.length };
}

/**
 * Makes "Line / PKG" (once: nothing is overwritten) with the owner's lines, then points every Line drop-down of the RFT files at it and retires the
 * old sheet "ไลน์" of "RFT ตั้งค่า" (hidden, not deleted from the database). Safe to run at every start.
 */
export async function ensureLinePkg(): Promise<boolean> {
  const by = await owner();
  if (!by) return false;
  let made = false;
  if (!(await linePkgSheet())) {
    let folderId = (await q1(`SELECT TOP 1 folder_id FROM Folders WHERE folder_name = @n AND parent_id IS NULL AND is_deleted = 0 ORDER BY created_at`, { n: LINE_PKG_FOLDER }))?.folder_id;
    if (!folderId) {
      folderId = (await q1(`INSERT INTO Folders (folder_name, parent_id, color, icon, description, created_by) OUTPUT inserted.folder_id VALUES (@n, NULL, N'#16A34A', N'folder', @d, @u)`,
        { n: LINE_PKG_FOLDER, d: T.text('ไลน์ผลิตทั้งหมด + Packaging + โรง — ที่แก้ที่เดียว ใช้ทุกช่อง Line ของ RFT (IR / WH / ยอดผลิตรายวัน)'), u: T.uuid(by) }))!.folder_id;
      invalidateFolders();
    }
    await withTx(async (tx) => {
      const have = await q1(`SELECT TOP 1 file_id FROM Files WHERE folder_id = @f AND file_name = @n AND is_deleted = 0`, { f: T.uuid(folderId), n: LINE_PKG_FILE }, tx);
      const file = have ?? (await q1(`INSERT INTO Files (file_name, folder_id, description, created_by) OUTPUT inserted.file_id VALUES (@n, @f, @d, @u)`,
        { n: LINE_PKG_FILE, f: T.uuid(folderId), d: T.text('ชื่อไลน์ · Packaging (Cup / Can / Pouch) · โรง (PF1 / PF2)'), u: T.uuid(by) }, tx));
      const sheet = await q1(`INSERT INTO Sheets (file_id, sheet_name, sort_order, created_by) OUTPUT inserted.sheet_id VALUES (@f, @n, 0, @u)`,
        { f: T.uuid(file!.file_id), n: LINE_PKG_SHEET, u: T.uuid(by) }, tx);
      const sid = lower(sheet!.sheet_id);
      const col: Record<string, string> = {};
      const specs: any[] = [
        { name: LINE_PKG_COL.name, dataType: 'varchar', width: 170, isRequired: true, description: 'ชื่อมาตรฐานของไลน์ — ช่อง Line ทุกที่เลือกจากรายการนี้' },
        { name: LINE_PKG_COL.pkg, dataType: 'select', width: 120, isRequired: true, options: opts(PKG_CHOICES), description: 'Cup / Can / Pouch (Spout · Sachet · Auto · Freeze Dry · Dollop นับเป็น Pouch)' },
        { name: LINE_PKG_COL.plant, dataType: 'select', width: 100, isRequired: true, options: opts(PLANT_CHOICES) },
      ];
      for (const [i, c] of specs.entries()) col[c.name] = lower((await insertColumn(tx, sid, c, i, by))!.column_id);
      const user = { id: by } as AuthUser;
      for (const r of defaultLinePkgRows())
        await createRowTx(tx, user, { file_id: file!.file_id }, sid, { [col[LINE_PKG_COL.name]]: r.name, [col[LINE_PKG_COL.pkg]]: r.pkg, [col[LINE_PKG_COL.plant]]: r.plant }, 'seed');
    });
    made = true;
    logger.info(`RFT: สร้าง ${LINE_PKG_FOLDER} (${defaultLinePkgRows().length} ไลน์)`);
  }
  const master = await linePkgSheet();
  if (master) await repointLineLookups(master);
  return made;
}

/** every Line drop-down that read the sheet "ไลน์" of "RFT ตั้งค่า" now reads "Line / PKG"; then the old sheet is hidden */
async function repointLineLookups(master: LinePkgSheet): Promise<void> {
  const old = await q1(`SELECT TOP 1 s.sheet_id FROM Sheets s JOIN Files f ON f.file_id = s.file_id
                        WHERE f.is_deleted = 0 AND s.is_deleted = 0 AND f.file_name = @f AND s.sheet_name = @s AND s.sheet_id <> @m ORDER BY f.created_at`,
    { f: T.text(RFT_NAMES.settingsFile), s: T.text('ไลน์'), m: T.uuid(master.sheetId) });
  if (!old) return;
  const oldSheet = lower(old.sheet_id);
  const oldName = (await q1(`SELECT column_id FROM Columns WHERE sheet_id = @s AND column_name = @n AND is_deleted = 0`, { s: T.uuid(oldSheet), n: LINE_PKG_COL.name }))?.column_id;
  if (!oldName) return;
  const like = T.text(`%${oldSheet}%`);
  const n = Number((await q1(`SELECT COUNT(*) AS n FROM Columns WHERE validation_rule LIKE @like AND is_deleted = 0`, { like }))?.n ?? 0);
  await q(`UPDATE Columns SET validation_rule = REPLACE(REPLACE(validation_rule, @os, @ns), @oc, @nc), updated_at = SYSUTCDATETIME() WHERE validation_rule LIKE @like AND is_deleted = 0`,
    { os: T.text(oldSheet), ns: T.text(master.sheetId), oc: T.text(lower(oldName)), nc: T.text(master.name), like });
  await q(`UPDATE Sheets SET is_deleted = 1, updated_at = SYSUTCDATETIME() WHERE sheet_id = @s`, { s: T.uuid(oldSheet) });
  logger.info(`RFT: ช่อง Line ${n} คอลัมน์ ชี้ไปที่ ${LINE_PKG_FOLDER} แล้ว · ซ่อนชีต "ไลน์" เดิมของ ${RFT_NAMES.settingsFile}`);
}
