import { q, q1, T } from '../../config/db';
import { badRequest } from '../../shared/http';
import { defectByDayLong, enabled as scaleDbEnabled } from '../netweight/service';

/**
 * Defect Rate (LNW, OVF) dashboard: pick a customer, then one of its production lines (Cup1 … Cup11).
 *   customers: Soup Cup (Sharejoy, Spread, Warw) · Appetizer · Selection · Greenies · Nutro · Trio
 *   data of a customer + line = the rows typed into the sheet CupN of the file "Defect Rate (LNW, OVF) CupN" (one file per line) whose customer is that
 *   customer, added up per day. A line makes several customers' products, so each row's customer comes from its column "ลูกค้า" (free text such as
 *   "Mars-Sharejoy EU", "Mars Appetzer USA": customerOfText); a row that names only a country ("Mars EU") belongs to the main customer of the line
 *   (MAIN_OF), and a row of a line with no main customer yet belongs to nobody (counted in `unassigned` so the page can say so);
 *   one exception, SCALE_DB: Appetizer + Cup3 reads the scale database (netweight) only, never the typed table.
 * Which lines a customer has is LINES_OF below (for now every customer has every line — the owner will say later which line belongs to whom;
 * change it here only: the page reads it from GET /api/defect-rate/options).
 *   Total defect = LNW + OVF · %LNW = LNW / PD · %Over NW = OVF / PD · %Defect rate = Total / PD · PPM = Total / PD × 1,000,000
 * A sheet is found by its seeded id, or — when the seed was skipped because a file of that name already existed — by file name + sheet name.
 */
export const LINES = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11'] as const;
export type Line = (typeof LINES)[number];
export const CUSTOMERS = [
  { key: 'soup', label: 'Soup Cup', note: 'Sharejoy, Spread, Warw' },
  { key: 'appetizer', label: 'Appetizer', note: '' },
  { key: 'selection', label: 'Selection', note: '' },
  { key: 'greenies', label: 'Greenies', note: '' },
  { key: 'nutro', label: 'Nutro', note: '' },
  { key: 'trio', label: 'Trio', note: '' },
] as const;
export type Customer = (typeof CUSTOMERS)[number]['key'];
export const CUSTOMER_KEYS = CUSTOMERS.map((c) => c.key) as [Customer, ...Customer[]];
/** the lines of each customer (in the order of the dropdown) */
export const LINES_OF: Record<Customer, readonly Line[]> = {
  soup: LINES, appetizer: LINES, selection: LINES, greenies: LINES, nutro: LINES, trio: LINES,
};
/** the main customer of a line: rows whose "ลูกค้า" names no customer go there (the owner will give the other lines) */
export const MAIN_OF: Partial<Record<Line, Customer>> = { '2': 'soup', '3': 'soup', '9': 'appetizer' };

/** the customer named in the free text of the column "ลูกค้า" (typos of the QC file included: Sharejyo, Appetzer, Marm …), or null */
export function customerOfText(text: string | null | undefined): Customer | null {
  const t = String(text ?? '').toLowerCase().replace(/\s+/g, ' ');
  if (/app?e?t[ie]?[sz]e?r|appet/.test(t)) return 'appetizer';
  if (/select/.test(t)) return 'selection';
  if (/green/.test(t)) return 'greenies';
  if (/nutr?o/.test(t)) return 'nutro';
  if (/\btrio\b/.test(t)) return 'trio';
  if (/share|sharejyo|spread|spead|warm|marm|soup/.test(t)) return 'soup';
  return null;
}
export const customerOfRow = (text: string | null | undefined, line: Line): Customer | null => customerOfText(text) ?? MAIN_OF[line] ?? null;

/** customer + line read from the scale database: [line on the scale database, customer name prefix there] */
export const SCALE_DB: Partial<Record<Customer, Partial<Record<Line, [string, string]>>>> = { appetizer: { '3': ['Cup 3', 'Mars'] } };
export const scaleOf = (c: Customer, l: Line) => SCALE_DB[c]?.[l] ?? null;

/** the links of the old dashboard (?cup=2 | 3 | 3wh | 9 | 10 | 11) */
export const OLD_CUP: Record<string, { customer: Customer; line: Line }> = {
  '2': { customer: 'soup', line: '2' }, '3wh': { customer: 'soup', line: '3' }, '3': { customer: 'appetizer', line: '3' },
  '9': { customer: 'appetizer', line: '9' }, '10': { customer: 'soup', line: '10' }, '11': { customer: 'soup', line: '11' },
};

/**
 * one file per line in the folder "Defect Rate (LNW, OVF)": "Defect Rate (LNW, OVF) CupN" (zz_defect_rate_lines_v4.sql).
 * Older names are still recognised: "… Cup2 Sharejoy" etc. (zz_defect_rate_cups_v3_names.sql) and "Defect Rate (LNW, OVF)" (the sheets once shared one file)
 */
