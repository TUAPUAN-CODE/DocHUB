/**
 * The master list of lines: folder "Line / PKG" (outermost) › file "Line / PKG" › sheet "ไลน์" (owner's request 2026-12-22).
 * One row per line: name · Packaging (Cup / Can / Pouch) · Plant (PF1 / PF2). Every Line drop-down of the RFT sheets (IR, WH, the daily production file)
 * takes its choices from here, and the daily production file fills Packaging + Plant from it when the Line is picked.
 * Pure helpers (no database) — linePkg.ts does the database work.
 */
import { DEFAULT_LINES } from './lines';

export const LINE_PKG_FOLDER = 'Line / PKG';
export const LINE_PKG_FILE = 'Line / PKG';
export const LINE_PKG_SHEET = 'ไลน์';
export const LINE_PKG_COL = { name: 'ชื่อไลน์', pkg: 'Packaging', plant: 'โรง' } as const;
export const PKG_CHOICES = ['Cup', 'Can', 'Pouch'] as const;
export const PLANT_CHOICES = ['PF1', 'PF2'] as const;

/** the lines of the owner's list of 2026-12-22, in his order (Spout / Sachet / Auto / FD / Dollop … are all Pouch) */
export const OWNER_LINES = ['Cup1', 'Cup2', 'Cup3', 'Cup4', 'Cup5', 'Cup6', 'Cup7', 'Cup9', 'Can F', 'Can K', 'Can P', 'Can R', 'Can T', 'Can U', 'Can Y', 'Can Z',
  'Pouch PF2', 'Pouch Sachet', 'Pouch Spout 1', 'Cup10', 'Cup11', 'Cup12', 'Cup13', 'Can B', 'Can C', 'Can D', 'Can E', 'Can H', 'Can J', 'Cup8', 'Pouch PF1',
  'Auto C', 'Auto D', 'Auto A', 'Auto B', 'Auto E', 'Pouch VS', 'Auto F', 'Freeze Dry', 'Cup 14', 'Pouch Spout 2', 'Pouch Spout 3', 'Big Spout', 'Pouch Jerky', 'Dollop'];

export interface LinePkgRow { name: string; pkg: 'Cup' | 'Can' | 'Pouch'; plant: 'PF1' | 'PF2' }
/** Cup… → Cup · Can… → Can · everything else (Pouch / Auto / Spout / Sachet / Freeze Dry / Dollop) → Pouch */
export const pkgOfLineName = (name: string): LinePkgRow['pkg'] => (/^cup/i.test(name) ? 'Cup' : /^can\b/i.test(name) ? 'Can' : 'Pouch');

/** the plant comes from the start-up registry (the owner's list of 2026-12-16): "Freeze Dry" is the line "FD" there */
export function defaultLinePkgRows(): LinePkgRow[] {
  const byName = new Map(DEFAULT_LINES.map((l) => [l.name.toLowerCase(), l]));
  return OWNER_LINES.map((name) => {
    const l = byName.get(name === 'Freeze Dry' ? 'fd' : name.toLowerCase());
    return { name, pkg: pkgOfLineName(name), plant: l?.plantId === 1 ? 'PF1' : 'PF2' } as LinePkgRow;
  });
}
