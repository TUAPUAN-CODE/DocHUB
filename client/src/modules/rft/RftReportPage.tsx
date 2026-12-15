import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, ChevronLeft, ChevronRight, Maximize2, Pause, Play, RefreshCw, X } from 'lucide-react';
import { Page } from '@/components/layout/AppShell';
import { apiError } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Inputs';
import { PageHeader } from '@/components/ui/misc';
import { cn } from '@/lib/cn';
import { Kpi, Pareto, Point, ProdSource, reportApi, RftReport, RftSources } from './api';
import RftLinesView from './RftLinesView';
import { bucketHead, bucketLabel, Card, Kpi as KpiTile, MONTHS, num, pct, periodText, Segmented, View, VIEWS, yearsOf } from './ui';

const DEFAULT_TARGET = 0.97;
const fmtPct = (v: number | null | undefined) => pct(v);
const fmtNum = num;
const COLORS = ['#16A34A', '#2563EB', '#F59E0B', '#DC2626', '#7C3AED'];

type PageDef = { key: string; title: string; kind: 'pkg' | 'plants' | 'wh' | 'whRate' | 'all' | 'lines'; scope?: string };
const PAGES: PageDef[] = [
  { key: 'all', title: '%RFT ITC-SK', kind: 'all' },
  { key: 'lines', title: 'รายไลน์ · Summary', kind: 'lines' },
  { key: 'plants', title: 'PF1 / PF2', kind: 'plants' },
  { key: 'can', title: 'Can', kind: 'pkg', scope: 'Can' },
  { key: 'cup', title: 'Cup', kind: 'pkg', scope: 'Cup' },
  { key: 'pouch', title: 'Pouch', kind: 'pkg', scope: 'Pouch' },
  { key: 'spout', title: 'Spout', kind: 'pkg', scope: 'Spout' },
  { key: 'sachet', title: 'Sachet', kind: 'pkg', scope: 'Sachet' },
  { key: 'wh1', title: 'WH-1', kind: 'wh' },
  { key: 'whRate', title: '%RFT WH', kind: 'whRate' },
];
const pageTitle = (p: PageDef) => (p.kind === 'pkg' ? `%RFT-${p.title}` : p.title);
const label = bucketLabel;
/** "รายปี": the year's totals (kpi) as one point per year */
const yearPoint = (y: number, k?: Kpi): Point => (k
  ? { bucket: String(y), production: k.production, nrftPd: k.nrftPd, nrftLabel: k.nrftLabel, nrftTotal: k.nrftTotal, nrftWh: k.nrftWh, rftPct: k.rftPct, rftWhPct: k.rftWhPct, nrftPct: k.nrftPct }
  : { bucket: String(y), production: 0, nrftPd: 0, nrftLabel: 0, nrftTotal: 0, nrftWh: 0, rftPct: null, rftWhPct: null, nrftPct: null });

