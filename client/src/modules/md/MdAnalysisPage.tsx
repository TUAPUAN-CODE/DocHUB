import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, ArrowUpDown, Download, ExternalLink, ScanSearch, Search, X } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, LineChart, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { apiError, get } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Segmented, Select, TextInput } from '@/components/ui/Inputs';
import { PageHeader, Pager } from '@/components/ui/misc';
import { cn } from '@/lib/cn';
import { toast } from '@/store/ui';
import {
  bins, BLANK, compareCells, countBy, dimOf, DIMS, Grain, HIST, HistKind, histValues, MdResult, MdRow, NG, OK, OTHER, pareto, SERIES, stats, STATUS, text, topN, trend, V, valuesOf,
} from './mdStats';

type Form = 'belt' | 'pipe';
const TITLE: Record<Form, string> = { belt: 'MD Analysis — สายพาน (F3QCPF06)', pipe: 'MD Analysis — In pipe (F3QCPFB7)' };
const SOURCE: Record<Form, string> = {
  belt: 'ทุกใบตรวจ DAILY METAL DETECTOR SENSITIVITY TEST REPORT',
  pipe: 'ทุกใบตรวจ DAILY METAL IN PIPE DETECTOR SENSITIVITY TEST REPORT',
};
/** Pareto dimensions offered (fail = which check failed) / pie dimensions */
const PARETO_DIMS = ['fail', 'machine', 'program', 'cause', 'checker', 'material', 'shift', 'doc'];
const PIE_DIMS = ['status', 'fail', 'shift', 'freq', 'machine', 'program', 'checker'];

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const startDefault = () => { const d = new Date(); d.setMonth(d.getMonth() - 3); return iso(d); };
const fmt = (n: number | null, d = 1) => (n == null ? '–' : n.toLocaleString(undefined, { maximumFractionDigits: d }));
const pctTxt = (n: number | null) => (n == null ? '–' : `${n.toFixed(1)}%`);
const shortKey = (k: string) => (k.length === 10 ? `${+k.slice(8)}/${+k.slice(5, 7)}` : `${k.slice(5)}/${k.slice(2, 4)}`);

interface Chip { dim: string; value: string }
/** columns of the table that are not server columns */
const META = [
  { key: '#day', label: 'วันที่' },
  { key: '#doc', label: 'เลขที่ใบตรวจ' },
  { key: '#status', label: 'ผลตรวจ' },
  { key: '#ng', label: 'จุดที่ไม่ผ่าน' },
];
const HIDDEN_COLS = new Set(['วันที่ (Date)']);

const tipStyle = { borderRadius: 12, fontSize: 12 };

/**
 * One analysis page for each metal detector report (two apps of "Application"): every check line of every document in the dates picked.
 *   filters (machine / shift / result / search + clicking a bar of the Pareto or a slice of the pie) apply to every chart and the table
 *   Pareto: share of each category (%) + running total (%) on one 0–100% axis · pie: share per category · trend: OK / NG lines per day–week–month
 *   and the % NG under it (own chart: never two y-scales) · histogram: hour of the check / lines per document / minutes between checks
 *   table: every column, click a heading to sort (again = the other way), search, export CSV.
 */
