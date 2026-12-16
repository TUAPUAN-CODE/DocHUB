/** pure helpers of years.ts (kept apart so the tests need no database) */
export const MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
export const pad = (n: number) => String(n).padStart(2, '0');

/** the kinds of monthly file of one year folder: kind = name with "<year>-<MM>" replaced by {ym} */
export function kindsOf(year: number, months: { mm: number; files: { id: string; name: string }[] }[]): Map<string, { fileId: string; mm: number }> {
  const out = new Map<string, { fileId: string; mm: number }>();
  for (const m of months) {
    const ym = `${year}-${pad(m.mm)}`;
    for (const f of m.files) {
      if (!f.name.includes(ym)) continue;
      const kind = f.name.replace(ym, '{ym}');
      if (!out.has(kind)) out.set(kind, { fileId: f.id, mm: m.mm });
    }
  }
  return out;
}

/** the description of the copy speaks of its own month: "… มกราคม 2026" / "2026-01" → "… มีนาคม 2027" / "2027-03" */
export function retitle(text: string | null, from: { y: number; mm: number }, to: { y: number; mm: number }): string | null {
  if (!text) return text;
  return text
    .split(`${from.y}-${pad(from.mm)}`).join(`${to.y}-${pad(to.mm)}`)
    .split(`${MONTHS[from.mm - 1]} ${from.y}`).join(`${MONTHS[to.mm - 1]} ${to.y}`)
    .split(String(from.y)).join(String(to.y));
}

