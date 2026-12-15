import { IR_PREFIX_DEFAULTS, PKG_DIGITS, RFT_NAMES } from './model';
import { DEFAULT_LINES, LINE_TYPES, PLANT_OF_ID, rftPkgOf } from './lines';

/**
 * Columns of the sheets staff fill in DocHUB. The names are the SAME as the headers of the factory's Excel files, so an Excel import
 * (parse.ts) finds every column by its header. scripts/buildRft.ts creates the folders / files from this list.
 */
export type ColType = 'varchar' | 'text' | 'int' | 'float' | 'date' | 'datetime' | 'boolean' | 'select' | 'doc_number';
export interface ColSpec {
  name: string; dataType: ColType; width: number; options?: string[]; description?: string; required?: boolean;
  /** select that takes its options from a column of a settings sheet: { sheet, column } (resolved by the build script) */
  lookup?: { sheet: string; column: string; parentBy?: { local: string; foreign: string } };
  autoFill?: 'today' | 'now' | 'shift';
  /** number that must not be more than the column of this name in the same row */
  notMoreThan?: string;
}

const YN = ['Y', 'N'], SHIFT = ['DS', 'NS'], PLANT = ['PF1', 'PF2'];
const LINE_LOOKUP = { sheet: 'ไลน์', column: 'ชื่อไลน์' };

/** the 5 areas where an IR is raised (the "จุดตรวจสอบ" column) */
export const AREAS = ['Seal', 'Seam', 'Store', 'Retort', 'Packing'];

export const IR_LINE_COLS: ColSpec[] = [
  { name: 'SPR?', dataType: 'varchar', width: 70 },
  { name: 'NRFT?', dataType: 'select', width: 80, options: YN, required: true, description: 'Y = นับเป็น NRFT' },
  { name: 'รหัสเอกสาร', dataType: 'varchar', width: 100 },
  { name: 'ตลาด', dataType: 'varchar', width: 80 },
  // the IR number is added by the build script after the sheet exists (it needs the ids of โรง / วันรายงาน / the prefix sheet)
  { name: 'โรง', dataType: 'select', width: 80, options: PLANT, required: true },
  { name: 'วันผลิต', dataType: 'date', width: 120, required: true, autoFill: 'today' },
  { name: 'กะผลิต', dataType: 'select', width: 80, options: SHIFT, autoFill: 'shift' },
  { name: 'วันรายงาน', dataType: 'date', width: 120, required: true, autoFill: 'today', description: 'วันที่ในเลข IR (yymmdd) มาจากวันนี้' },
  { name: 'กะรายงาน', dataType: 'select', width: 80, options: SHIFT, autoFill: 'shift' },
  { name: 'จุดตรวจสอบ', dataType: 'select', width: 110, options: AREAS, description: 'Seal / Seam / Store / Retort / Packing' },
  { name: 'โค๊ตผลิตภัณฑ์*', dataType: 'varchar', width: 190 },
  { name: 'Shot Code', dataType: 'varchar', width: 110 },
  { name: 'จำนวน กันของ', dataType: 'int', width: 110 },
  { name: 'จำนวน (NRFT)', dataType: 'int', width: 110, notMoreThan: 'จำนวน กันของ', description: 'จำนวนที่เป็น NRFT — ใช้คิด %RFT' },
  { name: 'ไลน์', dataType: 'select', width: 130, lookup: LINE_LOOKUP, required: true, description: 'เลือกจากทะเบียนไลน์ — ประเภท Can/Cup/Pouch และโรงอ่านจากช่องนี้' },
  { name: 'ปัญหา', dataType: 'varchar', width: 200 },
  { name: 'รายละเอียดของปัญหา', dataType: 'text', width: 260 },
  { name: 'สาเหตุของปัญหา', dataType: 'text', width: 220 },
  { name: 'หมายเลขเครื่อง INK', dataType: 'varchar', width: 130 },
  { name: 'วิธีการแก้ไขปัญหา', dataType: 'text', width: 220 },
  { name: 'การตัดสินใจดำเนินการ', dataType: 'text', width: 220 },
  { name: 'หมายเลข BSK', dataType: 'varchar', width: 140 },
  { name: 'ผู้บันทึก', dataType: 'varchar', width: 120 },
  { name: 'ผู้อนุมัติ', dataType: 'varchar', width: 120 },
  { name: 'ผลการแก้ไข/ติดตาม/ตรวจสอบ', dataType: 'text', width: 240 },
  { name: 'Status', dataType: 'varchar', width: 90 },
  { name: 'หมายเหตุนำเข้า', dataType: 'text', width: 220, description: 'ระบบใส่ให้ตอนนำเข้า Excel เช่น ไลน์เดิมที่ไม่มีในทะเบียน / เลข IR เดิม' },
  { name: 'หมายเลข IR เดิม', dataType: 'varchar', width: 150, description: 'เลข IR จากไฟล์เก่าที่ไม่ตรงรูปแบบใหม่ (นำเข้า Excel)' },
];

