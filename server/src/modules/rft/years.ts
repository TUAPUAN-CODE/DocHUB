import { q, q1, T } from '../../config/db';
import { logger } from '../../shared/logger';
import { getFileRow, invalidateFolders } from '../../shared/permissions';
import { duplicateFile } from '../../routes/files';
import { RFT_NAMES } from './model';
import { kindsOf, MONTHS, pad, retitle } from './yearsPlan';

/**
 * The data-entry files of every year up to RFT_LAST_YEAR (owner's request 2026-12-16: 2027–2030), made at start-up from the files that
 * are already there. Under "RFT Report ITC-SK" each folder that holds year folders (IR QC DATA / IR LINE / PF1, IR Load, IR ปิดฉลาก,
 * SAP Quantity, ยอดผลิตรายวัน …) is completed: the year with the most monthly files is the template, and every year from it to the last
 * gets a copy of each kind of monthly file in each of its 12 month folders ("IR LINE PF1 2026-03" → "IR LINE PF1 2027-03"). Structure
 * only (columns, options, IR number, lookups to "RFT ตั้งค่า"), no rows. A month the template year is missing (December 2026) is filled
 * the same way. Nothing is deleted or overwritten: a file whose name is already anywhere under the root is skipped, so it runs again
 * at every start and does nothing once complete.
 */
export const RFT_LAST_YEAR = 2030;
const lower = (s: unknown) => String(s).toLowerCase();

export async function owner(): Promise<string | null> {
  const r = await q1(`SELECT TOP 1 u.user_id FROM Users u JOIN UserRoles ur ON ur.user_id = u.user_id JOIN Roles r ON r.role_id = ur.role_id
                      WHERE r.role_name IN (N'admin', N'root') AND u.is_active = 1 ORDER BY CASE r.role_name WHEN N'admin' THEN 0 ELSE 1 END, u.created_at`);
  return r ? String(r.user_id) : null;
}

export type FolderRow = { id: string; parent: string | null; name: string };
type FileRow = { id: string; name: string; folder: string; description: string | null; isUnion: boolean };

export async function ensureFolder(parent: string, name: string, by: string, all: FolderRow[]): Promise<string> {
  const have = all.find((f) => f.parent === parent && f.name === name);
  if (have) return have.id;
  const row = await q1(`INSERT INTO Folders (folder_name, parent_id, color, icon, created_by) OUTPUT inserted.folder_id VALUES (@n, @p, N'#1552F0', N'folder', @u)`,
    { n: name, p: T.uuid(parent), u: T.uuid(by) });
  const id = lower(row!.folder_id);
  all.push({ id, parent, name });
  invalidateFolders();
  return id;
}

/**
 * A copied sheet keeps the column ids of its source inside its settings (the date column of the IR number, the plant column that picks the
 * prefix …): they are pointed at the copy's own columns, matched by name.
 */
async function pointToOwnColumns(srcFile: string, newFile: string): Promise<void> {
  const sheets = async (f: string) => (await q(`SELECT sheet_id, sheet_name FROM Sheets WHERE file_id = @f AND is_deleted = 0`, { f: T.uuid(f) })) as { sheet_id: string; sheet_name: string }[];
  const cols = async (s: string) => (await q(`SELECT column_id, column_name, validation_rule FROM Columns WHERE sheet_id = @s AND is_deleted = 0`, { s: T.uuid(s) })) as { column_id: string; column_name: string; validation_rule: string | null }[];
  const [a, b] = [await sheets(srcFile), await sheets(newFile)];
  for (const sb of b) {
    const sa = a.find((x) => x.sheet_name === sb.sheet_name);
    if (!sa) continue;
    const [ca, cb] = [await cols(sa.sheet_id), await cols(sb.sheet_id)];
    const map = new Map<string, string>();
    for (const c of ca) { const n = cb.find((x) => x.column_name === c.column_name); if (n) map.set(lower(c.column_id), lower(n.column_id)); }
    for (const c of cb) {
      if (!c.validation_rule) continue;
      const next = c.validation_rule.replace(/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/g, (id) => map.get(lower(id)) ?? id);
      if (next !== c.validation_rule) await q(`UPDATE Columns SET validation_rule = @v WHERE column_id = @c`, { v: T.text(next), c: T.uuid(c.column_id) });
    }
  }
}

