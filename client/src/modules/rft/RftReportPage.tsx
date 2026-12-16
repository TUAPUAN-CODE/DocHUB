import { ReactNode, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, ChevronLeft, CloudDownload, ChevronRight, Download, Maximize2, Pause, Play, RefreshCw, X } from 'lucide-react';
import { Page } from '@/components/layout/AppShell';
import { apiError } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Select, TextInput } from '@/components/ui/Inputs';
import { toast } from '@/store/ui';
import { cn } from '@/lib/cn';
import { Baselines, Kpi, lineApi, Point, ProdSource, reportApi, RftReport, RftSources } from './api';
import { BASELINE_COLOR, DEFAULT_TARGET, RateChart, RateField, RefLine } from './RateChart';
import { exportXlsx, ParetoPanel, ParetoPeriod, PkgCompare, PkgSplit, ProblemsTable, ShiftSplit, UnmappedRowsPanel, XlsxButton } from './RftParts';
import { WarehouseTables } from './SummaryTables';
import { ExportDialog } from './ExportDialog';
import { SyncDialog } from './SyncDialog';
import { useAuth } from '@/store/auth';
import RftLinesView from './RftLinesView';
import { bucketHead, bucketLabel, Card, Kpi as KpiTile, MONTHS, MONTHS_FULL, num, pct, PeriodSelect, periodText, View, VIEWS, yearsOf } from './ui';
import { HlTable } from './HlTable';

const fmtPct = (v: number | null | undefined) => pct(v);
const fmtNum = num;

type PageDef = { key: string; title: string; kind: 'pkg' | 'plants' | 'wh' | 'whLabel' | 'whRate' | 'all' | 'lines'; scope?: string };
const PAGES: PageDef[] = [
  { key: 'all', title: '%RFT ITC-SK', kind: 'all' },
  { key: 'lines', title: 'รายไลน์ · Summary', kind: 'lines' },
  { key: 'plants', title: 'PF1 / PF2', kind: 'plants' },
  { key: 'can', title: 'Can', kind: 'pkg', scope: 'Can' },
  { key: 'cup', title: 'Cup', kind: 'pkg', scope: 'Cup' },
  { key: 'pouch', title: 'Pouch', kind: 'pkg', scope: 'Pouch' },
  { key: 'spout', title: 'Spout', kind: 'pkg', scope: 'Spout' },
  { key: 'sachet', title: 'Sachet', kind: 'pkg', scope: 'Sachet' },
  { key: 'whLoad', title: 'WH Load', kind: 'wh' },
  { key: 'whLabel', title: 'ปิดฉลาก', kind: 'whLabel' },
  { key: 'whRate', title: '%RFT WH', kind: 'whRate' },
];
const pageTitle = (p: PageDef) => (p.kind === 'pkg' ? `%RFT-${p.title}` : p.title);
const label = bucketLabel;
/** "รายปี": the year's totals (kpi) as one point per year */
const yearPoint = (y: number, k?: Kpi): Point => (k
  ? { bucket: String(y), production: k.production, nrftPd: k.nrftPd, nrftLabel: k.nrftLabel, nrftTotal: k.nrftTotal, nrftWh: k.nrftWh, rftPct: k.rftPct, rftWhPct: k.rftWhPct, nrftPct: k.nrftPct }
  : { bucket: String(y), production: 0, nrftPd: 0, nrftLabel: 0, nrftTotal: 0, nrftWh: 0, rftPct: null, rftWhPct: null, nrftPct: null });

