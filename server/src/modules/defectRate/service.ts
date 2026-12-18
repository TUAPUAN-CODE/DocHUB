import { q, q1, T } from '../../config/db';
import { badRequest } from '../../shared/http';

/**
 * Defect Rate (LNW, OVF) dashboard — data typed by QC, one data-entry file per CUSTOMER (zz_defect_rate_v5_customers.sql):
 *   "Soup Cup" (Sharejoy, Spread, Warw) · "Appetizer" · "Selection" · "Greenies" · "Nutro" · "Trio" in the folder "Defect Rate (LNW, OVF)"
 *   (zz_defect_rate_v6_short_names.sql; first named "Defect Rate (LNW, OVF) <customer>"),
 *   each with one sheet named after the customer. Every row says its production line in the column Line ("2", "Cup2", "Cup 2" → Cup2).
 * The dashboard looks at either
 *   - one customer: all the rows of its sheet (every line), or
 *   - one line: the rows of every customer's sheet whose Line is that line
 *   (both together also works: the customer's rows of that line). Rows of the same day are added together:
 *   Total defect = LNW + OVF · %LNW = LNW / PD · %Over NW = OVF / PD · %Defect rate = Total / PD · PPM = Total / PD × 1,000,000
 * The scale database is no longer used here (owner's choice 2026-12-15); the files per line (Cup1 … Cup11) went to the trash.
 * A sheet is found by its seeded id, or — when the seed was skipped because a file of that name already existed — by file name + sheet name.
 */
export const LINES = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11'] as const;
export type Line = (typeof LINES)[number];
export const CUSTOMERS = [
  { key: 'soup', label: 'Soup Cup', note: 'Sharejoy, Spread, Warw', fileId: '5848cc0a-5310-5085-9d80-45fb42f70a3d', sheetId: 'aec49645-d138-55ab-b667-469f9b21b164' },
  { key: 'appetizer', label: 'Appetizer', note: '', fileId: '79065483-7015-5e11-a9aa-9426bdd7ecb0', sheetId: 'dc508286-1fdd-5e6b-a901-cbc042ba5a10' },
  { key: 'selection', label: 'Selection', note: '', fileId: 'aa3ea563-ec26-5d27-9a14-77f8cb7f0808', sheetId: '48382688-d427-5bff-b056-b7f2cc1b85c4' },
  { key: 'greenies', label: 'Greenies', note: '', fileId: '1c9f75df-ac71-50ab-942a-f3df661f023c', sheetId: '94be119b-dc8d-5bea-aa73-74c9e5aa8f8c' },
  { key: 'nutro', label: 'Nutro', note: '', fileId: '1800ece3-c75d-5684-84a3-44bc01a117f0', sheetId: 'cb949355-cc73-5cd5-bffd-a7242a635894' },
  { key: 'trio', label: 'Trio', note: '', fileId: '796a7df7-d9fc-54b7-97ef-fd82b990631c', sheetId: '54b6efe5-d017-5c76-91c2-f6b9b0c96be9' },
] as const;
export type Customer = (typeof CUSTOMERS)[number]['key'];
export const CUSTOMER_KEYS = CUSTOMERS.map((c) => c.key) as [Customer, ...Customer[]];
const byKey = (k: Customer) => CUSTOMERS.find((c) => c.key === k)!;

export const FILE = { folder: 'Defect Rate (LNW, OVF)', fileName: (c: Customer) => byKey(c).label, oldFileName: (c: Customer) => `Defect Rate (LNW, OVF) ${byKey(c).label}` };
export const COLS = { date: 'Date', pd: 'PD Quantity', lnw: 'LNW', ovf: 'OVF', line: 'Line' };

/** the old links (?cup=2 | 3 | 3wh | 9 | 10 | 11 and ?customer=…&line=…) open the line view */
export const OLD_CUP: Record<string, Line> = { '2': '2', '3': '3', '3wh': '3', '9': '9', '10': '10', '11': '11' };

/** the production line typed in the column Line: "2", "Cup2", "cup 2", "CUP-02", 2.0 → '2'; anything else → null */
/** the lines chosen: one, several (to compare them) or none / empty = every line */
export type Lines = Line | readonly Line[] | null;
const lineSet = (l: Lines): Set<Line> | null => (!l ? null : typeof l === 'string' ? new Set([l]) : l.length ? new Set(l) : null);
const outOf = (want: Set<Line> | null, l: Line | null) => !!want && (!l || !want.has(l));

export function lineOf(v: string | number | null | undefined): Line | null {
  const m = String(v ?? '').trim().match(/^(?:cup)?[\s\-_.]*0*(\d{1,2})(?:\.0+)?$/i);
  return m && (LINES as readonly string[]).includes(m[1]) ? (m[1] as Line) : null;
}