/** IR QC ปิดฉลาก (IR-PD…หลุดไป WH) and IR QC Load (NRFT…-WH) share one layout */
export const IR_WH_COLS: ColSpec[] = [
  { name: 'NRFT ?', dataType: 'select', width: 80, options: YN, required: true },
  { name: 'โรงผลิต (Plant)', dataType: 'select', width: 110, options: PLANT, required: true },
  { name: 'วันที่ออกรายงาน', dataType: 'date', width: 130, required: true, autoFill: 'today' },
  { name: 'กะที่ออกรายงาน', dataType: 'select', width: 110, options: SHIFT, autoFill: 'shift' },
  { name: 'PACKING LINE', dataType: 'varchar', width: 120 },
  { name: 'ORDER', dataType: 'varchar', width: 120 },
  { name: '(Batch code)', dataType: 'varchar', width: 130 },
  { name: 'วันผลิต', dataType: 'date', width: 120 },
  { name: 'กะที่ผลิต', dataType: 'select', width: 90, options: SHIFT },
  { name: 'ชนิดบรรจุภัณฑ์', dataType: 'varchar', width: 130 },
  { name: 'โค๊ตผลิตภัณฑ์', dataType: 'varchar', width: 190 },
  { name: 'ไลน์ผลิต', dataType: 'select', width: 130, lookup: LINE_LOOKUP, required: true },
  { name: 'ลูกค้า', dataType: 'varchar', width: 140 },
  { name: 'BRAND', dataType: 'varchar', width: 120 },
  { name: 'ปัญหา (Problem)', dataType: 'varchar', width: 200 },
  { name: 'รายละเอียด (Detail)', dataType: 'text', width: 260 },
  { name: 'จำนวน Rework', dataType: 'int', width: 120, description: 'จำนวนที่เป็น NRFT ของ WH — ใช้คิด %RFT WH / NRFT ปิดฉลาก' },
  { name: 'สถานะ/การตัดสินใจ', dataType: 'varchar', width: 180 },
  { name: 'หมายเลข IR# (IR# Number)', dataType: 'varchar', width: 170 },
  { name: 'หมายเหตุนำเข้า', dataType: 'text', width: 220, description: 'ระบบใส่ให้ตอนนำเข้า Excel เช่น ไลน์เดิมที่ไม่มีในทะเบียน' },
];

export const SAP_COLS: ColSpec[] = [
  { name: 'Posting Date', dataType: 'date', width: 120, required: true },
  { name: 'Entry Date', dataType: 'date', width: 120 },
  { name: 'Movement type', dataType: 'int', width: 100 },
  { name: 'Material Document', dataType: 'varchar', width: 130 },
  { name: 'Order', dataType: 'varchar', width: 120 },
  { name: 'Material', dataType: 'varchar', width: 170, required: true },
  { name: 'Material description', dataType: 'varchar', width: 240 },
  { name: 'Batch', dataType: 'varchar', width: 110 },
  { name: 'Quantity', dataType: 'float', width: 100, required: true },
  { name: 'Base Unit of Measure', dataType: 'varchar', width: 80 },
  { name: 'Storage location', dataType: 'varchar', width: 90 },
  { name: 'digit 6 (Line)', dataType: 'varchar', width: 110 },
  { name: 'Shift', dataType: 'select', width: 80, options: SHIFT },
  { name: 'PKG', dataType: 'varchar', width: 90 },
  { name: 'Plant', dataType: 'select', width: 80, options: PLANT },
];

