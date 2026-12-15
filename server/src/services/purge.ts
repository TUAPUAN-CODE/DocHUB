import { q, T, Tx, withTx } from '../config/db';
import { env } from '../config/env';
import { conflict } from '../shared/http';
import { logger } from '../shared/logger';
import { invalidateFolders } from '../shared/permissions';

/**
 * Exported (signed) PDFs and approval requests are evidence: a file that has any is never purged, it stays in the trash.
 * SQL condition for a Files row with the given alias.
 */
const hasEvidence = (alias: string) =>
  `(EXISTS (SELECT 1 FROM ExportArchive ea WHERE ea.file_id = ${alias}.file_id)
    OR EXISTS (SELECT 1 FROM ApprovalRequests ar WHERE ar.file_id = ${alias}.file_id))`;

/**
 * Permanently removes a file and everything that belongs to it (explicit order, no cascades).
 * Throws a 409 when the file has exported documents or approval history.
 * XACT_ABORT stops at the first statement that fails: without it the batch runs on and only the LAST error is reported
 * (a blocked Columns delete used to show up as "FK_Sheets_File").
 */
export async function purgeFile(tx: Tx, fileId: string) {
  const f = { f: T.uuid(fileId) };
  const kept = await q(`SELECT x.file_name FROM Files x WHERE x.file_id = @f AND ${hasEvidence('x')}`, f, tx);
  if (kept.length)
    throw conflict(`ลบถาวรไม่ได้: ไฟล์ "${kept[0].file_name}" มีเอกสาร PDF ที่ export ไว้หรือประวัติการอนุมัติ ระบบเก็บไว้เป็นหลักฐาน`, 'HAS_EVIDENCE');
  await q(
    `SET XACT_ABORT ON;
     DECLARE @sheets TABLE (id UNIQUEIDENTIFIER PRIMARY KEY);
     INSERT INTO @sheets SELECT sheet_id FROM Sheets WHERE file_id = @f;
     DELETE FROM CellHistory WHERE sheet_id IN (SELECT id FROM @sheets);
     DELETE c FROM Cells c JOIN Rows r ON r.row_id = c.row_id WHERE r.sheet_id IN (SELECT id FROM @sheets);
     DELETE FROM RowSnapshots WHERE sheet_id IN (SELECT id FROM @sheets);
     DELETE FROM Rows WHERE sheet_id IN (SELECT id FROM @sheets);
     DELETE FROM FormulaSources WHERE column_id IN (SELECT column_id FROM Columns WHERE sheet_id IN (SELECT id FROM @sheets));
     DELETE FROM Columns WHERE sheet_id IN (SELECT id FROM @sheets);
     DELETE FROM UserSheetPrefs WHERE sheet_id IN (SELECT id FROM @sheets);
     DELETE FROM Sheets WHERE file_id = @f;
     DELETE w FROM DashboardWidgets w JOIN Dashboards d ON d.dashboard_id = w.dashboard_id WHERE d.file_id = @f;
     DELETE FROM Dashboards WHERE file_id = @f;
     DELETE FROM FileAccess WHERE file_id = @f;
     DELETE FROM FileTagAccess WHERE file_id = @f;
     DELETE FROM ShareLinks WHERE file_id = @f;
     DELETE FROM ApprovalFlows WHERE file_id = @f;
     DELETE FROM AccessRequests WHERE file_id = @f;
     DELETE FROM Favorites WHERE entity_type = 'file' AND entity_id = @f;
     DELETE FROM RecentFiles WHERE file_id = @f;
     DELETE FROM Files WHERE file_id = @f;`,
    f,
    tx,
  );
}

