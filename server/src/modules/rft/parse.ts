import * as XLSX from 'xlsx';
import { normPlant, normShift, normYN, pkgOfMaterial } from './model';

/** Excel readers for the four layouts the factory already uses. They return plain rows (ISO dates), nothing is written here. */

export interface IrLineRow {
  /** 0-based index in the sheet's rows (the checker turns it into the Excel row number) */ row: number;
  nrft: 'Y' | 'N' | null; docCode: string | null; market: string | null; irNo: string | null; plant: string | null;
  prodDate: string | null; prodShift: string | null; reportDate: string | null; reportShift: string | null; checkpoint: string | null;
  productCode: string | null; shotCode: string | null; holdQty: number | null; nrftQty: number | null; line: string | null;
  problem: string | null; detail: string | null; cause: string | null; status: string | null; pkg: string | null;
}
export interface IrWhRow {
  row: number;
  nrft: 'Y' | 'N' | null; plant: string | null; reportDate: string | null; reportShift: string | null; packingLine: string | null;
  order: string | null; batch: string | null; prodDate: string | null; prodShift: string | null; pkgText: string | null; productCode: string | null;
  line: string | null; customer: string | null; brand: string | null; problem: string | null; detail: string | null;
  rework: number | null; disposition: string | null; irNo: string | null; pkg: string | null;
}
export interface SapRow {
  row: number;
  postingDate: string | null; entryDate: string | null; movementType: number | null; materialDoc: string | null; order: string | null;
  material: string | null; description: string | null; batch: string | null; quantity: number | null; unit: string | null;
  storageLocation: string | null; line: string | null; shift: string | null; plant: string | null; pkg: string | null;
}

const pad = (n: number) => String(n).padStart(2, '0');
export function toIsoDate(v: unknown): string | null {
  if (v === null || v === undefined || v === '') return null;
  if (v instanceof Date) return isNaN(+v) ? null : `${v.getUTCFullYear()}-${pad(v.getUTCMonth() + 1)}-${pad(v.getUTCDate())}`;
  if (typeof v === 'number') {                     // Excel serial
    const d = XLSX.SSF.parse_date_code(v);
    return d ? `${d.y}-${pad(d.m)}-${pad(d.d)}` : null;
  }
  const s = String(v).trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);   // dd/mm/yyyy
  if (m) return `${m[3]}-${pad(+m[2])}-${pad(+m[1])}`;
  return null;
}
export const text = (v: unknown): string | null => { const s = v === null || v === undefined ? '' : String(v).replace(/\s+/g, ' ').trim(); return s || null; };
export const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(String(v).replace(/,/g, '').trim());
  return Number.isFinite(n) ? n : null;
};
export const key = (h: unknown) => String(h ?? '').replace(/\s+/g, '').toLowerCase();

/** every sheet of a workbook as rows (the checker looks at all of them; the plain parsers use the first) */
export function readSheets(buf: Buffer): { name: string; rows: unknown[][]; firstRow: number }[] {
  const wb = XLSX.read(buf, { type: 'buffer', cellDates: true, dense: false });
  return wb.SheetNames.map((name) => {
    const ws = wb.Sheets[name];
    const firstRow = ws['!ref'] ? XLSX.utils.decode_range(ws['!ref']).s.r : 0;      // Excel row of rows[0] = firstRow + 1
    return { name, firstRow, rows: XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: null, blankrows: true }) };
  });
}
const sheetRows = (buf: Buffer): unknown[][] => readSheets(buf)[0]?.rows ?? [];
/** Finds the first row that holds every wanted header (Excel logs have blank leading rows / columns) */
export function headerIndex(rows: unknown[][], must: string[]): { row: number; col: Map<string, number> } {
  for (let r = 0; r < Math.min(rows.length, 30); r++) {
    const col = new Map<string, number>();
    rows[r].forEach((h, i) => { const k = key(h); if (k && !col.has(k)) col.set(k, i); });
    if (must.every((m) => [...col.keys()].some((k) => k.includes(key(m))))) return { row: r, col };
  }
  throw new Error(`ไม่พบหัวตาราง: ${must.join(', ')}`);
}
export const pick = (row: unknown[], col: Map<string, number>, ...names: string[]): unknown => {
  for (const n of names) { const i = col.get(key(n)); if (i !== undefined) return row[i]; }
  return undefined;
};

