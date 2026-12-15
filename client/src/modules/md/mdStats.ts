/**
 * MD analysis: the pure counting behind the charts of MdAnalysisPage (no React here).
 * A row = one check line of a metal detector report (server: modules/mdAnalysis/service.ts); ng = what did not pass on it (empty = OK).
 */
export type V = string | number | boolean | string[] | null;
export interface MdRow { id: string; fileId: string; fileName: string; docNo: string | null; day: string | null; order: number; cells: V[]; ng: string[] }
export interface MdResult { form: 'belt' | 'pipe'; docNo: string; title: string; from: string; to: string; documents: number; columns: string[]; rows: MdRow[]; truncated: boolean; limit: number }

export const BLANK = '(ไม่ระบุ)';
export const OTHER = 'อื่น ๆ';
export const OK = 'OK';
export const NG = 'NG';

/** categorical slots in fixed order (identity follows the category, never its rank) */
export const SERIES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
/** status colours: only for OK / NG, always with the word next to them */
export const STATUS = { [OK]: '#16A34A', [NG]: '#DC2626' } as Record<string, string>;

export interface Dim { key: string; label: string; col?: string; get?: (r: MdRow) => (string | null)[] }
export const DIMS: Dim[] = [
  { key: 'fail', label: 'จุดที่ไม่ผ่าน (NG)', get: (r) => r.ng },
  { key: 'status', label: 'ผลตรวจ (OK / NG)', get: (r) => [r.ng.length ? NG : OK] },
  { key: 'machine', label: 'หมายเลขเครื่อง', col: 'หมายเลขเครื่อง' },
  { key: 'program', label: 'โปรแกรม / Sensitivity', col: 'โปรแกรม / Sensitivity' },
  { key: 'shift', label: 'กะ (Shift)', col: 'กะ (Shift)' },
  { key: 'freq', label: 'ความถี่ (F)', col: 'ความถี่ (F)' },
  { key: 'checker', label: 'Checked By', col: 'Checked By' },
  { key: 'material', label: 'วัตถุดิบ', col: 'วัตถุดิบ' },
  { key: 'code', label: 'Code', col: 'Code' },
  { key: 'cause', label: 'Cause / Corrective action', col: 'Cause / Corrective action' },
  { key: 'doc', label: 'เลขที่ใบตรวจ', get: (r) => [r.docNo] },
  { key: 'month', label: 'เดือน', get: (r) => [r.day ? r.day.slice(0, 7) : null] },
];
export const dimOf = (key: string) => DIMS.find((d) => d.key === key) ?? DIMS[0];

export const text = (v: V): string => (v == null ? '' : Array.isArray(v) ? v.join(', ') : typeof v === 'boolean' ? (v ? 'ใช่' : 'ไม่ใช่') : String(v));

/** the categories of one row on a dimension (a multi-select gives several; blank → "(ไม่ระบุ)") */
export function valuesOf(dim: Dim, r: MdRow, columns: string[]): string[] {
  let raw: (string | null)[];
  if (dim.get) raw = dim.get(r);
  else {
    const i = columns.indexOf(dim.col!);
    const v = i < 0 ? null : r.cells[i];
    raw = Array.isArray(v) ? v : [v == null ? null : text(v)];
  }
  const out = raw.map((x) => (x == null || String(x).trim() === '' ? BLANK : String(x).trim()));
  return out.length ? out : (dim.key === 'fail' ? [] : [BLANK]);
}

