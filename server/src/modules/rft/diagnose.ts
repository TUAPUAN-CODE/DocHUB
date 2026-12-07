import { LineRegistry } from './lines';
import {
  headerIndex, IrLineRow, IrWhRow, key, parseIrLineRows, parseIrWhRows, parseSapRows, periodOfFileName, pick, readSheets, SapRow, toIsoDate,
} from './parse';

/**
 * The checker of the RFT data. It never writes anything: it reads a file the way the importer will and says, in plain Thai,
 * which sheet / column / row / line cannot be used and what to do about it. Used by the "ตรวจข้อมูล RFT" page (drop a file →
 * report) and by the importers (the same report is stored with every import).
 */
export type Severity = 'error' | 'warn' | 'info';
export type SourceKind = 'ir_line' | 'ir_wh' | 'sap' | 'daily';
export const SOURCE_LABEL: Record<SourceKind, string> = { ir_line: 'IR QC Line (NRFT PF1/PF2)', ir_wh: 'IR QC ปิดฉลาก / Load (WH)', sap: 'Quantity SAP', daily: 'ยอดผลิตรายวัน (PF1/PF2)' };

export interface Example { row?: number; value?: string }
export interface Issue {
  severity: Severity; code: string; message: string; hint?: string; sheet?: string; column?: string;
  /** how many rows / cells have it; examples = first few */
  count: number; examples: Example[];
}
export interface SheetInfo { name: string; used: boolean; rows: number; note?: string }
export interface FileReport {
  file: string; kind: SourceKind; period: { year: number; month: number } | null; plant: 'PF1' | 'PF2' | null;
  /** error = nothing of it can be imported · warn = imported, but some rows are left out / need a look · ok */
  status: 'ok' | 'warn' | 'error';
  sheets: SheetInfo[]; usedSheet: string | null; headerRow: number | null;
  rowsRead: number; rowsKept: number; rowsSkipped: number;
  columnsFound: string[]; columnsMissing: string[];
  issues: Issue[];
}

const MAX_EXAMPLES = 5;
export class Diag {
  private m = new Map<string, Issue>();
  constructor(private sheet?: string) {}
  setSheet(s: string) { this.sheet = s; }
  add(severity: Severity, code: string, message: string, o: { hint?: string; column?: string; row?: number; value?: unknown; group?: string } = {}) {
    const k = `${code}|${o.group ?? ''}`;
    let it = this.m.get(k);
    if (!it) { it = { severity, code, message, hint: o.hint, sheet: this.sheet, column: o.column, count: 0, examples: [] }; this.m.set(k, it); }
    it.count++;
    if (it.examples.length < MAX_EXAMPLES && (o.row !== undefined || o.value !== undefined)) it.examples.push({ row: o.row, value: o.value === undefined ? undefined : String(o.value).slice(0, 80) });
  }
  list(): Issue[] { return [...this.m.values()].sort((a, b) => ORDER[a.severity] - ORDER[b.severity] || b.count - a.count); }
}
const ORDER: Record<Severity, number> = { error: 0, warn: 1, info: 2 };

/** columns that must be in the header (the sheet is not used without them) and columns the report wants (a warning when missing) */
const LAYOUT: Record<SourceKind, { must: string[]; want: string[] }> = {
  ir_line: { must: ['หมายเลข IR', 'วันผลิต'], want: ['NRFT?', 'โรง', 'กะผลิต', 'วันรายงาน', 'โค๊ตผลิตภัณฑ์', 'จำนวน', 'ไลน์'] },
  ir_wh: { must: ['จำนวน Rework', 'หมายเลข IR#'], want: ['NRFT?', 'โรงผลิต', 'วันที่ออกรายงาน', 'โค๊ตผลิตภัณฑ์', 'ไลน์ผลิต', 'วันผลิต'] },
  sap: { must: ['Posting Date', 'Material', 'Quantity'], want: ['Plant', 'PKG', 'digit 6 (Line)', 'Shift', 'Order'] },
  daily: { must: ['วันที่', 'รับเข้าสโตร์'], want: ['กะ', 'ไลน์', 'โค้ด', 'Production Order'] },
};