/** NRFT2026-xx-PF1/PF2.xlsx — the 2nd line under the header ("กันของ" / "(NRFT)") belongs to the quantity columns */
export const parseIrLine = (buf: Buffer, pkgTable?: Record<string, string>): IrLineRow[] => parseIrLineRows(sheetRows(buf), pkgTable);
export function parseIrLineRows(rows: unknown[][], pkgTable?: Record<string, string>): IrLineRow[] {
  const { row: h, col } = headerIndex(rows, ['หมายเลข IR', 'วันผลิต']);
  const qtyCols = [...col.entries()].filter(([k]) => k.startsWith('จำนวน')).map(([, i]) => i).sort((a, b) => a - b);
  const [holdI, nrftI] = [qtyCols[0], qtyCols[1]];
  const out: IrLineRow[] = [];
  for (const [ri, r] of rows.slice(h + 1).entries()) {
    const row = h + 1 + ri;
    const irNo = text(pick(r, col, 'หมายเลข IR')) ?? text(pick(r, col, 'หมายเลข IR เดิม'));
    const nrft = normYN(pick(r, col, 'NRFT?'));
    if (!irNo && !nrft) continue;                   // blank / sub-header line
    const code = text(pick(r, col, 'โค๊ตผลิตภัณฑ์*', 'โค๊ตผลิตภัณฑ์'));
    out.push({
      row, nrft, docCode: text(pick(r, col, 'รหัสเอกสาร')), market: text(pick(r, col, 'ตลาด')), irNo,
      plant: normPlant(pick(r, col, 'โรง')), prodDate: toIsoDate(pick(r, col, 'วันผลิต')), prodShift: normShift(pick(r, col, 'กะผลิต')),
      reportDate: toIsoDate(pick(r, col, 'วันรายงาน')), reportShift: normShift(pick(r, col, 'กะรายงาน')), checkpoint: text(pick(r, col, 'จุดตรวจสอบ')),
      productCode: code, shotCode: text(pick(r, col, 'Shot Code')),
      holdQty: holdI === undefined ? null : num(r[holdI]), nrftQty: nrftI === undefined ? null : num(r[nrftI]),
      line: text(pick(r, col, 'ไลน์')), problem: text(pick(r, col, 'ปัญหา')), detail: text(pick(r, col, 'รายละเอียดของปัญหา')),
      cause: text(pick(r, col, 'สาเหตุของปัญหา')), status: text(pick(r, col, 'Status')),
      pkg: code ? pkgOfMaterial(code, pkgTable) : null,
    });
  }
  return out;
}