function RateChart({ series, target, height = 320 }: { series: { name: string; points: Point[]; field?: 'rftPct' | 'rftWhPct' }[]; target?: number; height?: number }) {
  const buckets = series[0]?.points.map((p) => p.bucket) ?? [];
  const data = buckets.map((b, i) => {
    const row: Record<string, string | number | null> = { bucket: label(b) };
    series.forEach((s) => { const p = s.points[i]; const v = p?.[s.field ?? 'rftPct']; row[s.name] = p && p.production > 0 && v !== null ? +(v * 100).toFixed(2) : null; });
    return row;
  });
  const vals = data.flatMap((d) => series.map((s) => d[s.name]).filter((x): x is number => typeof x === 'number'));
  const min = vals.length ? Math.max(0, Math.floor(Math.min(...vals, (target ?? DEFAULT_TARGET) * 100) - 2)) : 90;
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer>
        <ComposedChart data={data} margin={{ top: 10, right: 12, bottom: 0, left: -10 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
          <XAxis dataKey="bucket" tick={{ fontSize: 12 }} />
          <YAxis domain={[min, 100]} tick={{ fontSize: 12 }} unit="%" />
          <Tooltip formatter={(v: number) => (v === null ? '–' : v.toFixed(2) + '%')} />
          {series.length > 1 && <Legend />}
          {target !== undefined && <ReferenceLine y={target * 100} stroke="#DC2626" strokeDasharray="5 4" label={{ value: `เป้า ${(target * 100).toFixed(1)}%`, fontSize: 11, fill: '#DC2626', position: 'insideTopRight' }} />}
          {series.map((s, i) => series.length === 1 || buckets.length <= 4
            ? <Bar key={s.name} dataKey={s.name} fill={COLORS[i % COLORS.length]} radius={[4, 4, 0, 0]} maxBarSize={56} label={{ position: 'top', fontSize: 10, formatter: (v: number) => (v == null ? '' : v.toFixed(1)) }} />
            : <Line key={s.name} dataKey={s.name} stroke={COLORS[i % COLORS.length]} strokeWidth={2} dot connectNulls />)}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

function ParetoList({ title, rows }: { title: string; rows: Pareto[] }) {
  const max = Math.max(1, ...rows.map((r) => r.qty));
  return (
    <Card title={title}>
      {rows.length === 0 ? <div className="text-sm text-muted">ไม่มี NRFT ในช่วงนี้</div> : (
        <ul className="space-y-2">
          {rows.map((r, i) => (
            <li key={r.problem} className="text-sm">
              <div className="flex justify-between gap-2"><span className="min-w-0 break-words"><span className="mr-1.5 text-xs text-muted">{i + 1}.</span>{r.problem}</span><span className="shrink-0 tabular-nums font-medium">{fmtNum(r.qty)} <span className="text-xs font-normal text-muted">({r.count} ครั้ง)</span></span></div>
              <div className="mt-1 h-1.5 rounded-full bg-ink/5"><div className="h-1.5 rounded-full bg-amber-500" style={{ width: `${(r.qty / max) * 100}%` }} /></div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** the numbers of every period (year / month / day) as a table */
function BucketTable({ points, view, target }: { points: Point[]; view: View; target: number }) {
  const rows = points.filter((p) => p.production > 0 || p.nrftTotal > 0 || p.nrftWh > 0);
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead><tr className="border-b border-line bg-ink/[0.03] text-left text-xs text-muted">{[bucketHead(view), 'ยอดผลิต', 'NRFT PD', 'NRFT ปิดฉลาก', 'รวม NRFT', '%RFT', 'Rework Load', '%RFT WH'].map((h, i) => <th key={h} className={cn('whitespace-nowrap px-3 py-2 font-medium', i > 0 && 'text-right')}>{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((p, i) => (
            <tr key={p.bucket} className={cn('border-b border-line/50', i % 2 === 1 && 'bg-ink/[0.02]')}>
              <td className="whitespace-nowrap px-3 py-1.5 font-medium">{label(p.bucket)}</td>
              <td className="px-3 py-1.5 text-right tabular-nums">{fmtNum(p.production)}</td>
              <td className="px-3 py-1.5 text-right tabular-nums">{fmtNum(p.nrftPd)}</td>
              <td className="px-3 py-1.5 text-right tabular-nums">{fmtNum(p.nrftLabel)}</td>
              <td className="px-3 py-1.5 text-right tabular-nums">{fmtNum(p.nrftTotal)}</td>
              <td className={cn('px-3 py-1.5 text-right font-semibold tabular-nums', p.production > 0 && p.rftPct !== null && (p.rftPct < target ? 'text-red-600' : 'text-emerald-700'))}>{fmtPct(p.production > 0 ? p.rftPct : null)}</td>
              <td className="px-3 py-1.5 text-right tabular-nums">{fmtNum(p.nrftWh)}</td>
              <td className="px-3 py-1.5 text-right tabular-nums">{fmtPct(p.production > 0 ? p.rftWhPct : null)}</td>
            </tr>
          ))}
          {!rows.length && <tr><td colSpan={8} className="p-4 text-muted">ไม่มีข้อมูลในช่วงนี้</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

function PageBody({ page, rep, view, series, large }: { page: PageDef; rep: RftReport; view: View; series: (k: string) => Point[]; large?: boolean }) {
  const target = rep.targets[String(rep.year)] ?? DEFAULT_TARGET;
  const h = large ? 420 : 300;
  const m = series;
  const kpi = (k: string) => rep.kpi[k];
  const each = view === 'y' ? 'รายปี' : view === 'm' ? 'รายเดือน' : 'รายวัน';
  const period = view === 'd' && rep.month ? `${MONTHS[rep.month - 1]} ${rep.year}` : `ปี ${rep.year}`;
  const cards = (k: string, name?: string) => {
    const x = kpi(k);
    return (
      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        <KpiTile title={`%RFT ${name ?? ''} · ${period}`} value={fmtPct(x?.rftPct)} rate={x?.rftPct} vs={target} big={large} />
        <KpiTile title="ยอดผลิต" value={fmtNum(x?.production)} big={large} />
        <KpiTile title="NRFT (PD + ปิดฉลาก)" value={fmtNum(x?.nrftTotal)} sub={`PD ${fmtNum(x?.nrftPd)} · ปิดฉลาก ${fmtNum(x?.nrftLabel)}`} big={large} />
        <KpiTile title="%RFT WH" value={fmtPct(x?.rftWhPct)} sub={`Rework Load ${fmtNum(x?.nrftWh)}`} big={large} />
      </div>
    );
  };
  const chartSub = `เส้นแดง = เป้า ${(target * 100).toFixed(1)}% (ชีต Target ปี ${rep.year})`;
  if (page.kind === 'pkg') {
    const s = page.scope!;
    return (
      <div className="space-y-4">
        {cards(s, s)}
        <div className="grid gap-4 xl:grid-cols-3">
          <Card className="xl:col-span-2" title={`%RFT-${s} ${each} · PF1 / PF2 / รวม`} sub={chartSub}>
            <RateChart height={h} target={target} series={[{ name: 'รวม', points: m(s) }, { name: 'PF1', points: m(`PF1|${s}`) }, { name: 'PF2', points: m(`PF2|${s}`) }]} />
          </Card>
          <ParetoList title={`ปัญหา NRFT ของ PD · ${s} (${period})`} rows={(rep.problemsPd[s] ?? []).slice(0, large ? 8 : 12)} />
        </div>
      </div>
    );
  }
  if (page.kind === 'plants') {
    return (
      <div className="space-y-4">
        <div className="grid gap-4 xl:grid-cols-2">{['PF1', 'PF2'].map((p) => <div key={p} className="space-y-1"><div className="text-sm font-semibold">{p}</div>{cards(p, p)}</div>)}</div>
        <Card title={`PF1 เทียบ PF2 · %RFT ${each}`} sub={chartSub}>
          <RateChart height={h} target={target} series={[{ name: 'PF1', points: m('PF1') }, { name: 'PF2', points: m('PF2') }]} />
        </Card>
        <div className="grid gap-4 md:grid-cols-2"><ParetoList title={`ปัญหา PF1 (${period})`} rows={(rep.problemsPd.PF1 ?? []).slice(0, 10)} /><ParetoList title={`ปัญหา PF2 (${period})`} rows={(rep.problemsPd.PF2 ?? []).slice(0, 10)} /></div>
      </div>
    );
  }
  if (page.kind === 'wh') {
    const pts = m('all').filter((p) => p.nrftWh > 0 || p.production > 0);
    const max = Math.max(1, ...pts.map((p) => p.nrftWh));
    return (
      <div className="space-y-4">
        {cards('all')}
        <div className="grid gap-4 md:grid-cols-2">
          <ParetoList title={`ปัญหาที่ WH (Load) · ${period}`} rows={(rep.problemsWh.all ?? []).slice(0, 12)} />
          <Card title={`Rework Load ${each} (ชิ้น)`}>
            {!pts.length ? <div className="text-sm text-muted">ไม่มีข้อมูลในช่วงนี้</div> : (
              <ul className="space-y-1.5 text-sm">{pts.map((p) => (
                <li key={p.bucket} className="grid grid-cols-[3.5rem_1fr_5rem] items-center gap-2">
                  <span className="text-muted">{label(p.bucket)}</span>
                  <div className="h-2 rounded-full bg-ink/5"><div className="h-2 rounded-full bg-sky-500" style={{ width: `${(p.nrftWh / max) * 100}%` }} /></div>
                  <span className="text-right tabular-nums">{fmtNum(p.nrftWh)}</span>
                </li>
              ))}</ul>
            )}
          </Card>
        </div>
      </div>
    );
  }
  if (page.kind === 'whRate') {
    return (
      <div className="space-y-4">
        {cards('all')}
        <Card title={`%RFT WH ${each}`} sub="= 1 − Rework Load / ยอดผลิต">
          <RateChart height={h} target={target} series={[{ name: 'ITC-SK', points: m('all'), field: 'rftWhPct' }, { name: 'PF1', points: m('PF1'), field: 'rftWhPct' }, { name: 'PF2', points: m('PF2'), field: 'rftWhPct' }]} />
        </Card>
      </div>
    );
  }
  // all
  return (
    <div className="space-y-4">
      {cards('all', 'ITC-SK')}
      <div className="grid gap-4 xl:grid-cols-2">
        <Card title={`%RFT ITC-SK ${each}`} sub={chartSub}><RateChart height={h} target={target} series={[{ name: 'ITC-SK', points: m('all') }]} /></Card>
        <Card title={`แยกตามชนิดบรรจุภัณฑ์ · ${each}`} sub={chartSub}><RateChart height={h} target={target} series={['Can', 'Cup', 'Pouch', 'Spout', 'Sachet'].map((k) => ({ name: k, points: m(k) }))} /></Card>
      </div>
      {!large && <Card pad={false} title={`ตัวเลข${each}`} sub="ITC-SK ทั้งหมด"><BucketTable points={m('all')} view={view} target={target} /></Card>}
      <div className="grid gap-4 md:grid-cols-2"><ParetoList title={`ปัญหา PD (${period})`} rows={(rep.problemsPd.all ?? []).slice(0, large ? 8 : 12)} /><ParetoList title={`ปัญหา WH (${period})`} rows={(rep.problemsWh.all ?? []).slice(0, large ? 8 : 12)} /></div>
    </div>
  );
}

export default function RftReportPage() {
  const [sp, setSp] = useSearchParams();
  const now = new Date();
  const year = Number(sp.get('y')) || now.getFullYear();
  const monthParam = sp.get('m');
  const vParam = sp.get('v');
  // old links (?m=3 without v) meant one month = the daily view
  const view: View = vParam === 'y' || vParam === 'm' || vParam === 'd' ? vParam : monthParam && monthParam !== '0' ? 'd' : 'm';
  const month = view === 'd' ? (monthParam && monthParam !== '0' ? Number(monthParam) : now.getMonth() + 1) : null;
  const source = (sp.get('src') === 'daily' ? 'daily' : 'sap') as ProdSource;
  const present = sp.get('present') === '1';
  const [pageKey, setPageKey] = useState(PAGES[0].key);
  const [rep, setRep] = useState<RftReport | null>(null);
  const [others, setOthers] = useState<Record<number, RftReport | null>>({});
  const [srcs, setSrcs] = useState<RftSources | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [playing, setPlaying] = useState(true);
  // the daily view opened on the current month but it has no production yet: it moved to the last month that has (shown in a note)
  const [movedFrom, setMovedFrom] = useState<number | null>(null);

  const setMany = (kv: Record<string, string | null>) => { const n = new URLSearchParams(sp); Object.entries(kv).forEach(([k, v]) => (v === null ? n.delete(k) : n.set(k, v))); setSp(n, { replace: true }); };
  const set = (k: string, v: string) => setMany({ [k]: v });

  useEffect(() => {
    let live = true;
    setLoading(true); setErr(null);
    reportApi.report(year, month, source).then((r) => {
      if (!live) return;
      setRep(r);
      const last = r.latestMonth?.[source] ?? null;
      if (view === 'd' && !monthParam && month && last && last < month && year === now.getFullYear()) {
        setMovedFrom(month);
        setMany({ m: String(last) });
      }
    }).catch((e) => { if (live) setErr(apiError(e).message); }).finally(() => live && setLoading(false));
    reportApi.sources(year).then((r) => live && setSrcs(r)).catch(() => undefined);
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, month, source, retry]);

  // "รายปี": the totals of the two years before (a year without data is just empty)
  useEffect(() => {
    if (view !== 'y') return;
    let live = true;
    const prev = yearsOf(year).filter((y) => y !== year);
    void Promise.all(prev.map((y) => reportApi.report(y, null, source).then((r) => [y, r] as const, () => [y, null] as const)))
      .then((xs) => { if (live) setOthers(Object.fromEntries(xs)); });
    return () => { live = false; };
  }, [view, year, source, retry]);

  const series = useCallback((k: string): Point[] => {
    if (!rep) return [];
    if (view === 'y') return yearsOf(year).map((y) => yearPoint(y, (y === year ? rep : others[y])?.kpi[k]));
    if (view === 'd') return rep.daily[k] ?? [];
    return rep.monthly[k] ?? [];
  }, [rep, others, view, year]);

  // Present: every tab is a slide, one every 15 s; arrows / ← → move by hand
  const slides = PAGES;
  const step = useCallback((d: number) => setPageKey((k) => { const i = Math.max(0, slides.findIndex((p) => p.key === k)); return slides[(i + d + slides.length) % slides.length].key; }), [slides]);
  useEffect(() => {
    if (!present || !playing) return;
    const t = setInterval(() => step(1), 15_000);
    return () => clearInterval(t);
  }, [present, playing, step, pageKey]);
  useEffect(() => {
    if (!present) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'ArrowRight') step(1); else if (e.key === 'ArrowLeft') step(-1); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [present, step]);

  const page = PAGES.find((p) => p.key === pageKey) ?? PAGES[0];
  const years = [year - 2, year - 1, year, year + 1].filter((y) => y >= 2024);
  const sourceNote = source === 'sap' ? 'ยอดผลิตจาก Quantity SAP (Posting Date)' : 'ยอดผลิตจากไฟล์ยอดผลิตรายวัน PF1/PF2 (รับเข้าสโตร์)';
  const have = srcs?.counts[source === 'sap' ? 'sap' : 'daily'];
  const period = periodText(view, year, month);
  const hint = VIEWS.find((x) => x.key === view)?.hint;

  const openPresent = () => { const n = new URLSearchParams(sp); n.set('present', '1'); setSp(n); void document.documentElement.requestFullscreen?.().catch(() => undefined); };
  const closePresent = () => { const n = new URLSearchParams(sp); n.delete('present'); setSp(n); if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => undefined); };

  const controls = (
    <div className="flex flex-wrap items-end gap-2">
      <Segmented value={view} options={VIEWS} onChange={(v) => { setMovedFrom(null); setMany({ v, ...(v === 'd' ? {} : { m: null }) }); }} />
      <label className="text-xs text-muted">ปี<Select value={year} onChange={(e) => set('y', e.target.value)} className="mt-0.5 block text-base">{years.map((y) => <option key={y} value={y}>{y}</option>)}</Select></label>
      {view === 'd' && <label className="text-xs text-muted">เดือน<Select value={month ?? 1} onChange={(e) => { setMovedFrom(null); set('m', e.target.value); }} className="mt-0.5 block text-base">{MONTHS.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}</Select></label>}
      <label className="text-xs text-muted">ยอดผลิตจาก<Select value={source} onChange={(e) => set('src', e.target.value)} className="mt-0.5 block text-base"><option value="sap">SAP Quantity</option><option value="daily">ไฟล์ยอดผลิตรายวัน</option></Select></label>
      <Button variant="secondary" onClick={openPresent}><Maximize2 className="h-4 w-4" />Present</Button>
    </div>
  );

  const seeding = srcs?.seeding;
  const notes = (
    <>
      {seeding && <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">ระบบกำลังนำเข้าข้อมูลตั้งต้น ({seeding.done.toLocaleString()}/{seeding.total.toLocaleString()} ชุด) ตัวเลขอาจยังไม่ครบ และหน้านี้อาจโหลดช้ากว่าปกติ</div>}
      {movedFrom && month && <div className="text-sm text-muted">{MONTHS[movedFrom - 1]} {year} ยังไม่มียอดผลิต จึงแสดง {MONTHS[month - 1]} (เดือนล่าสุดที่มีข้อมูล)</div>}
    </>
  );
  const failed = err && (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
      <AlertTriangle className="h-5 w-5 shrink-0" />
      <span className="min-w-0 flex-1">โหลดข้อมูลไม่สำเร็จ: {err}</span>
      <Button variant="secondary" onClick={() => setRetry((x) => x + 1)}><RefreshCw className="h-4 w-4" />ลองอีกครั้ง</Button>
    </div>
  );
  const waiting = <div className="rounded-2xl border border-line bg-surface p-6 text-muted">กำลังโหลด… <span className="text-xs">(ครั้งแรกของปีอาจใช้เวลาสักครู่)</span></div>;

  const status = rep && (
    <div className="text-xs text-muted">
      {sourceNote}{have && <> · มีข้อมูล {have.rows.toLocaleString()} แถวใน {have.files} ไฟล์</>}
      {rep.productionRows === 0 && <span className="ml-1 font-medium text-red-600">— ยังไม่มียอดผลิตจากแหล่งนี้ (ลองเปลี่ยนแหล่ง หรือดูที่หน้า "ตรวจข้อมูล RFT")</span>}
      {(rep.uncounted.pd + rep.uncounted.label + rep.uncounted.load + rep.uncounted.production) > 0 && <span className="ml-1 text-amber-700">· มี {(rep.uncounted.pd + rep.uncounted.label + rep.uncounted.load + rep.uncounted.production).toLocaleString()} แถวที่ไม่รู้โรง/ชนิด นับเฉพาะภาพรวม</span>}
    </div>
  );

  const body = (large?: boolean) => page.kind === 'lines'
    ? <RftLinesView key={`${view}-${year}-${month}`} year={year} month={month} view={view} present={large} />
    : failed ? failed : !rep ? waiting : <PageBody page={page} rep={rep} view={view} series={series} large={large} />;

  if (present) {
    const idx = slides.findIndex((p) => p.key === page.key);
    return (
      <div className="fixed inset-0 z-50 flex flex-col overflow-auto bg-app">
        <div className="sticky top-0 z-10 flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-surface/95 px-4 py-3 backdrop-blur">
          <div className="min-w-0 mr-auto">
            <div className="text-xs font-medium uppercase tracking-wide text-muted">RFT Report ITC-SK · {idx + 1}/{slides.length}</div>
            <h1 className="text-xl font-semibold md:text-3xl">{pageTitle(page)} <span className="text-base font-normal text-muted md:text-xl">{period}</span></h1>
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" aria-label="ก่อนหน้า" onClick={() => step(-1)}><ChevronLeft className="h-4 w-4" /></Button>
            <Button variant="secondary" aria-label={playing ? 'หยุด' : 'เล่น'} onClick={() => setPlaying(!playing)}>{playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}</Button>
            <Button variant="secondary" aria-label="ถัดไป" onClick={() => step(1)}><ChevronRight className="h-4 w-4" /></Button>
            <Button variant="secondary" onClick={closePresent}><X className="h-4 w-4" />ปิด</Button>
          </div>
        </div>
        <div className="flex-1 p-4 md:p-6">{body(true)}</div>
        <div className="flex justify-center gap-1.5 pb-4">{slides.map((p) => <button key={p.key} type="button" aria-label={pageTitle(p)} title={pageTitle(p)} onClick={() => setPageKey(p.key)} className={cn('h-2.5 rounded-full transition-all', p.key === pageKey ? 'w-6 bg-primary' : 'w-2.5 bg-ink/20 hover:bg-ink/40')} />)}</div>
      </div>
    );
  }

  return (
    <Page wide>
      <div className="space-y-4">
        <PageHeader title="RFT Report ITC-SK" subtitle="%RFT = 1 − (NRFT PD + NRFT ปิดฉลาก) / ยอดผลิต" />
        <div className="space-y-2 rounded-2xl border border-line bg-surface p-3 shadow-sm">
          {controls}
          <div className="text-xs text-muted">กำลังดู <b className="text-ink">{period}</b>{hint && ` · ${hint}`}{loading && rep && ' · กำลังโหลด…'}</div>
        </div>
        <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
          {PAGES.map((p) => <button key={p.key} type="button" onClick={() => setPageKey(p.key)} className={cn('shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors', p.key === pageKey ? 'border-primary bg-primary text-white shadow-sm' : 'border-line bg-surface text-ink/80 hover:bg-ink/5')}>{pageTitle(p)}</button>)}
        </div>
        {notes}
        {status}
        {loading && !rep && page.kind !== 'lines' ? waiting : body()}
      </div>
    </Page>
  );
}