const monthOf = (iso: string | null) => (iso ? +iso.slice(5, 7) : null);
const yearOf = (iso: string | null) => (iso ? +iso.slice(0, 4) : null);
const rawText = (v: unknown) => (v === null || v === undefined ? '' : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).trim());

export interface CheckOpts { lines: LineRegistry; pkgTable?: Record<string, string> }

/** the whole check of one Excel file. Never throws: a file that cannot be opened is an `error` report. */
export function checkFile(buf: Buffer, fileName: string, kind: SourceKind, opts: CheckOpts): FileReport {
  const period = periodOfFileName(fileName);
  const plantM = /PF\s*([12])/i.exec(fileName);
  const rep: FileReport = {
    file: fileName, kind, period, plant: kind === 'ir_line' && plantM ? (`PF${plantM[1]}` as 'PF1' | 'PF2') : null, status: 'ok',
    sheets: [], usedSheet: null, headerRow: null, rowsRead: 0, rowsKept: 0, rowsSkipped: 0, columnsFound: [], columnsMissing: [], issues: [],
  };
  const d = new Diag();
  const finish = (): FileReport => {
    rep.issues = d.list();
    rep.status = rep.issues.some((i) => i.severity === 'error') ? 'error' : rep.issues.some((i) => i.severity === 'warn') ? 'warn' : 'ok';
    return rep;
  };

  let sheets: ReturnType<typeof readSheets>;
  try { sheets = readSheets(buf); } catch (e) {
    d.add('error', 'file_open', 'เปิดไฟล์ไม่ได้ — ไม่ใช่ไฟล์ Excel (.xlsx) หรือไฟล์เสีย / ตั้งรหัสผ่านไว้', { hint: 'เปิดใน Excel แล้ว Save As เป็น .xlsx ปกติ (ไม่ใส่รหัสผ่าน) แล้วส่งใหม่', value: (e as Error).message });
    return finish();
  }
  return checkSheets(sheets, fileName, kind, opts);
}

