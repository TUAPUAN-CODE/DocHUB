import type { WidgetData } from '@/types';

/** stands behind the addresses of the model's files (public/bone3d): count it up with them, so no browser mixes an old mesh with a new picture */
export const VER = '?v=7';

/** The ten bone parts of F3QCPF51 in the order they are laid out around the fish (top row, bottom row) */
export const BONE_PARTS: { n: number; name: string; color: string; top: boolean }[] = [
  { n: 8, name: 'ก้าง Boomerang', color: '#4de1ff', top: true }, { n: 9, name: 'ก้างกระดูกแตก', color: '#ffd23f', top: true },
  { n: 4, name: 'ก้างลูกครีบ', color: '#ff8a3d', top: true }, { n: 6, name: 'ก้างกระดูกกระโดง', color: '#7fee55', top: true },
  { n: 7, name: 'ก้างปลายหาง', color: '#ff5d73', top: true },
  { n: 5, name: 'ก้างแก้ม', color: '#ff9ecb', top: false }, { n: 3, name: 'ก้างท้อง', color: '#b79bff', top: false },
  { n: 2, name: 'ก้างข้างลำตัว', color: '#3df0b0', top: false }, { n: 1, name: 'ก้างเข็มหมุด', color: '#5b9dff', top: false },
  { n: 10, name: 'ก้าง Back bone', color: '#ff6cf0', top: false },
];

/** "No.2 ก้างข้างลำตัว 1-2 cm" → 2 (null: the column is not a bone part) */
export const partNo = (name: string | null | undefined): number | null => { const m = /No\.?\s*(\d+)/i.exec(name ?? ''); return m ? Number(m[1]) : null; };
/** "No.2 ก้างข้างลำตัว 1-2 cm" → "1-2 cm" ('' = the part has no sizes) */
export const partSize = (name: string): string => /[<>]?\s*\d+(\.\d+)?(\s*-\s*\d+(\.\d+)?)?\s*cm\s*$/i.exec(name)?.[0].trim() ?? '';

export interface PartCount { total: number; sizes: { label: string; value: number }[]; shifts: { label: string; value: number }[] }
/** counts per part from the widget's data: one series per column (No.1, No.2 <1 cm …), categories = shift (DS / NS) */
export function partCounts(data: WidgetData | undefined): Record<number, PartCount> {
  const out: Record<number, PartCount> = {};
  for (const s of data?.series ?? []) {
    const n = partNo(s.name);
    if (n === null) continue;
    const p = (out[n] ??= { total: 0, sizes: [], shifts: data!.categories.map((c) => ({ label: c, value: 0 })) });
    const sum = s.values.reduce<number>((t, v) => t + (v ?? 0), 0);
    p.total += sum;
    const size = partSize(s.name);
    if (size) p.sizes.push({ label: size, value: sum });
    s.values.forEach((v, i) => { p.shifts[i].value += v ?? 0; });
  }
  return out;
}
