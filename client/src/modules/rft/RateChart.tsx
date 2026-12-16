import { Fragment, useEffect, useState } from 'react';
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Point } from './api';
import { cn } from '@/lib/cn';
import { bucketLabel } from './ui';

export const DEFAULT_TARGET = 0.97;
/** y-axis ticks from `min` to 100 (about 6 of them) */
export function ticksOf(min: number): number[] {
  const span = 100 - min; const step = span <= 6 ? 1 : span <= 12 ? 2 : span <= 30 ? 5 : 10;
  const out: number[] = []; for (let v = Math.ceil(min / step) * step; v <= 100; v += step) out.push(v);
  if (out[out.length - 1] !== 100) out.push(100);
  return out;
}
export const BASELINE_COLOR = '#EA580C';
/** blue first (the main line), then colours that stay apart from the orange Baseline */
export const COLORS = ['#1769E0', '#0EA5E9', '#16A34A', '#7C3AED', '#0D9488', '#DB2777', '#DC2626'];
/** rftLabelPct = %RFT of the labelling alone = 1 − NRFT ปิดฉลาก / ยอดผลิต (not stored on the points, worked out here) */
export type RateField = 'rftPct' | 'rftPdPct' | 'rftWhPct' | 'rftLabelPct';
export interface RefLine { value: number; label?: string; color?: string }

const rateOf = (p: Point | undefined, f: RateField): number | null | undefined => (f === 'rftLabelPct' ? (p && p.production > 0 ? 1 - p.nrftLabel / p.production : null) : p?.[f]);

export interface BaseRow { name: string; color: string; values: string[] }
/** the y-axis width and the right margin of every chart that has a ValueTable: the table's columns line up with the chart's periods */
export const AXIS_W = 72;
export const PLOT_R = 16;
/** narrowest a period column may be: wider charts scroll sideways (chart and table together) on a phone */
export const colMinOf = (dense: boolean) => (dense ? 27 : 56);

/**
 * The numbers under a chart as a real table: one column per period (lined up with the chart), one row per series with its name in
 * the first column, cell borders all round. No number is ever drawn on top of a line.
 */
export function ValueTable({ labels, rows, dense }: { labels: string[]; rows: BaseRow[]; dense: boolean }) {
  const [hl, setHl] = useState<string | null>(null); // the row picked by a click (presenting): highlighted, a second click drops it
  useEffect(() => { if (hl !== null && !rows.some((r) => r.name === hl)) setHl(null); }, [rows, hl]);
  const cell = 'border border-[#D6E6FA] px-0.5 py-1 text-center tabular-nums leading-tight';
  const fs = dense ? 'text-[10px]' : 'text-[11.5px]';
  return (
    <div role="table" className="mt-1" style={{ display: 'grid', gridTemplateColumns: `${AXIS_W}px repeat(${labels.length}, minmax(0, 1fr))`, paddingRight: PLOT_R }}>
      <div role="columnheader" className={cn(cell, 'bg-[#F2F8FF] text-[10px] font-semibold uppercase tracking-wide text-[#8A97AD]')}>&nbsp;</div>
      {labels.map((l, i) => <div key={i} role="columnheader" className={cn(cell, fs, 'bg-[#F2F8FF] font-semibold text-[#0B3A8C]')}>{l}</div>)}
      {rows.map((r) => {
        const on = hl === r.name;
        const pick = () => setHl(on ? null : r.name);
        const mark = on ? 'cursor-pointer !bg-[#FFE8C2] font-bold shadow-[inset_0_2px_0_#F28C28,inset_0_-2px_0_#F28C28]' : 'cursor-pointer';
        return (
          <Fragment key={r.name}>
            <div role="rowheader" title={r.name} onClick={pick} className={cn(cell, 'flex items-center gap-1 overflow-hidden bg-[#F2F8FF] px-1 text-left text-[11px] font-semibold', mark, on && 'shadow-[inset_5px_0_0_#F28C28,inset_0_2px_0_#F28C28,inset_0_-2px_0_#F28C28]')} style={{ color: r.color }}>
              <span aria-hidden className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: r.color }} /><span className="truncate">{r.name}</span>
            </div>
            {labels.map((_, i) => <div key={i} role="cell" onClick={pick} className={cn(cell, fs, 'font-semibold', mark)} style={{ color: r.color }}>{r.values[i] || '–'}</div>)}
          </Fragment>
        );
      })}
    </div>
  );
}