export interface DefectDay { day: string; pd: number; lnw: number; ovf: number; readings: number; src: 'entered' }
/** the dates the typed rows cover (whole sheet, not only the chosen period): shown when the period has no data */
export interface Span { first: string; last: string; rows: number; future: number }
/** the summary table under the chart: one row per line (a customer chosen) or per customer (a line chosen), one column per month */
export interface SummaryCell { pd: number; lnw: number; ovf: number }
export interface Summary { by: 'line' | 'customer'; months: string[]; rows: { key: string; label: string; months: Record<string, SummaryCell>; days: Record<string, SummaryCell>; total: SummaryCell }[]; total: { months: Record<string, SummaryCell>; total: SummaryCell } }
export interface DefectResult { customer: Customer | null; line: Line | null; lines: Line[]; from: string; to: string; noLine: number; span: Span | null; summary: Summary; byLine: Summary; byCustomer: Summary; fileId: string | null; sheetId: string | null; missing: string[]; rows: DefectDay[] }

export async function customerSheet(c: Customer): Promise<{ sheetId: string; fileId: string } | null> {
  const x = byKey(c);
  const r = await q1(
    `SELECT TOP 1 s.sheet_id, s.file_id FROM Sheets s JOIN Files f ON f.file_id = s.file_id
     WHERE f.is_deleted = 0 AND s.is_deleted = 0 AND (s.sheet_id = @sid OR (f.file_name IN (@f, @f2) AND s.sheet_name = @s))
     ORDER BY CASE WHEN s.sheet_id = @sid THEN 0 ELSE 1 END, f.created_at`,
    { sid: T.uuid(x.sheetId), f: FILE.fileName(c), f2: FILE.oldFileName(c), s: x.label },
  );
  return r ? { sheetId: String(r.sheet_id).toLowerCase(), fileId: String(r.file_id).toLowerCase() } : null;
}

const addDay = (s: string) => new Date(Date.parse(`${s}T00:00:00Z`) + 86_400_000);

export interface LineGroup { day: string; line: string | null; pd: number; lnw: number; ovf: number; n: number }

/** the rows of one customer's sheet, per (day, text of Line) — null: the sheet or one of its five columns is not there */
export interface SpanGroup { line: string | null; first: string; last: string; n: number; future: number }

export interface SheetInfo { k: Customer; fileId: string; sheetId: string; ids: { cd: unknown; cp: unknown; cl: unknown; co: unknown; cn: unknown }; spans: SpanGroup[] }

/** the sheet of the customer, its five columns and the dates its rows cover — null: the sheet or one of its five columns is not there */
export async function sheetInfo(c: Customer): Promise<SheetInfo | null> {
  const sheet = await customerSheet(c);
  if (!sheet) return null;
  const { sheetId, fileId } = sheet;
  const cols = await q(`SELECT column_id, column_name FROM Columns WHERE sheet_id = @s AND is_deleted = 0`, { s: T.uuid(sheetId) });
  const id = (name: string) => {
    const x = cols.find((y: any) => String(y.column_name).trim() === name);
    return x ? T.uuid(String(x.column_id)) : null;
  };
  const cd = id(COLS.date), cp = id(COLS.pd), cl = id(COLS.lnw), co = id(COLS.ovf), cn = id(COLS.line);
  if (!cd || !cp || !cl || !co || !cn) return null;
  // the dates of every row of the sheet (whatever the period), per text of Line; future = rows dated after today (a typed year such as 2027)
  const spans = await q(
    `SELECT LTRIM(RTRIM(COALESCE(CAST(ln.value_text AS NVARCHAR(100)), CAST(ln.value_int AS NVARCHAR(30)), CAST(ln.value_float AS NVARCHAR(30))))) AS line,
            CONVERT(varchar(10), MIN(d.value_date), 23) AS first, CONVERT(varchar(10), MAX(d.value_date), 23) AS last, COUNT(*) AS n,
            SUM(CASE WHEN d.value_date >= @tomorrow THEN 1 ELSE 0 END) AS future
     FROM Rows r
     JOIN Cells d ON d.row_id = r.row_id AND d.column_id = @cd AND d.value_date IS NOT NULL
     LEFT JOIN Cells ln ON ln.row_id = r.row_id AND ln.column_id = @cn
     WHERE r.sheet_id = @s AND r.is_deleted = 0
     GROUP BY LTRIM(RTRIM(COALESCE(CAST(ln.value_text AS NVARCHAR(100)), CAST(ln.value_int AS NVARCHAR(30)), CAST(ln.value_float AS NVARCHAR(30)))))`,
    { s: T.uuid(sheetId), cd, cn, tomorrow: T.dt(addDay(bangkokToday())) },
  );
  return { k: c, fileId, sheetId, ids: { cd, cp, cl, co, cn }, spans: spans.map((x: any) => ({ line: x.line == null ? null : String(x.line), first: String(x.first), last: String(x.last), n: Number(x.n), future: Number(x.future) })) };
}