export default function MdAnalysisPage({ form }: { form: Form }) {
  const [from, setFrom] = useState(startDefault());
  const [to, setTo] = useState(iso(new Date()));
  const [res, setRes] = useState<MdResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [chips, setChips] = useState<Chip[]>([]);
  const [machine, setMachine] = useState('');
  const [shift, setShift] = useState('');
  const [status, setStatus] = useState<'' | 'OK' | 'NG'>('');
  const [search, setSearch] = useState('');
  const [paretoDim, setParetoDim] = useState('fail');
  const [paretoBase, setParetoBase] = useState<'ng' | 'all'>('ng');
  const [pieDim, setPieDim] = useState('status');
  const [grain, setGrain] = useState<Grain>('day');
  const [hist, setHist] = useState<HistKind>('hour');
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 }>({ key: '#day', dir: -1 });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);

  const load = useCallback(async () => {
    setBusy(true);
    try { setRes(await get<MdResult>(`/md-analysis/${form}`, { from, to })); setPage(1); }
    catch (e) { setRes(null); toast.error(apiError(e).message, 'ดึงข้อมูลไม่สำเร็จ'); } finally { setBusy(false); }
  }, [form, from, to]);
  useEffect(() => { void load(); }, [load]);

  const columns = res?.columns ?? [];
  const all = res?.rows ?? [];
  const col = useCallback((name: string) => columns.indexOf(name), [columns]);
  const machines = useMemo(() => countBy(all, dimOf('machine'), columns).map((c) => c.name).sort(), [all, columns]);
  const shifts = useMemo(() => countBy(all, dimOf('shift'), columns).map((c) => c.name).sort(), [all, columns]);

  const rows = useMemo(() => {
    const s = search.trim().toLowerCase();
    return all.filter((r) => {
      if (status && (r.ng.length ? NG : OK) !== status) return false;
      if (machine && !valuesOf(dimOf('machine'), r, columns).includes(machine)) return false;
      if (shift && !valuesOf(dimOf('shift'), r, columns).includes(shift)) return false;
      for (const c of chips) if (!valuesOf(dimOf(c.dim), r, columns).includes(c.value)) return false;
      if (s) {
        const hay = [r.day, r.docNo, r.ng.join(' '), ...r.cells.map(text)].join(' ').toLowerCase();
        if (!hay.includes(s)) return false;
      }
      return true;
    });
  }, [all, columns, status, machine, shift, chips, search]);
  useEffect(() => setPage(1), [rows]);

  const ngRows = useMemo(() => rows.filter((r) => r.ng.length), [rows]);
  const kpi = {
    docs: new Set(rows.map((r) => r.fileId)).size,
    lines: rows.length,
    ng: ngRows.length,
    pct: rows.length ? (ngRows.length / rows.length) * 100 : null,
    machines: new Set(rows.flatMap((r) => valuesOf(dimOf('machine'), r, columns)).filter((m) => m !== BLANK)).size,
  };

  const addChip = (dim: string, value: string) => {
    if (!value || value === OTHER) return;
    setChips((c) => (c.some((x) => x.dim === dim && x.value === value) ? c : [...c, { dim, value }]));
  };

  // Pareto: the failed checks always count NG lines; other dimensions count NG lines or every line
  const paretoData = useMemo(() => {
    const base = paretoDim === 'fail' || paretoBase === 'ng' ? ngRows : rows;
    return pareto(countBy(base, dimOf(paretoDim), columns));
  }, [rows, ngRows, paretoDim, paretoBase, columns]);
  const paretoTotal = paretoData.reduce((s, x) => s + x.count, 0);
  const vital = paretoData.filter((p, i) => i === 0 || paretoData[i - 1].cum < 80).length;

  const pieData = useMemo(() => {
    const base = pieDim === 'fail' ? ngRows : rows;
    return topN(countBy(base, dimOf(pieDim), columns), 7);
  }, [rows, ngRows, pieDim, columns]);
  const pieTotal = pieData.reduce((s, x) => s + x.count, 0);
  /** colour follows the category: status words get the status colours, the rest the fixed slots in the order of the full list */
  const pieColor = (name: string, i: number) => STATUS[name] ?? (name === OTHER ? '#9CA3AF' : SERIES[i % SERIES.length]);

  const trendData = useMemo(() => trend(rows, grain).map((p) => ({ ...p, label: shortKey(p.key) })), [rows, grain]);
  // per document / between checks: every line of the documents left by the filters (a filter on NG must not cut a document into pieces)
  const histVals = useMemo(() => {
    if (hist === 'hour') return histValues(rows, columns, hist);
    const files = new Set(rows.map((r) => r.fileId));
    return histValues(all.filter((r) => files.has(r.fileId)), columns, hist);
  }, [rows, all, columns, hist]);
  const histData = useMemo(() => bins(histVals, hist), [histVals, hist]);
  const histStats = stats(hist === 'hour' ? [] : histVals);

  // table
  const tableCols = useMemo(() => [...META, ...columns.filter((c) => !HIDDEN_COLS.has(c)).map((c) => ({ key: c, label: c }))], [columns]);
  const valueFor = useCallback((r: MdRow, key: string): V => {
    switch (key) {
      case '#day': return r.day;
      case '#doc': return r.docNo;
      case '#status': return r.ng.length ? NG : OK;
      case '#ng': return r.ng;
      default: { const i = col(key); return i < 0 ? null : r.cells[i]; }
    }
  }, [col]);
  const sorted = useMemo(() => {
    const out = [...rows];
    const tie = (a: MdRow, b: MdRow) => (a.docNo ?? '').localeCompare(b.docNo ?? '') || a.order - b.order;
    out.sort((a, b) => {
      const c = compareCells(valueFor(a, sort.key), valueFor(b, sort.key));
      // blanks stay last whichever way
      const blankA = text(valueFor(a, sort.key)) === '', blankB = text(valueFor(b, sort.key)) === '';
      return (blankA || blankB ? c : c * sort.dir) || tie(a, b);
    });
    return out;
  }, [rows, sort, valueFor]);
  const shown = sorted.slice((page - 1) * pageSize, page * pageSize);
  const onSort = (key: string) => setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: 1 }));

  const exportCsv = () => {
    const esc = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
    const lines = [tableCols.map((c) => esc(c.label)).join(','), ...sorted.map((r) => tableCols.map((c) => esc(text(valueFor(r, c.key)))).join(','))];
    const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${res?.docNo ?? 'MD'}_${from}_${to}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  const card = 'rounded-2xl border border-line bg-surface p-3';
  const head = 'mb-2 flex flex-wrap items-center justify-between gap-2';
  const filtered = !!(chips.length || machine || shift || status || search.trim());

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <PageHeader icon={<ScanSearch />} title={TITLE[form]} subtitle={`วิเคราะห์ผลตรวจจาก${SOURCE[form]} — "x" ในช่องผลตรวจ${form === 'belt' ? ' / สรุปผล NK / มีบันทึก MD Detect (NG)' : ''} = NG`} />

      <section className="flex flex-wrap items-end gap-3 rounded-2xl border border-line bg-surface p-4">
        <label className="text-xs text-muted">ตั้งแต่<TextInput type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="mt-0.5 block text-base" /></label>
        <label className="text-xs text-muted">ถึง<TextInput type="date" value={to} onChange={(e) => setTo(e.target.value)} className="mt-0.5 block text-base" /></label>
        <label className="text-xs text-muted">หมายเลขเครื่อง
          <Select value={machine} onChange={(e) => setMachine(e.target.value)} className="mt-0.5 min-w-[9rem]"><option value="">ทั้งหมด</option>{machines.map((m) => <option key={m} value={m}>{m}</option>)}</Select>
        </label>
        <label className="text-xs text-muted">กะ
          <Select value={shift} onChange={(e) => setShift(e.target.value)} className="mt-0.5 min-w-[7rem]"><option value="">ทั้งหมด</option>{shifts.map((m) => <option key={m} value={m}>{m}</option>)}</Select>
        </label>
        <div className="text-xs text-muted">ผลตรวจ<div className="mt-0.5"><Segmented value={status} onChange={setStatus} options={[{ value: '', label: 'ทั้งหมด' }, { value: 'OK', label: 'OK' }, { value: 'NG', label: 'NG' }]} /></div></div>
        <Button loading={busy} onClick={() => void load()}>ดึงข้อมูล</Button>
        {(chips.length > 0 || filtered) && (
          <div className="flex w-full flex-wrap items-center gap-2 text-xs">
            {chips.map((c) => (
              <button key={`${c.dim}|${c.value}`} onClick={() => setChips((x) => x.filter((y) => y !== c))} className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-primary hover:bg-primary/20">
                {dimOf(c.dim).label}: {c.value}<X className="h-3.5 w-3.5" aria-label="เอาตัวกรองออก" />
              </button>
            ))}
            {filtered && <button onClick={() => { setChips([]); setMachine(''); setShift(''); setStatus(''); setSearch(''); }} className="text-muted underline">ล้างตัวกรองทั้งหมด</button>}
          </div>
        )}
      </section>

      {res?.truncated && <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">ช่วงวันที่นี้มีรายการเกิน {res.limit.toLocaleString()} รายการ — แสดงเฉพาะรายการล่าสุด {res.limit.toLocaleString()} รายการ เลือกช่วงวันที่ให้สั้นลงเพื่อดูครบ</div>}

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          { label: 'ใบตรวจ', value: fmt(kpi.docs, 0) },
          { label: 'รายการตรวจ', value: fmt(kpi.lines, 0) },
          { label: 'รายการ NG', value: fmt(kpi.ng, 0), tone: kpi.ng ? 'text-red-700' : '' },
          { label: '% NG', value: pctTxt(kpi.pct), tone: kpi.ng ? 'text-red-700' : '' },
          { label: 'เครื่อง', value: fmt(kpi.machines, 0) },
        ].map((k) => (
          <div key={k.label} className={card}>
            <div className="text-xs text-muted">{k.label}</div>
            <div className={cn('mt-1 text-2xl font-semibold tabular-nums', k.tone)}>{busy && !res ? '…' : k.value}</div>
          </div>
        ))}
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        {/* Pareto */}
        <div className={card}>
          <div className={head}>
            <div className="text-sm font-medium">Pareto · {dimOf(paretoDim).label}</div>
            <div className="flex flex-wrap items-center gap-2">
              <Select value={paretoDim} onChange={(e) => setParetoDim(e.target.value)} className="min-w-[11rem]" aria-label="แยกตาม">
                {PARETO_DIMS.map((k) => <option key={k} value={k}>{dimOf(k).label}</option>)}
              </Select>
              {paretoDim !== 'fail' && <Segmented size="sm" value={paretoBase} onChange={setParetoBase} options={[{ value: 'ng', label: 'นับ NG' }, { value: 'all', label: 'นับทั้งหมด' }]} />}
            </div>
          </div>
          <div className="h-80 w-full">
            {paretoData.length ? (
              <ResponsiveContainer>
                <ComposedChart data={paretoData} margin={{ top: 8, right: 12, bottom: 4, left: -8 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} angle={-30} textAnchor="end" height={70} tickFormatter={(s: string) => (s.length > 16 ? `${s.slice(0, 15)}…` : s)} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} unit="%" />
                  <Tooltip contentStyle={tipStyle} formatter={(v: number, n: string, p: any) => (n === 'สัดส่วน' ? [`${v.toFixed(1)}% (${p.payload.count.toLocaleString()} รายการ)`, n] : [`${v.toFixed(1)}%`, n])} />
                  <ReferenceLine y={80} stroke="#9CA3AF" strokeDasharray="4 4" label={{ value: '80%', position: 'insideTopRight', fontSize: 11, fill: '#6B7280' }} />
                  <Bar dataKey="share" name="สัดส่วน" fill={SERIES[0]} radius={[4, 4, 0, 0]} cursor="pointer" onClick={(d: any) => addChip(paretoDim, d.name)}>
                    {paretoData.map((p) => <Cell key={p.name} fill={p.name === OTHER ? '#9CA3AF' : SERIES[0]} />)}
                  </Bar>
                  <Line dataKey="cum" name="สะสม" stroke={SERIES[1]} strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
                </ComposedChart>
              </ResponsiveContainer>
            ) : <Empty busy={busy} />}
          </div>
          <div className="mt-1 flex flex-wrap gap-x-4 text-xs text-muted">
            <span><Swatch c={SERIES[0]} /> สัดส่วนของแต่ละหัวข้อ</span><span><Swatch c={SERIES[1]} line /> สะสม</span>
            {paretoTotal > 0 && <span>รวม {paretoTotal.toLocaleString()} · {vital} หัวข้อแรกคิดเป็น ~80%</span>}
            <span>คลิกแท่งเพื่อกรอง</span>
          </div>
        </div>

        {/* Pie */}
        <div className={card}>
          <div className={head}>
            <div className="text-sm font-medium">สัดส่วน · {dimOf(pieDim).label}</div>
            <Select value={pieDim} onChange={(e) => setPieDim(e.target.value)} className="min-w-[11rem]" aria-label="แยกตาม">
              {PIE_DIMS.map((k) => <option key={k} value={k}>{dimOf(k).label}</option>)}
            </Select>
          </div>
          <div className="grid h-80 grid-cols-1 items-center gap-2 sm:grid-cols-[1fr_minmax(0,14rem)]">
            {pieData.length ? (
              <>
                <div className="h-60 sm:h-80">
                  <ResponsiveContainer>
                    <PieChart>
                      <Pie data={pieData} dataKey="count" nameKey="name" innerRadius="52%" outerRadius="85%" paddingAngle={1} stroke="var(--surface, #fff)" strokeWidth={2}
                        isAnimationActive={false} cursor="pointer" onClick={(d: any) => addChip(pieDim, d.name)}>
                        {pieData.map((p, i) => <Cell key={p.name} fill={pieColor(p.name, i)} />)}
                      </Pie>
                      <Tooltip contentStyle={tipStyle} formatter={(v: number, n: string) => [`${v.toLocaleString()} (${pctTxt(pieTotal ? (v / pieTotal) * 100 : null)})`, n]} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <ul className="max-h-80 space-y-1 overflow-auto text-xs">
                  {pieData.map((p, i) => (
                    <li key={p.name}>
                      <button onClick={() => addChip(pieDim, p.name)} className="flex w-full items-center gap-2 rounded-lg px-1.5 py-1 text-left hover:bg-ink/5" disabled={p.name === OTHER}>
                        <Swatch c={pieColor(p.name, i)} /><span className="min-w-0 flex-1 truncate" title={p.name}>{p.name}</span>
                        <span className="tabular-nums text-muted">{p.count.toLocaleString()} · {pctTxt(pieTotal ? (p.count / pieTotal) * 100 : null)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            ) : <Empty busy={busy} />}
          </div>
        </div>

        {/* Trend */}
        <div className={card}>
          <div className={head}>
            <div className="text-sm font-medium">แนวโน้มจำนวนรายการตรวจ (OK / NG)</div>
            <Segmented size="sm" value={grain} onChange={setGrain} options={[{ value: 'day', label: 'วัน' }, { value: 'week', label: 'สัปดาห์' }, { value: 'month', label: 'เดือน' }]} />
          </div>
          <div className="h-56 w-full">
            {trendData.length ? (
              <ResponsiveContainer>
                <BarChart data={trendData} margin={{ top: 8, right: 12, bottom: 0, left: -8 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} minTickGap={8} />
                  <YAxis tick={{ fontSize: 12 }} allowDecimals={false} />
                  <Tooltip contentStyle={tipStyle} labelFormatter={(_l, p: any) => p?.[0]?.payload?.key ?? ''} />
                  <Bar dataKey="ok" name={OK} stackId="a" fill={STATUS[OK]} />
                  <Bar dataKey="ng" name={NG} stackId="a" fill={STATUS[NG]} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : <Empty busy={busy} />}
          </div>
          <div className="mt-1 flex gap-4 text-xs text-muted"><span><Swatch c={STATUS[OK]} /> OK</span><span><Swatch c={STATUS[NG]} /> NG</span></div>
          <div className="mt-3 text-xs font-medium">% NG ต่อ{grain === 'day' ? 'วัน' : grain === 'week' ? 'สัปดาห์' : 'เดือน'}</div>
          <div className="h-32 w-full">
            {trendData.length > 0 && (
              <ResponsiveContainer>
                <LineChart data={trendData} margin={{ top: 8, right: 12, bottom: 0, left: -8 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} minTickGap={8} />
                  <YAxis tick={{ fontSize: 11 }} unit="%" allowDecimals={false} />
                  <Tooltip contentStyle={tipStyle} labelFormatter={(_l, p: any) => p?.[0]?.payload?.key ?? ''} formatter={(v: number) => [pctTxt(v), '% NG']} />
                  <Line dataKey="pct" name="% NG" stroke={STATUS[NG]} strokeWidth={2} dot={{ r: 3 }} connectNulls isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Histogram */}
        <div className={card}>
          <div className={head}>
            <div className="text-sm font-medium">Histogram · {HIST.find((h) => h.value === hist)!.label}</div>
            <Select value={hist} onChange={(e) => setHist(e.target.value as HistKind)} className="min-w-[13rem]" aria-label="ค่าที่นับ">
              {HIST.map((h) => <option key={h.value} value={h.value}>{h.label}</option>)}
            </Select>
          </div>
          <div className="h-80 w-full">
            {histData.some((b) => b.count) ? (
              <ResponsiveContainer>
                <BarChart data={histData} margin={{ top: 8, right: 12, bottom: 4, left: -8 }} barCategoryGap={1}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} interval={hist === 'hour' ? 1 : 'preserveStartEnd'} label={{ value: HIST.find((h) => h.value === hist)!.unit, position: 'insideBottomRight', offset: -2, fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 12 }} allowDecimals={false} />
                  <Tooltip contentStyle={tipStyle} formatter={(v: number) => [v.toLocaleString(), hist === 'perDoc' ? 'จำนวนใบตรวจ' : 'จำนวนครั้ง']} />
                  <Bar dataKey="count" fill={SERIES[2]} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : <Empty busy={busy} />}
          </div>
          <div className="mt-1 text-xs text-muted">
            {hist === 'hour' ? `นับจากช่อง "เวลา" · ${histVals.length.toLocaleString()} รายการ`
              : `ทุกรายการของใบตรวจที่ผ่านตัวกรอง · n = ${histStats.n.toLocaleString()} · เฉลี่ย ${fmt(histStats.mean)} · มัธยฐาน ${fmt(histStats.median)} · ต่ำสุด ${fmt(histStats.min)} · สูงสุด ${fmt(histStats.max)}${hist === 'gap' ? ' นาที (เวลาที่น้อยกว่ารายการก่อนหน้า = ข้ามเที่ยงคืน)' : ''}`}
          </div>
        </div>
      </section>

      {/* Detail table */}
      <section className={card}>
        <div className={head}>
          <div className="text-sm font-medium">รายละเอียดทั้งหมด ({sorted.length.toLocaleString()} รายการ) · คลิกหัวคอลัมน์เพื่อเรียง</div>
          <div className="flex flex-wrap items-center gap-2">
            <TextInput icon={<Search className="h-4 w-4" />} placeholder="ค้นหาในตาราง" value={search} onChange={(e) => setSearch(e.target.value)} className="w-56" />
            <Select value={String(pageSize)} onChange={(e) => { setPageSize(+e.target.value); setPage(1); }} aria-label="แถวต่อหน้า" className="w-28">
              {[50, 100, 500].map((n) => <option key={n} value={n}>{n} แถว</option>)}
            </Select>
            <Button variant="secondary" onClick={exportCsv} disabled={!sorted.length}><Download className="h-4 w-4" />Export CSV</Button>
          </div>
        </div>
        <div className="max-h-[70vh] overflow-auto rounded-xl border border-line">
          <table className="w-full border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-surface">
              <tr>
                {tableCols.map((c) => {
                  const on = sort.key === c.key;
                  return (
                    <th key={c.key} className="border-b border-line p-0 text-left font-semibold" aria-sort={on ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
                      <button onClick={() => onSort(c.key)} className={cn('flex w-full items-center gap-1 whitespace-nowrap px-2 py-2 hover:bg-ink/5', on && 'text-primary')}>
                        {c.label}{on ? (sort.dir === 1 ? <ArrowUp className="h-3.5 w-3.5" /> : <ArrowDown className="h-3.5 w-3.5" />) : <ArrowUpDown className="h-3.5 w-3.5 opacity-30" />}
                      </button>
                    </th>
                  );
                })}
                <th className="border-b border-line p-2" aria-label="เปิดใบตรวจ" />
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id} className={cn('border-b border-line/60 hover:bg-ink/[0.03]', r.ng.length > 0 && 'bg-red-50/70')}>
                  {tableCols.map((c) => {
                    if (c.key === '#status') return <td key={c.key} className="whitespace-nowrap px-2 py-1.5 font-semibold" style={{ color: STATUS[r.ng.length ? NG : OK] }}>{r.ng.length ? NG : OK}</td>;
                    const v = valueFor(r, c.key);
                    return <td key={c.key} className="max-w-[16rem] truncate px-2 py-1.5" title={text(v)}>{text(v)}</td>;
                  })}
                  <td className="px-2 py-1.5"><Link to={`/files/${r.fileId}`} className="text-primary hover:underline" title={r.fileName}><ExternalLink className="h-4 w-4" aria-label="เปิดใบตรวจ" /></Link></td>
                </tr>
              ))}
              {!shown.length && <tr><td colSpan={tableCols.length + 1} className="p-6 text-center text-muted">{busy ? 'กำลังโหลด…' : 'ไม่พบข้อมูลในช่วงนี้'}</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="mt-2"><Pager page={page} pageSize={pageSize} total={sorted.length} onPage={setPage} /></div>
      </section>
    </div>
  );
}

function Swatch({ c, line }: { c: string; line?: boolean }) {
  return <span className={cn('mr-1 inline-block align-middle', line ? 'h-0.5 w-3' : 'h-2.5 w-2.5 rounded-sm')} style={{ background: c }} />;
}
function Empty({ busy }: { busy: boolean }) {
  return <div className="flex h-full items-center justify-center text-sm text-muted">{busy ? 'กำลังโหลด…' : 'ไม่มีข้อมูล'}</div>;
}