/**
 * %RFT per period: bars when there are few periods, else lines; dashed reference lines = the target(s) / baselines of the group(s) shown.
 * The values (%) are written in a row under the x-axis (one row per series), never on the lines themselves.
 */
export function RateChart({ series, target, height = 320, labels = 'all', kind = 'auto' }: { series: { name: string; points: Point[]; field?: RateField }[]; target?: number | RefLine[]; height?: number; labels?: 'first' | 'all' | 'none'; kind?: 'auto' | 'line' }) {
  const refs: RefLine[] = target === undefined ? [] : typeof target === 'number' ? [{ value: target, label: `Baseline ${(target * 100).toFixed(2)}%`, color: BASELINE_COLOR }] : target;
  const buckets = series[0]?.points.map((p) => p.bucket) ?? [];
  const data = buckets.map((b, i) => {
    const row: Record<string, string | number | null> = { bucket: bucketLabel(b) };
    series.forEach((s) => { const p = s.points[i]; const v = rateOf(p, s.field ?? 'rftPct'); row[s.name] = p && p.production > 0 && v !== null && v !== undefined ? +(v * 100).toFixed(2) : null; });
    return row;
  });
  const vals = data.flatMap((d) => series.map((s) => d[s.name]).filter((x): x is number => typeof x === 'number'));
  const lowest = Math.min(...vals, ...(refs.length ? refs.map((r) => r.value * 100) : [DEFAULT_TARGET * 100]));
  const dense = buckets.length > 12;
  const shown = labels === 'none' ? [] : labels === 'first' ? series.slice(0, 1) : series;
  const rows: BaseRow[] = shown.map((s) => ({ name: s.name, color: COLORS[series.indexOf(s) % COLORS.length], values: data.map((d) => { const v = d[s.name]; return typeof v === 'number' ? (dense ? v.toFixed(1) : `${v.toFixed(2)}%`) : ''; }) }));
  const min = vals.length ? Math.max(0, Math.floor(lowest - 2)) : 90;
  return (
    <div className="overflow-x-auto"><div style={{ minWidth: AXIS_W + PLOT_R + buckets.length * colMinOf(dense) }}>
      <div style={{ height }} className="w-full">
      <ResponsiveContainer>
        <ComposedChart data={data} margin={{ top: 22, right: PLOT_R, bottom: 0, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
          <XAxis dataKey="bucket" interval={0} height={8} tickLine={false} tick={false} scale="band" />
          <YAxis width={AXIS_W} domain={[min, 100.6]} ticks={ticksOf(min)} tick={{ fontSize: 12 }} unit="%" />
          <Tooltip formatter={(v: number) => (v === null ? '–' : v.toFixed(2) + '%')} />
          {series.length > 1 && <Legend verticalAlign="top" height={24} />}
          {series.map((s, i) => kind === 'auto' && (series.length === 1 || buckets.length <= 4)
            ? <Bar key={s.name} dataKey={s.name} fill={COLORS[i % COLORS.length]} radius={[4, 4, 0, 0]} maxBarSize={56} />
            : <Line key={s.name} dataKey={s.name} stroke={COLORS[i % COLORS.length]} strokeWidth={2} dot connectNulls />)}
          {refs.map((r, i) => <ReferenceLine key={i} y={r.value * 100} stroke={r.color ?? BASELINE_COLOR} strokeWidth={1.75} strokeDasharray="6 4" label={{ value: r.label ?? `Baseline ${(r.value * 100).toFixed(2)}%`, fontSize: 11, fill: r.color ?? BASELINE_COLOR, position: i % 2 ? 'insideBottomRight' : 'insideTopRight', style: { paintOrder: 'stroke', stroke: '#fff', strokeWidth: 3, strokeLinejoin: 'round' } }} />)}
        </ComposedChart>
      </ResponsiveContainer>
      </div>
      {rows.length > 0 && <ValueTable labels={buckets.map(bucketLabel)} rows={rows} dense={dense} />}
    </div></div>
  );
}
