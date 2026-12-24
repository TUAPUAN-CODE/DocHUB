import { q, T } from '../../config/db';
import { badRequest } from '../../shared/http';

/**
 * Defect Rate (LNW, OVF) dashboard — data typed by QC in one file per MONTH for every customer together (zz_defect_rate_v7_months.sql):
 *   folder "Defect Rate (LNW, OVF)" / 2026 … 2030 / "1-26" … "12-26" …, one sheet each. A row says its customer in the column Customer
 *   and its production line in the column Line ("2", "Cup2", "Cup 2" → Cup2).
 * The dashboard reads every month sheet and picks rows by their Date (so a row typed into another month's file still counts on its day).
 * Rows of the same day are added together:
 *   Total defect = LNW + OVF · %LNW = LNW / PD · %Over NW = OVF / PD · %Defect rate = Total / PD · PPM = Total / PD × 1,000,000
 * While there is no month sheet (the seed has not run), the earlier one-file-per-customer sheets are read instead.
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

/** what is typed in the column Customer → the customer; Sharejoy / Spread / Warw are Soup Cup; anything else → null */
export function customerOf(v: string | null | undefined): Customer | null {
  const t = String(v ?? '').toLowerCase().replace(/[^a-z]/g, '');
  if (['soup', 'soupcup', 'sharejoy', 'spread', 'warw'].includes(t)) return 'soup';
  return CUSTOMERS.find((c) => c.key === t)?.key ?? null;
}

export const FILE = { folder: 'Defect Rate (LNW, OVF)', fileName: (c: Customer) => byKey(c).label, oldFileName: (c: Customer) => `Defect Rate (LNW, OVF) ${byKey(c).label}` };
export const COLS = { date: 'Date', pd: 'PD Quantity', lnw: 'LNW', ovf: 'OVF', line: 'Line' };
/** the column of the month sheets that says whose row it is */
export const CUSTOMER_COL = 'Customer';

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
export interface DefectResult { customer: Customer | null; line: Line | null; lines: Line[]; from: string; to: string; noLine: number; noCustomer: number; span: Span | null; summary: Summary; byLine: Summary; byCustomer: Summary; fileId: string | null; sheetId: string | null; fileName: string | null; rows: DefectDay[] }

const addDay = (s: string) => new Date(Date.parse(`${s}T00:00:00Z`) + 86_400_000);

export interface LineGroup { day: string; line: string | null; pd: number; lnw: number; ovf: number; n: number }
export interface CustomerGroup extends LineGroup { customer: string | null }
export interface SpanGroup { line: string | null; first: string; last: string; n: number; future: number }
export interface CustomerSpan extends SpanGroup { customer: string | null }

/** a sheet the rows are read from: its columns, and (old per-customer sheets) the customer of all its rows */
export interface Source { sheetId: string; fileId: string; fileName: string; fixed: string | null; cd: string; cp: string; cl: string; co: string; cn: string; cu: string | null }

export interface ColumnRow { sheet_id: unknown; file_id: unknown; file_name: unknown; column_id: unknown; column_name: unknown }
/** the sheets that have all the columns the dashboard reads (month sheets: also Customer) */
export function sourcesOf(rows: ColumnRow[], fixedOf: (sheetId: string) => string | null = () => null): Source[] {
  const sheets = new Map<string, { fileId: string; fileName: string; cols: Map<string, string> }>();
  for (const r of rows) {
    const id = String(r.sheet_id).toLowerCase();
    const x = sheets.get(id) ?? { fileId: String(r.file_id).toLowerCase(), fileName: String(r.file_name), cols: new Map<string, string>() };
    x.cols.set(String(r.column_name).trim(), String(r.column_id).toLowerCase());
    sheets.set(id, x);
  }
  const out: Source[] = [];
  for (const [sheetId, x] of sheets) {
    const c = (n: string) => x.cols.get(n);
    const cd = c(COLS.date), cp = c(COLS.pd), cl = c(COLS.lnw), co = c(COLS.ovf), cn = c(COLS.line);
    const fixed = fixedOf(sheetId), cu = c(CUSTOMER_COL) ?? null;
    if (cd && cp && cl && co && cn && (fixed || cu)) out.push({ sheetId, fileId: x.fileId, fileName: x.fileName, fixed, cd, cp, cl, co, cn, cu: fixed ? null : cu });
  }
  return out;
}