/** the same check on sheets already read (an Excel file, or a sheet entered in DocHUB turned into rows by routes.ts) */
export function checkSheets(sheets: { name: string; rows: unknown[][]; firstRow: number }[], fileName: string, kind: SourceKind, opts: CheckOpts): FileReport {
  const period = periodOfFileName(fileName);
  const plantM = /PF\s*([12])/i.exec(fileName);
  const rep: FileReport = {
    file: fileName, kind, period, plant: kind === 'ir_line' && plantM ? (`PF${plantM[1]}` as 'PF1' | 'PF2') : null, status: 'ok',
    sheets: [], usedSheet: null, headerRow: null, rowsRead: 0, rowsKept: 0, rowsSkipped: 0, columnsFound: [], columnsMissing: [], issues: [],
  };
  const d = new Diag();
  const finish = (): FileReport => {
    rep.issues = d.list();
    rep.status = rep.issues.some((i) => i.severity === 'error') ? 'error' : rep.issues.some((i) => i.severity === 'warn') ? 'warn' : 'ok';
    return rep;
  };
  // find the sheet that has the header (the first sheet is not always the data)
  const lay = LAYOUT[kind];
  let hit: { sheet: (typeof sheets)[number]; h: ReturnType<typeof headerIndex> } | null = null;
  for (const s of sheets) {
    let h: ReturnType<typeof headerIndex> | null = null;
    try { h = headerIndex(s.rows, lay.must); } catch { h = null; }
    rep.sheets.push({ name: s.name, used: false, rows: s.rows.length, note: h ? undefined : 'ไม่พบหัวตาราง' });
    if (h && !hit) hit = { sheet: s, h };
  }
  if (!hit) {
    const peek = sheets.slice(0, 3).map((s) => `${s.name}: ${(s.rows.find((r) => r.some((c) => c !== null)) ?? []).filter((c) => c !== null).slice(0, 6).map(String).join(' | ') || '(ว่าง)'}`).join(' ; ');
    d.add('error', 'no_header', `ไม่พบหัวตารางที่ต้องมี (${lay.must.join(', ')}) ในชีตไหนเลย`, {
      hint: `ชีตในไฟล์ → ${peek}. ตรวจว่าเลือกประเภทไฟล์ถูก (${SOURCE_LABEL[kind]}) และไม่ได้เปลี่ยนชื่อหัวคอลัมน์`, value: sheets.map((s) => s.name).join(', ') });
    return finish();
  }
  const { sheet, h } = hit;
  rep.usedSheet = sheet.name; rep.sheets.find((s) => s.name === sheet.name)!.used = true; rep.headerRow = sheet.firstRow + h.row + 1;
  d.setSheet(sheet.name);
  for (const s of rep.sheets) if (!s.used && !s.note) s.note = 'ไม่ได้อ่าน (อ่านเฉพาะชีตที่มีหัวตารางชีตแรกที่พบ)';
  if (sheets[0].name !== sheet.name) d.add('info', 'sheet_not_first', `ใช้ชีต "${sheet.name}" (ชีตแรก "${sheets[0].name}" ไม่มีหัวตาราง)`);

  rep.columnsFound = [...h.col.keys()].filter(Boolean);
  rep.columnsMissing = lay.want.filter((w) => ![...h.col.keys()].some((k) => k.includes(key(w))));
  for (const c of rep.columnsMissing) d.add('warn', `col_${c}`, `ไม่พบคอลัมน์ "${c}"`, { column: c, hint: 'ค่าของคอลัมน์นี้จะว่างทั้งไฟล์ — ตรวจว่าหัวคอลัมน์ไม่ถูกเปลี่ยนชื่อ' });

  const xl = (r: number) => sheet.firstRow + r + 1;                                  // Excel row number
  let first = h.row + 1;
  if (kind === 'ir_line' || kind === 'ir_wh') {            // a 2nd header line under the header ("กันของ" / "(NRFT)") is not data
    const idI = [...h.col.entries()].find(([k]) => k.includes(key(LAYOUT[kind].must[1])))?.[1];
    const r0 = sheet.rows[first];
    if (r0 && idI !== undefined && (r0[idI] === null || String(r0[idI]).trim() === '')) first++;
  }
  const dataRows = sheet.rows.slice(first);
  rep.rowsRead = dataRows.filter((r) => r.some((c) => c !== null && String(c).trim() !== '')).length;

  try {
    if (kind === 'ir_line') checkIrLine(parseIrLineRows(sheet.rows, opts.pkgTable), rep, d, opts, xl, sheet.rows, h);
    else if (kind === 'ir_wh') checkIrWh(parseIrWhRows(sheet.rows, opts.pkgTable), rep, d, opts, xl, sheet.rows, h);
    else if (kind === 'daily') checkDaily(rep, d, opts, xl, sheet.rows, h, first);
    else checkSap(parseSapRows(sheet.rows, opts.pkgTable), rep, d, opts, xl, sheet.rows, h);
  } catch (e) {
    d.add('error', 'parse_failed', 'อ่านข้อมูลในชีตไม่สำเร็จ', { hint: 'แจ้งผู้ดูแลระบบพร้อมไฟล์นี้', value: (e as Error).message });
  }
  rep.rowsSkipped = Math.max(0, rep.rowsRead - rep.rowsKept);
  if ((kind === 'ir_line' || kind === 'ir_wh') && rep.rowsSkipped > 0) {          // rows the importer leaves out, one by one (SAP lists its own reasons)
    const kept = new Set(kind === 'ir_line' ? parseIrLineRows(sheet.rows).map((r) => r.row) : parseIrWhRows(sheet.rows).map((r) => r.row));
    for (let i = first; i < sheet.rows.length; i++) {
      if (kept.has(i) || !sheet.rows[i].some((c) => c !== null && String(c).trim() !== '')) continue;
      d.add('warn', 'row_skipped', 'แถวนี้ไม่เข้าระบบ — ไม่มีเลข IR และ NRFT? (ถ้าเป็นแถวสรุป/หมายเหตุไม่ต้องทำอะไร)', {
        row: xl(i), value: sheet.rows[i].filter((c) => c !== null && String(c).trim() !== '').slice(0, 3).map((c) => rawText(c)).join(' | ') });
    }
  }
  if (rep.rowsKept === 0 && !d.list().some((i) => i.severity === 'error')) d.add('error', 'no_rows', 'ไม่มีแถวข้อมูลที่อ่านได้เลย', { hint: 'ตรวจว่าแถวข้อมูลมีเลข IR / วันที่ / จำนวน ครบ' });
  return finish();
}