/** Permanently removes a folder subtree including all files inside. */
export async function purgeFolder(tx: Tx, folderId: string) {
  const tree = await q(
    `;WITH t AS (
       SELECT folder_id, 0 AS depth FROM Folders WHERE folder_id = @f
       UNION ALL
       SELECT c.folder_id, t.depth + 1 FROM Folders c JOIN t ON c.parent_id = t.folder_id
     ) SELECT folder_id, depth FROM t OPTION (MAXRECURSION 100)`,
    { f: T.uuid(folderId) },
    tx,
  );
  const ids = tree.map((t) => t.folder_id);
  const files = await q(
    `SELECT file_id FROM Files WHERE folder_id IN (SELECT TRY_CAST([value] AS UNIQUEIDENTIFIER) FROM OPENJSON(@ids))`,
    { ids: T.text(JSON.stringify(ids)) },
    tx,
  );
  // checked before anything is deleted, so a folder that must stay does not cost a long delete + rollback
  const kept = await q(
    `SELECT TOP 1 x.file_name FROM Files x WHERE x.folder_id IN (SELECT TRY_CAST([value] AS UNIQUEIDENTIFIER) FROM OPENJSON(@ids)) AND ${hasEvidence('x')}`,
    { ids: T.text(JSON.stringify(ids)) },
    tx,
  );
  if (kept.length)
    throw conflict(`ลบถาวรไม่ได้: ในโฟลเดอร์มีไฟล์ "${kept[0].file_name}" ที่มีเอกสาร PDF ที่ export ไว้หรือประวัติการอนุมัติ ระบบเก็บไว้เป็นหลักฐาน`, 'HAS_EVIDENCE');
  for (const file of files) await purgeFile(tx, file.file_id);
  for (const node of tree.sort((a, b) => b.depth - a.depth)) {
    await q(
      `DELETE FROM FolderAccess WHERE folder_id = @f;
       DELETE FROM FolderTagAccess WHERE folder_id = @f;
       DELETE FROM AccessRequests WHERE folder_id = @f;
       DELETE FROM Favorites WHERE entity_type = 'folder' AND entity_id = @f;
       DELETE FROM Folders WHERE folder_id = @f;`,
      { f: T.uuid(node.folder_id) },
      tx,
    );
  }
  invalidateFolders();
}

/**
 * Deletes trash older than TRASH_RETENTION_DAYS. Safe to run repeatedly.
 * Each item has its own transaction: one that cannot be removed is logged with its name and the rest goes on.
 * A folder that holds a file with evidence stays; the other expired files in it are removed one by one.
 */
export async function purgeExpiredTrash() {
  try {
    const days = env.trashRetentionDays;
    let nFolders = 0, nFiles = 0, nKept = 0;
    const attempt = async (kind: string, id: string, name: string, run: (tx: Tx) => Promise<void>) => {
      try {
        await withTx(run);
        return true;
      } catch (e: any) {
        if (e?.code !== 'HAS_EVIDENCE') logger.error(`Trash purge: ${kind} "${name}" (${id}) not removed: ${e?.message}`);
        return false;
      }
    };
    const folders = await q(
      `SELECT f.folder_id, f.folder_name FROM Folders f
       WHERE f.is_deleted = 1 AND f.deleted_at < DATEADD(DAY, -@d, SYSUTCDATETIME())
         AND (f.parent_id IS NULL OR NOT EXISTS (SELECT 1 FROM Folders p WHERE p.folder_id = f.parent_id AND p.is_deleted = 1))`,
      { d: days },
    );
    for (const f of folders) if (await attempt('folder', f.folder_id, f.folder_name, (tx) => purgeFolder(tx, f.folder_id))) nFolders++;
    const files = await q(
      `SELECT x.file_id, x.file_name, CASE WHEN ${hasEvidence('x')} THEN 1 ELSE 0 END AS kept
       FROM Files x WHERE x.is_deleted = 1 AND x.deleted_at < DATEADD(DAY, -@d, SYSUTCDATETIME())`,
      { d: days },
    );
    for (const f of files) {
      if (Number(f.kept)) nKept++;
      else if (await attempt('file', f.file_id, f.file_name, (tx) => purgeFile(tx, f.file_id))) nFiles++;
    }
    if (nFolders || nFiles || nKept)
      logger.info(`Trash purge: ${nFolders} folders, ${nFiles} files removed permanently; ${nKept} files kept (exported documents / approvals)`);
  } catch (e: any) {
    logger.error(`Trash purge failed: ${e?.message}`);
  }
}
