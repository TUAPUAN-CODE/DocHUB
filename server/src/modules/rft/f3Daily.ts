import { q, q1, T, withTx, type Tx } from '../../config/db';
import { logger } from '../../shared/logger';
import { invalidateFolders } from '../../shared/permissions';
import { insertColumn } from '../../services/structure';
import { F3_FOLDER, F3_REMOVED, F3_RENAMED, F3_REV2_FROM, F3_SHEET, f3ColsOf, f3File, f3Month, isOldF3Form, type F3Col } from './f3DailyPlan';
import { buildF3Template } from './f3Template';
import { linePkgSheet, type LinePkgSheet } from './linePkg';
import { RFT_LAST_YEAR, ensureFolder, owner, type FolderRow } from './years';
import { MONTHS, pad } from './yearsPlan';

const lower = (s: unknown) => String(s).toLowerCase();
const COLORS = ['#1552F0', '#16A34A', '#F59E0B', '#E5484D'];

const ABOUT_OLD = 'ยอดผลิตรายวันจากแบบฟอร์ม F3QCPF02 — พนักงานเลือกไลน์ แล้ว Packaging / Plant มาเอง · ใช้เป็นยอดผลิตของ %RFT';
const ABOUT = 'ยอดผลิตรายวันจากแบบฟอร์ม F3QCPF02 — พนักงานเลือกไลน์ แล้ว PKG. TYPE มาเอง · โรง (PF1 / PF2) ดูจากไฟล์ Line / PKG · ใช้เป็นยอดผลิตของ %RFT';
const columnInput = (c: F3Col, master: LinePkgSheet) => ({
  name: c.name, dataType: c.type, width: c.width, isRequired: !!c.required,
  ...(c.options ? { options: c.options.map((v, k) => ({ value: v, label: v, color: COLORS[k % COLORS.length] })) } : {}),
  ...(c.role === 'line' ? { validation: { lookup: { sheetId: master.sheetId, columnId: master.name, parent: null } } } : {}),
}) as any;
const saveTemplate = (tx: Tx, fileId: string, sheetId: string, ids: Record<string, string>) =>
  q(`UPDATE Files SET pdf_templates = @t WHERE file_id = @f`, { t: T.text(JSON.stringify([buildF3Template(sheetId, ids)])), f: T.uuid(fileId) }, tx);
const about = (ym: string) => {
  const m = `ยอดผลิตรายวัน ${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)} (F3QCPF02) — 1 แถวต่อสินค้าต่อไลน์ต่อกะ · `;
  return m + (ym >= F3_REV2_FROM ? 'เลือก LINE แล้ว PKG. TYPE มาเอง (แก้ได้) · โรง (PF1 / PF2) ดูจากไฟล์ Line / PKG' : 'เลือก Line แล้ว Packaging / Plant มาเอง (แก้ได้)');
};

/**
 * Month files from F3_REV2_FROM that were already made with the old form get the form of rev.2: columns are renamed in place (typed values and the
 * column ids stay), the columns that are no longer on the form are hidden (soft delete), the new ones are added, and the PDF layout of the form is set.
 * Each file is changed once: only a sheet that still is exactly the old form qualifies.
 */
async function upgradeF3Files(topId: string, by: string, master: LinePkgSheet): Promise<number> {
  const files = await q(`WITH t AS (SELECT folder_id FROM Folders WHERE folder_id = @r UNION ALL SELECT c.folder_id FROM Folders c JOIN t ON c.parent_id = t.folder_id WHERE c.is_deleted = 0)
    SELECT f.file_id, f.file_name, f.pdf_templates, s.sheet_id FROM Files f JOIN Sheets s ON s.file_id = f.file_id AND s.is_deleted = 0 AND s.sheet_name = @s
     WHERE f.is_deleted = 0 AND f.folder_id IN (SELECT folder_id FROM t) OPTION (MAXRECURSION 50)`, { r: T.uuid(topId), s: T.text(F3_SHEET) });
  let done = 0;
  for (const f of files as any[]) {
    const ym = f3Month(String(f.file_name));
    if (!ym || ym < F3_REV2_FROM) continue;
    const sid = lower(f.sheet_id);
    try {
      const changed = await withTx(async (tx) => {
        const cols = await q(`SELECT column_id, column_name FROM Columns WITH (UPDLOCK) WHERE sheet_id = @s AND is_deleted = 0`, { s: T.uuid(sid) }, tx) as any[];
        if (!isOldF3Form(cols.map((c) => String(c.column_name)))) return false;
        const ids: Record<string, string> = {};
        for (const c of cols) {
          const old = String(c.column_name);
          if (F3_REMOVED.includes(old)) {
            await q(`UPDATE Columns SET is_deleted = 1, deleted_at = SYSUTCDATETIME(), updated_at = SYSUTCDATETIME() WHERE column_id = @c`, { c: T.uuid(c.column_id) }, tx);
            continue;
          }
          ids[F3_RENAMED[old] ?? old] = lower(c.column_id);
        }
        for (const [i, c] of f3ColsOf(ym).entries()) {
          if (ids[c.name]) await q(`UPDATE Columns SET column_name = @n, display_order = @o, updated_at = SYSUTCDATETIME() WHERE column_id = @c`, { n: T.text(c.name), o: T.int(i), c: T.uuid(ids[c.name]) }, tx);
          else ids[c.name] = lower((await insertColumn(tx, sid, columnInput(c, master), i, by))!.column_id);
        }
        if (!f.pdf_templates || f.pdf_templates === '[]') await saveTemplate(tx, f.file_id, sid, ids);     // a layout somebody made is kept
        await q(`UPDATE Files SET description = @d, updated_at = SYSUTCDATETIME() WHERE file_id = @f`, { d: T.text(about(ym)), f: T.uuid(f.file_id) }, tx);
        return true;
      });
      if (changed) done++;
    } catch (e) {
      logger.warn(`RFT: เปลี่ยนไฟล์ "${f.file_name}" เป็นฟอร์ม F3QCPF02 แก้ไขครั้งที่ 2 ไม่สำเร็จ — ${(e as Error).message}`);
    }
  }
  if (done) logger.info(`RFT: ${F3_FOLDER} ${done} ไฟล์ (ตั้งแต่ ${F3_REV2_FROM}) เปลี่ยนเป็นฟอร์มแก้ไขครั้งที่ 2 แล้ว`);
  return done;
}