type H = ReturnType<typeof headerIndex>;
type Xl = (r: number) => number;

/** checks shared by the three layouts: date in the file's month, plant, container type, line name */
function common(d: Diag, rep: FileReport, opts: CheckOpts, o: { row: number; xl: Xl; date: string | null; dateLabel: string; plant: string | null; pkg?: string | null; code?: string | null; line: string | null; lineHint?: string | null }) {
  const { row, xl } = o;
  if (rep.period && o.date && (yearOf(o.date) !== rep.period.year || monthOf(o.date) !== rep.period.month))
    d.add('info', `date_out_${o.dateLabel}`, `${o.dateLabel}อยู่นอกเดือนของไฟล์ (${rep.period.year}-${String(rep.period.month).padStart(2, '0')}) — นับเข้าเดือนของวันที่นั้นเอง`, { row: xl(row), value: o.date });
  if (o.plant && o.plant !== 'PF1' && o.plant !== 'PF2') d.add('warn', 'plant_unknown', 'โรงไม่ใช่ PF1 / PF2 — แถวนี้ไม่ถูกนับในรายโรง', { column: 'โรง', row: xl(row), value: o.plant, group: o.plant });
  else if (!o.plant) d.add('warn', 'plant_empty', 'ไม่ระบุโรง — แถวนี้ไม่ถูกนับในรายโรง', { column: 'โรง', row: xl(row) });
  if (rep.plant && o.plant && o.plant !== rep.plant) d.add('warn', 'plant_vs_file', `โรงในแถวไม่ตรงกับชื่อไฟล์ (${rep.plant})`, { row: xl(row), value: o.plant, group: o.plant });
  const lr = o.line ? opts.lines.resolve(o.line, o.lineHint) : null;
  // the container type (Can / Cup / Pouch) comes from the LINE column first (the factory's rule); the product code is only the fallback
  const pkgOk = !!(lr?.pkg || o.pkg);
  if (o.code === undefined || pkgOk) { /* SAP checks its own PKG · the line already tells the type */ }
  else if (!o.code) d.add('warn', 'code_empty', 'ไม่มีโค้ดผลิตภัณฑ์ และไลน์ก็บอกประเภทไม่ได้ — จึงไม่รู้ประเภทบรรจุภัณฑ์ (PKG) แถวไม่ถูกนับในรายประเภท', { column: 'โค๊ตผลิตภัณฑ์', row: xl(row) });
  else d.add('warn', 'pkg_unknown', 'ไลน์บอกประเภทไม่ได้ และโค้ดผลิตภัณฑ์ก็อ่านประเภทไม่ได้ (ตัวที่ 12 ไม่อยู่ในตาราง PKG Digit หรือเป็นข้อความ) — ไม่รู้ประเภทบรรจุภัณฑ์', {
    column: 'โค๊ตผลิตภัณฑ์', row: xl(row), value: `${o.code} (ตัวที่ 12 = "${o.code.length >= 12 ? o.code[11] : '—'}")`, hint: 'เพิ่ม digit นี้ในชีต "PKG Digit" ของไฟล์ "RFT ตั้งค่า"', group: o.code.length >= 12 ? o.code[11] : 'short' });
  if (o.line && lr) {
    const r = lr;
    if (/^[\d.,\s]+$/.test(o.line)) d.add('warn', 'line_numeric', 'ช่องไลน์เป็นตัวเลข — น่าจะกรอกผิดช่อง (ใส่จำนวนในช่องไลน์)', { column: 'ไลน์', row: xl(row), value: o.line, group: 'num' });
    else if (r.how === 'near') d.add('warn', 'line_typo', `ชื่อไลน์ "${o.line}" ไม่ตรงกับไลน์ที่ลงทะเบียน — น่าจะหมายถึง "${r.suggestion?.name}" (พิมพ์ผิด?)`, { column: 'ไลน์', row: xl(row), value: o.line, group: o.line, hint: 'แก้ชื่อในไฟล์ หรือเพิ่มชื่อเขียนแบบนี้เป็นไลน์ใหม่ในชีต "ไลน์"' });
    else if (r.how === 'group') { /* a family name without a number (Spout): the type is known, nothing to report */ }
    else if (r.how === 'none') d.add('warn', 'line_unknown', `ไม่รู้จักไลน์ "${o.line}"`, { column: 'ไลน์', row: xl(row), value: o.line, group: o.line, hint: 'ถ้าเป็นไลน์ใหม่ ให้เพิ่มในชีต "ไลน์" ของไฟล์ "RFT ตั้งค่า" (หรือรอซิงก์จาก DelayHUB)' });
    else if (r.line && !r.plant) d.add('info', 'line_no_plant', `ไลน์ "${r.line.name}" ยังไม่ได้ระบุโรง`, { group: r.line.name, hint: 'ใส่โรงของไลน์นี้ในชีต "ไลน์"' });
    else if (r.plant && o.plant && r.plant !== o.plant && (r.plant === 'PF1' || r.plant === 'PF2'))
      d.add('warn', 'line_vs_plant', `ไลน์ "${r.line!.name}" เป็นของ ${r.plant} แต่แถวระบุโรง ${o.plant}`, { row: xl(row), value: `${o.line} / ${o.plant}`, group: `${r.line!.name}|${o.plant}` });
  }
}

