import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import type { LineNumbers, LineResult, LineSeries, LinesReport } from './api';

/**
 * Shared pieces of the RFT Report pages: the three ways to look at the data (year to year, month to month, day to day in a month),
 * the labels of a bucket and the cards every tab is built from.
 */
export type View = 'y' | 'm' | 'd';
export const VIEWS: { key: View; label: string; hint: string }[] = [
  { key: 'y', label: 'รายปี', hint: 'เทียบปีต่อปี' },
  { key: 'm', label: 'รายเดือน', hint: 'เทียบเดือนต่อเดือนในปีที่เลือก' },
  { key: 'd', label: 'รายวัน', hint: 'เทียบวันต่อวันในเดือนที่เลือก' },
];
/** months are shown in English everywhere (as in the Power BI deck) */
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MONTHS_FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** the years a "รายปี" view compares: the chosen year and the two before it */
export const yearsOf = (year: number) => [year - 2, year - 1, year];
export const periodText = (view: View, year: number, month: number | null, day?: number | null) =>
  view === 'y' ? `${yearsOf(year)[0]}–${year}` : view === 'd' && month ? `${day ? `${day} ` : ''}${MONTHS_FULL[month - 1]} ${year}` : `${year}`;
/** 2026 → 2026 · 2026-03 → Mar · 2026-03-07 → 7 */
export const bucketLabel = (b: string) => (b.length === 4 ? b : b.length === 7 ? MONTHS[+b.slice(5) - 1] : String(+b.slice(8)));
export const bucketHead = (v: View) => (v === 'y' ? 'ปี' : v === 'm' ? 'เดือน' : 'วันที่');

export const pct = (v: number | null | undefined, d = 2) => (v === null || v === undefined ? '–' : (v * 100).toFixed(d) + '%');
export const num = (v: number | null | undefined) => (v === null || v === undefined ? '–' : Math.round(v).toLocaleString());