/** IR-PDyyyy-mm-หลุดไป WH.xlsx (ปิดฉลาก) and NRFTyyyy-mm-WH.xlsx (Load) share one layout; blank leading lines are skipped */
export const parseIrWh = (buf: Buffer, pkgTable?: Record<string, string>): IrWhRow[] => parseIrWhRows(sheetRows(buf), pkgTable);
export function parseIrWhRows(rows: unknown[][], pkgTable?: Record<string, string>): IrWhRow[] {
  const { row: h, col } = headerIndex(rows, ['จำนวน Rework', 'หมายเลข IR#']);
  const f = (r: unknown[], name: string) => pick(r, col, ...[...col.keys()].filter((k) => k.includes(key(name))));
  const out: IrWhRow[] = [];
  for (const [ri, r] of rows.slice(h + 1).entries()) {
    const row = h + 1 + ri;
    const irNo = text(f(r, 'หมายเลขIR#'));
    const nrft = normYN(f(r, 'NRFT?'));
    if (!irNo && !nrft) continue;
    const code = text(f(r, 'โค๊ตผลิตภัณฑ์'));
    out.push({
      row, nrft, plant: normPlant(f(r, 'โรงผลิต')), reportDate: toIsoDate(f(r, 'วันที่ออกรายงาน')), reportShift: normShift(f(r, 'กะที่ออกรายงาน')),
      packingLine: text(f(r, 'PACKINGLINE')), order: text(f(r, 'ORDER')), batch: text(f(r, '(Batchcode)')),
      prodDate: toIsoDate(f(r, 'วันผลิต')), prodShift: normShift(f(r, 'กะที่ผลิต')), pkgText: text(f(r, 'ชนิดบรรจุภัณฑ์')), productCode: code,
      line: text(f(r, 'ไลน์ผลิต')), customer: text(f(r, 'ลูกค้า')), brand: text(f(r, 'BRAND')), problem: text(f(r, 'ปัญหา(')),
      detail: text(f(r, 'รายละเอียด(')), rework: num(f(r, 'จำนวนRework')), disposition: text(f(r, 'สถานะ/การตัดสินใจ')), irNo,
      pkg: code ? pkgOfMaterial(code, pkgTable) : null,
    });
  }
  return out;
}

/** Product Quantityyyyy-mm-SAP.xlsx (SAP export + the helper columns the factory adds: digit 6 (Line), Shift, PKG, Plant) */
export const parseSap = (buf: Buffer, pkgTable?: Record<string, string>): SapRow[] => parseSapRows(sheetRows(buf), pkgTable);
export function parseSapRows(rows: unknown[][], pkgTable?: Record<string, string>): SapRow[] {
  const { row: h, col } = headerIndex(rows, ['Posting Date', 'Material', 'Quantity']);
  const out: SapRow[] = [];
  for (const [ri, r] of rows.slice(h + 1).entries()) {
    const row = h + 1 + ri;
    const posting = toIsoDate(pick(r, col, 'Posting Date'));
    const quantity = num(pick(r, col, 'Quantity'));
    if (!posting || quantity === null) continue;
    const material = text(pick(r, col, 'Material'));
    const pkg = text(pick(r, col, 'PKG', 'PKG3')) ?? (material ? pkgOfMaterial(material, pkgTable) : null);
    out.push({
      row, postingDate: posting, entryDate: toIsoDate(pick(r, col, 'Entry Date')), movementType: num(pick(r, col, 'Movement type')),
      materialDoc: text(pick(r, col, 'Material Document')), order: text(pick(r, col, 'Order')), material,
      description: text(pick(r, col, 'Material description')), batch: text(pick(r, col, 'Batch')), quantity,
      unit: text(pick(r, col, 'Base Unit of Measure')), storageLocation: text(pick(r, col, 'Storage location')),
      line: text(pick(r, col, 'digit 6 (Line)')), shift: normShift(pick(r, col, 'Shift')), plant: normPlant(pick(r, col, 'Plant', 'Plant2')), pkg,
    });
  }
  return out;
}

/** yyyy / MM of an NRFT-style file name (NRFT2026-10-PF1.xlsx, NRFT24-2-PF2 01-29 Feb.xlsx, Product Quantity2026-11-SAP.xlsx, IR-PD2025-09-…) */
export function periodOfFileName(name: string): { year: number; month: number } | null {
  const m = /(?:NRFT|Quantity|IR-PD|IR\s*ปิดฉลาก|IR\s*Load|IR\s*LINE\s*PF[12]|ยอดผลิตรายวัน)\s*(\d{2,4})-(\d{1,2})(?!\d)/i.exec(name);
  if (!m) return null;
  const y = m[1].length === 2 ? 2000 + +m[1] : +m[1];
  const mo = +m[2];
  return mo >= 1 && mo <= 12 ? { year: y, month: mo } : null;
}