function checkIrLine(rows: IrLineRow[], rep: FileReport, d: Diag, opts: CheckOpts, xl: Xl, raw: unknown[][], h: H) {
  rep.rowsKept = rows.length;
  const seen = new Map<string, number>();
  for (const r of rows) {
    if (!r.nrft) d.add('warn', 'nrft_flag', 'NRFT? ไม่ใช่ Y / N — แถวนี้ไม่ถูกนับเป็น NRFT', { column: 'NRFT?', row: xl(r.row), value: r.irNo });
    if (r.nrft === 'Y' && (r.nrftQty === null || r.nrftQty <= 0)) d.add('info', 'nrft_qty', 'NRFT? = Y แต่ไม่มีจำนวน (NRFT) หรือเป็น 0 — นับเป็น 0 ไม่มีผลกับ %RFT (ถ้าควรมีจำนวน ให้กรอกในไฟล์)', { column: 'จำนวน (NRFT)', row: xl(r.row), value: r.irNo });
    if ((r.nrftQty ?? 0) < 0 || (r.holdQty ?? 0) < 0) d.add('warn', 'qty_negative', 'จำนวนติดลบ', { row: xl(r.row), value: r.irNo });
    if (!r.prodDate) {
      const rawDate = rawText(pick(raw[r.row], h.col, 'วันผลิต'));
      d.add('warn', 'date_prod', rawDate ? 'อ่านวันผลิตเป็นวันที่ไม่ได้ — แถวนี้ไม่ถูกนับในรายเดือน/รายวัน' : 'วันผลิตว่าง — แถวนี้ไม่ถูกนับในรายเดือน/รายวัน', {
        column: 'วันผลิต', row: xl(r.row), value: rawDate || r.irNo, hint: rawDate ? 'ใช้รูปแบบวันที่ของ Excel หรือ yyyy-mm-dd / dd/mm/yyyy' : undefined, group: rawDate ? 'bad' : 'blank' });
    }
    common(d, rep, opts, { row: r.row, xl, date: r.prodDate, dateLabel: 'วันผลิต', plant: r.plant, pkg: r.pkg, code: r.productCode, line: r.line });
    if (r.irNo) { const k = r.irNo.toUpperCase(); if (seen.has(k)) d.add('warn', 'ir_dup', 'เลข IR ซ้ำในไฟล์ — ถ้าเป็นแถวเดียวกันจะถูกนับซ้ำ', { column: 'หมายเลข IR', row: xl(r.row), value: r.irNo }); else seen.set(k, r.row); }
  }
}