/** the rows of a sheet in the period, per (day, text of Line) */
export async function groupsOf(info: SheetInfo, from: string, to: string): Promise<LineGroup[]> {
  const { sheetId } = info;
  const { cd, cp, cl, co, cn } = info.ids;
  // Cells.value_int / value_float: a pasted "2,630.0" may be stored either way, so take whichever is filled; Line is text, but read a number too
  const rows = await q(
    `SELECT CONVERT(varchar(10), d.value_date, 23) AS day,
            LTRIM(RTRIM(COALESCE(CAST(ln.value_text AS NVARCHAR(100)), CAST(ln.value_int AS NVARCHAR(30)), CAST(ln.value_float AS NVARCHAR(30))))) AS line,
            SUM(COALESCE(p.value_int, p.value_float, 0)) AS pd,
            SUM(COALESCE(l.value_int, l.value_float, 0)) AS lnw,
            SUM(COALESCE(o.value_int, o.value_float, 0)) AS ovf,
            COUNT(*) AS n
     FROM Rows r
     JOIN Cells d ON d.row_id = r.row_id AND d.column_id = @cd
     LEFT JOIN Cells p ON p.row_id = r.row_id AND p.column_id = @cp
     LEFT JOIN Cells l ON l.row_id = r.row_id AND l.column_id = @cl
     LEFT JOIN Cells o ON o.row_id = r.row_id AND o.column_id = @co
     LEFT JOIN Cells ln ON ln.row_id = r.row_id AND ln.column_id = @cn
     WHERE r.sheet_id = @s AND r.is_deleted = 0 AND d.value_date >= @from AND d.value_date < @to
     GROUP BY CONVERT(varchar(10), d.value_date, 23),
              LTRIM(RTRIM(COALESCE(CAST(ln.value_text AS NVARCHAR(100)), CAST(ln.value_int AS NVARCHAR(30)), CAST(ln.value_float AS NVARCHAR(30)))))`,
    { s: T.uuid(sheetId), cd, cp, cl, co, cn, from: T.dt(new Date(`${from}T00:00:00Z`)), to: T.dt(addDay(to)) },
  );
  return rows.map((x: any) => ({ day: String(x.day), line: x.line == null ? null : String(x.line), pd: Number(x.pd), lnw: Number(x.lnw), ovf: Number(x.ovf), n: Number(x.n) }));
}

/** per day, the groups of the line(s) added up (all lines when none); noLine = rows whose Line is not Cup1 … Cup11 */
export function sumByDay(groups: LineGroup[], line: Lines) {
  const byDay = new Map<string, DefectDay>();
  const want = lineSet(line);
  let noLine = 0;
  for (const g of groups) {
    const l = lineOf(g.line);
    if (!l) noLine += g.n;
    if (outOf(want, l)) continue;
    const d = byDay.get(g.day) ?? { day: g.day, pd: 0, lnw: 0, ovf: 0, readings: 0, src: 'entered' as const };
    d.pd += g.pd; d.lnw += g.lnw; d.ovf += g.ovf; d.readings = d.pd;
    byDay.set(g.day, d);
  }
  return { days: [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day)), noLine };
}

const bangkokToday = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);

/** the dates covered by the rows of the line(s) (all lines when none) */
export function spanOf(spans: SpanGroup[], line: Lines): Span | null {
  const want = lineSet(line);
  let out = null as Span | null;
  for (const g of spans) {
    if (outOf(want, lineOf(g.line))) continue;
    out = out
      ? { first: g.first < out.first ? g.first : out.first, last: g.last > out.last ? g.last : out.last, rows: out.rows + g.n, future: out.future + g.future }
      : { first: g.first, last: g.last, rows: g.n, future: g.future };
  }
  return out;
}

const emptyCell = (): SummaryCell => ({ pd: 0, lnw: 0, ovf: 0 });
const addTo = (c: SummaryCell, g: { pd: number; lnw: number; ovf: number }) => { c.pd += g.pd; c.lnw += g.lnw; c.ovf += g.ovf; };

/**
 * per month (and per day, for the chart with one line per row): a customer chosen → one row per line of its rows (rows without a line under "ไม่ระบุไลน์"), a line chosen → one row per customer
 * (only that line's rows); line(s) given with by = 'line' → only those lines. Rows that have nothing in the period are left out. Months = every month of the period, in order.
 */
