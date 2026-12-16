import { useEffect, useMemo, useRef, useState } from 'react';
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, RefreshCw, Save } from 'lucide-react';
import { apiError } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Select, TextInput } from '@/components/ui/Inputs';
import { cn } from '@/lib/cn';
import { toast } from '@/store/ui';
import { Baselines, By, LineQuery, LineResult, LineSeries, lineApi, LinesReport } from './api';
import { BaseRow, BaseTick } from './RateChart';
import { bucketLabel, Card, mergeYears, num, pct, periodText, View, yearsOf } from './ui';
import { useSort } from './sortUtil';
import { SummaryRftTables } from './SummaryTables';

/**
 * %RFT per line (production from SAP mapped to lines by the sheet "SAP Line" of RFT ตั้งค่า), the Summary RFT tables of the monthly
 * slides (month × shift), a Pareto that can be grouped and sorted every way with the IR rows behind each bar, and baselines that are
 * set on this page (one for all lines + one per line) and drawn on the charts next to the yearly target.
 */
const NO_LINE = '(ไม่ระบุไลน์)';
/** the trend chart of the slides: %RFT with value labels, the target (red) and the baseline (orange, dashed) */
function TrendChart({ series, target, baseline, height = 300, name = '%RFT (PD+PD to WH)' }: { series: LineSeries[]; target?: number; baseline?: number | null; height?: number; name?: string }) {
  const [vw, setVw] = useState(() => (typeof window === 'undefined' ? 1024 : window.innerWidth));
  useEffect(() => { const f = () => setVw(window.innerWidth); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, []);
  const data = series.map((p) => ({ bucket: bucketLabel(p.bucket), v: p.production > 0 && p.rftPct !== null ? +(p.rftPct * 100).toFixed(2) : null, prod: p.production, nrft: p.nrftTotal }));
  const vals = data.map((d) => d.v).filter((x): x is number => x !== null);
  const refs = [target, baseline].filter((x): x is number => typeof x === 'number').map((x) => x * 100);
  const min = vals.length ? Math.max(0, Math.floor(Math.min(...vals, ...refs) - 1)) : 90;
  // the % of each period is written in a row under the x-axis, not on the line
  const dense = data.length > 12;
  const vertical = dense || data.length * 48 > vw - 120;
  const rows: BaseRow[] = [{ name, color: '#1e3a8a', values: data.map((d) => (d.v === null ? '' : dense ? d.v.toFixed(1) : `${d.v.toFixed(2)}%`)) }];
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer>
        <ComposedChart data={data} margin={{ top: 24, right: 16, bottom: 0, left: -8 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="bucket" interval={0} tickLine={false} height={vertical ? 62 : 52} tick={(p: object) => <BaseTick {...(p as object)} rows={rows} vertical={vertical} dense={dense} step={Math.max(1, Math.ceil((data.length * 15) / Math.max(1, vw - 120)))} />} />
          <YAxis domain={[min, 100]} tick={{ fontSize: 12 }} unit="%" />
          <Tooltip formatter={(v: number, k: string) => (k === name ? (v == null ? '–' : v.toFixed(2) + '%') : num(v))} />
          <Legend />
          {typeof target === 'number' && <ReferenceLine y={target * 100} stroke="#E11D48" strokeWidth={2} label={{ value: `เป้า ${(target * 100).toFixed(2)}%`, fontSize: 11, fill: '#E11D48', position: 'insideTopRight' }} />}
          {typeof baseline === 'number' && <ReferenceLine y={baseline * 100} stroke="#EA580C" strokeDasharray="6 4" strokeWidth={2} label={{ value: `Baseline ${(baseline * 100).toFixed(2)}%`, fontSize: 11, fill: '#EA580C', position: 'insideBottomRight' }} />}
          <Line name={name} dataKey="v" stroke="#1e3a8a" strokeWidth={2} dot={{ r: 4, fill: '#1e3a8a' }} connectNulls />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

function pctInput(v: number | null | undefined) { return v === null || v === undefined ? '' : (v * 100).toFixed(2); }

/** the period of a view: the month in "รายวัน", else the whole year */
const rangeOf = (view: View, y: number, month: number | null) => {
  if (view === 'd' && month) { const mm = String(month).padStart(2, '0'); return { from: `${y}-${mm}-01`, to: `${y}-${mm}-${new Date(y, month, 0).getDate()}` }; }
  return { from: `${y}-01-01`, to: `${y}-12-31` };
};
const BY: Record<View, By> = { y: 'year', m: 'month', d: 'day' };

/** background of a cell: green at / above the reference, then amber → red the further under it (percentage points) */
export function heatColor(v: number, ref: number): string {
  const gap = (v - ref) * 100;
  if (gap >= 0) return `hsl(142 60% ${Math.max(62, 88 - Math.min(gap, 1.5) * 14)}%)`;
  const t = Math.min(-gap, 3) / 3;                                   // 0 … 1 (3 points under = full red)
  return `hsl(${Math.round(45 - 45 * t)} 90% ${Math.round(80 - 18 * t)}%)`;
}
function Heatmap({ lines, buckets, base, target, title, sub, onPick, sel }: { lines: LineResult[]; buckets: string[]; base: Baselines; target?: number; title: string; sub: string; onPick: (l: string) => void; sel: string }) {
  return (
    <Card pad={false} title={title} sub={sub}
      right={<div className="hidden items-center gap-1 text-[11px] text-muted sm:flex">ต่ำกว่า<span className="h-3 w-5 rounded-sm" style={{ background: heatColor(-0.03, 0) }} /><span className="h-3 w-5 rounded-sm" style={{ background: heatColor(-0.01, 0) }} /><span className="h-3 w-5 rounded-sm" style={{ background: heatColor(0.002, 0) }} />สูงกว่า</div>}>
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-0 text-xs">
          <thead><tr className="bg-surface"><th className="sticky left-0 z-20 bg-surface p-1.5 text-left font-medium">ไลน์</th>{buckets.map((b) => <th key={b} className="p-1.5 text-center font-medium text-muted">{bucketLabel(b)}</th>)}</tr></thead>
          <tbody>
            {lines.map((l) => {
              const ref = base.lines[l.line] ?? base.default ?? target ?? null;
              return (
                <tr key={l.line} className="cursor-pointer" onClick={() => onPick(l.line)}>
                  <td className={cn('sticky left-0 z-10 whitespace-nowrap bg-surface p-1.5 font-medium', l.line === sel && 'text-primary underline')}>{l.line}</td>
                  {l.series.map((p) => {
                    const ok = p.production > 0 && p.rftPct !== null;
                    return <td key={p.bucket} title={ok ? `${l.line} · ${bucketLabel(p.bucket)} · ${pct(p.rftPct)}` : undefined} className="min-w-[2.6rem] border border-surface p-1 text-center tabular-nums" style={ok && ref !== null ? { background: heatColor(p.rftPct!, ref) } : undefined}>{ok ? (p.rftPct! * 100).toFixed(1) : p.nrftTotal ? <span className="text-[10px] text-muted">NRFT</span> : ''}</td>;
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

/** `present` = the slide of the Present mode: the Summary table and the trend only, no filters / tools */
export default function RftLinesView({ year, month, day, view, present }: { year: number; month: number | null; day: number | null; view: View; present?: boolean }) {
  const by = BY[view];
  const { from, to } = rangeOf(view, year, month);
  const [plant, setPlant] = useState(''); const [pkg, setPkg] = useState(''); const [shift, setShift] = useState(''); const [lineF, setLineF] = useState('');
  const [sel, setSel] = useState<string>('');
  const [rep, setRep] = useState<LinesReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const freshNext = useRef(false);                       // only the request after "โหลดใหม่" asks the server to read the data again
  const reload = () => { freshNext.current = true; setTick((t) => t + 1); };
  const [base, setBase] = useState<Baselines>({ default: null, lines: {} });
  const [baseEdit, setBaseEdit] = useState({ def: '', line: '' });

  const qy: LineQuery = { year, from, to, plant, pkg, shift, line: lineF };
  // "รายปี": one report per year (the chosen year must answer; an earlier year without data is only empty)
  const ask = (q: LineQuery, fresh?: boolean): Promise<LinesReport | null> => view !== 'y'
    ? lineApi.report({ ...q, by, fresh })
    : Promise.all(yearsOf(year).map((y) => {
      const r = lineApi.report({ ...q, year: y, ...rangeOf('y', y, null), by: 'year', fresh });
      return (y === year ? r : r.catch(() => null)).then((rep) => ({ year: y, rep }));
    })).then(mergeYears);
  useEffect(() => {
    let live = true;
    setLoading(true); setErr(null);
    const fresh = freshNext.current || undefined;
    freshNext.current = false;
    ask(qy, fresh).then((r) => { if (!live) return; setRep(r); if (r) setBase(r.baselines); })
      .catch((e) => { if (live) { setRep(null); setErr(apiError(e).message); } }).finally(() => live && setLoading(false));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, from, to, plant, pkg, shift, lineF, view, tick]);

  const target = rep?.targets[String(year)];
  const lineSort = useSort<'line' | 'plant' | 'pkg' | 'production' | 'nrftPd' | 'nrftLabel' | 'nrftTotal' | 'rftPct' | 'gap'>('line');
  const lines = useMemo(() => {
    const L = (rep?.lines ?? []).filter((l) => l.production > 0 || l.nrftTotal > 0);
    const bl = (l: LineResult) => base.lines[l.line] ?? base.default;
    return [...L].sort(lineSort.cmp<LineResult>((l, k) => (k === 'line' ? l.line : k === 'plant' ? l.plant : k === 'pkg' ? l.pkg : k === 'gap' ? (l.rftPct === null || bl(l) == null ? null : l.rftPct - (bl(l) as number)) : (l[k] as number | null))));
  }, [rep, lineSort.sorts, base]); // eslint-disable-line react-hooks/exhaustive-deps
  const [lineOptions, setLineOptions] = useState<string[]>([]);
  useEffect(() => { if (rep && !lineF) setLineOptions(rep.lines.map((l) => l.line).filter((n) => n !== NO_LINE)); }, [rep, lineF]);
  const chosen = rep?.lines.find((l) => l.line === sel) ?? null;
  const chosenBase = sel ? base.lines[sel] ?? base.default : base.default;

  const saveBase = async (next: Baselines) => {
    try { const b = await lineApi.saveBaselines(next); setBase(b); toast.success('บันทึก Baseline แล้ว'); } catch (e) { toast.error(apiError(e).message); }
  };
  const parse = (s: string) => { const n = Number(s.replace('%', '')); return s.trim() === '' || !Number.isFinite(n) ? null : n / 100; };

  const unmappedQty = rep?.lines.find((l) => l.line === NO_LINE)?.production ?? 0;
  const unmapped = (rep?.unmappedCodes ?? []).filter((u) => Math.abs(u.qty) >= 1);
  const tot = rep?.total;

  const viewWord = view === 'y' ? 'รายปี' : view === 'm' ? 'รายเดือน' : 'รายวัน';
  const period = periodText(view, year, month);
  const emptyText = loading ? 'กำลังโหลด… (ครั้งแรกของปีอาจใช้เวลาสักครู่)' : err ? 'โหลดข้อมูลไม่สำเร็จ' : 'ไม่มีข้อมูลในช่วงนี้';

  const summary = <SummaryRftTables view={view} year={year} month={month} day={day} />;

  const trendTitle = `%RFT ${sel ? `ไลน์ ${sel}` : 'ทุกไลน์รวม'} · ${viewWord}`;
  const trend = <TrendChart series={chosen ? chosen.series : rep?.total.series ?? []} target={target} baseline={chosenBase} height={present ? 420 : 300} />;

  if (present) {
    return (
      <div className="grid gap-4 xl:grid-cols-5">
        <Card className="xl:col-span-2" title={trendTitle} sub={period}>{rep ? trend : <div className="p-6 text-muted">{emptyText}</div>}</Card>
        <div className="xl:col-span-3">{summary}</div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-xs text-muted">โรง<Select value={plant} onChange={(e) => setPlant(e.target.value)} className="mt-0.5 block text-base"><option value="">ทุกโรง</option><option>PF1</option><option>PF2</option></Select></label>
        <label className="text-xs text-muted">PKG<Select value={pkg} onChange={(e) => setPkg(e.target.value)} className="mt-0.5 block text-base"><option value="">ทุก PKG</option>{['Can', 'Cup', 'Pouch', 'Spout', 'Sachet'].map((x) => <option key={x}>{x}</option>)}</Select></label>
        <label className="text-xs text-muted">กะ<Select value={shift} onChange={(e) => setShift(e.target.value)} className="mt-0.5 block text-base"><option value="">ทุกกะ</option><option>DS</option><option>NS</option></Select></label>
        <label className="text-xs text-muted">ไลน์<Select value={lineF} onChange={(e) => { setLineF(e.target.value); setSel(''); }} className="mt-0.5 block text-base"><option value="">ทุกไลน์</option>{lineOptions.map((n) => <option key={n} value={n}>{n}</option>)}</Select></label>
        <Button variant="secondary" onClick={reload} disabled={loading}><RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />โหลดใหม่</Button>
      </div>

      {err && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <span className="min-w-0 flex-1">โหลดข้อมูล %RFT รายไลน์ไม่สำเร็จ: {err}</span>
          <Button variant="secondary" onClick={reload} disabled={loading}><RefreshCw className="h-4 w-4" />ลองอีกครั้ง</Button>
        </div>
      )}

      {rep && unmappedQty > 0 && unmapped.length > 0 && (
        <div className="flex gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div className="min-w-0">
            ยอดผลิต <b>{num(unmappedQty)}</b> ({pct(tot && tot.production ? unmappedQty / tot.production : null, 1)}) ยังไม่รู้ไลน์ — รหัส Batch (digit 6) ที่ยังไม่ได้จับคู่:{' '}
            {unmapped.slice(0, 12).map((u) => `${u.plant ?? ''} ${u.pkg ?? ''} ${u.code} (${num(u.qty)})`).join(' · ')}
            <div className="mt-1 text-xs">เลือกไลน์ได้ที่ไฟล์ <b>RFT Report ITC-SK › RFT ตั้งค่า › ชีต SAP Line</b> (คอลัมน์ ไลน์) แล้วกด “โหลดใหม่”</div>
          </div>
        </div>
      )}

      <div className="space-y-4">
        <Card title={trendTitle} sub="เส้นแดง = เป้าหมายปี (ชีต Target) · เส้นส้มประ = Baseline"
          right={<label className="text-xs text-muted">ไลน์<Select value={sel} onChange={(e) => setSel(e.target.value)} className="mt-0.5 block text-base"><option value="">ทุกไลน์รวม</option>{(rep?.lines ?? []).map((l) => <option key={l.line} value={l.line}>{l.line}</option>)}</Select></label>}>
          {trend}
          <details className="mt-2 rounded-xl border border-line/70 px-3 py-2 text-sm">
            <summary className="cursor-pointer select-none text-muted">ตั้ง Baseline {base.default != null && <span className="ml-1 text-ink">(ทุกไลน์ {pct(base.default)}{sel && base.lines[sel] != null ? ` · ${sel} ${pct(base.lines[sel])}` : ''})</span>}</summary>
            <div className="mt-2 flex flex-wrap items-end gap-2">
              <label className="text-xs text-muted">Baseline ทุกไลน์ (%)<TextInput inputMode="decimal" className="mt-0.5 block w-28 text-base" placeholder={pctInput(base.default) || 'เช่น 97.5'} value={baseEdit.def} onChange={(e) => setBaseEdit((b) => ({ ...b, def: e.target.value }))} /></label>
              {sel && <label className="text-xs text-muted">Baseline {sel} (%)<TextInput inputMode="decimal" className="mt-0.5 block w-28 text-base" placeholder={pctInput(base.lines[sel]) || 'ใช้ค่าทุกไลน์'} value={baseEdit.line} onChange={(e) => setBaseEdit((b) => ({ ...b, line: e.target.value }))} /></label>}
              <Button onClick={() => {
                const next: Baselines = { default: baseEdit.def.trim() ? parse(baseEdit.def) : base.default, lines: { ...base.lines } };
                if (sel && baseEdit.line.trim()) { const v = parse(baseEdit.line); if (v === null) delete next.lines[sel]; else next.lines[sel] = v; }
                if (sel && baseEdit.line.trim() === '-') delete next.lines[sel];
                setBaseEdit({ def: '', line: '' }); void saveBase(next);
              }}><Save className="h-4 w-4" />บันทึก</Button>
            </div>
            <div className="mt-1 text-xs text-muted">เลือกไลน์ก่อนเพื่อตั้งค่าเฉพาะไลน์ · ใส่ “-” ในช่องของไลน์เพื่อกลับไปใช้ค่าทุกไลน์</div>
          </details>
        </Card>
        <div className="min-w-0">{summary}</div>
      </div>

      {/* heatmap line × period: how far each cell is from the baseline of the line (else the target of the year) */}
      {!!lines.length && !!rep?.buckets.length && <Heatmap lines={lines} buckets={rep.buckets} base={base} target={target} title={`Heatmap %RFT ไลน์ × ${view === 'y' ? 'ปี' : view === 'm' ? 'เดือน' : 'วัน'}`} sub={`${period} · สีเทียบกับ Baseline ของไลน์ (ไม่มี = เป้าของปี) · คลิกแถวเพื่อดูกราฟของไลน์นั้น`} onPick={(n) => setSel(n === sel ? '' : n)} sel={sel} />}

    </div>
  );
}
