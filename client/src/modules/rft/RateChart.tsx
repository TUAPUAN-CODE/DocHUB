import { Bar, CartesianGrid, ComposedChart, LabelList, Legend, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Point } from './api';
import { bucketLabel } from './ui';

export const DEFAULT_TARGET = 0.97;
export const COLORS = ['#16A34A', '#2563EB', '#F59E0B', '#DC2626', '#7C3AED', '#0891B2', '#DB2777'];
export type RateField = 'rftPct' | 'rftPdPct' | 'rftWhPct';
export interface RefLine { value: number; label?: string; color?: string }

/** %RFT per period: bars when there are few periods, else lines; dashed reference lines = the target(s) of the group(s) shown */
export function RateChart({ series, target, height = 320, labels = 'first', kind = 'auto' }: { series: { name: string; points: Point[]; field?: RateField }[]; target?: number | RefLine[]; height?: number; labels?: 'first' | 'all' | 'none'; kind?: 'auto' | 'line' }) {
  const refs: RefLine[] = target === undefined ? [] : typeof target === 'number' ? [{ value: target, label: `เป้า ${(target * 100).toFixed(1)}%` }] : target;
  const buckets = series[0]?.points.map((p) => p.bucket) ?? [];
  const data = buckets.map((b, i) => {
    const row: Record<string, string | number | null> = { bucket: bucketLabel(b) };
    series.forEach((s) => { const p = s.points[i]; const v = p?.[s.field ?? 'rftPct']; row[s.name] = p && p.production > 0 && v !== null && v !== undefined ? +(v * 100).toFixed(2) : null; });
    return row;
  });
  const vals = data.flatMap((d) => series.map((s) => d[s.name]).filter((x): x is number => typeof x === 'number'));
  const lowest = Math.min(...vals, ...(refs.length ? refs.map((r) => r.value * 100) : [DEFAULT_TARGET * 100]));
  const dense = buckets.length > 12;
  const fmt = (v: number | null | undefined) => (v == null ? '' : dense ? v.toFixed(1) : v.toFixed(2) + '%');
  const min = vals.length ? Math.max(0, Math.floor(lowest - 2)) : 90;
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer>
        <ComposedChart data={data} margin={{ top: 22, right: 16, bottom: 0, left: -6 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
          <XAxis dataKey="bucket" tick={{ fontSize: 12 }} />
          <YAxis domain={[min, 100]} tick={{ fontSize: 12 }} unit="%" />
          <Tooltip formatter={(v: number) => (v === null ? '–' : v.toFixed(2) + '%')} />
          {series.length > 1 && <Legend />}
          {refs.map((r, i) => <ReferenceLine key={i} y={r.value * 100} stroke={r.color ?? '#DC2626'} strokeDasharray="5 4" label={{ value: r.label ?? `เป้า ${(r.value * 100).toFixed(1)}%`, fontSize: 11, fill: r.color ?? '#DC2626', position: i % 2 ? 'insideBottomRight' : 'insideTopRight' }} />)}
          {series.map((s, i) => kind === 'auto' && (series.length === 1 || buckets.length <= 4)
            ? <Bar key={s.name} dataKey={s.name} fill={COLORS[i % COLORS.length]} radius={[4, 4, 0, 0]} maxBarSize={56} label={labels === 'none' || (labels === 'first' && i > 0) ? undefined : { position: 'top', fontSize: 11, fontWeight: 600, formatter: fmt }} />
            : <Line key={s.name} dataKey={s.name} stroke={COLORS[i % COLORS.length]} strokeWidth={2} dot connectNulls>
              {(labels === 'all' || (labels === 'first' && i === 0)) && <LabelList dataKey={s.name} position="top" offset={8} formatter={fmt} style={{ fontSize: dense ? 10 : 11, fontWeight: 600, fill: COLORS[i % COLORS.length] }} />}
            </Line>)}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