/** sheets of the settings file "RFT ตั้งค่า" with the start-up rows (edited there afterwards) */
export interface SettingsSheet { name: string; cols: ColSpec[]; rows: Record<string, string | number | null>[] }
export const SETTINGS_SHEETS: SettingsSheet[] = [
  {
    name: 'ไลน์',
    cols: [
      { name: 'ชื่อไลน์', dataType: 'varchar', width: 150, required: true, description: 'ชื่อมาตรฐาน — ชื่ออื่นที่พิมพ์ในเอกสารจับคู่ให้เอง (ไม่สนช่องว่าง/ตัวพิมพ์)' },
      { name: 'line_id', dataType: 'int', width: 80, description: 'รหัสไลน์ใน DelayHUB' },
      { name: 'ประเภท', dataType: 'select', width: 120, options: Object.values(LINE_TYPES) },
      { name: 'โรง', dataType: 'select', width: 80, options: ['PF1', 'PF2', 'FD'], description: 'ว่าง = ยังไม่ระบุ (ตัวตรวจจะแจ้ง)' },
      { name: 'นับเป็น PKG', dataType: 'select', width: 110, options: ['Can', 'Cup', 'Pouch', 'Spout', 'Sachet'], description: 'Freeze Dry และ Dollop นับเป็น Pouch · Spout / Sachet มีหน้ารายงานของตัวเอง' },
    ],
    rows: DEFAULT_LINES.map((l) => ({
      'ชื่อไลน์': l.name, line_id: l.id, 'ประเภท': l.typeId ? LINE_TYPES[l.typeId] : null, 'โรง': l.plantId ? PLANT_OF_ID[l.plantId] : null,
      'นับเป็น PKG': rftPkgOf(l),
    })),
  },
  {
    name: RFT_NAMES.pkgSheet,
    cols: [{ name: 'อักขระตัวที่ 12', dataType: 'varchar', width: 120, required: true }, { name: 'ประเภท', dataType: 'varchar', width: 140, required: true }],
    rows: Object.entries(PKG_DIGITS).map(([d, t]) => ({ 'อักขระตัวที่ 12': d, 'ประเภท': t })),
  },
  {
    name: RFT_NAMES.targetSheet,
    cols: [{ name: 'ปี', dataType: 'int', width: 80, required: true }, { name: 'เป้าหมาย %RFT', dataType: 'float', width: 130, required: true, description: 'เช่น 0.97 = 97%' }],
    rows: [{ 'ปี': 2023, 'เป้าหมาย %RFT': 0.94 }, { 'ปี': 2024, 'เป้าหมาย %RFT': 0.97 }, { 'ปี': 2025, 'เป้าหมาย %RFT': 0.97 }, { 'ปี': 2026, 'เป้าหมาย %RFT': 0.97 }],
  },
  {
    name: RFT_NAMES.irSheet,
    cols: [
      { name: 'โรง', dataType: 'select', width: 80, options: PLANT, required: true },
      { name: 'พื้นที่', dataType: 'varchar', width: 110, required: true },
      { name: 'Prefix', dataType: 'varchar', width: 100, required: true, description: 'ตัวอักษรหน้าเลข IR เช่น TSL → TSL-261102-001' },
      { name: 'ใช้กับ', dataType: 'varchar', width: 240 },
    ],
    rows: IR_PREFIX_DEFAULTS.map((r) => ({ 'โรง': r.plant, 'พื้นที่': r.area, Prefix: r.prefix, 'ใช้กับ': r.note })),
  },
];

/** ยอดผลิตรายวัน (from the daily files F3PFPF01 / F3PFPF06 of PF1 and PF2): production volume = "รับเข้าสโตร์" (CAN IN PUT) */
export const DAILY_COLS: ColSpec[] = [
  { name: 'วันที่', dataType: 'date', width: 120, required: true },
  { name: 'กะ', dataType: 'select', width: 80, options: SHIFT },
  { name: 'ไลน์', dataType: 'select', width: 130, lookup: LINE_LOOKUP, required: true },
  { name: 'โค้ด', dataType: 'varchar', width: 190 },
  { name: 'รายละเอียด', dataType: 'varchar', width: 200 },
  { name: 'Production Order', dataType: 'varchar', width: 130 },
  { name: 'รับเข้าสโตร์', dataType: 'int', width: 110, required: true, description: 'ยอดผลิตรายวัน = รับเข้าสโตร์ (CAN IN PUT)' },
  { name: 'ที่ส่งเข้าโกดัง', dataType: 'int', width: 110 },
  { name: 'ไฟล์ต้นทาง', dataType: 'varchar', width: 220 },
  { name: 'ชีตต้นทาง', dataType: 'varchar', width: 90 },
  { name: 'หมายเหตุนำเข้า', dataType: 'text', width: 220 },
];