/**
 * Makes the folder "ยอดผลิตรายวัน F3QCPF02" (outermost) with <ปี> › <เดือน> › "F3QCPF02 <ปี>-<MM>" up to RFT_LAST_YEAR: structure only, no rows.
 * The Line column is a drop-down of "Line / PKG"; Packaging (and Plant on the old form) are filled from it when the Line is picked (validation.fillFrom) and stay editable.
 * Files from F3_REV2_FROM have the form of rev.2 with its PDF layout; the ones made earlier with the old form are changed once (upgradeF3Files). Nothing is deleted or overwritten — a file that exists is skipped, so it is safe at every start.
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
      { n: F3_FOLDER, d: T.text(ABOUT), u: T.uuid(by) }))!.folder_id);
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
      const ym = `${y}-${pad(mm)}`;
      const name = f3File(ym);
      const mf = await ensureFolder(yf, `${pad(mm)} ${MONTHS[mm - 1]}`, by, all);
      if (names.has(name)) continue;
      try {
        await withTx(async (tx) => {
          const f = await q1(`INSERT INTO Files (file_name, folder_id, description, created_by) OUTPUT inserted.file_id VALUES (@n, @fo, @d, @u)`,
            { n: name, fo: T.uuid(mf), d: T.text(about(ym)), u: T.uuid(by) }, tx);
          const s = await q1(`INSERT INTO Sheets (file_id, sheet_name, sort_order, created_by) OUTPUT inserted.sheet_id VALUES (@f, @n, 0, @u)`, { f: T.uuid(f!.file_id), n: F3_SHEET, u: T.uuid(by) }, tx);
          const sid = lower(s!.sheet_id);
          const ids: Record<string, string> = {};
          const cols = f3ColsOf(ym);
          for (const [i, c] of cols.entries()) ids[c.name] = lower((await insertColumn(tx, sid, columnInput(c, master), i, by))!.column_id);
          const line = ids[cols.find((c) => c.role === 'line')!.name];
          for (const [role, resultColumnId] of [['pkg', master.pkg], ['plant', master.plant]] as const) {
            const col = cols.find((c) => c.role === role);
            if (!col) continue;                                             // rev.2 has no Plant column
            const rule = JSON.stringify({ fillFrom: { localColumnId: line, sheetId: master.sheetId, keyColumnId: master.name, resultColumnId } });
            await q(`UPDATE Columns SET validation_rule = @v WHERE column_id = @c`, { v: T.text(rule), c: T.uuid(ids[col.name]) }, tx);
          }
          if (ym >= F3_REV2_FROM) await saveTemplate(tx, f!.file_id, sid, ids);
        });
        names.add(name);
        created++;
      } catch (e) {
        logger.warn(`RFT: สร้างไฟล์ "${name}" ไม่สำเร็จ — ${(e as Error).message}`);
      }
    }
  }
  await q(`UPDATE Folders SET description = @n WHERE folder_id = @f AND description = @o`, { n: T.text(ABOUT), o: T.text(ABOUT_OLD), f: T.uuid(top) });   // a text somebody wrote is kept
  await upgradeF3Files(top, by, master);
  if (created) { invalidateFolders(); logger.info(`RFT: สร้างโฟลเดอร์ ${F3_FOLDER} ${created} ไฟล์ (โครงสร้างเท่านั้น)`); }
  return created;
}
