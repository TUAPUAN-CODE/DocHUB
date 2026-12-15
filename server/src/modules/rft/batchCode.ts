/**
 * Batch code of a pet-food product — standard SRDCS002 "Code Date System for Pet Food" (PF010, rev. 6, used from 06/08/25).
 *
 * The 10-character batch that SAP keeps (e.g. 6S9LPSULP1, 663221_LJ1, 613F28BFDA):
 *   char 1      year of production, last digit of the Christian year (6 = 2026)
 *   char 2–7    the line block. Close system = P Y M D S L (plant S = ITC SK / T = ITC SS, Thai-year digit, month, day, shift, line);
 *               other layouts end the block with "_" (then the line is char 6) — the line code is always char 7, or char 6 before "_".
 *   char 8      month   A B C D E F G H J K L M = 1–12
 *   char 9      day     1–9, A–H = 10–17, J–P = 18–24 (no I, Q), R S T = 25–27, V W X = 28–30, Z = 31
 *   char 10     shift   day 1–4, night A–D, S = both (Power BI: 1–9 / X / Y / Z = DS, anything else NS; Sachet writes the sealer here)
 * Line code by container: Can = seamer letter (Can B … Can Z); Cup = sealer 1–9, A–D = 10–13, E = Cup 14; Pouch = sealer table below; Sachet = A.
 * Chars 8–10 agree with SAP's Date of Manufacture in 99.6 % of the 2026 rows; SAP has day and month swapped in about 30 % of them
 * (only where the day is ≤ 12), so the batch is the reliable production date.
 */
export const MONTH_CODES = 'ABCDEFGHJKLM';
export const DAY_CODES = '123456789ABCDEFGHJKLMNOPRSTVWXZ';
const PLANTS: Record<string, string> = { S: 'ITC SK', T: 'ITC SS' };

/**
 * Pouch sealer → line (SRDCS002 page 3) + the letters the lines write in practice: A / D / E / F = Auto A / D / E / F
 * (confirmed by the owner 2026-12-15; the standard's 12 / 13 = Auto E / F have no single-character code).
 */
export const POUCH_SEALERS: Record<string, string> = {
  '1': 'Auto C', '2': 'Pouch TN', '3': 'Pouch VS', '4': 'Auto D', '5': 'Auto A', '6': 'Extruder', '7': 'Auto B', '8': 'Pouch Jerky',
  '9': 'Pouch PF2', B: 'Spout', C: 'FD', A: 'Auto A', D: 'Auto D', E: 'Auto E', F: 'Auto F',
};
/** Spout sealer letters (owner, 2026-12-15): B = Spout 1, G = Spout 2, H = Spout 3 */
const SPOUT_SEALERS: Record<string, string> = { B: 'Spout 1', G: 'Spout 2', H: 'Spout 3' };
const CUP_SEALERS: Record<string, string> = { ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => [String(n), `Cup${n}`])), A: 'Cup10', B: 'Cup11', C: 'Cup12', D: 'Cup13',
  // E = Cup 14 (2026-12-15): SAP's 22 Cup batches "…E_" of PF1 (March / June) are the products that IR QC Line logged on Cup 14 those days
  E: 'Cup 14' };

export interface BatchInfo {
  batch: string;
  /** production date read from the batch (ISO), null when the month / day codes are not valid */
  prodDate: string | null;
  year: number | null; month: number | null; day: number | null;
  /** S / T of the close system → ITC SK / ITC SS (null for the other layouts) */
  plantCode: string | null; plant: string | null;
  /** char 10 and what it means */
  shiftCode: string | null; shift: 'DS' | 'NS' | 'DS,NS' | null;
  /** char 7 (char 6 when char 7 is "_") — the seamer / sealer */
  lineCode: string | null;
  /** chars 6–7, the "digit 6 (Line)" column of the factory's SAP sheets */
  digit6: string | null;
}

const clean = (b: unknown) => String(b ?? '').trim().toUpperCase().replace(/\s+/g, '');

/** chars 8–10 → date and shift; `refYear` (e.g. the posting year) picks the decade for the 1-digit year */
export function decodeBatch(raw: unknown, refYear?: number | null): BatchInfo | null {
  const b = clean(raw);
  if (b.length < 9) return null;
  const at = (i: number) => b[i - 1] ?? '';
  const m = MONTH_CODES.indexOf(at(8)) + 1 || null;
  const d = DAY_CODES.indexOf(at(9)) + 1 || null;
  let year: number | null = null;
  if (/\d/.test(at(1))) {
    const ref = refYear ?? new Date().getFullYear();
    year = Math.floor(ref / 10) * 10 + Number(at(1));
    if (year > ref + 1) year -= 10;
  }
  let prodDate: string | null = null;
  if (year && m && d) {
    const dt = new Date(Date.UTC(year, m - 1, d));
    if (dt.getUTCMonth() === m - 1) prodDate = dt.toISOString().slice(0, 10);
  }
  const close = /^\d[ST]\d/.test(b);
  const lc = at(7) === '_' ? at(6) : at(7);
  const sc = at(10) || null;
  const shift = !sc ? null : sc === 'S' ? 'DS,NS' : /^[1-9XYZ]$/.test(sc) ? 'DS' : 'NS';
  return {
    batch: b, prodDate, year, month: m, day: d,
    plantCode: close ? at(2) : null, plant: close ? PLANTS[at(2)] ?? null : null,
    shiftCode: sc, shift, lineCode: lc && lc !== '_' ? lc : null, digit6: b.slice(5, 7) || null,
  };
}

/** the line of a line code for a container type (Can / Cup / Pouch / Sachet / Spout); null = the standard does not say */
export function lineOfCode(code: string | null | undefined, pkg: string | null | undefined): string | null {
  const c = clean(code);
  if (c.length !== 1) return null;
  const p = String(pkg ?? '').toUpperCase();
  if (/CAN/.test(p)) return /[A-Z]/.test(c) ? `Can ${c}` : null;
  if (/CUP/.test(p)) return CUP_SEALERS[c] ?? null;
  if (/SACHET/.test(p)) return c === 'A' ? 'Pouch Sachet' : null;
  if (/POUCH/.test(p)) return POUCH_SEALERS[c] ?? null;
  if (/SPOUT/.test(p)) return SPOUT_SEALERS[c] ?? null;
  return null;
}

/** line of a batch (`digit6` alone works too: "SU", "1_", "8B") */
export function lineOfBatch(batchOrDigit6: string | null | undefined, pkg: string | null | undefined): string | null {
  const s = clean(batchOrDigit6);
  if (!s) return null;
  if (s.length === 2) return lineOfCode(s[1] === '_' ? s[0] : s[1], pkg);
  return lineOfCode(decodeBatch(s)?.lineCode, pkg);
}