function checkIrWh(rows: IrWhRow[], rep: FileReport, d: Diag, opts: CheckOpts, xl: Xl, raw: unknown[][], h: H) {
  rep.rowsKept = rows.length;
  for (const r of rows) {
    if (!r.nrft) d.add('warn', 'nrft_flag', 'NRFT ? ไม่ใช่ Y / N — แถวนี้ไม่ถูกนับเป็น NRFT', { column: 'NRFT ?', row: xl(r.row), value: r.irNo });
    if (r.nrft === 'Y' && (r.rework === null || r.rework <= 0)) d.add('info', 'rework_qty', 'NRFT = Y แต่ไม่มี "จำนวน Rework" หรือเป็น 0 — นับเป็น 0 ไม่มีผลกับ %RFT', { column: 'จำนวน Rework', row: xl(r.row), value: r.irNo });
    if ((r.rework ?? 0) < 0) d.add('warn', 'qty_negative', 'จำนวน Rework ติดลบ', { row: xl(r.row), value: r.irNo });
    if (!r.reportDate) {
      const rawDate = rawText(pick(raw[r.row], h.col, ...[...h.col.keys()].filter((k) => k.includes(key('วันที่ออกรายงาน')))));
      d.add('warn', 'date_report', rawDate ? 'อ่านวันที่ออกรายงานไม่ได้ — แถวนี้ไม่ถูกนับในรายเดือน/รายวัน' : 'วันที่ออกรายงานว่าง — แถวนี้ไม่ถูกนับในรายเดือน/รายวัน', { column: 'วันที่ออกรายงาน', row: xl(r.row), value: rawDate || r.irNo, group: rawDate ? 'bad' : 'blank' });
    }
    common(d, rep, opts, { row: r.row, xl, date: r.reportDate, dateLabel: 'วันที่ออกรายงาน', plant: r.plant, pkg: r.pkg, code: r.productCode, line: r.line });
  }
}

function checkDaily(rep: FileReport, d: Diag, opts: CheckOpts, xl: Xl, raw: unknown[][], h: H, first: number) {
  for (let i = first; i < raw.length; i++) {
    const r = raw[i];
    if (!r.some((c) => c !== null && String(c).trim() !== '')) continue;
    rep.rowsKept++;
    const date = toIsoDate(pick(r, h.col, 'วันที่'));
    const qty = pick(r, h.col, 'รับเข้าสโตร์');
    const line = rawText(pick(r, h.col, 'ไลน์'));
    if (!date) d.add('warn', 'daily_date', 'วันที่ว่างหรืออ่านไม่ได้ — ไม่นับในยอดผลิตรายวัน', { column: 'วันที่', row: xl(i), value: rawText(pick(r, h.col, 'วันที่')) || '(ว่าง)' });
    else if (rep.period && (yearOf(date) !== rep.period.year || monthOf(date) !== rep.period.month)) d.add('info', 'daily_month', 'วันที่อยู่นอกเดือนของไฟล์', { row: xl(i), value: date });
    if (typeof qty !== 'number' || !Number.isFinite(qty)) d.add('warn', 'daily_qty', 'รับเข้าสโตร์ ไม่ใช่ตัวเลข — ไม่นับ', { column: 'รับเข้าสโตร์', row: xl(i), value: rawText(qty) || '(ว่าง)' });
    else if (qty < 0) d.add('warn', 'qty_negative', 'รับเข้าสโตร์ ติดลบ', { row: xl(i), value: qty });
    if (!line) d.add('warn', 'line_empty', 'ไม่ได้เลือกไลน์ — ไม่รู้ประเภท/โรง จึงไม่นับในรายประเภท/รายโรง (ดูหมายเหตุนำเข้าว่าไลน์เดิมคืออะไร)', { column: 'ไลน์', row: xl(i), value: rawText(pick(r, h.col, 'หมายเหตุนำเข้า')) });
    else { const lr = opts.lines.resolve(line); if (lr.line && !lr.plant) d.add('info', 'line_no_plant', `ไลน์ "${lr.line.name}" ยังไม่ได้ระบุโรง`, { group: lr.line.name, hint: 'ใส่โรงของไลน์นี้ในชีต "ไลน์"' }); }
  }
}