const COLUMNS_OF = `SELECT s.sheet_id, s.file_id, f.file_name, c.column_id, c.column_name
  FROM Sheets s JOIN Files f ON f.file_id = s.file_id AND f.is_deleted = 0 JOIN Columns c ON c.sheet_id = s.sheet_id AND c.is_deleted = 0
  WHERE s.is_deleted = 0 AND `;

/**
 * the month sheets: those the seed made (fixed ids, whatever they are renamed to) and any other "m-yy" file next to them in the same
 * year folders' parent (a year added later by copying a file)
 */
export async function monthSources(): Promise<Source[]> {
  const rows = await q(
    `WITH seeded AS (SELECT DISTINCT d.parent_id FROM Files f JOIN Folders d ON d.folder_id = f.folder_id
                     WHERE CONVERT(varchar(36), f.file_id) LIKE 'DEFEC000-%' AND f.is_deleted = 0 AND d.is_deleted = 0)
     ${COLUMNS_OF} (CONVERT(varchar(36), s.sheet_id) LIKE 'DEFEC000-%'
       OR ((f.file_name LIKE '[1-9]-[0-9][0-9]' OR f.file_name LIKE '1[0-2]-[0-9][0-9]')
           AND f.folder_id IN (SELECT y.folder_id FROM Folders y WHERE y.is_deleted = 0 AND y.parent_id IN (SELECT parent_id FROM seeded))))`,
  );
  return sourcesOf(rows as ColumnRow[]);
}

/** the earlier files, one per customer */
async function customerSources(): Promise<Source[]> {
  const out: Source[] = [];
  for (const c of CUSTOMERS) {
    const rows = await q(
      `${COLUMNS_OF} s.sheet_id = (SELECT TOP 1 s2.sheet_id FROM Sheets s2 JOIN Files f2 ON f2.file_id = s2.file_id
         WHERE f2.is_deleted = 0 AND s2.is_deleted = 0 AND (s2.sheet_id = @sid OR (f2.file_name IN (@f, @f2) AND s2.sheet_name = @s))
         ORDER BY CASE WHEN s2.sheet_id = @sid THEN 0 ELSE 1 END, f2.created_at)`,
      { sid: T.uuid(c.sheetId), f: FILE.fileName(c.key), f2: FILE.oldFileName(c.key), s: c.label },
    );
    out.push(...sourcesOf(rows as ColumnRow[], () => c.label));
  }
  return out;
}

const bangkokToday = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);

/** Cells.value_int / value_float: a pasted "2,630.0" may be stored either way; Line is text, but read a number too */
const LINE_TEXT = `LTRIM(RTRIM(COALESCE(CAST(ln.value_text AS NVARCHAR(100)), CAST(ln.value_int AS NVARCHAR(30)), CAST(ln.value_float AS NVARCHAR(30)))))`;
const CUST_TEXT = `COALESCE(m.fixed COLLATE DATABASE_DEFAULT, LTRIM(RTRIM(CAST(cu.value_text AS NVARCHAR(100)))) COLLATE DATABASE_DEFAULT)`;
/** every row of the source sheets (@m = JSON of them) with its Date */
const FROM_SOURCES = `FROM OPENJSON(@m) WITH (sheetId UNIQUEIDENTIFIER, fixed NVARCHAR(50), cd UNIQUEIDENTIFIER, cp UNIQUEIDENTIFIER, cl UNIQUEIDENTIFIER,
       co UNIQUEIDENTIFIER, cn UNIQUEIDENTIFIER, cu UNIQUEIDENTIFIER) m
     JOIN Rows r ON r.sheet_id = m.sheetId AND r.is_deleted = 0
     JOIN Cells d ON d.row_id = r.row_id AND d.column_id = m.cd AND d.value_date IS NOT NULL
     LEFT JOIN Cells ln ON ln.row_id = r.row_id AND ln.column_id = m.cn
     LEFT JOIN Cells cu ON cu.row_id = r.row_id AND cu.column_id = m.cu`;

