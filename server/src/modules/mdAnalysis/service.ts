import { jsonParam, idList, q, T } from '../../config/db';

/**
 * MD analysis (two apps of "Application"): every check line of the metal detector reports, read across ALL their documents.
 *   belt  = DAILY METAL DETECTOR SENSITIVITY TEST REPORT (F3QCPF06): line sheets "รายการตรวจ" that have the column "Result (Detect / Not detect)"
 *   pipe  = DAILY METAL IN PIPE DETECTOR SENSITIVITY TEST REPORT (F3QCPFB7): line sheets "รายการตรวจ" with "MD Reject" and no "Result (…)"
 * One file = one document (the header sheet "หัวเอกสาร" holds เลขที่ใบตรวจ + วันที่), so a standard dashboard (one sheet) cannot see them all.
 * The page does the charts (Pareto / pie / trend / histogram) and the sortable table from what this returns.
 */
export const FORMS = ['belt', 'pipe'] as const;
export type Form = (typeof FORMS)[number];

export const LINE_SHEET = 'รายการตรวจ';
export const HEAD_SHEET = 'หัวเอกสาร';
export const DATE_COL = 'วันที่ (Date)';
export const DOC_COL = 'เลขที่ใบตรวจ';
const RESULT = 'Result (Detect / Not detect)';
/** a column name no sheet has (the "must not have" of the belt form) */
const NONE = '\u0000none';

export const FORM_INFO: Record<Form, { docNo: string; title: string; has: string; hasNot: string }> = {
  belt: { docNo: 'F3QCPF06', title: 'DAILY METAL DETECTOR SENSITIVITY TEST REPORT', has: RESULT, hasNot: NONE },
  pipe: { docNo: 'F3QCPFB7', title: 'DAILY METAL IN PIPE DETECTOR SENSITIVITY TEST REPORT', has: 'MD Reject', hasNot: RESULT },
};

/** the ✓ / x / - / ∙ columns of each form: "x" in any of them = the check did not pass */
export const CHECK_COLUMNS: Record<Form, string[]> = {
  belt: ['Fe', 'Non Fe', 'SUS', 'Large test piece', RESULT, 'รอบ A ครั้งที่ 1', 'รอบ A ครั้งที่ 2', 'Object', 'รอบ B ครั้งที่ 1', 'รอบ B ครั้งที่ 2', 'รอบ B ครั้งที่ 3'],
  pipe: ['Fe', 'Non Fe', 'SUS', 'MD Reject', 'Object'],
};

export type Val = string | number | boolean | string[] | null;

const isX = (v: Val) => typeof v === 'string' && /^\s*[x×✗✘]\s*$/i.test(v);
const filled = (v: Val) => v != null && String(v).trim() !== '' && !/^[-–∙·]$/.test(String(v).trim());

/** what did not pass on one line (empty = OK) */
export function failures(form: Form, get: (name: string) => Val): string[] {
  const out = CHECK_COLUMNS[form].filter((n) => isX(get(n))).map((n) => `${n} = x`);
  if (form === 'belt') {
    if (String(get('สรุปผล') ?? '').trim().toUpperCase() === 'NK') out.push('สรุปผล = NK');
    if (filled(get('MD Detect (NG)'))) out.push('MD Detect (NG)');
  }
  return out;
}

/** one stored cell → the value the page shows */
export function cellValue(c: { data_type: string; value_text: string | null; value_int: number | null; value_float: number | null; value_day: string | null; value_bool: boolean | null; value_json: string | null }): Val {
  switch (c.data_type) {
    case 'int': return c.value_int == null ? null : Number(c.value_int);
    case 'float': return c.value_float == null ? null : Number(c.value_float);
    case 'date': case 'datetime': return c.value_day;
    case 'boolean': return c.value_bool == null ? null : !!c.value_bool;
    case 'multi_select': case 'image': {
      try { const v = JSON.parse(c.value_json ?? 'null'); return Array.isArray(v) ? v.map(String) : null; } catch { return null; }
    }
    default: return c.value_text == null ? null : String(c.value_text);
  }
}

