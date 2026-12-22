import { q, q1, T, withTx } from '../../config/db';
import { logger } from '../../shared/logger';
import { invalidateFolders } from '../../shared/permissions';
import { insertColumn } from '../../services/structure';
import { F3_COLS, F3_FOLDER, F3_SHEET, f3File } from './f3DailyPlan';
import { linePkgSheet } from './linePkg';
import { LINE_PKG_COL } from './linePkgPlan';
import { RFT_LAST_YEAR, ensureFolder, owner, type FolderRow } from './years';
import { MONTHS, pad } from './yearsPlan';

const lower = (s: unknown) => String(s).toLowerCase();
const COLORS = ['#1552F0', '#16A34A', '#F59E0B', '#E5484D'];

/**
 * Makes the folder "ยอดผลิตรายวัน F3QCPF02" (outermost) with <ปี> › <เดือน> › "F3QCPF02 <ปี>-<MM>" up to RFT_LAST_YEAR: structure only, no rows.
 * The Line column is a drop-down of "Line / PKG"; Packaging + Plant are filled from it when the Line is picked (validation.fillFrom) and stay editable.
 * Nothing is deleted or overwritten — a file that exists is skipped, so it is safe at every start.
 */
export async function ensureF3Daily(last = Math.max(RFT_LAST_YEAR, new Date().getFullYear() + 1), first = 2026): Promise<number> {
  const by = await owner();
  const master = await linePkgSheet();
  if (!by || !master) return 0;                                           // the master must exist first (Line lookup)
  const all: FolderRow[] = (await q(`SELECT folder_id, parent_id, folder_name FROM Folders WHERE is_deleted = 0`))
    .map((r: any) => ({ id: lower(r.folder_id), parent: r.parent_id ? lower(r.parent_id) : null, name: String(r.folder_name) }));
  let top = all.find((f) => f.parent === null && f.name === F3_FOLDER)?.id;
  if (!top) {
    top = lower((await q1(`INSERT INTO Folders (folder_name, parent_id, color, icon, description, created_by) OUTPUT inserted.folder_id VALUES (@n, NULL, N'#16A34A', N'folder', @d, @u)`,
      { n: F3_FOLDER, d: T.text('ยอดผลิตรายวันจากแบบฟอร์ม F3QCPF02 — พนักงานเลือกไลน์ แล้ว Packaging / Plant มาเอง · ใช้เป็นยอดผลิตของ %RFT'), u: T.uuid(by) }))!.folder_id);
    all.push({ id: top, parent: null, name: F3_FOLDER });
    invalidateFolders();
  }
  const inTree = `WITH t AS (SELECT folder_id FROM Folders WHERE folder_id = @r UNION ALL SELECT c.folder_id FROM Folders c JOIN t ON c.parent_id = t.folder_id WHERE c.is_deleted = 0)`;
  // files made by the first version were named "F3QCPF02 2026-12": renamed to MM-YYYY (only inside this folder, only the name)
  await q(`${inTree} UPDATE Files SET file_name = SUBSTRING(file_name, 21, 2) + N'-' + SUBSTRING(file_name, 16, 4) WHERE is_deleted = 0 AND folder_id IN (SELECT folder_id FROM t)
           AND file_name LIKE N'F3QCPF02 [0-9][0-9][0-9][0-9]-[0-9][0-9]' OPTION (MAXRECURSION 50)`, { r: T.uuid(top) });
  const names = new Set<string>((await q(`${inTree} SELECT f.file_name FROM Files f WHERE f.is_deleted = 0 AND f.folder_id IN (SELECT folder_id FROM t) OPTION (MAXRECURSION 50)`, { r: T.uuid(top) })).map((r: any) => String(r.file_name)));
  let created = 0;
  for (let y = first; y <= last; y++) {
    const yf = await ensureFolder(top, String(y), by, all);
    for (let mm = 1; mm <= 12; mm++) {
      const name = f3File(`${y}-${pad(mm)}`);
      const mf = await ensureFolder(yf, `${pad(mm)} ${MONTHS[mm - 1]}`, by, all);
      if (names.has(name)) continue;
      try {
        await withTx(async (tx) => {
          const f = await q1(`INSERT INTO Files (file_name, folder_id, description, created_by) OUTPUT inserted.file_id VALUES (@n, @fo, @d, @u)`,
            { n: name, fo: T.uuid(mf), d: T.text(`ยอดผลิตรายวัน ${MONTHS[mm - 1]} ${y} (F3QCPF02) — 1 แถวต่อสินค้าต่อไลน์ต่อกะ · เลือก Line แล้ว Packaging / Plant มาเอง (แก้ได้)`), u: T.uuid(by) }, tx);
          const s = await q1(`INSERT INTO Sheets (file_id, sheet_name, sort_order, created_by) OUTPUT inserted.sheet_id VALUES (@f, @n, 0, @u)`, { f: T.uuid(f!.file_id), n: F3_SHEET, u: T.uuid(by) }, tx);
          const sid = lower(s!.sheet_id);
          const ids: Record<string, string> = {};
          for (const [i, c] of F3_COLS.entries()) {
            ids[c.name] = lower((await insertColumn(tx, sid, {
              name: c.name, dataType: c.type, width: c.width, isRequired: !!c.required,
              ...(c.options ? { options: c.options.map((v, k) => ({ value: v, label: v, color: COLORS[k % COLORS.length] })) } : {}),
              ...(c.role === 'line' ? { validation: { lookup: { sheetId: master.sheetId, columnId: master.name, parent: null } } } : {}),
            } as any, i, by))!.column_id);
          }
          for (const [col, resultColumnId] of [['Packaging', master.pkg], ['Plant', master.plant]] as const) {
            const rule = JSON.stringify({ fillFrom: { localColumnId: ids['Line'], sheetId: master.sheetId, keyColumnId: master.name, resultColumnId } });
            await q(`UPDATE Columns SET validation_rule = @v WHERE column_id = @c`, { v: T.text(rule), c: T.uuid(ids[col]) }, tx);
          }
        });
        names.add(name);
        created++;
      } catch (e) {
        logger.warn(`RFT: สร้างไฟล์ "${name}" ไม่สำเร็จ — ${(e as Error).message}`);
      }
    }
  }
  if (created) { invalidateFolders(); logger.info(`RFT: สร้างโฟลเดอร์ ${F3_FOLDER} ${created} ไฟล์ (โครงสร้างเท่านั้น)`); }
  void LINE_PKG_COL;
  return created;
}