export const FILE = {
  id: '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b201', folder: 'Defect Rate (LNW, OVF)', oneFileName: 'Defect Rate (LNW, OVF)',
  fileName: (line: Line) => `Defect Rate (LNW, OVF) Cup${line}`,
};
/** names the v3 seed gave (only these lines had one) */
export const V3_FILE_NAME: Partial<Record<Line, string>> = {
  '2': 'Defect Rate (LNW, OVF) Cup2 Sharejoy', '3': 'Defect Rate (LNW, OVF) Cup3 Sharejoy', '9': 'Defect Rate (LNW, OVF) Cup9 Appetizer',
  '10': 'Defect Rate (LNW, OVF) Cup10 Nuto-Selection', '11': 'Defect Rate (LNW, OVF) Cup11 Nuto-Selection',
};
export const SHEETS: Record<Line, { sheetId: string; fileId: string }> = {
  '1': { fileId: '008c0703-cd72-5d7a-a79a-c6ddf3b95792', sheetId: '4d70fe6b-ebc5-586a-8fc8-9eb719ad55e5' },
  '2': { fileId: '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b201', sheetId: '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b202' },
  '3': { fileId: '4328b8c3-1ac2-568f-9958-e0cc2a8b6685', sheetId: '2cf9edfa-3a09-57a3-895b-0e5a8fd5e624' },
  '4': { fileId: '840cf0cd-1fe8-5d3b-bbf5-1fb69149c42b', sheetId: 'b32b6c83-1304-52b3-9a6e-694772012717' },
  '5': { fileId: 'b13a30df-66cc-5640-b64b-483d10d8d286', sheetId: 'ff3300e1-cf67-57ad-80e6-003012a3c770' },
  '6': { fileId: '96621111-c159-5a82-9fca-cb1622470c0b', sheetId: '25883b2a-111e-543d-94c5-23e89a0ad943' },
  '7': { fileId: '5e84eefe-e46f-5dec-9203-7594fb2da49a', sheetId: 'adb98d39-4a45-5578-89ab-2ac148d485b9' },
  '8': { fileId: 'f7231216-20ac-58e4-b430-a9be030746e6', sheetId: '5cb2b368-6e19-54fe-854d-5c2b3a814636' },
  '9': { fileId: '3e6d6487-79e1-5b17-a621-c19ed0f16bf8', sheetId: '7ca98ae7-f60b-5240-8dd6-09c30c7cc86f' },
  '10': { fileId: '2839b24f-85d8-51a2-9c40-04a954ed6597', sheetId: 'e1f93e17-e9ee-58bb-a36c-138602a595d2' },
  '11': { fileId: 'ece1b4f9-ea34-5bfa-8928-b394850ffecc', sheetId: '1079f3ae-f096-585d-a324-69608873d2b7' },
};
export const sheetName = (line: Line) => `Cup${line}`;
export const COLS = { date: 'Date', pd: 'PD Quantity', lnw: 'LNW', ovf: 'OVF', customer: 'ลูกค้า' };

/** one day; readings = the base of "% of the sampled count" (scale database: the readings; typed rows: the PD Quantity) */
export interface DefectDay { day: string; pd: number; lnw: number; ovf: number; readings: number; src: 'db' | 'entered' }
export interface DefectResult { customer: Customer; line: Line; source: 'db' | 'entered'; unassigned: number; fileId: string | null; sheetId: string | null; rows: DefectDay[] }

export async function lineSheet(line: Line): Promise<{ sheetId: string; fileId: string } | null> {
  const r = await q1(
    `SELECT TOP 1 s.sheet_id, s.file_id FROM Sheets s JOIN Files f ON f.file_id = s.file_id
     WHERE f.is_deleted = 0 AND s.is_deleted = 0
       AND (s.sheet_id = @sid OR (f.file_name IN (@f1, @f2, @f3) AND s.sheet_name = @s))
     ORDER BY CASE WHEN s.sheet_id = @sid THEN 0 ELSE 1 END, f.created_at`,
    { sid: T.uuid(SHEETS[line].sheetId), f1: FILE.fileName(line), f2: V3_FILE_NAME[line] ?? FILE.fileName(line), f3: FILE.oneFileName, s: sheetName(line) },
  );
  return r ? { sheetId: String(r.sheet_id).toLowerCase(), fileId: String(r.file_id).toLowerCase() } : null;
}

const addDay = (s: string) => new Date(Date.parse(`${s}T00:00:00Z`) + 86_400_000);