export async function ensureRftYears(last = Math.max(RFT_LAST_YEAR, new Date().getFullYear() + 1)): Promise<number> {
  const root = await q1(`SELECT TOP 1 folder_id FROM Folders WHERE folder_name = @n AND parent_id IS NULL AND is_deleted = 0 ORDER BY created_at`, { n: RFT_NAMES.root });
  if (!root) return 0;                                                   // a server without the RFT Report
  const by = await owner();
  if (!by) return 0;
  const tree = `WITH t AS (SELECT folder_id, parent_id, folder_name FROM Folders WHERE folder_id = @r
                UNION ALL SELECT c.folder_id, c.parent_id, c.folder_name FROM Folders c JOIN t ON c.parent_id = t.folder_id WHERE c.is_deleted = 0)`;
  const folders: FolderRow[] = (await q(`${tree} SELECT folder_id, parent_id, folder_name FROM t OPTION (MAXRECURSION 50)`, { r: T.uuid(root.folder_id) }))
    .map((r: any) => ({ id: lower(r.folder_id), parent: r.parent_id ? lower(r.parent_id) : null, name: String(r.folder_name) }));
  const files: FileRow[] = (await q(`${tree} SELECT f.file_id, f.file_name, f.folder_id, f.description,
      CASE WHEN EXISTS (SELECT 1 FROM Sheets s WHERE s.file_id = f.file_id AND s.is_deleted = 0 AND s.union_config IS NOT NULL) THEN 1 ELSE 0 END AS is_union
      FROM Files f WHERE f.is_deleted = 0 AND f.folder_id IN (SELECT folder_id FROM t) OPTION (MAXRECURSION 50)`, { r: T.uuid(root.folder_id) }))
    .map((r: any) => ({ id: lower(r.file_id), name: String(r.file_name), folder: lower(r.folder_id), description: r.description ?? null, isUnion: !!r.is_union }));
  const names = new Set(files.map((f) => f.name));
  const monthsOf = (yearFolder: string) => folders.filter((f) => f.parent === yearFolder && /^\d{2}\b/.test(f.name))
    .map((f) => ({ mm: Number(f.name.slice(0, 2)), name: f.name, files: files.filter((x) => x.folder === f.id && !x.isUnion) }))
    .filter((m) => m.mm >= 1 && m.mm <= 12);

  let created = 0;
  const parents = [...new Set(folders.filter((f) => /^20\d{2}$/.test(f.name) && f.parent).map((f) => f.parent!))];
  for (const parent of parents) {
    // the template: the year folder with the most kinds of monthly files (the newest on a tie)
    let best: { year: number; kinds: Map<string, { fileId: string; mm: number }>; monthNames: Map<number, string> } | null = null;
    for (const yf of folders.filter((f) => f.parent === parent && /^20\d{2}$/.test(f.name))) {
      const year = Number(yf.name);
      const months = monthsOf(yf.id);
      const kinds = kindsOf(year, months);
      if (kinds.size && (!best || kinds.size > best.kinds.size || (kinds.size === best.kinds.size && year > best.year)))
        best = { year, kinds, monthNames: new Map(months.map((m) => [m.mm, m.name])) };
    }
    if (!best) continue;
    for (let y = best.year; y <= last; y++) {
      const yf = await ensureFolder(parent, String(y), by, folders);
      for (let mm = 1; mm <= 12; mm++) {
        const mf = await ensureFolder(yf, best.monthNames.get(mm) ?? `${pad(mm)} ${MONTHS[mm - 1]}`, by, folders);
        for (const [kind, src] of best.kinds) {
          const name = kind.replace('{ym}', `${y}-${pad(mm)}`);
          if (names.has(name)) continue;
          try {
            const srcRow = await getFileRow(src.fileId);
            const id = await duplicateFile({ id: by }, srcRow, mf, name, false);
            await pointToOwnColumns(src.fileId, id);
            const desc = retitle(files.find((f) => f.id === src.fileId)?.description ?? null, { y: best.year, mm: src.mm }, { y, mm });
            await q(`UPDATE Files SET description = @d WHERE file_id = @f`, { d: T.text(desc), f: T.uuid(id) });
            names.add(name);
            created++;
          } catch (e) {
            logger.warn(`RFT: สร้างไฟล์ "${name}" ไม่สำเร็จ — ${(e as Error).message}`);
          }
        }
      }
    }
  }
  if (created) logger.info(`RFT: สร้างไฟล์กรอกข้อมูลของปีถึง ${last} เพิ่ม ${created} ไฟล์ (โครงสร้างเท่านั้น ไม่มีข้อมูล)`);
  return created;
}