export function summaryOf(sheets: { k: Customer; groups: LineGroup[] }[], line: Lines, by: 'line' | 'customer', from: string, to: string): Summary {
  const want = lineSet(line);
  const months: string[] = [];
  for (let d = new Date(`${from.slice(0, 7)}-01T00:00:00Z`); d.toISOString().slice(0, 7) <= to.slice(0, 7); d.setUTCMonth(d.getUTCMonth() + 1)) months.push(d.toISOString().slice(0, 7));
  const rows = new Map<string, Summary['rows'][number]>();
  const total = { months: {} as Record<string, SummaryCell>, total: emptyCell() };
  for (const sh of sheets) for (const g of sh.groups) {
    const l = lineOf(g.line);
    if (outOf(want, l)) continue;
    const key = by === 'line' ? (l ?? '-') : sh.k;
    const label = by === 'line' ? (l ? `Cup${l}` : 'ไม่ระบุไลน์') : CUSTOMERS.find((c) => c.key === sh.k)!.label;
    const row = rows.get(key) ?? { key, label, months: {}, days: {}, total: emptyCell() };
    const m = g.day.slice(0, 7);
    addTo((row.months[m] ??= emptyCell()), g); addTo((row.days[g.day] ??= emptyCell()), g); addTo(row.total, g);
    addTo((total.months[m] ??= emptyCell()), g); addTo(total.total, g);
    rows.set(key, row);
  }
  // lines in their order (Cup1 … Cup11, then no line); customers in the order of the buttons
  const order = by === 'line' ? [...LINES, '-'] : CUSTOMER_KEYS;
  return { by, months, rows: [...rows.values()].sort((a, b) => order.indexOf(a.key as never) - order.indexOf(b.key as never)), total };
}

/**
 * the period to show when none was chosen: every date the rows cover, at most 366 days ending at the last one (a mistyped future year does
 * not push it past today when there are dates up to today); no rows: from the 1st of last month to today
 */
export function defaultPeriod(span: Span | null, today: string): [string, string] {
  if (!span) {
    const d = new Date(`${today}T00:00:00Z`); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 1);
    return [d.toISOString().slice(0, 10), today];
  }
  const last = span.last > today && span.first <= today ? today : span.last;
  const min = new Date(Date.parse(`${last}T00:00:00Z`) - 365 * 86_400_000).toISOString().slice(0, 10);
  return [span.first > min ? span.first : min, last];
}

/**
 * Defect Rate per day of the rows of a customer (or every customer) on the lines chosen (none = every line) — both can be chosen together.
 * Several lines = compare them: byLine = those customer's rows per line, only the lines chosen (one or none chosen: every line);
 * byCustomer = the rows of the lines chosen per customer (every customer). rows = the lines chosen added up per day.
 * The summary table: several lines → per line; else a customer chosen → per line, no customer → per customer.
 * No period given: defaultPeriod of the rows chosen.
 */
export async function defectRate(customer: Customer | null, lines: readonly Line[], from: string | null, to: string | null): Promise<DefectResult> {
  const line = lines.length ? lines : null;
  const several = lines.length > 1;
  const infos = await Promise.all(CUSTOMER_KEYS.map(async (k) => ({ k, s: await sheetInfo(k) })));
  const missing = infos.filter((x) => !x.s).map((x) => FILE.fileName(x.k));
  if (customer && !infos.find((x) => x.k === customer)!.s) throw badRequest(`ไม่พบไฟล์ "${FILE.fileName(customer)}" หรือคอลัมน์ Date / Line / PD Quantity / LNW / OVF ถูกลบ — ตรวจในหน้าไฟล์ทั้งหมด`);
  const mine = infos.filter((x) => x.s && (!customer || x.k === customer)).map((x) => x.s!);
  const span = spanOf(mine.flatMap((x) => x.spans), line);
  const [f, t] = from && to ? [from, to] : defaultPeriod(span, bangkokToday());
  const all = await Promise.all(infos.filter((x) => x.s).map(async (x) => ({ k: x.k, groups: await groupsOf(x.s!, f, t) })));
  const chosen = all.filter((x) => !customer || x.k === customer);
  const { days, noLine } = sumByDay(chosen.flatMap((x) => x.groups), line);
  const byLine = summaryOf(chosen, several ? line : null, 'line', f, t);
  const byCustomer = summaryOf(all, line, 'customer', f, t);
  const one = customer ? infos.find((x) => x.k === customer)!.s : null;
  return {
    customer, line: lines.length === 1 ? lines[0] : null, lines: [...lines], from: f, to: t, noLine, span, summary: customer || several ? byLine : byCustomer, byLine, byCustomer,
    missing: customer ? [] : missing, fileId: one?.fileId ?? null, sheetId: one?.sheetId ?? null, rows: days,
  };
}

/** what the page shows: the customers (with their file names) and the lines */
export const options = () => ({
  customers: CUSTOMERS.map((c) => ({ key: c.key, label: c.label, note: c.note, fileName: FILE.fileName(c.key) })),
  lines: LINES.map((l) => ({ line: l, label: `Cup${l}` })),
  oldCup: OLD_CUP,
});