/** the rows typed into the sheet of the line that belong to the customer, added up per day (null: the sheet or one of its four number columns is not there) */
export async function enteredByDay(customer: Customer, line: Line, from: string, to: string): Promise<{ fileId: string; sheetId: string; unassigned: number; rows: { day: string; pd: number; lnw: number; ovf: number }[] } | null> {
  const sheet = await lineSheet(line);
  if (!sheet) return null;
  const { sheetId, fileId } = sheet;
  const cols = await q(`SELECT column_id, column_name FROM Columns WHERE sheet_id = @s AND is_deleted = 0`, { s: T.uuid(sheetId) });
  const id = (name: string) => {
    const c = cols.find((x: any) => String(x.column_name).trim() === name);
    return c ? T.uuid(String(c.column_id)) : null;
  };
  const cd = id(COLS.date), cp = id(COLS.pd), cl = id(COLS.lnw), co = id(COLS.ovf);
  if (!cd || !cp || !cl || !co) return null;
  // no "ลูกค้า" column: every row is the line's main customer's (a NULL id joins nothing)
  const cc = id(COLS.customer) ?? T.uuid('00000000-0000-0000-0000-000000000000');
  // Cells.value_int / value_float: a pasted "2,630.0" may be stored either way, so take whichever is filled
  const rows = await q(
    `SELECT CONVERT(varchar(10), d.value_date, 23) AS day, LTRIM(RTRIM(CAST(c.value_text AS NVARCHAR(400)))) AS cust,
            SUM(COALESCE(p.value_int, p.value_float, 0)) AS pd,
            SUM(COALESCE(l.value_int, l.value_float, 0)) AS lnw,
            SUM(COALESCE(o.value_int, o.value_float, 0)) AS ovf,
            COUNT(*) AS n
     FROM Rows r
     JOIN Cells d ON d.row_id = r.row_id AND d.column_id = @cd
     LEFT JOIN Cells p ON p.row_id = r.row_id AND p.column_id = @cp
     LEFT JOIN Cells l ON l.row_id = r.row_id AND l.column_id = @cl
     LEFT JOIN Cells o ON o.row_id = r.row_id AND o.column_id = @co
     LEFT JOIN Cells c ON c.row_id = r.row_id AND c.column_id = @cc
     WHERE r.sheet_id = @s AND r.is_deleted = 0 AND d.value_date >= @from AND d.value_date < @to
     GROUP BY CONVERT(varchar(10), d.value_date, 23), LTRIM(RTRIM(CAST(c.value_text AS NVARCHAR(400))))`,
    { s: T.uuid(sheetId), cd, cp, cl, co, cc, from: T.dt(new Date(`${from}T00:00:00Z`)), to: T.dt(addDay(to)) },
  );
  const { days, unassigned } = sumForCustomer(rows.map((x: any) => ({ day: String(x.day), cust: x.cust == null ? null : String(x.cust), pd: Number(x.pd), lnw: Number(x.lnw), ovf: Number(x.ovf), n: Number(x.n) })), customer, line);
  return { fileId, sheetId, unassigned, rows: days };
}

/** add up the (day, customer text) groups of the customer per day; unassigned = rows that belong to no customer */
export function sumForCustomer(groups: { day: string; cust: string | null; pd: number; lnw: number; ovf: number; n: number }[], customer: Customer, line: Line) {
  const byDay = new Map<string, { day: string; pd: number; lnw: number; ovf: number }>();
  let unassigned = 0;
  for (const g of groups) {
    const c = customerOfRow(g.cust, line);
    if (!c) { unassigned += g.n; continue; }
    if (c !== customer) continue;
    const d = byDay.get(g.day) ?? { day: g.day, pd: 0, lnw: 0, ovf: 0 };
    d.pd += g.pd; d.lnw += g.lnw; d.ovf += g.ovf;
    byDay.set(g.day, d);
  }
  return { days: [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day)), unassigned };
}

export async function defectRate(customer: Customer, line: Line, from: string, to: string): Promise<DefectResult> {
  const scale = scaleOf(customer, line);
  if (scale) {
    if (!scaleDbEnabled()) throw badRequest('ยังไม่ได้ตั้งค่าฐานเครื่องชั่ง — ติดต่อผู้ดูแลระบบ');
    const rows = await defectByDayLong(from, to, scale[0], scale[1]);
    return { customer, line, source: 'db', unassigned: 0, fileId: null, sheetId: null, rows: rows.map((x) => ({ ...x, src: 'db' as const })) };
  }
  const entered = await enteredByDay(customer, line, from, to);
  if (!entered) throw badRequest(`ไม่พบชีต ${sheetName(line)} ในไฟล์ "${FILE.fileName(line)}" หรือคอลัมน์ Date / PD Quantity / LNW / OVF ถูกลบ — ตรวจในหน้าไฟล์ทั้งหมด`);
  return { customer, line, source: 'entered', unassigned: entered.unassigned, fileId: entered.fileId, sheetId: entered.sheetId, rows: entered.rows.map((x) => ({ ...x, readings: x.pd, src: 'entered' as const })) };
}

/** what the page shows: the customers with their lines, which ones read the scale database, and the old ?cup= links */
export const options = () => ({
  customers: CUSTOMERS.map((c) => ({
    ...c, lines: LINES_OF[c.key].map((l) => ({ line: l, label: `Cup${l}`, source: scaleOf(c.key, l) ? 'db' : 'entered', fileName: FILE.fileName(l), main: MAIN_OF[l] === c.key })),
  })),
  oldCup: OLD_CUP,
});