/** the dates of every row (whatever the period), per customer and text of Line; future = rows dated after today (a typed year such as 2027) */
async function spansOf(sources: Source[]): Promise<CustomerSpan[]> {
  const rows = await q(
    `SELECT ${CUST_TEXT} AS customer, ${LINE_TEXT} AS line,
            CONVERT(varchar(10), MIN(d.value_date), 23) AS first, CONVERT(varchar(10), MAX(d.value_date), 23) AS last, COUNT(*) AS n,
            SUM(CASE WHEN d.value_date >= @tomorrow THEN 1 ELSE 0 END) AS future
     ${FROM_SOURCES}
     GROUP BY ${CUST_TEXT}, ${LINE_TEXT}`,
    { m: T.text(JSON.stringify(sources)), tomorrow: T.dt(addDay(bangkokToday())) },
  );
  return rows.map((x: any) => ({ customer: x.customer == null ? null : String(x.customer), line: x.line == null ? null : String(x.line), first: String(x.first), last: String(x.last), n: Number(x.n), future: Number(x.future) }));
}

/** the rows in the period, per (day, customer, text of Line) */
async function groupsOf(sources: Source[], from: string, to: string): Promise<CustomerGroup[]> {
  const rows = await q(
    `SELECT CONVERT(varchar(10), d.value_date, 23) AS day, ${CUST_TEXT} AS customer, ${LINE_TEXT} AS line,
            SUM(COALESCE(p.value_int, p.value_float, 0)) AS pd,
            SUM(COALESCE(l.value_int, l.value_float, 0)) AS lnw,
            SUM(COALESCE(o.value_int, o.value_float, 0)) AS ovf,
            COUNT(*) AS n
     ${FROM_SOURCES}
     LEFT JOIN Cells p ON p.row_id = r.row_id AND p.column_id = m.cp
     LEFT JOIN Cells l ON l.row_id = r.row_id AND l.column_id = m.cl
     LEFT JOIN Cells o ON o.row_id = r.row_id AND o.column_id = m.co
     WHERE d.value_date >= @from AND d.value_date < @to
     GROUP BY CONVERT(varchar(10), d.value_date, 23), ${CUST_TEXT}, ${LINE_TEXT}`,
    { m: T.text(JSON.stringify(sources)), from: T.dt(new Date(`${from}T00:00:00Z`)), to: T.dt(addDay(to)) },
  );
  return rows.map((x: any) => ({ day: String(x.day), customer: x.customer == null ? null : String(x.customer), line: x.line == null ? null : String(x.line), pd: Number(x.pd), lnw: Number(x.lnw), ovf: Number(x.ovf), n: Number(x.n) }));
}

/** the rows split by customer (null = the column Customer is empty or unreadable) */
export function byCustomerKey(groups: CustomerGroup[]): { k: Customer | null; groups: CustomerGroup[] }[] {
  return [...CUSTOMER_KEYS, null].map((k) => ({ k, groups: groups.filter((g) => customerOf(g.customer) === k) })).filter((x) => x.groups.length);
}

