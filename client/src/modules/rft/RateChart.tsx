import { useEffect, useRef, useState } from 'react';
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Point } from './api';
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
/** navy first (the main line), then colours that stay apart from the orange Baseline */
export const COLORS = ['#0B1F44', '#2563EB', '#16A34A', '#7C3AED', '#0891B2', '#DB2777', '#DC2626'];
/** rftLabelPct = %RFT of the labelling alone = 1 − NRFT ปิดฉลาก / ยอดผลิต (not stored on the points, worked out here) */
export type RateField = 'rftPct' | 'rftPdPct' | 'rftWhPct' | 'rftLabelPct';
export interface RefLine { value: number; label?: string; color?: string }

const rateOf = (p: Point | undefined, f: RateField): number | null | undefined => (f === 'rftLabelPct' ? (p && p.production > 0 ? 1 - p.nrftLabel / p.production : null) : p?.[f]);

export interface BaseRow { name: string; color: string; values: string[] }
/** x-axis tick: the period name, then — as extra rows under it — the % of each series, so no number is ever drawn on top of a line */
export function BaseTick({ x = 0, y = 0, index = 0, payload, rows, vertical, dense, step = 1 }: { x?: number; y?: number; index?: number; payload?: { value: string }; rows: BaseRow[]; vertical: boolean; dense: boolean; step?: number }) {
  const fs = dense ? 10 : 11.5;
  return (
    <g>
      <text x={x} y={y + 14} textAnchor="middle" fontSize={dense ? 10 : 12} fill="#374151">{index % step === 0 ? payload?.value : ''}</text>
      {rows.map((r, i) => {
        const t = r.values[index] ?? '';
        if (!t) return null;
        const yy = vertical ? y + 24 + i * 34 : y + 32 + i * 16;
        return vertical
          ? <text key={r.name} x={x} y={yy} textAnchor="start" dominantBaseline="middle" transform={`rotate(90 ${x} ${yy})`} fontSize={fs} fontWeight={600} fill={r.color}>{t}</text>
          : <text key={r.name} x={x} y={yy} textAnchor="middle" fontSize={fs} fontWeight={600} fill={r.color}>{t}</text>;
      })}
    </g>
  );
}

/**
 * %RFT per period: bars when there are few periods, else lines; dashed reference lines = the target(s) / baselines of the group(s) shown.
 * The values (%) are written in a row under the x-axis (one row per series), never on the lines themselves.
 */
export function RateChart({ series, target, height = 320, labels = 'all', kind = 'auto' }: { series: { name: string; points: Point[]; field?: RateField }[]; target?: number | RefLine[]; height?: number; labels?: 'first' | 'all' | 'none'; kind?: 'auto' | 'line' }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  useEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el); setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);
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
  // values go sideways while they fit under their period, else they are turned to read downwards
  const vertical = dense || (rows.length > 0 && buckets.length * 48 > width - 60);
  const axisH = rows.length === 0 ? 30 : vertical ? 28 + rows.length * 34 : 36 + rows.length * 16;
  const min = vals.length ? Math.max(0, Math.floor(lowest - 2)) : 90;
  return (
    <div ref={box} style={{ height }} className="w-full">
      <ResponsiveContainer>
        <ComposedChart data={data} margin={{ top: 22, right: 16, bottom: 0, left: -6 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
          <XAxis dataKey="bucket" interval={0} height={axisH} tickLine={false} tick={rows.length ? (p: object) => <BaseTick {...(p as object)} rows={rows} vertical={vertical} dense={dense} step={Math.max(1, Math.ceil((buckets.length * 15) / Math.max(1, width - 60)))} /> : { fontSize: dense ? 10 : 12 }} />
          <YAxis domain={[min, 100.6]} ticks={ticksOf(min)} tick={{ fontSize: 12 }} unit="%" />
          <Tooltip formatter={(v: number) => (v === null ? '–' : v.toFixed(2) + '%')} />
          {series.length > 1 && <Legend verticalAlign="top" height={24} />}
          {series.map((s, i) => kind === 'auto' && (series.length === 1 || buckets.length <= 4)
            ? <Bar key={s.name} dataKey={s.name} fill={COLORS[i % COLORS.length]} radius={[4, 4, 0, 0]} maxBarSize={56} />
            : <Line key={s.name} dataKey={s.name} stroke={COLORS[i % COLORS.length]} strokeWidth={2} dot connectNulls />)}
          {refs.map((r, i) => <ReferenceLine key={i} y={r.value * 100} stroke={r.color ?? BASELINE_COLOR} strokeWidth={1.75} strokeDasharray="6 4" label={{ value: r.label ?? `Baseline ${(r.value * 100).toFixed(2)}%`, fontSize: 11, fill: r.color ?? BASELINE_COLOR, position: i % 2 ? 'insideBottomRight' : 'insideTopRight', style: { paintOrder: 'stroke', stroke: '#fff', strokeWidth: 3, strokeLinejoin: 'round' } }} />)}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
