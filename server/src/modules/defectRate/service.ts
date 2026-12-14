import { q, q1, T } from '../../config/db';
import { badRequest } from '../../shared/http';
import { defectByDay, enabled as scaleDbEnabled } from '../netweight/service';

/**
 * Defect Rate (LNW, OVF) dashboards. Six views:
 *   '2'   Cup2 Sharejoy         — rows typed into the sheet Cup2 of the file "Defect Rate (LNW, OVF) Cup2 Sharejoy"
 *   '3wh' Cup3 Sharejoy         — rows typed into the sheet Cup3 of the file "Defect Rate (LNW, OVF) Cup3 Sharejoy" only (never the scale database)
 *   '3'   Cup3 Appetizer        — the scale database only (netweight), never the typed table
 *   '9'   Cup9 Appetizer        — rows typed into the sheet Cup9
 *   '10'  Cup10 Nuto/Selection  — rows typed into the sheet Cup10
 *   '11'  Cup11 Nuto/Selection  — rows typed into the sheet Cup11
 * (the URL values stay '3' / '3wh' as before, so saved links keep working)
 * Typed rows of the same day are added together.
 *   Total defect = LNW + OVF · %LNW = LNW / PD · %Over NW = OVF / PD · %Defect rate = Total / PD · PPM = Total / PD × 1,000,000
 * A sheet is found by its seeded id, or — when the seed was skipped because a file of that name already existed — by file name + sheet name.
 */
export const CUP_VALUES = ['2', '3', '3wh', '9', '10', '11'] as const;
export type Cup = (typeof CUP_VALUES)[number];
/** the cups that have a data-entry sheet */
export type SheetCup = '2' | '3' | '9' | '10' | '11';
export const sheetCupOf = (cup: Cup): SheetCup | null => (cup === '3' ? null : cup === '3wh' ? '3' : cup);
/** the name shown on the dashboard */
export const LABEL: Record<Cup, string> = { '2': 'Cup2 Sharejoy', '3wh': 'Cup3 Sharejoy', '3': 'Cup3 Appetizer', '9': 'Cup9 Appetizer', '10': 'Cup10 Nuto/Selection', '11': 'Cup11 Nuto/Selection' };
/**
 * one file per cup in the folder "Defect Rate (LNW, OVF)": "Defect Rate (LNW, OVF) Cup2 Sharejoy" / "… Cup3 Sharejoy" / "… Cup9 Appetizer" /
 * "… Cup10 Nuto-Selection" / "… Cup11 Nuto-Selection" (zz_defect_rate_cups_v3_names.sql). Older names are still recognised: "… CupN" (before v3) and
 * "Defect Rate (LNW, OVF)" (before zz_defect_rate_cups_split.sql the sheets shared one file)
 */
export const FILE = {
  id: '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b201', folder: 'Defect Rate (LNW, OVF)', oneFileName: 'Defect Rate (LNW, OVF)',
  fileName: (cup: SheetCup) => `Defect Rate (LNW, OVF) Cup${cup} ${CUPS[cup].product}`,
  oldFileName: (cup: SheetCup) => `Defect Rate (LNW, OVF) Cup${cup}`,
};
export const CUPS: Record<SheetCup, { sheetId: string; sheetName: string; product: string }> = {
  '2': { sheetId: '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b202', sheetName: 'Cup2', product: 'Sharejoy' },
  '3': { sheetId: '2cf9edfa-3a09-57a3-895b-0e5a8fd5e624', sheetName: 'Cup3', product: 'Sharejoy' },
  '9': { sheetId: '7ca98ae7-f60b-5240-8dd6-09c30c7cc86f', sheetName: 'Cup9', product: 'Appetizer' },
  '10': { sheetId: 'e1f93e17-e9ee-58bb-a36c-138602a595d2', sheetName: 'Cup10', product: 'Nuto-Selection' },
  '11': { sheetId: '1079f3ae-f096-585d-a324-69608873d2b7', sheetName: 'Cup11', product: 'Nuto-Selection' },
};
export const COLS = { date: 'Date', pd: 'PD Quantity', lnw: 'LNW', ovf: 'OVF' };

/** one day; readings = the base of "% of the sampled count" (scale database: the readings; typed rows: the PD Quantity) */
export interface DefectDay { day: string; pd: number; lnw: number; ovf: number; readings: number; src: 'db' | 'entered' }
export interface DefectResult { cup: Cup; fileId: string | null; sheetId: string | null; rows: DefectDay[] }

