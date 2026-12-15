import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, Maximize2, Pause, Play, RefreshCw } from 'lucide-react';
import { Page } from '@/components/layout/AppShell';
import { apiError } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Inputs';
import { PageHeader } from '@/components/ui/misc';
import { cn } from '@/lib/cn';
import { Pareto, Point, ProdSource, reportApi, RftReport, RftSources } from './api';
import RftLinesView from './RftLinesView';

const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const DEFAULT_TARGET = 0.97;
const fmtPct = (v: number | null | undefined) => (v === null || v === undefined ? '–' : (v * 100).toFixed(2) + '%');
const fmtNum = (v: number | null | undefined) => (v === null || v === undefined ? '–' : Math.round(v).toLocaleString());
const COLORS = ['#16A34A', '#2563EB', '#F59E0B', '#DC2626', '#7C3AED'];

type PageDef = { key: string; title: string; kind: 'pkg' | 'plants' | 'wh' | 'whRate' | 'all' | 'daily' | 'lines'; scope?: string };
const PAGES: PageDef[] = [
  { key: 'lines', title: '%RFT รายไลน์ · Summary', kind: 'lines' },
  { key: 'can', title: '%RFT-Can', kind: 'pkg', scope: 'Can' },
  { key: 'cup', title: '%RFT-Cup', kind: 'pkg', scope: 'Cup' },
  { key: 'pouch', title: '%RFT-Pouch', kind: 'pkg', scope: 'Pouch' },
  { key: 'spout', title: '%RFT-Spout', kind: 'pkg', scope: 'Spout' },
  { key: 'sachet', title: '%RFT-Sachet', kind: 'pkg', scope: 'Sachet' },
  { key: 'plants', title: 'PF1-2', kind: 'plants' },
  { key: 'wh1', title: 'WH-1', kind: 'wh' },
  { key: 'whRate', title: '%RFT WH', kind: 'whRate' },
  { key: 'all', title: '%RFT ITC-SK', kind: 'all' },
  { key: 'daily', title: '%RFT-Daily', kind: 'daily' },
];

const label = (b: string) => (b.length === 7 ? MONTHS[+b.slice(5) - 1] : b.slice(8));

function Kpi({ title, value, sub, tone }: { title: string; value: string; sub?: string; tone?: 'good' | 'bad' }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-3">
      <div className="text-xs text-muted">{title}</div>
      <div className={cn('mt-1 text-2xl font-semibold tabular-nums', tone === 'good' && 'text-emerald-600', tone === 'bad' && 'text-red-600')}>{value}</div>
      {sub && <div className="mt-0.5 text-xs text-muted">{sub}</div>}
    </div>
  );
}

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
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="bucket" tick={{ fontSize: 12 }} />
          <YAxis domain={[min, 100]} tick={{ fontSize: 12 }} unit="%" />
          <Tooltip formatter={(v: number) => (v === null ? '–' : v.toFixed(2) + '%')} />
          {series.length > 1 && <Legend />}
          {target !== undefined && <ReferenceLine y={target * 100} stroke="#DC2626" strokeDasharray="5 4" label={{ value: `เป้า ${(target * 100).toFixed(1)}%`, fontSize: 11, fill: '#DC2626', position: 'insideTopRight' }} />}
          {series.map((s, i) => series.length === 1
            ? <Bar key={s.name} dataKey={s.name} fill={COLORS[i]} radius={[3, 3, 0, 0]} label={{ position: 'top', fontSize: 10, formatter: (v: number) => (v == null ? '' : v.toFixed(1)) }} />
            : <Line key={s.name} dataKey={s.name} stroke={COLORS[i % COLORS.length]} strokeWidth={2} dot connectNulls />)}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