/** Year / Month / Date drop-downs, each with "All": Year = All → year by year · a year → its months · a month → its days · a day → that day */
export function PeriodSelect({ years, year, month, day, view, onChange }: { years: number[]; year: number; month: number | null; day: number | null; view: View; onChange: (n: { view: View; year: number; month: number | null; day: number | null }) => void }) {
  const dim = month ? new Date(year, month, 0).getDate() : 31;
  const lab = 'text-xs text-muted';
  const sel = 'mt-0.5 block w-full min-w-[6.5rem] rounded-xl border border-line bg-surface px-3 py-2 text-base outline-none focus:border-primary disabled:opacity-50';
  return (
    <div className="flex flex-wrap items-end gap-2">
      <label className={lab}>Year
        <select className={sel} value={view === 'y' ? 'all' : year} onChange={(e) => (e.target.value === 'all' ? onChange({ view: 'y', year, month: null, day: null }) : onChange({ view: view === 'y' ? 'm' : view, year: Number(e.target.value), month: view === 'd' ? month : null, day: null }))}>
          <option value="all">All</option>{years.map((y) => <option key={y} value={y}>{y}</option>)}
        </select></label>
      <label className={lab}>Month
        <select className={sel} disabled={view === 'y'} value={view === 'd' ? month ?? 'all' : 'all'} onChange={(e) => (e.target.value === 'all' ? onChange({ view: 'm', year, month: null, day: null }) : onChange({ view: 'd', year, month: Number(e.target.value), day: null }))}>
          <option value="all">All</option>{MONTHS_FULL.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}
        </select></label>
      <label className={lab}>Date
        <select className={sel} disabled={view !== 'd'} value={view === 'd' ? day ?? 'all' : 'all'} onChange={(e) => onChange({ view, year, month, day: e.target.value === 'all' ? null : Number(e.target.value) })}>
          <option value="all">All</option>{Array.from({ length: dim }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
        </select></label>
    </div>
  );
}

/** segmented buttons (รายปี | รายเดือน | รายวัน …) */
export function Segmented<K extends string>({ value, options, onChange, className }: { value: K; options: { key: K; label: string; hint?: string }[]; onChange: (k: K) => void; className?: string }) {
  return (
    <div role="tablist" className={cn('inline-flex rounded-xl border border-[#D6E6FA] bg-[#F2F8FF] p-1', className)}>
      {options.map((o) => (
        <button key={o.key} type="button" role="tab" aria-selected={o.key === value} title={o.hint} onClick={() => onChange(o.key)}
          className={cn('min-w-[4.5rem] rounded-lg px-3 py-1.5 text-sm font-medium transition-colors', o.key === value ? 'bg-[#1769E0] text-white shadow-sm' : 'text-[#5B6B8A] hover:bg-[#1769E0]/10 hover:text-[#0B3A8C]')}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Card({ title, sub, right, children, className, pad = true }: { title?: ReactNode; sub?: ReactNode; right?: ReactNode; children: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={cn('min-w-0 overflow-hidden rounded-2xl border border-[#D6E6FA] bg-white shadow-[0_1px_2px_rgba(11,31,68,0.04)]', className)}>
      {(title || right) && (
        <div className="flex flex-wrap items-center gap-2 border-b border-[#D6E6FA] px-4 py-3">
          <div className="mr-auto min-w-0">
            {title && <h2 className="flex items-center gap-2 text-[15px] font-semibold text-[#0B3A8C]"><span aria-hidden className="inline-block h-4 w-1 shrink-0 rounded-full bg-[#F28C28]" />{title}</h2>}
            {sub && <div className="mt-0.5 text-xs text-[#5B6B8A]">{sub}</div>}
          </div>
          {right}
        </div>
      )}
      <div className={cn(pad && 'p-3 sm:p-4')}>{children}</div>
    </section>
  );
}

/** a KPI tile; `vs` = the baseline the value is compared with (green at or above it, red below) */
export function Kpi({ title, value, sub, rate, vs, big }: { title: string; value: string; sub?: ReactNode; rate?: number | null; vs?: number; big?: boolean }) {
  const tone = rate == null || vs === undefined ? null : rate >= vs ? 'good' : 'bad';
  return (
    <div className="relative overflow-hidden rounded-2xl border border-[#D6E6FA] bg-white p-3 pl-4 shadow-[0_1px_2px_rgba(11,31,68,0.04)] sm:p-4 sm:pl-5">
      <div className={cn('absolute inset-y-0 left-0 w-1.5', tone === 'good' ? 'bg-emerald-500' : tone === 'bad' ? 'bg-red-500' : 'bg-[#F28C28]')} />
      <div className="text-[11px] font-semibold uppercase tracking-wider text-[#8A97AD]">{title}</div>
      <div className={cn('mt-1 font-semibold tabular-nums tracking-tight text-[#0B3A8C]', big ? 'text-4xl' : 'text-2xl sm:text-[28px]', tone === 'good' && 'text-emerald-700', tone === 'bad' && 'text-red-600')}>{value}</div>
      {tone && rate != null && vs !== undefined && (
        <div className={cn('mt-0.5 text-xs font-medium', tone === 'good' ? 'text-emerald-700' : 'text-red-700')}>
          {rate - vs >= 0 ? '▲ +' : '▼ '}{((rate - vs) * 100).toFixed(2)}% จาก Baseline {(vs * 100).toFixed(2)}%
        </div>
      )}
      {sub && <div className="mt-0.5 text-xs text-muted">{sub}</div>}
    </div>
  );
}

const numbers = (p: number, pd: number, lb: number, wh: number): LineNumbers => {
  const r = (n: number) => (p > 0 ? 1 - n / p : null);
  return { production: p, nrftPd: pd, nrftLabel: lb, nrftTotal: pd + lb, nrftWh: wh, rftPct: r(pd + lb), rftPdPct: r(pd), rftWhPct: r(wh) };
};
const blank = (bucket: string): LineSeries => ({ bucket, ...numbers(0, 0, 0, 0) });

/** "รายปี": one lines report per year (each asked by year) put together as one report with a bucket per year */
export function mergeYears(parts: { year: number; rep: LinesReport | null }[]): LinesReport | null {
  const have = parts.filter((p): p is { year: number; rep: LinesReport } => !!p.rep);
  if (!have.length) return null;
  const last = have[have.length - 1].rep;
  const buckets = parts.map((p) => String(p.year));
  const sum = (xs: LineNumbers[]) => numbers(xs.reduce((a, x) => a + x.production, 0), xs.reduce((a, x) => a + x.nrftPd, 0), xs.reduce((a, x) => a + x.nrftLabel, 0), xs.reduce((a, x) => a + x.nrftWh, 0));
  const yearPoint = (rep: LinesReport | undefined, y: string, pick: (r: LinesReport) => LineNumbers | undefined): LineSeries => {
    const x = rep ? pick(rep) : undefined;
    return x ? { bucket: y, ...numbers(x.production, x.nrftPd, x.nrftLabel, x.nrftWh) } : blank(y);
  };
  const byYear = new Map(have.map((p) => [String(p.year), p.rep]));
  const names = [...new Set(have.flatMap((p) => p.rep.lines.map((l) => l.line)))];
  const lines: LineResult[] = names.map((name) => {
    const series = buckets.map((y) => yearPoint(byYear.get(y), y, (r) => r.lines.find((l) => l.line === name)));
    const any = have.map((p) => p.rep.lines.find((l) => l.line === name)).filter(Boolean).pop()!;
    return { line: name, plant: any.plant, pkg: any.pkg, ...sum(series), series };
  });
  const order = new Map(last.lines.map((l, i) => [l.line, i]));
  lines.sort((a, b) => (order.get(a.line) ?? 1e6) - (order.get(b.line) ?? 1e6) || a.line.localeCompare(b.line, 'th', { numeric: true }));
  const tSeries = buckets.map((y) => yearPoint(byYear.get(y), y, (r) => r.total));
  return { ...last, by: 'year', from: `${buckets[0]}-01-01`, to: last.to, buckets, total: { ...sum(tSeries), series: tSeries }, lines };
}