export interface MdRow { id: string; fileId: string; fileName: string; docNo: string | null; day: string | null; order: number; cells: Val[]; ng: string[] }
export interface MdResult { form: Form; docNo: string; title: string; from: string; to: string; documents: number; columns: string[]; rows: MdRow[]; truncated: boolean; limit: number }

/** the most lines one request returns (newest first); the page says so when there were more */
export const ROW_LIMIT = 30000;
/** columns the page never needs (they repeat the date / the file) */
const SKIP = new Set<string>();

const addDay = (s: string) => new Date(Date.parse(`${s}T00:00:00Z`) + 86_400_000);
const lower = (s: unknown) => String(s).toLowerCase();

export async function mdAnalysis(form: Form, from: string, to: string): Promise<MdResult> {
  const info = FORM_INFO[form];
  const sheets = await q(
    `SELECT s.sheet_id, f.file_id, f.file_name
     FROM Sheets s JOIN Files f ON f.file_id = s.file_id
     WHERE s.is_deleted = 0 AND f.is_deleted = 0 AND s.sheet_name = @ls
       AND EXISTS (SELECT 1 FROM Columns c WHERE c.sheet_id = s.sheet_id AND c.is_deleted = 0 AND c.column_name = @has)
       AND NOT EXISTS (SELECT 1 FROM Columns c WHERE c.sheet_id = s.sheet_id AND c.is_deleted = 0 AND c.column_name = @hasNot)`,
    { ls: T.text(LINE_SHEET), has: T.text(info.has), hasNot: T.text(info.hasNot) },
  );
  const empty: MdResult = { form, docNo: info.docNo, title: info.title, from, to, documents: 0, columns: [], rows: [], truncated: false, limit: ROW_LIMIT };
  if (!sheets.length) return empty;
  const sheetIds = sheets.map((s: any) => lower(s.sheet_id));
  const fileIds = [...new Set(sheets.map((s: any) => lower(s.file_id)))];
  const fileOf = new Map<string, { fileId: string; fileName: string }>(sheets.map((s: any) => [lower(s.sheet_id), { fileId: lower(s.file_id), fileName: String(s.file_name) }]));
  const range = { from: T.dt(new Date(`${from}T00:00:00Z`)), to: T.dt(addDay(to)) };

  // the document header of each file: its number and date (a line without a date of its own takes the header's)
  const heads = await q(
    `SELECT hs.file_id,
            MAX(CASE WHEN c.column_name = @doc THEN CAST(ce.value_text AS NVARCHAR(200)) END) AS doc_no,
            MAX(CASE WHEN c.column_name = @date THEN CONVERT(varchar(10), ce.value_date, 23) END) AS day,
            MAX(CASE WHEN c.column_name = @date AND ce.value_date >= @from AND ce.value_date < @to THEN 1 ELSE 0 END) AS in_range
     FROM Sheets hs
     JOIN Rows hr ON hr.sheet_id = hs.sheet_id AND hr.is_deleted = 0
     JOIN Cells ce ON ce.row_id = hr.row_id
     JOIN Columns c ON c.column_id = ce.column_id AND c.is_deleted = 0 AND c.column_name IN (@doc, @date)
     WHERE hs.is_deleted = 0 AND hs.sheet_name = @hs AND hs.file_id IN ${idList('@files')}
     GROUP BY hs.file_id`,
    { doc: T.text(DOC_COL), date: T.text(DATE_COL), hs: T.text(HEAD_SHEET), files: jsonParam(fileIds), ...range },
  );
  const head = new Map<string, { docNo: string | null; day: string | null; inRange: boolean }>(
    heads.map((h: any) => [lower(h.file_id), { docNo: h.doc_no == null ? null : String(h.doc_no), day: h.day == null ? null : String(h.day), inRange: Number(h.in_range) === 1 }]),
  );
  const headInRange = sheetIds.filter((s) => head.get(fileOf.get(s)!.fileId)?.inRange);

  const cols = await q(
    `SELECT c.column_name, MIN(c.display_order) AS ord FROM Columns c
     WHERE c.is_deleted = 0 AND c.sheet_id IN ${idList('@ids')} GROUP BY c.column_name ORDER BY MIN(c.display_order), c.column_name`,
    { ids: jsonParam(sheetIds) },
  );
  const columns = cols.map((c: any) => String(c.column_name)).filter((n: string) => !SKIP.has(n));
  const colIdx = new Map<string, number>(columns.map((n: string, i: number) => [n, i]));

  // the lines in the range (newest first, at most ROW_LIMIT + 1 to know there were more), then all their cells
  const cells = await q(
    `WITH rr AS (
       SELECT TOP (@cap) r.row_id, r.sheet_id, r.row_order, d.value_date AS line_date
       FROM Rows r
       LEFT JOIN Columns dc ON dc.sheet_id = r.sheet_id AND dc.is_deleted = 0 AND dc.column_name = @date
       LEFT JOIN Cells d ON d.row_id = r.row_id AND d.column_id = dc.column_id
       WHERE r.is_deleted = 0 AND r.sheet_id IN ${idList('@ids')}
         AND ((d.value_date >= @from AND d.value_date < @to) OR (d.value_date IS NULL AND r.sheet_id IN ${idList('@headIn')}))
       ORDER BY d.value_date DESC, r.row_order
     )
     SELECT rr.row_id, rr.sheet_id, rr.row_order, c.column_name, c.data_type,
            CAST(ce.value_text AS NVARCHAR(4000)) AS value_text, ce.value_int, ce.value_float, CONVERT(varchar(10), ce.value_date, 23) AS value_day,
            ce.value_bool, CAST(ce.value_json AS NVARCHAR(4000)) AS value_json
     FROM rr
     LEFT JOIN Cells ce ON ce.row_id = rr.row_id
     LEFT JOIN Columns c ON c.column_id = ce.column_id AND c.is_deleted = 0`,
    { cap: T.int(ROW_LIMIT + 1), date: T.text(DATE_COL), ids: jsonParam(sheetIds), headIn: jsonParam(headInRange), ...range },
  );
  return { ...empty, ...build(form, columns, colIdx, cells, fileOf, head) };
}