/** the numbers of every period (year / month / day) as a table */
function BucketTable({ points, view, target, metric, day }: { points: Point[]; view: View; target: number; metric: Metric; day?: number | null }) {
  const rows = points.filter((p) => p.production > 0 || p.nrftTotal > 0 || p.nrftWh > 0);
  const rv = (p: Point) => (metric === 'pd' ? p.rftPdPct ?? null : p.rftPct);
  const heads = [bucketHead(view), 'ยอดผลิต', 'NRFT PD', 'NRFT ปิดฉลาก', 'รวม NRFT', metric === 'pd' ? '%RFT (PD)' : '%RFT', 'Rework Load', '%RFT WH'];
  return (
    <>
      <div className="flex justify-end px-3 pt-2">
        <XlsxButton onClick={() => exportXlsx(`RFT_${bucketHead(view)}`, 'RFT', [{ header: heads[0] }, { header: heads[1], fmt: 'int' }, { header: heads[2], fmt: 'int' }, { header: heads[3], fmt: 'int' }, { header: heads[4], fmt: 'int' }, { header: heads[5], fmt: 'pct' }, { header: heads[6], fmt: 'int' }, { header: heads[7], fmt: 'pct' }],
          rows.map((p) => [label(p.bucket), p.production, p.nrftPd, p.nrftLabel, p.nrftTotal, p.production > 0 ? rv(p) : null, p.nrftWh, p.production > 0 ? p.rftWhPct : null]))} />
      </div>
      <div className="overflow-x-auto">
        <HlTable className="w-full text-sm">
          <thead><tr className="border-b border-line bg-ink/[0.03] text-left text-xs text-muted">{heads.map((h, i) => <th key={h} className={cn('whitespace-nowrap px-3 py-2 font-medium', i > 0 && 'text-right')}>{h}</th>)}</tr></thead>
          <tbody>
            {rows.map((p, i) => (
              <tr key={p.bucket} className={cn('border-b border-line/50', i % 2 === 1 && 'bg-ink/[0.02]', view === 'd' && day && +p.bucket.slice(8) === day && 'bg-amber-100')}>
                <td className="whitespace-nowrap px-3 py-1.5 font-medium">{label(p.bucket)}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">{fmtNum(p.production)}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">{fmtNum(p.nrftPd)}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">{fmtNum(p.nrftLabel)}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">{fmtNum(p.nrftTotal)}</td>
                <td className={cn('px-3 py-1.5 text-right font-semibold tabular-nums', p.production > 0 && rv(p) !== null && (rv(p)! < target ? 'text-red-600' : 'text-emerald-700'))}>{fmtPct(p.production > 0 ? rv(p) : null)}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">{fmtNum(p.nrftWh)}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">{fmtPct(p.production > 0 ? p.rftWhPct : null)}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={8} className="p-4 text-muted">ไม่มีข้อมูลในช่วงนี้</td></tr>}
          </tbody>
        </HlTable>
      </div>
    </>
  );
}

/** %RFT measured from PD + ปิดฉลาก (the Power BI "%RFT (PD+PD to WH)") or from PD alone */
type Metric = 'total' | 'pd';
const METRICS: { key: Metric; label: string; hint: string }[] = [
  { key: 'total', label: 'PD + ปิดฉลาก', hint: '%RFT = 1 − (NRFT PD + NRFT ปิดฉลาก) / ยอดผลิต' },
  { key: 'pd', label: 'PD อย่างเดียว', hint: '%RFT (PD) = 1 − NRFT PD / ยอดผลิต' },
];

/** one container-type tab: ONE combined line (PF1 / PF2 lines can be switched on), full width, then the problems of PD under it */
function PkgPage({ s, rep, view, series, large, metric, cards, target, each, period, per }: { s: string; rep: RftReport; view: View; series: (k: string) => Point[]; large?: boolean; metric: Metric; cards: ReactNode; target: number; each: string; period: string; per: ParetoPeriod }) {
  const [split, setSplit] = useState(false);
  const fld: RateField = metric === 'pd' ? 'rftPdPct' : 'rftPct';
  return (
    <div className="space-y-4">
      {cards}
      <Card title={`%RFT-${s} ${each}`} sub="เส้นเดียวรวม PF1 + PF2 · เส้นส้มประ = Baseline"
        right={<label className="flex cursor-pointer select-none items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4" checked={split} onChange={(e) => setSplit(e.target.checked)} />แสดงแยก PF1 / PF2</label>}>
        <RateChart height={large ? 440 : 340} target={target} kind="line"
          series={[{ name: split ? 'รวม' : s, points: series(s), field: fld }, ...(split ? [{ name: 'PF1', points: series(`PF1|${s}`), field: fld }, { name: 'PF2', points: series(`PF2|${s}`), field: fld }] : [])]} />
      </Card>
      <ParetoPanel title={`ปัญหา NRFT ของ PD · ${s} (${period})`} rows={rep.problemsPd[s] ?? []} source="pd" period={per} pkg={s} periodLabel={period} limit={large ? 8 : 12} />
      {!large && <ShiftSplit data={rep.nrftByShift?.[s]} period={period} title={`NRFT ${s} แยกตามกะ`} />}
    </div>
  );
}

function PageBody({ page, rep, view, series, large, metric, day, whenDay, baseline }: { page: PageDef; rep: RftReport; view: View; series: (k: string) => Point[]; large?: boolean; metric: Metric; day: number | null; whenDay: string | null; baseline: number }) {
  const target = baseline;                               // the one reference line of every chart: the Baseline (the year's Target of the sheet until one is set)
  const fld: RateField = metric === 'pd' ? 'rftPdPct' : 'rftPct';
  const h = large ? 440 : 340;
  const m = series;
  const kpi = (k: string) => rep.kpi[k];
  const each = view === 'y' ? 'รายปี' : view === 'm' ? 'รายเดือน' : 'รายวัน';
  const period = periodText(view === 'y' ? 'm' : view, rep.year, view === 'd' ? rep.month : null, view === 'd' ? day : null);
  const per: ParetoPeriod = { year: rep.year, month: rep.month, day: rep.month ? rep.day ?? null : null };
  const cards = (k: string, name?: string) => {
    const x = kpi(k);
    return (
      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        <KpiTile title={`%RFT${metric === 'pd' ? ' (PD)' : ''} ${name ?? ''} · ${period}`} value={fmtPct(metric === 'pd' ? x?.rftPdPct : x?.rftPct)} rate={metric === 'pd' ? x?.rftPdPct : x?.rftPct} vs={target} big={large} />
        <KpiTile title="ยอดผลิต" value={fmtNum(x?.production)} big={large} />
        <KpiTile title="NRFT (PD + ปิดฉลาก)" value={fmtNum(x?.nrftTotal)} sub={`PD ${fmtNum(x?.nrftPd)} · ปิดฉลาก ${fmtNum(x?.nrftLabel)}`} big={large} />
        <KpiTile title="%RFT WH" value={fmtPct(x?.rftWhPct)} sub={`Rework Load ${fmtNum(x?.nrftWh)}`} big={large} />
      </div>
    );
  };
  const chartSub = 'เส้นส้มประ = Baseline · ตัวเลข % ของทุกเส้นอยู่แถวใต้แกน';
  const shiftCard = (key: string, title?: string) => <ShiftSplit data={rep.nrftByShift?.[key]} period={period} title={title} />;
  if (page.kind === 'pkg') {
    return <PkgPage s={page.scope!} rep={rep} view={view} series={series} large={large} metric={metric} cards={cards(page.scope!, page.scope)} target={target} each={each} period={period} per={per} />;
  }
  if (page.kind === 'plants') {
    return (
      <div className="space-y-4">
        <div className="grid gap-4 xl:grid-cols-2">{['PF1', 'PF2'].map((p) => <div key={p} className="space-y-1"><div className="text-sm font-semibold">{p}</div>{cards(p, p)}</div>)}</div>
        <Card title={`PF1 เทียบ PF2 · %RFT${metric === 'pd' ? ' (PD)' : ''} ${each}`} sub={chartSub}>
          <RateChart height={h} target={target} labels="all" series={[{ name: 'PF1', points: m('PF1'), field: fld }, { name: 'PF2', points: m('PF2'), field: fld }]} />
        </Card>
        {!large && <div className="grid gap-4 md:grid-cols-2">{['PF1', 'PF2'].map((p) => <div key={p}>{shiftCard(p, `NRFT ${p} แยกตามกะ`)}</div>)}</div>}
        <div className="grid gap-4 md:grid-cols-2">{['PF1', 'PF2'].map((p) => <ParetoPanel key={p} title={`ปัญหา ${p} (${period})`} rows={rep.problemsPd[p] ?? []} source="pd" period={per} plant={p} periodLabel={period} limit={10} />)}</div>
      </div>
    );
  }
  if (page.kind === 'wh' || page.kind === 'whLabel') {
    const isLoad = page.kind === 'wh';
    const f = (p: Point) => (isLoad ? p.nrftWh : p.nrftLabel);
    const pts = m('all').filter((p) => f(p) > 0 || p.production > 0);
    const max = Math.max(1, ...pts.map(f));
    const x = kpi('all');
    const unit = isLoad ? 'Rework Load' : 'NRFT ปิดฉลาก';
    return (
      <div className="space-y-4">
        {isLoad ? cards('all') : (
          <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
            <KpiTile title={`%RFT ปิดฉลาก · ${period}`} value={fmtPct(x && x.production > 0 ? 1 - x.nrftLabel / x.production : null)} rate={x && x.production > 0 ? 1 - x.nrftLabel / x.production : null} vs={target} big={large} />
            <KpiTile title="ยอดผลิต" value={fmtNum(x?.production)} big={large} />
            <KpiTile title="NRFT ปิดฉลาก" value={fmtNum(x?.nrftLabel)} big={large} />
            <KpiTile title="สัดส่วนต่อ NRFT ทั้งหมด" value={x && x.nrftTotal > 0 ? fmtPct(x.nrftLabel / x.nrftTotal) : '–'} sub={`NRFT PD ${fmtNum(x?.nrftPd)}`} big={large} />
          </div>
        )}
        {isLoad && (
          <Card title={`%RFT WH ${each}`} sub="= 1 − Rework Load / ยอดผลิต · เส้นส้มประ = Baseline · ตัวเลข % อยู่แถวใต้แกน">
            <RateChart height={h} target={target} kind="line" series={[{ name: '%RFT WH', points: m('all'), field: 'rftWhPct' }]} />
          </Card>
        )}
        {!isLoad && (
          <Card title={`%RFT ปิดฉลาก ${each}`} sub="= 1 − NRFT ปิดฉลาก / ยอดผลิต · ตัวเลข % อยู่แถวใต้แกนเดือน/วัน">
            <RateChart height={h} target={target} kind="line" series={[{ name: 'ปิดฉลาก', points: m('all'), field: 'rftLabelPct' }]} />
          </Card>
        )}
        <div className="grid gap-4 md:grid-cols-2">
          <ParetoPanel title={isLoad ? `ปัญหาที่ WH (Load) · ${period}` : `ปัญหาปิดฉลาก · ${period}`} rows={(isLoad ? rep.problemsWh.all : rep.problemsLabel?.all) ?? []} source={isLoad ? 'load' : 'label'} period={per} periodLabel={period} limit={12} />
          <Card title={`${unit} ${each} (ชิ้น)`}>
            {!pts.length ? <div className="text-sm text-muted">ไม่มีข้อมูลในช่วงนี้</div> : (
              <ul className="space-y-1.5 text-sm">{pts.map((p) => (
                <li key={p.bucket} className="grid grid-cols-[3.5rem_1fr_5rem] items-center gap-2">
                  <span className="text-muted">{label(p.bucket)}</span>
                  <div className="h-2 rounded-full bg-ink/5"><div className={cn('h-2 rounded-full', isLoad ? 'bg-sky-500' : 'bg-violet-500')} style={{ width: `${(f(p) / max) * 100}%` }} /></div>
                  <span className="text-right tabular-nums">{fmtNum(f(p))}</span>
                </li>
              ))}</ul>
            )}
          </Card>
        </div>
      </div>
    );
  }
  if (page.kind === 'whRate') {
    const shownPts = m('all').filter((p) => p.production > 0);
    const prodSum = shownPts.reduce((t, p) => t + p.production, 0);
    const avg = prodSum > 0 ? 1 - shownPts.reduce((t, p) => t + p.nrftWh, 0) / prodSum : null;
    const whRefs: RefLine[] = [{ value: target, label: `Baseline ${(target * 100).toFixed(2)}%`, color: BASELINE_COLOR }, ...(avg === null ? [] : [{ value: avg, label: `เฉลี่ย ${(avg * 100).toFixed(2)}%`, color: '#2563EB' }])];
    return (
      <div className="space-y-4">
        {cards('all')}
        <Card title={`%RFT WH ${each}`} sub="= 1 − Rework Load / ยอดผลิต · เส้นส้ม = Baseline · เส้นน้ำเงินประ = ค่าเฉลี่ยของช่วงที่แสดง · ตัวเลข % อยู่แถวใต้แกน">
          <RateChart height={h} kind="line" target={whRefs} series={[{ name: '%RFT WH', points: m('all'), field: 'rftWhPct' }]} />
        </Card>
        {!large && <WarehouseTables view={view} year={rep.year} month={view === 'd' ? rep.month : null} day={view === 'd' ? day : null} />}
      </div>
    );
  }
  // all
  return (
    <div className="space-y-4">
      {cards('all', 'ITC-SK')}
      <Card title={`%RFT${metric === 'pd' ? ' (PD)' : ''} ITC-SK ${each}`} sub={chartSub}><RateChart height={h} target={target} series={[{ name: 'ITC-SK', points: m('all'), field: fld }]} /></Card>
      {!large && <ProblemsTable day={whenDay} />}
      <div className="grid gap-4 lg:grid-cols-2">
        {shiftCard('all')}
        <PkgSplit rep={rep} period={period} />
      </div>
      <PkgCompare rep={rep} series={m} targetOf={() => target} field={fld} each={each} period={period} height={h} />
      <div className="grid gap-4 xl:grid-cols-2">
        <ParetoPanel title={`ปัญหา PD (${period})`} rows={rep.problemsPd.all ?? []} source="pd" period={per} periodLabel={period} limit={large ? 8 : 12} />
        <ParetoPanel title={`ปัญหา WH (${period})`} rows={rep.problemsWh.all ?? []} source="load" period={per} periodLabel={period} limit={large ? 8 : 12} />
      </div>
      {!large && <Card pad={false} title={`ตัวเลข${each}`} sub="ITC-SK ทั้งหมด"><BucketTable points={m('all')} view={view} target={target} metric={metric} day={day} /></Card>}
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
  const ddParam = Number(sp.get('dd')) || null;
  const day = view === 'd' && month && ddParam && ddParam <= new Date(year, month, 0).getDate() ? ddParam : null;
  const source = (sp.get('src') === 'daily' ? 'daily' : 'sap') as ProdSource;
  const present = sp.get('present') === '1';
  const metric: Metric = sp.get('mt') === 'pd' ? 'pd' : 'total';
  const [exportOpen, setExportOpen] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);
  const role = useAuth((x) => x.user?.role);
  const canSync = role === 'master' || role === 'admin' || role === 'root';
  const [base, setBase] = useState<Baselines>({ default: null, lines: {} });
  const [baseText, setBaseText] = useState<string | null>(null);
  useEffect(() => { lineApi.baselines().then(setBase).catch(() => undefined); }, []);
  const [showUncounted, setShowUncounted] = useState(false);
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
    reportApi.report(year, month, source, day).then((r) => {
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
  }, [year, month, day, source, retry]);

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
  const baseline = base.default ?? rep?.targets[String(year)] ?? DEFAULT_TARGET;
  const saveBaseline = async () => {
    if (baseText === null) return;
    const raw = baseText.replace('%', '').trim(); const n = Number(raw);
    setBaseText(null);
    if (raw !== '' && (!Number.isFinite(n) || n <= 0 || n > 100)) { toast.error('Baseline ต้องเป็นเลข 0–100 (%)'); return; }
    try { setBase(await lineApi.saveBaselines({ default: raw === '' ? null : n / 100, lines: base.lines })); toast.success(raw === '' ? 'ใช้ Baseline ของปีจากชีต Target' : 'บันทึก Baseline แล้ว'); } catch (e) { toast.error(apiError(e).message); }
  };
  const years = [year - 2, year - 1, year, year + 1].filter((y) => y >= 2024);
  const sourceNote = source === 'sap' ? 'ยอดผลิตจาก Quantity SAP (Posting Date)' : 'ยอดผลิตจากไฟล์ยอดผลิตรายวัน PF1/PF2 (รับเข้าสโตร์)';
  const have = srcs?.counts[source === 'sap' ? 'sap' : 'daily'];
  const period = periodText(view, year, month, day);
  const hint = VIEWS.find((x) => x.key === view)?.hint;

  const openPresent = () => { const n = new URLSearchParams(sp); n.set('present', '1'); setSp(n); void document.documentElement.requestFullscreen?.().catch(() => undefined); };
  const closePresent = () => { const n = new URLSearchParams(sp); n.delete('present'); setSp(n); if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => undefined); };

  const controls = (
    <div className="flex flex-wrap items-end gap-2">
      <PeriodSelect years={years} year={year} month={month} day={day} view={view}
        onChange={(n) => { setMovedFrom(null); setMany({ v: n.view, y: String(n.year), m: n.month ? String(n.month) : null, dd: n.day ? String(n.day) : null }); }} />
      <label className="text-xs text-muted">ยอดผลิตจาก<Select value={source} onChange={(e) => set('src', e.target.value)} className="mt-0.5 block text-base"><option value="sap">SAP Quantity</option><option value="daily">ไฟล์ยอดผลิตรายวัน</option></Select></label>
      <label className="text-xs text-muted">%RFT วัดจาก<Select value={metric} onChange={(e) => set('mt', e.target.value)} title={METRICS.find((x) => x.key === metric)?.hint} className="mt-0.5 block text-base">{METRICS.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</Select></label>
      <label className="text-xs text-muted" title="เส้นอ้างอิงของทุกกราฟ · เว้นว่างแล้วกด Enter = ใช้ค่าของปีจากชีต Target">Baseline (%)
        <TextInput inputMode="decimal" className="mt-0.5 block w-24 text-base" value={baseText ?? (baseline * 100).toFixed(2)} onFocus={(e) => e.target.select()} onChange={(e) => setBaseText(e.target.value)} onBlur={() => void saveBaseline()} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
      </label>
      {canSync && <Button variant="secondary" onClick={() => setSyncOpen(true)}><CloudDownload className="h-4 w-4" />ดึงยอดผลิตจาก OneDrive</Button>}
      <Button variant="secondary" onClick={openPresent}><Maximize2 className="h-4 w-4" />Present</Button>
      <Button variant="secondary" disabled={!rep} onClick={() => setExportOpen(true)}><Download className="h-4 w-4" />Export PDF / PowerPoint</Button>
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

  const uncountedTotal = rep ? rep.uncounted.pd + rep.uncounted.label + rep.uncounted.load + rep.uncounted.production : 0;
  const status = rep && (
    <div className="text-xs text-muted">
      {sourceNote}{have && <> · มีข้อมูล {have.rows.toLocaleString()} แถวใน {have.files} ไฟล์</>}
      {rep.productionRows === 0 && <span className="ml-1 font-medium text-red-600">— ยังไม่มียอดผลิตจากแหล่งนี้ (ลองเปลี่ยนแหล่ง หรือดูที่หน้า "ตรวจข้อมูล RFT")</span>}
      {uncountedTotal > 0 && <button type="button" onClick={() => setShowUncounted((x) => !x)} className="ml-1 text-amber-700 underline decoration-dotted underline-offset-2" aria-expanded={showUncounted}>· มี {uncountedTotal.toLocaleString()} แถวที่ไม่รู้โรง/ชนิด นับเฉพาะภาพรวม — {showUncounted ? 'ซ่อนรายการ' : 'ดูรายการ'}</button>}
    </div>
  );

  const body = (large?: boolean) => page.kind === 'lines'
    ? <RftLinesView key={`${view}-${year}-${month}-${base.default ?? ''}`} onBaselines={setBase} year={year} month={month} day={day} view={view} present={large} />
    : failed ? failed : !rep ? waiting : <PageBody page={page} rep={rep} view={view} series={series} large={large} metric={metric} day={day} baseline={baseline} whenDay={day && month ? `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}` : null} />;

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
        <header className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#1769E0] via-[#2F86F0] to-[#5DB6FF] px-4 py-4 text-white shadow-[0_6px_20px_rgba(23,105,224,0.25)] sm:px-6 sm:py-5">
          <span aria-hidden className="pointer-events-none absolute -right-10 -top-16 h-44 w-44 rounded-full bg-[#F28C28]/90" />
          <span aria-hidden className="pointer-events-none absolute -right-2 top-4 h-44 w-44 rounded-full border border-white/15" />
          <div className="relative">
            <div className="mb-2 h-1 w-10 rounded-full bg-[#F28C28]" />
            <div className="text-[11px] font-semibold uppercase tracking-[0.25em] text-white/75">Quality dashboard</div>
            <h1 className="mt-0.5 text-2xl font-semibold tracking-tight sm:text-3xl">RFT Report ITC-SK</h1>
            <p className="mt-1 max-w-xl text-xs text-white/85 sm:text-sm">%RFT = 1 − (NRFT PD + NRFT ปิดฉลาก) / ยอดผลิต</p>
          </div>
        </header>
        <div className="space-y-2 rounded-2xl border border-[#D6E6FA] bg-white p-3 shadow-[0_1px_2px_rgba(11,31,68,0.04)]">
          {controls}
          <div className="text-xs text-muted">กำลังดู <b className="text-ink">{period}</b>{hint && ` · ${hint}`}{day && ' · ตัวเลขการ์ด/สัดส่วนเป็นของวันที่เลือก กราฟรายวันยังแสดงทั้งเดือน'}{loading && rep && ' · กำลังโหลด…'}</div>
        </div>
        <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
          {PAGES.map((p) => <button key={p.key} type="button" onClick={() => setPageKey(p.key)} className={cn('shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors', p.key === pageKey ? 'border-[#1769E0] bg-[#1769E0] text-white shadow-sm' : 'border-[#D6E6FA] bg-white text-[#5B6B8A] hover:border-[#1769E0]/40 hover:text-[#0B3A8C]')}>{pageTitle(p)}</button>)}
        </div>
        {notes}
        {status}
        {showUncounted && rep && uncountedTotal > 0 && <UnmappedRowsPanel year={year} source={source} total={uncountedTotal} />}
        {loading && !rep && page.kind !== 'lines' ? waiting : body()}
        <SyncDialog open={syncOpen} onClose={() => setSyncOpen(false)} />
      <ExportDialog open={exportOpen} onClose={() => setExportOpen(false)} baseline={baseline} year={year} defaultMonth={month ?? rep?.latestMonth?.sap ?? now.getMonth() + 1} />
      </div>
    </Page>
  );
}
