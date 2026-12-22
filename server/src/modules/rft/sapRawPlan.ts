/** pure helpers of the "SAP Raw" folder (kept apart from the database code so the tests need no database) */
import { decodeBatch } from './batchCode';
import type { SapLineMap } from './lineReport';
import { normPlant } from './model';
import { key, SapRow } from './parse';

export const SAP_RAW_FOLDER = 'SAP Raw';
export const sapRawFile = (ym: string) => `SAP Raw ${ym}`;
export const SAP_RAW_SHEET = 'SAP';

/** the columns of the file SAP exports (Goods receipts 101 / 102), in the same order and with the same names: paste or import it as it is */
export const SAP_RAW_COLS: { name: string; dataType: 'date' | 'varchar' | 'float'; width: number; required?: boolean }[] = [
  { name: 'Posting Date', dataType: 'date', width: 120, required: true },
  { name: 'Entry Date', dataType: 'date', width: 120 },
  { name: 'Movement Type', dataType: 'varchar', width: 100 },
  { name: 'Material Document', dataType: 'varchar', width: 130 },
  { name: 'Order', dataType: 'varchar', width: 120 },
  { name: 'Material', dataType: 'varchar', width: 170, required: true },
  { name: 'Material Description', dataType: 'varchar', width: 240 },
  { name: 'Batch', dataType: 'varchar', width: 110 },
  { name: 'Trans. / Event Type', dataType: 'varchar', width: 90 },
  { name: 'Quantity', dataType: 'float', width: 100, required: true },
  { name: 'Base Unit of Measure', dataType: 'varchar', width: 80 },
  { name: 'Qty in unit of entry', dataType: 'float', width: 100 },
  { name: 'Unit of Entry', dataType: 'varchar', width: 80 },
  { name: 'Storage Location', dataType: 'varchar', width: 90 },
  { name: 'Time of Entry', dataType: 'varchar', width: 90 },
  { name: 'Date of Manufacture', dataType: 'date', width: 120 },
  { name: 'SLED/BBD', dataType: 'date', width: 110 },
  { name: 'Cost Center', dataType: 'varchar', width: 90 },
  { name: 'G/L Account', dataType: 'varchar', width: 100 },
  { name: 'Text', dataType: 'varchar', width: 160 },
];

/**
 * A raw SAP row has no "digit 6 (Line)" / Shift / Plant columns (the factory's Excel adds them with formulas): the line and the shift are read
 * from the batch code (SRDCS002: chars 6–7 = line code, char 10 = shift, 1–9 / X / Y / Z = DS, the other letters = NS). Columns that are filled stay as typed.
 */
export function deriveFromBatch(r: SapRow): SapRow {
  const b = decodeBatch(r.batch, r.postingDate ? Number(r.postingDate.slice(0, 4)) : null);
  if (!b) return r;
  return { ...r, line: r.line ?? b.digit6, shift: r.shift ?? (b.shift === 'DS' || b.shift === 'NS' ? b.shift : null) };
}

/**
 * The plant (PF1 / PF2) of a raw row, second choice after the history (fillPlantsByLine): the sheet "SAP Line" of "RFT ตั้งค่า" lists plant + PKG + line code → line, so a PKG + code that belongs
 * to one plant only tells the plant. A code both plants use stays without plant (the page "แถวที่ไม่รู้โรง/ชนิด" lists it).
 */
export function fillPlants(rows: SapRow[], map: SapLineMap[]): SapRow[] {
  const by = new Map<string, Set<string>>();
  for (const m of map) {
    const p = normPlant(m.plant);
    if (!p) continue;
    const k = `${key(m.pkg)}|${key(m.code)}`;
    const s = by.get(k) ?? new Set<string>();
    s.add(p);
    by.set(k, s);
  }
  return rows.map((r) => {
    if (r.plant || !r.line) return r;
    const s = by.get(`${key(r.pkg)}|${key(r.line)}`);
    return s && s.size === 1 ? { ...r, plant: [...s][0] } : r;
  });
}

const sig = (r: SapRow) => JSON.stringify([String(r.materialDoc ?? '').trim(), String(r.material ?? '').trim(), r.postingDate, r.quantity, String(r.batch ?? '').trim()]);
/** the rows of `raw` that `known` (the monthly files of "SAP Quantity") does not have yet — a month that is in both places is counted once */
export function withoutKnown(raw: SapRow[], known: SapRow[]): SapRow[] {
  const have = new Set(known.map(sig));
  return raw.filter((r) => !have.has(sig(r)));
}

/**
 * Some line codes (Pouch 9_ / A_ / E_ / F_ …) are used by both plants, so "SAP Line" cannot tell the plant. Then the product does: a product is made in
 * one plant almost always, so a row without plant takes the plant most of the rows with the same Material have (rows of the year that already
 * have one — typed in "SAP Quantity" or found from the table). A product not seen before stays without plant (listed on the page of unmapped rows).
 * On the 17,269 rows of 2026-11 this was right in 97.6 % of the rows it could fill.
 */
export function fillPlantsByMaterial(rows: SapRow[], learnFrom: SapRow[]): SapRow[] {
  const count = new Map<string, Map<string, number>>();
  for (const r of [...learnFrom, ...rows]) {
    const p = normPlant(r.plant);
    if (!p || !r.material) continue;
    const m = count.get(r.material) ?? new Map<string, number>();
    m.set(p, (m.get(p) ?? 0) + 1);
    count.set(r.material, m);
  }
  const best = new Map<string, string>();
  for (const [mat, m] of count) {
    const top = [...m].sort((a, b) => b[1] - a[1]);
    if (top.length === 1 || top[0][1] > top[1][1]) best.set(mat, top[0][0]);
  }
  return rows.map((r) => (r.plant || !r.material || !best.has(r.material) ? r : { ...r, plant: best.get(r.material)! }));
}

/**
 * The plant of a raw row from the history of the year: the plant most rows with the same PKG + line code (digit 6) have had so far (rows that
 * already have a plant: the monthly files of "SAP Quantity"). Tried on the owner's 2026 files, month by month from the months before it, this was
 * right in 99.6–99.8 % of the rows with 99.9 % covered (2026-11: 62 wrong of 17,269) — better than the product (Material), which is made in both plants
 * for 593 of 1,479 codes. A code that has no history yet stays without plant (the next steps try "SAP Line" and the product).
 */
export function fillPlantsByLine(rows: SapRow[], learnFrom: SapRow[]): SapRow[] {
  const count = new Map<string, Map<string, number>>();
  for (const r of learnFrom) {
    const p = normPlant(r.plant);
    if (!p || !r.line) continue;
    const k = `${key(r.pkg)}|${key(r.line)}`;
    const m = count.get(k) ?? new Map<string, number>();
    m.set(p, (m.get(p) ?? 0) + 1);
    count.set(k, m);
  }
  const best = new Map<string, string>();
  for (const [k, m] of count) {
    const top = [...m].sort((a, b) => b[1] - a[1]);
    if (top.length === 1 || top[0][1] > top[1][1]) best.set(k, top[0][0]);
  }
  return rows.map((r) => {
    if (r.plant || !r.line) return r;
    const p = best.get(`${key(r.pkg)}|${key(r.line)}`);
    return p ? { ...r, plant: p } : r;
  });
}
