import { q, T } from '../../config/db';
import { loadColumns } from '../../services/cellWriter';
import { fromStorage } from '../../shared/cellValue';
import { SourceKind } from './diagnose';
import { RFT_NAMES } from './model';

/** The sheets staff fill in DocHUB under the folder RFT Report ITC-SK, found by file name + sheet name (see scripts/buildRft.ts) */
export interface DataSheetDef { /** a top-level folder other than the RFT root (default: RFT Report ITC-SK) */ root?: string; key: 'pd' | 'label' | 'load' | 'sap' | 'daily' | 'f3'; like: string | string[]; sheet: string | null; kind: SourceKind | 'daily'; /** file names of a year when they do not carry yyyy-MM (F3QCPF02: MM-yyyy) */ yearLike?: (year: number) => string }
/** sheet null = every sheet of the file (IR QC DATA files have one sheet per area: IR Seal / IR Packing / … — all hold the same columns) */
export const DATA_SHEETS: DataSheetDef[] = [
  { key: 'pd', like: ['IR LINE %', 'NRFT %'], sheet: null, kind: 'ir_line' },
  { key: 'label', like: 'IR ปิดฉลาก %', sheet: null, kind: 'ir_wh' },
  { key: 'load', like: 'IR Load %', sheet: null, kind: 'ir_wh' },
  { key: 'sap', like: ['SAP Quantity %', 'Product Quantity % SAP'], sheet: 'SAP', kind: 'sap' },
  { key: 'daily', like: 'ยอดผลิตรายวัน %', sheet: 'ยอดผลิตรายวัน', kind: 'daily' },
];

/** the files of the folder "SAP Raw": the file SAP exports, as it is (line / shift / plant are worked out when it is read — sapRawPlan.ts) */
export const SAP_RAW_DEF: DataSheetDef = { key: 'sap', like: 'SAP Raw %', sheet: 'SAP', kind: 'sap' };

export interface FoundSheet { fileName: string; sheetId: string; def: DataSheetDef }
/** every data sheet of a kind inside the RFT folder (optionally one year: names carry yyyy-MM) */
export async function findSheets(def: DataSheetDef, year?: number, opts: ReadOpts = {}): Promise<FoundSheet[]> {
  const nl = opts.nolock ? ' WITH (NOLOCK)' : '';
  const likes = Array.isArray(def.like) ? def.like : [def.like];
  const out: FoundSheet[] = [];
  for (const like of likes) {
    const rows = await q(`WITH t AS (SELECT folder_id FROM Folders${nl} WHERE folder_name = @root AND parent_id IS NULL AND is_deleted = 0
                                   UNION ALL SELECT c.folder_id FROM Folders c${nl} JOIN t ON c.parent_id = t.folder_id WHERE c.is_deleted = 0)
                          SELECT f.file_name, s.sheet_id FROM Files f${nl} JOIN Sheets s${nl} ON s.file_id = f.file_id AND s.is_deleted = 0
                          WHERE f.is_deleted = 0 AND f.folder_id IN (SELECT folder_id FROM t) AND f.file_name LIKE @like AND (@sh IS NULL OR s.sheet_name = @sh)
                            AND (@yr IS NULL OR f.file_name LIKE @yr) ORDER BY f.file_name, s.sort_order`,
      { root: T.text(def.root ?? RFT_NAMES.root), like: T.text(like), sh: T.text(def.sheet), yr: T.text(year ? def.yearLike?.(year) ?? `%${year}-%` : null) });
    for (const r of rows as any[]) out.push({ fileName: String(r.file_name), sheetId: String(r.sheet_id).toLowerCase(), def });
  }
  return out;
}

/**
 * Reads of the report pages may skip row locks (nolock): while the start-up seeds write a month of SAP rows in one transaction, a normal
 * read waits for that transaction and the page sat on "กำลังโหลด" (the numbers can then include rows of a seed that is still running).
 */
export interface ReadOpts { nolock?: boolean }

/** where a column type keeps its value in Cells (bit is read as INT: MAX() does not take bit) */
function storage(type: string): { field: string; expr: string } {
  if (type === 'int') return { field: 'value_int', expr: 'c.value_int' };
  if (type === 'float') return { field: 'value_float', expr: 'c.value_float' };
  if (type === 'date' || type === 'datetime') return { field: 'value_date', expr: 'c.value_date' };
  if (type === 'boolean') return { field: 'value_bool', expr: 'CAST(c.value_bool AS INT)' };
  if (type === 'multi_select' || type === 'image') return { field: 'value_json', expr: 'c.value_json' };
  return { field: 'value_text', expr: 'c.value_text' };
}

/**
 * a sheet of DocHUB as rows (header = the column names, so the Excel parsers read it unchanged). One query for the whole sheet that
 * pivots the cells in SQL (one result row per sheet row): paging 1,000 rows at a time took minutes for the ~190k SAP rows of a year,
 * and one result row per cell (~3M for SAP) still took about a minute.
 */
export async function sheetAsRows(sheetId: string, opts: ReadOpts = {}): Promise<unknown[][]> {
  const nl = opts.nolock ? ' WITH (NOLOCK)' : '';
  const cols = await loadColumns(sheetId);
  const out: unknown[][] = [cols.map((c: any) => c.column_name)];
  if (!cols.length) return out;
  const params: Record<string, unknown> = { s: T.uuid(sheetId) };
  const st = cols.map((c: any) => storage(String(c.data_type)));
  const exprs = cols.map((c: any, i: number) => { params[`c${i}`] = T.uuid(String(c.column_id)); return `MAX(CASE WHEN c.column_id = @c${i} THEN ${st[i].expr} END) AS v${i}`; });
  const rows = await q(
    `SELECT ${exprs.join(', ')}
     FROM Rows r${nl} JOIN Cells c${nl} ON c.row_id = r.row_id
     WHERE r.sheet_id = @s AND r.is_deleted = 0
     GROUP BY r.row_id, r.row_order
     ORDER BY r.row_order, r.row_id`,
    params,
  );
  for (const r of rows as any[]) {
    out.push(cols.map((c: any, i: number) => {
      const raw = r[`v${i}`];
      if (raw === null || raw === undefined) return null;
      const v = fromStorage(c.data_type, { [st[i].field]: raw });
      return v === undefined || v === '' ? null : v;
    }));
  }
  return out;
}

/** the rows of a sheet as {column name → value} (settings sheets: ไลน์ / Target …) */
export async function sheetObjects(fileName: string, sheetName: string, opts: ReadOpts = {}): Promise<Record<string, unknown>[] | null> {
  const nl = opts.nolock ? ' WITH (NOLOCK)' : '';
  const r = await q(`SELECT TOP 1 s.sheet_id FROM Sheets s${nl} JOIN Files f${nl} ON f.file_id = s.file_id
                     WHERE f.is_deleted = 0 AND s.is_deleted = 0 AND f.file_name = @f AND s.sheet_name = @s ORDER BY f.created_at`, { f: T.text(fileName), s: T.text(sheetName) });
  if (!r.length) return null;
  const rows = await sheetAsRows(String(r[0].sheet_id), opts);
  const head = (rows[0] ?? []) as string[];
  return rows.slice(1).map((row) => Object.fromEntries(head.map((h, i) => [h, row[i]])));
}