/** the file to type into: this month's, else the latest month before it, else the first one */
export function entryFile<T extends { sheetId: string }>(sources: T[], today: string): T | null {
  const month = (s: T) => {
    const m = s.sheetId.match(/^defec000-(\d{4})-4(\d{2})0-/i);
    return m ? `${m[1]}-${m[2]}` : null;
  };
  const dated = sources.filter(month).sort((a, b) => month(a)!.localeCompare(month(b)!));
  return [...dated].reverse().find((s) => month(s)! <= today.slice(0, 7)) ?? dated[0] ?? null;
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
export function summaryOf(sheets: { k: Customer | null; groups: LineGroup[] }[], line: Lines, by: 'line' | 'customer', from: string, to: string): Summary {
  const want = lineSet(line);
  const months: string[] = [];
  for (let d = new Date(`${from.slice(0, 7)}-01T00:00:00Z`); d.toISOString().slice(0, 7) <= to.slice(0, 7); d.setUTCMonth(d.getUTCMonth() + 1)) months.push(d.toISOString().slice(0, 7));
  const rows = new Map<string, Summary['rows'][number]>();
  const total = { months: {} as Record<string, SummaryCell>, total: emptyCell() };
  for (const sh of sheets) for (const g of sh.groups) {
    const l = lineOf(g.line);
    if (outOf(want, l)) continue;
    const key = by === 'line' ? (l ?? '-') : (sh.k ?? '-');
    const label = by === 'line' ? (l ? `Cup${l}` : 'ไม่ระบุไลน์') : (sh.k ? byKey(sh.k).label : 'ไม่ระบุลูกค้า');
    const row = rows.get(key) ?? { key, label, months: {}, days: {}, total: emptyCell() };
    const m = g.day.slice(0, 7);
    addTo((row.months[m] ??= emptyCell()), g); addTo((row.days[g.day] ??= emptyCell()), g); addTo(row.total, g);
    addTo((total.months[m] ??= emptyCell()), g); addTo(total.total, g);
    rows.set(key, row);
  }
  // lines in their order (Cup1 … Cup11, then no line); customers in the order of the buttons
  const order: string[] = by === 'line' ? [...LINES, '-'] : [...CUSTOMER_KEYS, '-'];
  return { by, months, rows: [...rows.values()].sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key)), total };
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
  let sources = await monthSources();
  const months = sources.length > 0;
  if (!months) sources = await customerSources();
  if (!sources.length) throw badRequest('ไม่พบไฟล์กรอกข้อมูลในโฟลเดอร์ "Defect Rate (LNW, OVF)" หรือคอลัมน์ Customer / Date / Line / PD Quantity / LNW / OVF ถูกลบ — ตรวจในหน้าไฟล์ทั้งหมด');
  const spans = await spansOf(sources);
  const span = spanOf(customer ? spans.filter((x) => customerOf(x.customer) === customer) : spans, line);
  const [f, t] = from && to ? [from, to] : defaultPeriod(span, bangkokToday());
  const all = byCustomerKey(await groupsOf(sources, f, t));
  const chosen = all.filter((x) => !customer || x.k === customer);
  const { days, noLine } = sumByDay(chosen.flatMap((x) => x.groups), line);
  const noCustomer = (all.find((x) => x.k === null)?.groups ?? []).reduce((n, g) => n + g.n, 0);
  const byLine = summaryOf(chosen, several ? line : null, 'line', f, t);
  const byCustomer = summaryOf(all, line, 'customer', f, t);
  const one = entryFile(sources, bangkokToday());
  return {
    customer, line: lines.length === 1 ? lines[0] : null, lines: [...lines], from: f, to: t, noLine, noCustomer, span, summary: customer || several ? byLine : byCustomer, byLine, byCustomer,
    fileId: one?.fileId ?? null, sheetId: one?.sheetId ?? null, fileName: one?.fileName ?? null, rows: days,
  };
}

/** what the page shows: the customers and the lines */
export const options = () => ({
  customers: CUSTOMERS.map((c) => ({ key: c.key, label: c.label, note: c.note })),
  lines: LINES.map((l) => ({ line: l, label: `Cup${l}` })),
  oldCup: OLD_CUP,
});
