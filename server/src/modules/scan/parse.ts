/** Pure parsing of scanned text (QR / barcode / RFID text) by a user-defined format. No database, no framework. */
export interface ScanField { index: number; columnId: string }
export interface ScanMatch { prefix?: string | null; regex?: string | null; fieldCount?: number | null }
/** Check the scanned value against a list in another sheet (e.g. EPC → trolley register) and copy columns from the row found */
export interface ScanVerify {
  sheetId: string;
  /** column of the other sheet that must equal the scanned value */
  refKeyColumnId: string;
  /** column of THIS sheet whose scanned value is looked up (default: the profile's key column) */
  checkColumnId?: string | null;
  /** other sheet's column → this sheet's column */
  fill?: { fromColumnId: string; toColumnId: string }[] | null;
  /** not found: refuse (nothing is written) / write anyway */
  onMiss: 'reject' | 'allow';
}

/**
 * Fill columns from another SYSTEM by a number in the scanned text: DelayHUB's slip QR ("14L… | MAT | MAT | 826982 | 180 | kg | PFCM") carries the
 * mapping_id (piece 4); DelayHUB answers (GET /api/export/mapping/:id) with its code / mat / mat 2X / batch / batch 2X. Needs DELAYHUB_URL + DELAYHUB_EXPORT_KEY.
 */
export const EXTERNAL_FIELDS = ['code', 'doc_no', 'rmit_time', 'mat', 'mat_name', 'mat_2x', 'batch', 'batch_2x'] as const;
/** `rmit_time` = the time of day of the slip's "วันที่/เวลา ที่เตรียมเสร็จ" ("2026-12-02 13:08" → "13:08"), from DelayHUB's `rmit_date` */
export const timeOfDateTime = (v: string | null | undefined): string | null => /(?:^|[ T])([01]\d|2[0-3]):([0-5]\d)/.exec(String(v ?? ''))?.slice(1, 3).join(':') ?? null;
/** `code` = the plan's product code (Production.code); `doc_no` = the plan's short code printed on the slip ("แผนการผลิต : M244 (Cup 14)" → M244) */
export interface ScanExternal {
  source: 'delayhub_mapping';
  /** piece number (1 = first) that holds the mapping_id */
  pieceIndex: number;
  fill: { field: (typeof EXTERNAL_FIELDS)[number]; toColumnId: string }[];
  /** the number is not known to the other system / it cannot be reached: refuse / keep what the QR carried */
  onMiss: 'reject' | 'allow';
}

/**
 * Values taken from the clock at the moment of the scan (server clock, app time zone): the date, the time and the shift. Nothing is read from the QR.
 * Example (Bone log F3QCPF51): date = today, time "13.50", shift DS 06:00–17:59 / NS 18:00–05:59.
 */
export interface ScanNow {
  dateColumnId?: string | null;
  timeColumnId?: string | null;
  /** how the time is written: "13.50" (default, as typed in the logs) or "13:50" */
  timeFormat?: 'HH.mm' | 'HH:mm' | null;
  /** shift by the time of the scan: [dayFrom, nightFrom) = day, the rest of the 24 h = night */
  shift?: { columnId: string; dayFrom: string; nightFrom: string; dayValue: string; nightValue: string } | null;
  /** a night-shift scan after midnight (before dayFrom) is dated the day the shift started, as the logs have always been kept */
  nightKeepsStartDate?: boolean | null;
}

export interface ScanProfile {
  id: string; name: string;
  /** separator between the pieces, e.g. "|" — "\t" means a tab; empty = the whole text is one piece */
  delimiter: string;
  match?: ScanMatch | null;
  /** piece number (1 = first) → column */
  fields: ScanField[];
  action: 'create' | 'update';
  /** update: the column used to find the existing row; its piece must be in `fields` */
  keyColumnId?: string | null;
  /** update, row not found: make a new row or refuse */
  onMiss?: 'create' | 'reject' | null;
  /**
   * Time stamps, in order (e.g. [เข้าห้องเย็น, ออกห้องเย็น]): each scan writes the current time in the FIRST column still empty —
   * first scan = in, second scan of the same card = out. The newest row of the key is used.
   */
  stamps?: string[] | null;
  verify?: ScanVerify | null;
  external?: ScanExternal | null;
  /** date / time / shift of the moment of the scan (e.g. the Bone log) */
  now?: ScanNow | null;
  /** every stamp column is already filled: do nothing / refuse / start a new row (a new round of the same card) */
  onFull?: 'ignore' | 'reject' | 'new_row' | null;
}

