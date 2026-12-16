import { normShift } from './model';
import { num, text, toIsoDate } from './parse';

/**
 * Daily production files of the two plants (form F3PFPF06-2 "DAILY SUMMARY OF PETFOOD FINISHED PRODUCTS"):
 *   PF1  F3PFPF01 dd-mm-yy DS/NS.xlsx  (sheets CUP …, the pouch / TN file also names its sheet CUP)
 *   PF2  F3PFPF06-dd-mm-yy DS/NS.xlsx  (sheets CAN, POUCH)
 * One product = a block of 2 rows (the 2nd, "QC IT", is skipped). Production volume of the day = column E "รับเข้าสโตร์" (CAN IN PUT);
 * "ที่ส่งเข้าโกดัง" (col R) is kept next to it. The DATE is the one in the file name (a person writes it on purpose); the date typed inside the form is
 * sometimes left from the day before, so a difference is only reported. The container type and the plant come from the LINE column (col C).
 */
export interface DailyRow {
  row: number; date: string | null; shift: string | null; sheet: string; lineRaw: string; code: string | null; description: string | null;
  order: string | null; received: number | null; toWarehouse: number | null;
}
export interface DailySheet { name: string; rows: unknown[][] }
export interface DailyParsed { rows: DailyRow[]; sheets: { name: string; used: boolean; note?: string }[]; fileDate: string | null; problems: { sheet: string; row?: number; message: string; value?: string }[] }

const C = { code: 0, desc: 1, line: 2, received: 4, toWh: 17 };
const cellStr = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim();
/** F3PFPF01 02-11-26 DS.xlsx → 2026-11-02 (the date of the file name; the cell inside can be an old copy) */
export function dateOfDailyName(name: string): string | null {
  const m = /(\d{1,2})[-.](\d{1,2})[-.](\d{2,4})/.exec(name.replace(/^F3[A-Z]+\d+/i, ''));      // not the digits of the form code F3PFPF06
  if (!m) return null;
  const y0 = m[3].length === 2 ? 2000 + +m[3] : +m[3];
  const y = y0 > 2500 ? y0 - 543 : y0;
  const mo = +m[2], d = +m[1];
  return mo >= 1 && mo <= 12 && d >= 1 && d <= 31 ? `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}` : null;
}
const shiftOfName = (name: string): string | null => (/\bNS\b/i.test(name) ? 'NS' : /\bDS\b/i.test(name) ? 'DS' : null);
/** the date cell is a datetime, an Excel serial or the text 02.11.2026 / 02/11/2026 */
const dateCell = (v: unknown): string | null => {
  if (v === null || v === undefined || v === '') return null;
  const s = String(v).trim();
  const m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(s.replace(/\s+/g, ''));
  const iso = m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : toIsoDate(v);
  return buddhistToAd(iso);
};
/** a date typed in the Thai (Buddhist) year: 2569-11-02 → 2026-11-02 (the Power BI query of the owner does the same: year > 2500 − 543) */
export const buddhistToAd = (iso: string | null): string | null => (iso && +iso.slice(0, 4) > 2500 ? `${+iso.slice(0, 4) - 543}${iso.slice(4)}` : iso);

export function parseDaily(sheets: DailySheet[], fileName: string): DailyParsed {
  const out: DailyParsed = { rows: [], sheets: [], fileDate: dateOfDailyName(fileName), problems: [] };
  for (const sh of sheets) {
    // a product sheet has the header cell "(CAN IN PUT)" (รับเข้าสโตร์) in the first rows; PO / Sheet1 / Sum Quantity do not
    const head = sh.rows.findIndex((r, i) => i < 20 && r.some((c) => /CAN\s*IN\s*PUT/i.test(cellStr(c))));
    if (head < 0) { out.sheets.push({ name: sh.name, used: false, note: 'ไม่ใช่ชีตยอดผลิต (ไม่มีหัว "CAN IN PUT")' }); continue; }
    out.sheets.push({ name: sh.name, used: true });
    // shift ("DS" / "NS") and date sit in column Q next to the labels กะ (SHIFT) / วันที่ (DATE)
    let shift: string | null = null, date: string | null = null;
    const lineRow = sh.rows.findIndex((r, i) => i < head && r.some((c) => cellStr(c) === 'LINE'));
    for (const r of sh.rows.slice(0, lineRow >= 0 ? lineRow : head)) {
      const label = r.map(cellStr).find((c) => /^(กะ|วันที่)\s*\(/.test(c)) ?? '';
      const val = r.slice(12).find((c) => c !== null && String(c).trim() !== '' && !/^(กะ|วันที่)\s*\(/.test(cellStr(c)));
      if (/SHIFT/i.test(label) && val !== undefined) shift = normShift(val);
      else if (/DATE|วันที่/i.test(label) && val !== undefined) date = dateCell(val);
    }
    shift = shift ?? shiftOfName(fileName);
    if (!date) out.problems.push({ sheet: sh.name, message: 'อ่านวันที่ในชีตไม่ได้', value: out.fileDate ?? '(ไม่มี)' });
    else if (out.fileDate && date !== out.fileDate) out.problems.push({ sheet: sh.name, message: 'วันที่ในชีตไม่ตรงกับวันที่ในชื่อไฟล์ — ใช้วันที่ในชื่อไฟล์ (อาจลืมแก้วันที่ในแบบฟอร์ม)', value: `ชีต ${date} / ชื่อไฟล์ ${out.fileDate}` });
    // the order column: "Production Order" in the header (absent in some CAN sheets)
    let orderCol = -1;
    for (const r of sh.rows.slice(0, head + 1)) r.forEach((c, i) => { if (/Production\s*Order/i.test(cellStr(c))) orderCol = i; });
    for (let i = head + 1; i < sh.rows.length; i++) {
      const r = sh.rows[i];
      const lineRaw = cellStr(r[C.line]);
      if (!lineRaw) continue;                                                          // 2nd row of a block ("QC IT"), blank rows, totals
      if (/QC\s*IT/i.test(cellStr(r[C.desc]))) continue;
      const rec = r[C.received];
      const received = num(rec);
      if (received === null) {
        if (cellStr(rec) && cellStr(rec) !== '-') out.problems.push({ sheet: sh.name, row: i + 1, message: 'รับเข้าสโตร์ ไม่ใช่ตัวเลข — ไม่นับ', value: cellStr(rec) });
        continue;
      }
      out.rows.push({
        row: i, date: out.fileDate ?? date, shift, sheet: sh.name, lineRaw, code: text(r[C.code]), description: text(r[C.desc]),
        order: orderCol >= 0 ? text(r[orderCol]) : null, received, toWarehouse: num(r[C.toWh]),
      });
    }
  }
  return out;
}

/** which sheet name gives which line hint ("CUP" → Cup1 for a line written as 1) */
export const sheetLineHint = (sheet: string): string[] => (/CAN/i.test(sheet) ? ['Can'] : /CUP/i.test(sheet) ? ['Cup', 'Auto'] : ['Auto', 'Pouch']);
