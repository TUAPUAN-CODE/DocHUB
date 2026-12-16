import { useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { cn } from '@/lib/cn';

/** click a header to sort; with "เรียงหลายระดับ" on (or Shift + click) the next column is added as the 2nd, 3rd … level (e.g. โรง → ไลน์ → กะ) */
export type SortDir = 1 | -1;
export interface SortState<K extends string> { key: K; dir: SortDir; sorts: { key: K; dir: SortDir }[]; multi: boolean; setMulti: (v: boolean) => void; toggle: (k: K, additive?: boolean) => void; cmp: <T>(get: (x: T, k: K) => string | number | null) => (a: T, b: T) => number }

export function useSort<K extends string>(initial: K, dir: SortDir = 1): SortState<K> {
  const [sorts, setSorts] = useState<{ key: K; dir: SortDir }[]>([{ key: initial, dir }]);
  const [multi, setMulti] = useState(false);
  const flip = (d: SortDir): SortDir => (d === 1 ? -1 : 1);
  const toggle = (k: K, additive = false) => setSorts((cur) => {
    const i = cur.findIndex((x) => x.key === k);
    if (additive || multi) {
      if (i >= 0) return cur.map((x, j) => (j === i ? { ...x, dir: flip(x.dir) } : x));
      return [...cur, { key: k, dir: 1 }];
    }
    if (i === 0 && cur.length === 1) return [{ key: k, dir: flip(cur[0].dir) }];
    return [{ key: k, dir: k === initial ? dir : -1 }];
  });
  const cmp = <T,>(get: (x: T, k: K) => string | number | null) => (a: T, b: T) => {
    for (const s of sorts) {
      const x = get(a, s.key), y = get(b, s.key);
      if (x === null && y === null) continue;
      if (x === null) return 1;
      if (y === null) return -1;
      const r = (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'th', { numeric: true })) * s.dir;
      if (r !== 0) return r;
    }
    return 0;
  };
  return { key: sorts[0].key, dir: sorts[0].dir, sorts, multi, setMulti, toggle, cmp };
}

export function Th<K extends string>({ k, s, children, right, className }: { k: K; s: SortState<K>; children: React.ReactNode; right?: boolean; className?: string }) {
  const i = s.sorts.findIndex((x) => x.key === k);
  const cur = i >= 0 ? s.sorts[i] : null;
  return (
    <th className={cn('cursor-pointer select-none whitespace-nowrap p-2 font-medium hover:bg-white/10', right && 'text-right', className)} onClick={(e) => s.toggle(k, e.shiftKey)}>
      {children}
      {cur && (cur.dir === 1 ? <ArrowUp className="ml-0.5 inline h-3 w-3" /> : <ArrowDown className="ml-0.5 inline h-3 w-3" />)}
      {cur && s.sorts.length > 1 && <sup className="ml-0.5 text-[10px]">{i + 1}</sup>}
    </th>
  );
}
export const head = 'bg-[#0f7a8c] text-left text-xs text-white';

/** the switch that goes next to a sortable table */
export function MultiSortToggle({ s: st }: { s: { multi: boolean; setMulti: (v: boolean) => void } }) {
  return (
    <label className="flex cursor-pointer select-none items-center gap-1.5 text-xs text-muted" title="เปิดแล้วคลิกหัวคอลัมน์เพิ่มเพื่อเรียงต่อเป็นระดับที่ 2, 3 (เช่น โรง → ไลน์ → กะ) · บนคอมพิวเตอร์กด Shift + คลิกได้เช่นกัน">
      <input type="checkbox" checked={st.multi} onChange={(e) => { st.setMulti(e.target.checked); }} className="h-4 w-4" />เรียงหลายระดับ
    </label>
  );
}
