import { q, T } from '../../config/db';
import { loadColumns } from '../../services/cellWriter';
import { queryRows } from '../../services/rowQuery';
import { SourceKind } from './diagnose';
import { RFT_NAMES } from './model';

/** The sheets staff fill in DocHUB under the folder RFT Report ITC-SK, found by file name + sheet name (see scripts/buildRft.ts) */
export interface DataSheetDef { key: 'pd' | 'label' | 'load' | 'sap' | 'daily'; like: string | string[]; sheet: string | null; kind: SourceKind | 'daily' }
/** sheet null = every sheet of the file (IR QC DATA files have one sheet per area: IR Seal / IR Packing / … — all hold the same columns) */
export const DATA_SHEETS: DataSheetDef[] = [
  { key: 'pd', like: ['IR LINE %', 'NRFT %'], sheet: null, kind: 'ir_line' },
  { key: 'label', like: 'IR ปิดฉลาก %', sheet: null, kind: 'ir_wh' },
  { key: 'load', like: 'IR Load %', sheet: null, kind: 'ir_wh' },
  { key: 'sap', like: ['SAP Quantity %', 'Product Quantity % SAP'], sheet: 'SAP', kind: 'sap' },
  { key: 'daily', like: 'ยอดผลิตรายวัน %', sheet: 'ยอดผลิตรายวัน', kind: 'daily' },
];
const MAX_PAGES = 30;                                    // 30,000 rows per sheet is far more than a month holds

export interface FoundSheet { fileName: string; sheetId: string; def: DataSheetDef }
/** every data sheet of a kind inside the RFT folder (optionally one year: names carry yyyy-MM) */
export async function findSheets(def: DataSheetDef, year?: number): Promise<FoundSheet[]> {
  const likes = Array.isArray(def.like) ? def.like : [def.like];
  const out: FoundSheet[] = [];
  for (const like of likes) {
    const rows = await q(`WITH t AS (SELECT folder_id FROM Folders WHERE folder_name = @root AND parent_id IS NULL AND is_deleted = 0
                                   UNION ALL SELECT c.folder_id FROM Folders c JOIN t ON c.parent_id = t.folder_id WHERE c.is_deleted = 0)
                          SELECT f.file_name, s.sheet_id FROM Files f JOIN Sheets s ON s.file_id = f.file_id AND s.is_deleted = 0
                          WHERE f.is_deleted = 0 AND f.folder_id IN (SELECT folder_id FROM t) AND f.file_name LIKE @like AND (@sh IS NULL OR s.sheet_name = @sh)
                            AND (@yr IS NULL OR f.file_name LIKE @yr) ORDER BY f.file_name, s.sort_order`,
      { root: T.text(RFT_NAMES.root), like: T.text(like), sh: T.text(def.sheet), yr: T.text(year ? `%${year}-%` : null) });
    for (const r of rows as any[]) out.push({ fileName: String(r.file_name), sheetId: String(r.sheet_id).toLowerCase(), def });
  }
  return out;
}

/** a sheet of DocHUB as rows (header = the column names, so the Excel parsers read it unchanged) */
export async function sheetAsRows(sheetId: string): Promise<unknown[][]> {
  const cols = await loadColumns(sheetId);
  const out: unknown[][] = [cols.map((c: any) => c.column_name)];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const r = await queryRows(sheetId, cols, { page, pageSize: 1000 });
    for (const row of r.rows) out.push(cols.map((c: any) => { const v = (row.values as Record<string, unknown>)[c.column_id]; return v === undefined || v === '' ? null : v; }));
    if (r.rows.length < 1000) break;
  }
  return out;
}

/** the rows of a sheet as {column name → value} (settings sheets: ไลน์ / Target …) */
export async function sheetObjects(fileName: string, sheetName: string): Promise<Record<string, unknown>[] | null> {
  const r = await q(`SELECT TOP 1 s.sheet_id FROM Sheets s JOIN Files f ON f.file_id = s.file_id
                     WHERE f.is_deleted = 0 AND s.is_deleted = 0 AND f.file_name = @f AND s.sheet_name = @s ORDER BY f.created_at`, { f: T.text(fileName), s: T.text(sheetName) });
  if (!r.length) return null;
  const rows = await sheetAsRows(String(r[0].sheet_id));
  const head = (rows[0] ?? []) as string[];
  return rows.slice(1).map((row) => Object.fromEntries(head.map((h, i) => [h, row[i]])));
}
