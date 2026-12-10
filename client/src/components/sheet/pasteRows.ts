import { rowsApi } from '@/api/endpoints';
import { isReadOnlyCol } from '@/lib/columnTypes';
import { toast } from '@/store/ui';
import type { Column } from '@/types';

/** The text lines (cells) of a paste as rows of a sheet: a copied header line is dropped, computed / auto columns and empty cells are left out */
export function pasteToRows(cols: Column[], lines: string[][], c1: number) {
  let data = lines.filter((l) => l.some((v) => v.trim() !== ''));
  const head = data[0];
  if (head && head.some((v) => v.trim() !== '') && head.every((v, j) => v.trim() === '' || (!!cols[c1 + j] && v.trim().toLowerCase() === cols[c1 + j].name.trim().toLowerCase()))) data = data.slice(1);
  return data.map((line, i) => {
    const values: Record<string, unknown> = {};
    line.forEach((v, j) => { const col = cols[c1 + j]; if (col && !isReadOnlyCol(col) && v.trim() !== '') values[col.id] = v; });
    return { rowNo: i + 1, values };
  });
}

/**
 * Adds pasted lines as new rows (sheets with settings.pasteAddRows). Everything is checked first: one bad line stops the whole paste, so nothing is
 * half-added. Returns the number of rows added, or null when nothing was added (the reason is shown).
 */
export async function addPastedRows(sheetId: string, cols: Column[], lines: string[][], c1: number): Promise<number | null> {
  const body = pasteToRows(cols, lines, c1);
  if (!body.length) { toast.info('ไม่พบข้อมูลที่จะวาง'); return null; }
  const chunks: (typeof body)[] = [];
  for (let i = 0; i < body.length; i += 500) chunks.push(body.slice(i, i + 500));
  try {
    const errors: { rowNo: number; columnName: string; message: string }[] = [];
    for (const ch of chunks) errors.push(...(await rowsApi.importRows(sheetId, { rows: ch, dryRun: true })).errors);
    if (errors.length) {
      const first = errors.slice(0, 3).map((e) => `แถวที่ ${e.rowNo} “${e.columnName}”: ${e.message}`).join(' · ');
      toast.error(first, `วางไม่สำเร็จ — ไม่มีแถวใดถูกเพิ่ม (พบ ${new Set(errors.map((e) => e.rowNo)).size} แถวที่ผิด)`);
      return null;
    }
    let inserted = 0;
    for (const ch of chunks) inserted += (await rowsApi.importRows(sheetId, { rows: ch })).inserted;
    toast.success(`วางแล้ว ${inserted.toLocaleString()} แถว`, 'ช่องสูตร (Total Defect, PPM, %…) คำนวณให้อัตโนมัติ');
    return inserted;
  } catch (e) { toast.error(e, 'วางไม่สำเร็จ'); return null; }
}
