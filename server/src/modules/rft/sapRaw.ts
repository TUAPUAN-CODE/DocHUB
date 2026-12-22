import { q, q1, T, withTx } from '../../config/db';
import { logger } from '../../shared/logger';
import { insertColumn } from '../../services/structure';
import { invalidateFolders } from '../../shared/permissions';
import { RFT_NAMES } from './model';
import { ensureFolder, FolderRow, owner, RFT_LAST_YEAR } from './years';
import { SAP_RAW_COLS, SAP_RAW_FOLDER, SAP_RAW_SHEET, sapRawFile } from './sapRawPlan';
import { MONTHS, pad } from './yearsPlan';

const lower = (s: unknown) => String(s).toLowerCase();

/**
 * "RFT Report ITC-SK / SAP Raw / <ปี> / <เดือน> / SAP Raw <ปี>-<MM>" (owner's request 2026-12-16): the place where the file SAP exports is put as it is
 * (20 columns, same names). The report reads these files next to "SAP Quantity": line, shift and plant are worked out from the batch code and the
 * sheet "SAP Line" (see sapRawPlan.ts), so nobody adds formula columns. Made at start-up for every year to RFT_LAST_YEAR; a folder or file that is
 * already there is left alone, nothing is deleted or changed.
 */
export async function ensureSapRaw(last = Math.max(RFT_LAST_YEAR, new Date().getFullYear() + 1), first = 2026): Promise<number> {
  const root = await q1(`SELECT TOP 1 folder_id FROM Folders WHERE folder_name = @n AND parent_id IS NULL AND is_deleted = 0 ORDER BY created_at`, { n: RFT_NAMES.root });
  if (!root) return 0;                                                   // a server without the RFT Report
  const by = await owner();
  if (!by) return 0;
  const rootId = lower(root.folder_id);
  const tree = `WITH t AS (SELECT folder_id, parent_id, folder_name FROM Folders WHERE folder_id = @r
                UNION ALL SELECT c.folder_id, c.parent_id, c.folder_name FROM Folders c JOIN t ON c.parent_id = t.folder_id WHERE c.is_deleted = 0)`;
  const folders: FolderRow[] = (await q(`${tree} SELECT folder_id, parent_id, folder_name FROM t OPTION (MAXRECURSION 50)`, { r: T.uuid(rootId) }))
    .map((r: any) => ({ id: lower(r.folder_id), parent: r.parent_id ? lower(r.parent_id) : null, name: String(r.folder_name) }));
  const names = new Set<string>((await q(`${tree} SELECT f.file_name FROM Files f WHERE f.is_deleted = 0 AND f.folder_id IN (SELECT folder_id FROM t) OPTION (MAXRECURSION 50)`, { r: T.uuid(rootId) }))
    .map((r: any) => String(r.file_name)));

  const hadTop = folders.some((f) => f.parent === rootId && f.name === SAP_RAW_FOLDER);
  const top = await ensureFolder(rootId, SAP_RAW_FOLDER, by, folders);
  if (!hadTop) await q(`UPDATE Folders SET description = @d WHERE folder_id = @f`, { d: T.text('วางไฟล์ SAP (Goods receipt 101/102) ที่ export มาไว้ในไฟล์ของเดือนนั้นได้เลย ไม่ต้องเพิ่มคอลัมน์ — ไลน์ กะ โรง ระบบคิดให้จากรหัส Batch'), f: T.uuid(top) });
  let created = 0;
  for (let y = first; y <= last; y++) {
    const yf = await ensureFolder(top, String(y), by, folders);
    for (let mm = 1; mm <= 12; mm++) {
      const name = sapRawFile(`${y}-${pad(mm)}`);
      const mf = await ensureFolder(yf, `${pad(mm)} ${MONTHS[mm - 1]}`, by, folders);
      if (names.has(name)) continue;
      try {
        await withTx(async (tx) => {
          const f = await q1(`INSERT INTO Files (file_name, folder_id, description, created_by) OUTPUT inserted.file_id VALUES (@n, @fo, @d, @u)`,
            { n: name, fo: T.uuid(mf), d: T.text(`ข้อมูลดิบจาก SAP ${MONTHS[mm - 1]} ${y} — วางไฟล์ที่ export จาก SAP ได้เลย (หัวคอลัมน์ตามไฟล์ SAP)`), u: T.uuid(by) }, tx);
          const s = await q1(`INSERT INTO Sheets (file_id, sheet_name, sort_order, created_by) OUTPUT inserted.sheet_id VALUES (@f, @n, 0, @u)`,
            { f: T.uuid(f!.file_id), n: SAP_RAW_SHEET, u: T.uuid(by) }, tx);
          for (const [i, c] of SAP_RAW_COLS.entries())
            await insertColumn(tx, lower(s!.sheet_id), { name: c.name, dataType: c.dataType, width: c.width, isRequired: !!c.required } as any, i, by);
        });
        names.add(name);
        created++;
      } catch (e) {
        logger.warn(`RFT: สร้างไฟล์ "${name}" ไม่สำเร็จ — ${(e as Error).message}`);
      }
    }
  }
  if (created) { invalidateFolders(); logger.info(`RFT: สร้างโฟลเดอร์ ${SAP_RAW_FOLDER} ${created} ไฟล์ (โครงสร้างเท่านั้น ไม่มีข้อมูล)`); }
  return created;
}