function ParetoList({ title, rows }: { title: string; rows: Pareto[] }) {
  const max = Math.max(1, ...rows.map((r) => r.qty));
  return (
    <div className="rounded-xl border border-line bg-surface p-3">
      <div className="mb-2 text-sm font-medium">{title}</div>
      {rows.length === 0 ? <div className="text-sm text-muted">ไม่มี NRFT ในช่วงนี้</div> : (
        <ul className="space-y-1.5">
          {rows.map((r) => (
            <li key={r.problem} className="text-sm">
              <div className="flex justify-between gap-2"><span className="min-w-0 break-words">{r.problem}</span><span className="shrink-0 tabular-nums">{fmtNum(r.qty)} <span className="text-xs text-muted">({r.count} ครั้ง)</span></span></div>
              <div className="mt-0.5 h-1.5 rounded bg-ink/5"><div className="h-1.5 rounded bg-amber-500" style={{ width: `${(r.qty / max) * 100}%` }} /></div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function PageBody({ page, rep, month, large }: { page: PageDef; rep: RftReport; month: number | null; large?: boolean }) {
  const target = rep.targets[String(rep.year)] ?? DEFAULT_TARGET;
  const h = large ? 460 : 320;
  const m = (k: string) => rep.monthly[k] ?? [];
  const kpi = (k: string) => rep.kpi[k];
  const period = month ? `${MONTHS[month - 1]} ${rep.year}` : `ทั้งปี ${rep.year}`;
  const cards = (k: string) => {
    const x = kpi(k);
    return (
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <Kpi title={`%RFT (${period})`} value={fmtPct(x?.rftPct)} tone={x?.rftPct == null ? undefined : x.rftPct >= target ? 'good' : 'bad'} sub={`เป้า ${(target * 100).toFixed(1)}%`} />
        <Kpi title="ยอดผลิต" value={fmtNum(x?.production)} />
        <Kpi title="NRFT PD + ปิดฉลาก" value={fmtNum(x?.nrftTotal)} sub={`PD ${fmtNum(x?.nrftPd)} · ปิดฉลาก ${fmtNum(x?.nrftLabel)}`} />
        <Kpi title="%RFT WH" value={fmtPct(x?.rftWhPct)} sub={`Rework Load ${fmtNum(x?.nrftWh)}`} />
      </div>
    );
  };
  if (page.kind === 'pkg') {
    const s = page.scope!;
    return (
      <div className="space-y-3">
        {cards(s)}
        <div className="rounded-xl border border-line bg-surface p-3"><div className="mb-1 text-sm font-medium">{page.title} รายเดือน — PF1 / PF2 / รวม</div>
          <RateChart height={h} target={target} series={[{ name: 'รวม', points: m(s) }, { name: 'PF1', points: m(`PF1|${s}`) }, { name: 'PF2', points: m(`PF2|${s}`) }]} /></div>
        <ParetoList title={`ปัญหา NRFT ของ PD — ${s} (${period})`} rows={rep.problemsPd[s] ?? []} />
      </div>
    );
  }
  if (page.kind === 'plants') {
    return (
      <div className="space-y-3">
        <div className="grid gap-3 md:grid-cols-2">{['PF1', 'PF2'].map((p) => <div key={p}>{cards(p)}</div>)}</div>
        <div className="rounded-xl border border-line bg-surface p-3"><div className="mb-1 text-sm font-medium">PF1 เทียบ PF2 — %RFT รายเดือน</div>
          <RateChart height={h} target={target} series={[{ name: 'PF1', points: m('PF1') }, { name: 'PF2', points: m('PF2') }]} /></div>
        <div className="grid gap-3 md:grid-cols-2"><ParetoList title={`ปัญหา PF1 (${period})`} rows={rep.problemsPd.PF1 ?? []} /><ParetoList title={`ปัญหา PF2 (${period})`} rows={rep.problemsPd.PF2 ?? []} /></div>
      </div>
    );
  }
  if (page.kind === 'wh') {
    return (
      <div className="space-y-3">
        {cards('all')}
        <div className="grid gap-3 md:grid-cols-2"><ParetoList title={`ปัญหาที่ WH (Load) — ${period}`} rows={rep.problemsWh.all ?? []} />
          <div className="rounded-xl border border-line bg-surface p-3"><div className="mb-1 text-sm font-medium">Rework Load รายเดือน (ชิ้น)</div>
            <ul className="space-y-1 text-sm">{m('all').map((p) => <li key={p.bucket} className="flex justify-between"><span>{label(p.bucket)}</span><span className="tabular-nums">{fmtNum(p.nrftWh)}</span></li>)}</ul></div></div>
      </div>
    );
  }
  if (page.kind === 'whRate') {
    return (
      <div className="space-y-3">
        {cards('all')}
        <div className="rounded-xl border border-line bg-surface p-3"><div className="mb-1 text-sm font-medium">%RFT WH รายเดือน = 1 − Rework Load / ยอดผลิต</div>
          <RateChart height={h} target={target} series={[{ name: 'ITC-SK', points: m('all'), field: 'rftWhPct' }, { name: 'PF1', points: m('PF1'), field: 'rftWhPct' }, { name: 'PF2', points: m('PF2'), field: 'rftWhPct' }]} /></div>
      </div>
    );
  }
  if (page.kind === 'all') {
    return (
      <div className="space-y-3">
        {cards('all')}
        <div className="rounded-xl border border-line bg-surface p-3"><div className="mb-1 text-sm font-medium">%RFT ITC-SK รายเดือน</div><RateChart height={h} target={target} series={[{ name: 'ITC-SK', points: m('all') }]} /></div>
        <div className="rounded-xl border border-line bg-surface p-3"><div className="mb-1 text-sm font-medium">แยกตามชนิดบรรจุภัณฑ์</div>
          <RateChart height={h} target={target} series={['Can', 'Cup', 'Pouch', 'Spout', 'Sachet'].map((k) => ({ name: k, points: m(k) }))} /></div>
        <div className="grid gap-3 md:grid-cols-2"><ParetoList title={`ปัญหา PD (${period})`} rows={rep.problemsPd.all ?? []} /><ParetoList title={`ปัญหา WH (${period})`} rows={rep.problemsWh.all ?? []} /></div>
      </div>
    );
  }
  const d = rep.daily.all ?? [];
  return (
    <div className="space-y-3">
      {month ? cards('all') : null}
      {!month || !d.length ? <div className="rounded-xl border border-line bg-surface p-4 text-sm text-muted">เลือกเดือนเพื่อดู %RFT รายวัน</div> : (
        <>
          <div className="rounded-xl border border-line bg-surface p-3"><div className="mb-1 text-sm font-medium">%RFT รายวัน — {period}</div>
            <RateChart height={h} target={target} series={[{ name: 'ITC-SK', points: d }]} /></div>
          <div className="overflow-x-auto rounded-xl border border-line bg-surface">
            <table className="w-full text-sm"><thead><tr className="border-b border-line text-left text-xs text-muted"><th className="p-2">วัน</th><th className="p-2 text-right">ยอดผลิต</th><th className="p-2 text-right">NRFT</th><th className="p-2 text-right">%RFT</th></tr></thead>
              <tbody>{d.map((p) => <tr key={p.bucket} className="border-b border-line/50"><td className="p-2">{p.bucket.slice(8)}</td><td className="p-2 text-right tabular-nums">{fmtNum(p.production)}</td><td className="p-2 text-right tabular-nums">{fmtNum(p.nrftTotal)}</td><td className={cn('p-2 text-right tabular-nums', p.rftPct !== null && p.rftPct < target && 'text-red-600')}>{fmtPct(p.production > 0 ? p.rftPct : null)}</td></tr>)}</tbody></table>
          </div>
        </>
      )}
    </div>
  );
}

export default function RftReportPage() {
  const [sp, setSp] = useSearchParams();
  const now = new Date();
  const year = Number(sp.get('y')) || now.getFullYear();
  const monthParam = sp.get('m');
  const month = monthParam === null ? now.getMonth() + 1 : monthParam === '0' ? null : Number(monthParam);
  const source = (sp.get('src') === 'daily' ? 'daily' : 'sap') as ProdSource;
  const present = sp.get('present') === '1';
  const [pageKey, setPageKey] = useState(PAGES[0].key);
  const [rep, setRep] = useState<RftReport | null>(null);
  const [srcs, setSrcs] = useState<RftSources | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [playing, setPlaying] = useState(true);
  // the page opened on the current month but it has no production yet: it moved to the last month that has (shown in a note)
  const [movedFrom, setMovedFrom] = useState<number | null>(null);

  const set = (k: string, v: string) => { const n = new URLSearchParams(sp); n.set(k, v); setSp(n, { replace: true }); };

  useEffect(() => {
    let live = true;
    setLoading(true); setErr(null);
    reportApi.report(year, month, source).then((r) => {
      if (!live) return;
      setRep(r);
      const last = r.latestMonth?.[source] ?? null;
      if (monthParam === null && month && last && last < month && year === now.getFullYear()) {
        setMovedFrom(month);
        const n = new URLSearchParams(sp); n.set('m', String(last)); setSp(n, { replace: true });
      }
    }).catch((e) => { if (live) setErr(apiError(e).message); }).finally(() => live && setLoading(false));
    reportApi.sources(year).then((r) => live && setSrcs(r)).catch(() => undefined);
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, month, source, retry]);

  // Present: slides rotate every 12 s; a daily page needs a month so it is shown only then
  const slides = useMemo(() => PAGES.filter((p) => (p.kind !== 'daily' || month) && p.kind !== 'lines'), [month]);
  useEffect(() => {
    if (!present || !playing) return;
    const t = setInterval(() => setPageKey((k) => { const i = slides.findIndex((p) => p.key === k); return slides[(i + 1) % slides.length].key; }), 12_000);
    return () => clearInterval(t);
  }, [present, playing, slides]);

  const page = PAGES.find((p) => p.key === pageKey) ?? PAGES[0];
  const years = [year - 2, year - 1, year, year + 1].filter((y) => y >= 2024);
  const sourceNote = source === 'sap' ? 'ยอดผลิตจาก Quantity SAP (Posting Date)' : 'ยอดผลิตจากไฟล์ยอดผลิตรายวัน PF1/PF2 (รับเข้าสโตร์)';
  const have = srcs?.counts[source === 'sap' ? 'sap' : 'daily'];

  const controls = (
    <div className="flex flex-wrap items-end gap-2">
      <label className="text-xs text-muted">ปี<Select value={year} onChange={(e) => set('y', e.target.value)} className="mt-0.5 block text-base">{years.map((y) => <option key={y} value={y}>{y}</option>)}</Select></label>
      <label className="text-xs text-muted">เดือน<Select value={month ?? 0} onChange={(e) => { setMovedFrom(null); set('m', e.target.value); }} className="mt-0.5 block text-base"><option value={0}>ทั้งปี</option>{MONTHS.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}</Select></label>
      <label className="text-xs text-muted">แหล่งยอดผลิต<Select value={source} onChange={(e) => set('src', e.target.value)} className="mt-0.5 block text-base"><option value="sap">SAP Quantity</option><option value="daily">ไฟล์ยอดผลิตรายวัน (PF1/PF2)</option></Select></label>
      <Button variant="secondary" onClick={() => { const n = new URLSearchParams(sp); n.set('present', '1'); setSp(n); void document.documentElement.requestFullscreen?.().catch(() => undefined); }}><Maximize2 className="mr-1 h-4 w-4" />Present</Button>
    </div>
  );

  const seeding = srcs?.seeding;
  const notes = (
    <>
      {seeding && <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">ระบบกำลังนำเข้าข้อมูลตั้งต้น ({seeding.done.toLocaleString()}/{seeding.total.toLocaleString()} ชุด) ตัวเลขอาจยังไม่ครบ และหน้านี้อาจโหลดช้ากว่าปกติ</div>}
      {movedFrom && month && <div className="text-sm text-muted">{MONTHS[movedFrom - 1]} {year} ยังไม่มียอดผลิต จึงแสดง {MONTHS[month - 1]} (เดือนล่าสุดที่มีข้อมูล)</div>}
    </>
  );
  const failed = err && (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
      <AlertTriangle className="h-5 w-5 shrink-0" />
      <span className="min-w-0 flex-1">โหลดข้อมูลไม่สำเร็จ: {err}</span>
      <Button variant="secondary" onClick={() => setRetry((x) => x + 1)}><RefreshCw className="mr-1 h-4 w-4" />ลองอีกครั้ง</Button>
    </div>
  );
  const waiting = <div className="p-6 text-muted">กำลังโหลด… <span className="text-xs">(ครั้งแรกของปีอาจใช้เวลาสักครู่)</span></div>;

  const status = rep && (
    <div className="text-xs text-muted">
      {sourceNote}{have && <> · มีข้อมูล {have.rows.toLocaleString()} แถวใน {have.files} ไฟล์</>}
      {rep.productionRows === 0 && <span className="ml-1 font-medium text-red-600">— ยังไม่มียอดผลิตจากแหล่งนี้ (ลองเปลี่ยนแหล่ง หรือดูที่หน้า "ตรวจข้อมูล RFT")</span>}
      {(rep.uncounted.pd + rep.uncounted.label + rep.uncounted.load + rep.uncounted.production) > 0 && <span className="ml-1 text-amber-700">· มี {(rep.uncounted.pd + rep.uncounted.label + rep.uncounted.load + rep.uncounted.production).toLocaleString()} แถวที่ไม่รู้โรง/ชนิด นับเฉพาะภาพรวม</span>}
    </div>
  );

  if (present) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col overflow-auto bg-bg p-4">
        <div className="mb-3 flex items-center gap-3">
          <h1 className="text-xl font-semibold md:text-3xl">{page.title}</h1>
          <span className="text-sm text-muted">{month ? `${MONTHS[month - 1]} ${year}` : `ปี ${year}`}</span>
          <div className="ml-auto flex gap-2">
            <Button variant="secondary" onClick={() => setPlaying(!playing)}>{playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}</Button>
            <Button variant="secondary" onClick={() => { const n = new URLSearchParams(sp); n.delete('present'); setSp(n); if (document.fullscreenElement) void document.exitFullscreen?.(); }}>ปิด Present</Button>
          </div>
        </div>
        {page.kind === 'lines' ? <RftLinesView year={year} month={month} /> : rep ? <PageBody page={page} rep={rep} month={month} large /> : failed || waiting}
        <div className="mt-auto flex justify-center gap-1.5 pt-3">{slides.map((p) => <button key={p.key} type="button" aria-label={p.title} onClick={() => setPageKey(p.key)} className={cn('h-2.5 w-2.5 rounded-full', p.key === pageKey ? 'bg-emerald-600' : 'bg-ink/20')} />)}</div>
      </div>
    );
  }

  return (
    <Page wide>
    <div className="space-y-3">
      <PageHeader title="RFT Report ITC-SK" subtitle="%RFT = 1 − (NRFT PD + NRFT ปิดฉลาก) / ยอดผลิต" actions={controls} />
      <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
        {PAGES.map((p) => <button key={p.key} type="button" onClick={() => setPageKey(p.key)} className={cn('shrink-0 rounded-lg border px-3 py-1.5 text-sm', p.key === pageKey ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-line bg-surface')}>{p.title}</button>)}
      </div>
      {notes}
      {status}
      {page.kind === 'lines' ? <RftLinesView year={year} month={month} /> : failed ? failed : loading && !rep ? waiting : rep && <PageBody page={page} rep={rep} month={month} />}
    </div>
    </Page>
  );
}