export interface Count { name: string; count: number }
/** count rows per category, biggest first */
export function countBy(rows: MdRow[], dim: Dim, columns: string[]): Count[] {
  const m = new Map<string, number>();
  for (const r of rows) for (const v of new Set(valuesOf(dim, r, columns))) m.set(v, (m.get(v) ?? 0) + 1);
  return [...m.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/** keep the top n, fold the rest into "อื่น ๆ" (kept last) */
export function topN(list: Count[], n: number): Count[] {
  if (list.length <= n) return list;
  const rest = list.slice(n).reduce((s, x) => s + x.count, 0);
  return [...list.slice(0, n), { name: OTHER, count: rest }];
}

export interface ParetoPoint extends Count { share: number; cum: number }
/** Pareto: categories biggest first, each one's share of the total and the running total (both in %), "อื่น ๆ" last */
export function pareto(list: Count[], n = 15): ParetoPoint[] {
  const total = list.reduce((s, x) => s + x.count, 0);
  let run = 0;
  return topN(list, n).map((x) => {
    run += x.count;
    return { ...x, share: total ? (x.count / total) * 100 : 0, cum: total ? (run / total) * 100 : 0 };
  });
}

export type Grain = 'day' | 'week' | 'month';
const pad = (n: number) => String(n).padStart(2, '0');
/** the start (Monday) of the ISO week of a yyyy-MM-dd */
export function weekOf(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}
export const bucketOf = (day: string, g: Grain) => (g === 'month' ? day.slice(0, 7) : g === 'week' ? weekOf(day) : day);

export interface TrendPoint { key: string; ok: number; ng: number; total: number; pct: number | null }
/** checks per day / week / month: OK and NG lines, and the share of NG */
export function trend(rows: MdRow[], g: Grain): TrendPoint[] {
  const m = new Map<string, TrendPoint>();
  for (const r of rows) {
    if (!r.day) continue;
    const k = bucketOf(r.day, g);
    const p = m.get(k) ?? { key: k, ok: 0, ng: 0, total: 0, pct: null };
    if (r.ng.length) p.ng++; else p.ok++;
    p.total++;
    m.set(k, p);
  }
  return [...m.values()].sort((a, b) => a.key.localeCompare(b.key)).map((p) => ({ ...p, pct: p.total ? (p.ng / p.total) * 100 : null }));
}

/** "19.50" / "7:05" → minutes after midnight */
export function minutesOf(v: V): number | null {
  const m = /^\s*(\d{1,2})[.:](\d{2})\s*$/.exec(text(v));
  if (!m) return null;
  const h = +m[1], mi = +m[2];
  return h < 24 && mi < 60 ? h * 60 + mi : null;
}

export type HistKind = 'hour' | 'perDoc' | 'gap';
export const HIST: { value: HistKind; label: string; unit: string }[] = [
  { value: 'hour', label: 'ชั่วโมงที่ตรวจ', unit: 'ชั่วโมง' },
  { value: 'perDoc', label: 'จำนวนรายการต่อใบตรวจ', unit: 'รายการ / ใบ' },
  { value: 'gap', label: 'ระยะห่างระหว่างการตรวจ (นาที)', unit: 'นาที' },
];

/** the numbers a histogram bins */
export function histValues(rows: MdRow[], columns: string[], kind: HistKind): number[] {
  const t = columns.indexOf('เวลา');
  if (kind === 'hour') return rows.map((r) => (t < 0 ? null : minutesOf(r.cells[t]))).filter((x): x is number => x != null).map((m) => Math.floor(m / 60));
  const byDoc = new Map<string, MdRow[]>();
  for (const r of rows) { const a = byDoc.get(r.fileId) ?? []; a.push(r); byDoc.set(r.fileId, a); }
  if (kind === 'perDoc') return [...byDoc.values()].map((a) => a.length);
  // gap: minutes between one check and the next of the same document (in time order; past midnight counts on)
  const out: number[] = [];
  for (const a of byDoc.values()) {
    if (t < 0) break;
    // the order typed in the document is the order of the checks; a time smaller than the one before = after midnight
    const ordered = [...a].sort((x, y) => x.order - y.order).map((r) => minutesOf(r.cells[t])).filter((x): x is number => x != null);
    for (let i = 1; i < ordered.length; i++) {
      let g = ordered[i] - ordered[i - 1];
      if (g < 0) g += 1440;
      out.push(g);
    }
  }
  return out;
}

export interface Bin { label: string; from: number; to: number; count: number }
/** equal-width bins: the 24 hours for "hour", else about √n bins (at most 20) of a round width */
export function bins(values: number[], kind: HistKind): Bin[] {
  if (kind === 'hour') {
    const c = Array.from({ length: 24 }, (_, h) => ({ label: pad(h), from: h, to: h + 1, count: 0 }));
    for (const v of values) if (v >= 0 && v < 24) c[v].count++;
    return c;
  }
  if (!values.length) return [];
  const min = Math.min(...values), max = Math.max(...values);
  const k = Math.min(20, Math.max(5, Math.ceil(Math.sqrt(values.length))));
  const raw = (max - min + 1) / k;
  const steps = [1, 2, 5, 10, 15, 20, 30, 60, 120, 240];
  const w = steps.find((s) => s >= raw) ?? Math.ceil(raw);
  const start = Math.floor(min / w) * w;
  const n = Math.floor((max - start) / w) + 1;
  const out = Array.from({ length: n }, (_, i) => ({ from: start + i * w, to: start + (i + 1) * w, count: 0, label: w === 1 ? String(start + i) : `${start + i * w}–${start + (i + 1) * w - 1}` }));
  for (const v of values) out[Math.floor((v - start) / w)].count++;
  return out;
}

export interface Stats { n: number; mean: number | null; median: number | null; min: number | null; max: number | null }
export function stats(values: number[]): Stats {
  if (!values.length) return { n: 0, mean: null, median: null, min: null, max: null };
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return { n: s.length, mean: s.reduce((a, b) => a + b, 0) / s.length, median: s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2, min: s[0], max: s[s.length - 1] };
}

/** sort key of a cell: numbers as numbers, times as minutes, the rest as text ("" last) */
export function compareCells(a: V, b: V): number {
  const ea = a == null || (Array.isArray(a) && !a.length) || text(a) === '', eb = b == null || (Array.isArray(b) && !b.length) || text(b) === '';
  if (ea || eb) return ea === eb ? 0 : ea ? 1 : -1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  const ma = minutesOf(a), mb = minutesOf(b);
  if (ma != null && mb != null) return ma - mb;
  return text(a).localeCompare(text(b), 'th', { numeric: true });
}