/** index of the first empty stamp column, or -1 when all are filled */
export const firstEmptyStamp = (filled: boolean[]): number => filled.findIndex((f) => !f);

export const splitScan = (text: string, delimiter: string): string[] => {
  const d = delimiter === '\\t' ? '\t' : delimiter;
  const t = text.replace(/[\r\n]+$/g, '');
  return (d ? t.split(d) : [t]).map((s) => s.trim());
};

/** How well a profile fits the text: -1 = does not fit; otherwise the number of criteria it satisfied (0 = no criteria, last resort) */
export function matchScore(text: string, p: ScanProfile): number {
  const m = p.match ?? {};
  const parts = splitScan(text, p.delimiter);
  let score = 0;
  if (m.prefix) { if (!text.trim().toLowerCase().startsWith(m.prefix.toLowerCase())) return -1; score++; }
  if (m.fieldCount) { if (parts.length !== m.fieldCount) return -1; score++; }
  if (m.regex) {
    try { if (m.regex.length > 300 || !new RegExp(m.regex, 'i').test(text)) return -1; } catch { return -1; }
    score++;
  }
  const need = Math.max(0, ...p.fields.map((f) => f.index));
  if (parts.length < need) return -1; // a piece the profile needs is missing
  return score;
}

export function detectProfile(text: string, profiles: ScanProfile[]): ScanProfile | null {
  let best: ScanProfile | null = null;
  let bestScore = -1;
  for (const p of profiles) {
    const s = matchScore(text, p);
    if (s > bestScore) { best = p; bestScore = s; }
  }
  return best;
}

/** DelayHUB prints "-" in the slip QR for a value it does not have: that is no value */
const isBlankPiece = (v: string | undefined) => v === undefined || v === '' || v === '-';

/** column id → text of the piece (empty pieces and the "-" placeholder are skipped) */
export function parseScan(text: string, p: ScanProfile): { pieces: string[]; values: Record<string, string> } {
  const pieces = splitScan(text, p.delimiter);
  const values: Record<string, string> = {};
  for (const f of p.fields) {
    const v = pieces[f.index - 1];
    if (!isBlankPiece(v)) values[f.columnId] = v!;
  }
  return { pieces, values };
}

/** Values copied from the row found in the other sheet; what the scan itself carried wins when it is not empty */
export function mergeFill<T>(scanned: Record<string, T>, fill: { fromColumnId: string; toColumnId: string }[], ref: Record<string, T | null | undefined>): Record<string, T> {
  const out = { ...scanned };
  for (const f of fill) {
    const v = ref[f.fromColumnId];
    const have = out[f.toColumnId];
    if (v !== null && v !== undefined && (have === undefined || have === null || (have as unknown) === '')) out[f.toColumnId] = v;
  }
  return out;
}


const pad2 = (n: number) => String(n).padStart(2, '0');
const hhmmToMinutes = (t: string) => { const [h, m] = t.split(':').map(Number); return (h || 0) * 60 + (m || 0); };

/** The moment as (date, minutes since midnight) in the app's time zone */
function localParts(at: Date, tzOffsetMinutes: number): { date: Date; minutes: number } {
  const d = new Date(at.getTime() + tzOffsetMinutes * 60_000);
  return { date: new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())), minutes: d.getUTCHours() * 60 + d.getUTCMinutes() };
}

/** column id → text for the date / time / shift of the moment `at` (nothing for a part the profile does not ask for) */
export function nowValues(cfg: ScanNow, at: Date, tzOffsetMinutes: number): Record<string, string> {
  const { date, minutes } = localParts(at, tzOffsetMinutes);
  const out: Record<string, string> = {};
  let day = date;
  if (cfg.shift) {
    const from = hhmmToMinutes(cfg.shift.dayFrom);
    const to = hhmmToMinutes(cfg.shift.nightFrom);
    const isDay = from <= to ? minutes >= from && minutes < to : minutes >= from || minutes < to;
    out[cfg.shift.columnId] = isDay ? cfg.shift.dayValue : cfg.shift.nightValue;
    if (!isDay && cfg.nightKeepsStartDate && minutes < from) day = new Date(date.getTime() - 86_400_000);
  }
  if (cfg.dateColumnId) out[cfg.dateColumnId] = `${day.getUTCFullYear()}-${pad2(day.getUTCMonth() + 1)}-${pad2(day.getUTCDate())}`;
  if (cfg.timeColumnId) out[cfg.timeColumnId] = `${pad2(Math.floor(minutes / 60))}${cfg.timeFormat === 'HH:mm' ? ':' : '.'}${pad2(minutes % 60)}`;
  return out;
}
