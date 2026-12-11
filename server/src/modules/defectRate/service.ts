import { q, q1, T } from '../../config/db';
import { logger } from '../../shared/logger';
import { defectByDay, enabled as scaleDbEnabled } from '../netweight/service';

/**
 * Defect Rate (LNW, OVF) of Cup 2 / Cup 3 / Cup 9. The numbers are typed (or pasted from the QC Excel) into the sheets Cup2 / Cup3 / Cup9 of the files
 * "Defect Rate (LNW, OVF) Cup2 / Cup3 / Cup9" (seeds defect_rate_cup2.sql, zz_defect_rate_cups_sheets.sql, zz_defect_rate_cups_split.sql); this only adds the rows of each day together.
 * Cup 3 also has the scale database (netweight): its days and the entered days are added together.
 *   Total defect = LNW + OVF · %LNW = LNW / PD · %Over NW = OVF / PD · %Defect rate = Total / PD · PPM = Total / PD × 1,000,000
 * A sheet is found by its seeded id, or — when the seed was skipped because a file of that name already existed — by file name + sheet name.
 */
export type Cup = '2' | '3' | '9';
/** one file per cup in the folder "Defect Rate (LNW, OVF)": "Defect Rate (LNW, OVF) Cup2" / "… Cup3" / "… Cup9" (before zz_defect_rate_cups_split.sql the three sheets shared the file "Defect Rate (LNW, OVF)") */
export const FILE = { id: '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b201', folder: 'Defect Rate (LNW, OVF)', oneFileName: 'Defect Rate (LNW, OVF)', fileName: (cup: Cup) => `Defect Rate (LNW, OVF) Cup${cup}` };
export const CUPS: Record<Cup, { sheetId: string; sheetName: string }> = {
  '2': { sheetId: '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b202', sheetName: 'Cup2' },
  '3': { sheetId: '2cf9edfa-3a09-57a3-895b-0e5a8fd5e624', sheetName: 'Cup3' },
  '9': { sheetId: '7ca98ae7-f60b-5240-8dd6-09c30c7cc86f', sheetName: 'Cup9' },
};
export const COLS = { date: 'Date', pd: 'PD Quantity', lnw: 'LNW', ovf: 'OVF' };

/** one day; readings = the base of "% of the sampled count": the scale database's readings (Cup 3) + the PD Quantity of the entered rows */
export interface DefectDay { day: string; pd: number; lnw: number; ovf: number; readings: number; src: 'db' | 'entered' | 'both' }
export interface DefectResult {
  cup: Cup; fileId: string | null; sheetId: string | null; rows: DefectDay[];
  /** Cup 3: 'ok' | 'off' (no scale database in .env) | 'error' */
  db: 'ok' | 'off' | 'error' | 'none'; dbMessage: string | null;
}

export async function cupSheet(cup: Cup): Promise<{ sheetId: string; fileId: string } | null> {
  const c = CUPS[cup];
  const r = await q1(
    `SELECT TOP 1 s.sheet_id, s.file_id FROM Sheets s JOIN Files f ON f.file_id = s.file_id
     WHERE f.is_deleted = 0 AND s.is_deleted = 0
       AND (s.sheet_id = @sid OR (f.file_name IN (@f1, @f2) AND s.sheet_name = @s))
     ORDER BY CASE WHEN s.sheet_id = @sid THEN 0 ELSE 1 END, f.created_at`,
    { sid: T.uuid(c.sheetId), f1: FILE.fileName(cup), f2: FILE.oneFileName, s: c.sheetName },
  );
  return r ? { sheetId: String(r.sheet_id).toLowerCase(), fileId: String(r.file_id).toLowerCase() } : null;
}

const addDay = (s: string) => new Date(Date.parse(`${s}T00:00:00Z`) + 86_400_000);

/** the rows typed into the sheet, added up per day (null: the sheet or one of its four columns is not there) */
export async function enteredByDay(cup: Cup, from: string, to: string): Promise<{ fileId: string; sheetId: string; rows: { day: string; pd: number; lnw: number; ovf: number }[] } | null> {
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

/** Days of the scale database (Cup 3, Mars) and of the entered rows added together, oldest first. An entered row has one base (PD Quantity), used for both bases. */
export function mergeDays(
  db: { day: string; pd: number; lnw: number; ovf: number; readings: number }[],
  entered: { day: string; pd: number; lnw: number; ovf: number }[],
): DefectDay[] {
  const m = new Map<string, DefectDay>();
  for (const x of db) m.set(x.day, { day: x.day, pd: x.pd, lnw: x.lnw, ovf: x.ovf, readings: x.readings, src: 'db' });
  for (const x of entered) {
    const cur = m.get(x.day);
    if (!cur) m.set(x.day, { day: x.day, pd: x.pd, lnw: x.lnw, ovf: x.ovf, readings: x.pd, src: 'entered' });
    else { cur.pd += x.pd; cur.lnw += x.lnw; cur.ovf += x.ovf; cur.readings += x.pd; cur.src = 'both'; }
  }
  return [...m.values()].sort((a, b) => a.day.localeCompare(b.day));
}

export async function defectRate(cup: Cup, from: string, to: string): Promise<DefectResult> {
  const entered = await enteredByDay(cup, from, to);
  let db: DefectResult['db'] = 'none';
  let dbMessage: string | null = null;
  let dbRows: { day: string; pd: number; lnw: number; ovf: number; readings: number }[] = [];
  if (cup === '3') {
    if (!scaleDbEnabled()) { db = 'off'; dbMessage = 'ยังไม่ได้ตั้งค่าฐานเครื่องชั่ง — แสดงเฉพาะข้อมูลที่กรอกในตาราง'; }
    else {
      try { dbRows = await defectByDay(from, to, 'Cup 3', 'Mars'); db = 'ok'; }
      catch (e) { db = 'error'; dbMessage = 'อ่านฐานเครื่องชั่งไม่สำเร็จ — แสดงเฉพาะข้อมูลที่กรอกในตาราง'; logger.warn(`defect rate Cup3: scale database failed: ${(e as Error).message}`); }
    }
  }
  return { cup, fileId: entered?.fileId ?? null, sheetId: entered?.sheetId ?? null, rows: mergeDays(dbRows, entered?.rows ?? []), db, dbMessage };
}