function checkSap(rows: SapRow[], rep: FileReport, d: Diag, opts: CheckOpts, xl: Xl, raw: unknown[][], h: H) {
  rep.rowsKept = rows.length;
  // rows the parser dropped, with the reason
  const kept = new Set(rows.map((r) => r.row));
  for (let i = h.row + 1; i < raw.length; i++) {
    if (kept.has(i) || !raw[i].some((c) => c !== null && String(c).trim() !== '')) continue;
    const date = pick(raw[i], h.col, 'Posting Date'), qty = pick(raw[i], h.col, 'Quantity');
    if (!toIsoDate(date)) d.add('warn', 'sap_date', 'อ่าน Posting Date ไม่ได้ — แถวนี้ไม่ถูกนับเป็นยอดผลิต', { column: 'Posting Date', row: xl(i), value: rawText(date) || '(ว่าง)', group: rawText(date) ? 'bad' : 'blank' });
    else d.add('warn', 'sap_qty', 'Quantity ไม่ใช่ตัวเลข — แถวนี้ไม่ถูกนับเป็นยอดผลิต', { column: 'Quantity', row: xl(i), value: rawText(qty) || '(ว่าง)', group: rawText(qty) ? 'bad' : 'blank' });
  }
  for (const r of rows) {
    if (r.quantity !== null && r.quantity < 0) d.add('info', 'sap_negative', 'Quantity ติดลบ (การกลับรายการ) — หักออกจากยอดผลิตตามปกติ', { row: xl(r.row), value: r.quantity, group: String(r.movementType ?? '') });
    if (!r.pkg) d.add('warn', 'pkg_unknown', 'บอกประเภทบรรจุภัณฑ์ (PKG) ไม่ได้ — ไม่มีคอลัมน์ PKG และตัวที่ 12 ของ Material ไม่อยู่ในตาราง PKG Digit', {
      column: 'PKG / Material', row: xl(r.row), value: r.material ?? '(ว่าง)', hint: 'เพิ่ม digit ในชีต "PKG Digit" ของไฟล์ "RFT ตั้งค่า"', group: r.material && r.material.length >= 12 ? r.material[11] : 'short' });
    common(d, rep, opts, { row: r.row, xl, date: r.postingDate, dateLabel: 'Posting Date', plant: r.plant, line: null });
  }
}

/** one line of the coverage table: which months of a year have which file, and with what status */
export type CoverageCell = { status: 'ok' | 'warn' | 'error' | 'missing'; file?: string };
export const COVERAGE_ROWS: { key: string; label: string; kind: SourceKind; plant?: 'PF1' | 'PF2'; family?: 'label' | 'load' }[] = [
  { key: 'pf1', label: 'PF1 (NRFT)', kind: 'ir_line', plant: 'PF1' },
  { key: 'pf2', label: 'PF2 (NRFT)', kind: 'ir_line', plant: 'PF2' },
  { key: 'label', label: 'ปิดฉลาก (IR-PD)', kind: 'ir_wh', family: 'label' },
  { key: 'load', label: 'Load (NRFT-WH)', kind: 'ir_wh', family: 'load' },
  { key: 'sap', label: 'Quantity SAP', kind: 'sap' },
  { key: 'daily', label: 'ยอดผลิตรายวัน', kind: 'daily' },
];
export const whFamily = (file: string): 'label' | 'load' => (/IR-PD|ปิดฉลาก/i.test(file) ? 'label' : 'load');

/** latest report per (row, month) → 12 cells per row; a month with no file is `missing` */
export function coverage(reports: FileReport[], year: number): { key: string; label: string; months: CoverageCell[] }[] {
  return COVERAGE_ROWS.map((row) => {
    const months: CoverageCell[] = Array.from({ length: 12 }, () => ({ status: 'missing' as const }));
    for (const r of reports) {
      if (r.kind !== row.kind || !r.period || r.period.year !== year) continue;
      if (row.plant && r.plant !== row.plant) continue;
      if (row.family && whFamily(r.file) !== row.family) continue;
      months[r.period.month - 1] = { status: r.rowsRead === 0 ? 'missing' : r.status, file: r.file };       // a file nobody has filled yet is still missing
    }
    return { key: row.key, label: row.label, months };
  });
}