export async function cupSheet(cup: SheetCup): Promise<{ sheetId: string; fileId: string } | null> {
  const c = CUPS[cup];
  const r = await q1(
    `SELECT TOP 1 s.sheet_id, s.file_id FROM Sheets s JOIN Files f ON f.file_id = s.file_id
     WHERE f.is_deleted = 0 AND s.is_deleted = 0
       AND (s.sheet_id = @sid OR (f.file_name IN (@f1, @f2, @f3) AND s.sheet_name = @s))
     ORDER BY CASE WHEN s.sheet_id = @sid THEN 0 ELSE 1 END, f.created_at`,
    { sid: T.uuid(c.sheetId), f1: FILE.fileName(cup), f2: FILE.oldFileName(cup), f3: FILE.oneFileName, s: c.sheetName },
  );
  return r ? { sheetId: String(r.sheet_id).toLowerCase(), fileId: String(r.file_id).toLowerCase() } : null;
}

const addDay = (s: string) => new Date(Date.parse(`${s}T00:00:00Z`) + 86_400_000);

/** the rows typed into the sheet, added up per day (null: the sheet or one of its four columns is not there) */
export async function enteredByDay(cup: SheetCup, from: string, to: string): Promise<{ fileId: string; sheetId: string; rows: { day: string; pd: number; lnw: number; ovf: number }[] } | null> {
  const sheet = await cupSheet(cup);
  if (!sheet) return null;
  const { sheetId, fileId } = sheet;
  const cols = await q(`SELECT column_id, column_name FROM Columns WHERE sheet_id = @s AND is_deleted = 0`, { s: T.uuid(sheetId) });
  const id = (name: string) => {
    const c = cols.find((x: any) => String(x.column_name).trim() === name);
    return c ? T.uuid(String(c.column_id)) : null;
  };
  const cd = id(COLS.date), cp = id(COLS.pd), cl = id(COLS.lnw), co = id(COLS.ovf);
  if (!cd || !cp || !cl || !co) return null;
  // Cells.value_int / value_float: a pasted "2,630.0" may be stored either way, so take whichever is filled
  const rows = await q(
    `SELECT CONVERT(varchar(10), d.value_date, 23) AS day,
            SUM(COALESCE(p.value_int, p.value_float, 0)) AS pd,
            SUM(COALESCE(l.value_int, l.value_float, 0)) AS lnw,
            SUM(COALESCE(o.value_int, o.value_float, 0)) AS ovf
     FROM Rows r
     JOIN Cells d ON d.row_id = r.row_id AND d.column_id = @cd
     LEFT JOIN Cells p ON p.row_id = r.row_id AND p.column_id = @cp
     LEFT JOIN Cells l ON l.row_id = r.row_id AND l.column_id = @cl
     LEFT JOIN Cells o ON o.row_id = r.row_id AND o.column_id = @co
     WHERE r.sheet_id = @s AND r.is_deleted = 0 AND d.value_date >= @from AND d.value_date < @to
     GROUP BY CONVERT(varchar(10), d.value_date, 23)
     ORDER BY 1`,
    { s: T.uuid(sheetId), cd, cp, cl, co, from: T.dt(new Date(`${from}T00:00:00Z`)), to: T.dt(addDay(to)) },
  );
  return { fileId, sheetId, rows: rows.map((x: any) => ({ day: String(x.day), pd: Number(x.pd), lnw: Number(x.lnw), ovf: Number(x.ovf) })) };
}

export async function defectRate(cup: Cup, from: string, to: string): Promise<DefectResult> {
  const sc = sheetCupOf(cup);
  if (!sc) {
    // Cup3 Appetizer: the scale database only
    if (!scaleDbEnabled()) throw badRequest('ยังไม่ได้ตั้งค่าฐานเครื่องชั่ง — ติดต่อผู้ดูแลระบบ');
    const rows = await defectByDay(from, to, 'Cup 3', 'Mars');
    return { cup, fileId: null, sheetId: null, rows: rows.map((x) => ({ ...x, src: 'db' as const })) };
  }
  const entered = await enteredByDay(sc, from, to);
  if (!entered) throw badRequest(`ไม่พบชีต Cup${sc} ในไฟล์ "${FILE.fileName(sc)}" (${LABEL[cup]}) หรือคอลัมน์ Date / PD Quantity / LNW / OVF ถูกลบ — ตรวจในหน้าไฟล์ทั้งหมด`);
  return { cup, fileId: entered.fileId, sheetId: entered.sheetId, rows: entered.rows.map((x) => ({ ...x, readings: x.pd, src: 'entered' as const })) };
}