/** long rows (one per cell) → one row per line with its cells in the order of `columns` (exported for the tests) */
export function build(
  form: Form, columns: string[], colIdx: Map<string, number>, cells: any[],
  fileOf: Map<string, { fileId: string; fileName: string }>, head: Map<string, { docNo: string | null; day: string | null }>,
): Pick<MdResult, 'columns' | 'rows' | 'truncated' | 'documents'> {
  const byRow = new Map<string, MdRow>();
  const dateAt = colIdx.get(DATE_COL);
  for (const c of cells) {
    const id = lower(c.row_id);
    let row = byRow.get(id);
    if (!row) {
      const f = fileOf.get(lower(c.sheet_id)) ?? { fileId: '', fileName: '' };
      row = { id, fileId: f.fileId, fileName: f.fileName, docNo: head.get(f.fileId)?.docNo ?? null, day: null, order: Number(c.row_order) || 0, cells: columns.map(() => null), ng: [] };
      byRow.set(id, row);
    }
    if (c.column_name == null) continue;
    const at = colIdx.get(String(c.column_name));
    if (at !== undefined) row.cells[at] = cellValue(c);
  }
  let rows = [...byRow.values()];
  for (const r of rows) {
    r.day = (dateAt !== undefined ? (r.cells[dateAt] as string | null) : null) ?? head.get(r.fileId)?.day ?? null;
    if (dateAt !== undefined && r.cells[dateAt] == null) r.cells[dateAt] = r.day;
    r.ng = failures(form, (n) => { const i = colIdx.get(n); return i === undefined ? null : r.cells[i]; });
  }
  // a line that is completely empty (added and never filled) is not a check
  rows = rows.filter((r) => r.cells.some((v, i) => i !== dateAt && v != null && !(Array.isArray(v) && !v.length) && String(v).trim() !== ''));
  const truncated = rows.length > ROW_LIMIT;
  if (truncated) rows = rows.slice(0, ROW_LIMIT);
  rows.sort((a, b) => (b.day ?? '').localeCompare(a.day ?? '') || (a.docNo ?? '').localeCompare(b.docNo ?? '') || a.order - b.order);
  return { columns, rows, truncated, documents: new Set(rows.map((r) => r.fileId)).size };
}
