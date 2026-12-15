import { useEffect, useMemo, useRef, useState } from 'react';
import { Bar, CartesianGrid, ComposedChart, LabelList, Legend, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowDown, ArrowUp, RefreshCw, Save, ScanLine } from 'lucide-react';
import { apiError } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Select, TextInput } from '@/components/ui/Inputs';
import { cn } from '@/lib/cn';
import { toast } from '@/store/ui';
import { BatchInfo, Baselines, By, DetailRow, LineQuery, LineResult, LineSeries, lineApi, LinesReport, ParetoGroup, ParetoRow, ParetoSource } from './api';

/**
 * %RFT per line (production from SAP mapped to lines by the sheet "SAP Line" of RFT ตั้งค่า), the Summary RFT tables of the monthly
 * slides (month × shift), a Pareto that can be grouped and sorted every way with the IR rows behind each bar, and baselines that are
 * set on this page (one for all lines + one per line) and drawn on the charts next to the yearly target.
 */
const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const pct = (v: number | null | undefined, d = 2) => (v === null || v === undefined ? '–' : (v * 100).toFixed(d) + '%');
const num = (v: number | null | undefined) => (v === null || v === undefined ? '–' : Math.round(v).toLocaleString());
const bucketLabel = (b: string) => (b.length === 4 ? b : b.length === 7 ? `${MONTHS[+b.slice(5) - 1]} ${b.slice(2, 4)}` : `${+b.slice(8)} ${MONTHS[+b.slice(5, 7) - 1]}`);
const NO_LINE = '(ไม่ระบุไลน์)';
const SHIFT_TH: Record<string, string> = { DS: 'กะเช้า (DS)', NS: 'กะดึก (NS)', 'DS,NS': 'ทั้งสองกะ (S)' };

/** read a batch code like the standard SRDCS002 (Code Date System for Pet Food): date, shift, plant, seamer / sealer → line */
function BatchDecoder() {
  const [code, setCode] = useState('');
  const [material, setMaterial] = useState('');
  const [info, setInfo] = useState<BatchInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const read = async () => {
    if (!code.trim()) return;
    setBusy(true);
    try { setInfo(await lineApi.batch(code.trim(), material.trim() || undefined)); } catch (e) { setInfo(null); toast.error(apiError(e).message); } finally { setBusy(false); }
  };
  const d = info?.prodDate ? new Date(info.prodDate + 'T00:00:00') : null;
  const row = (k: string, v: React.ReactNode) => <div className="flex justify-between gap-3 border-b border-line/50 py-1"><span className="text-muted">{k}</span><span className="text-right font-medium">{v ?? '–'}</span></div>;
  return (
    <div className="rounded-xl border border-line bg-surface p-3">
      <div className="mb-2 flex items-center gap-1 font-semibold"><ScanLine className="h-4 w-4" />ถอดรหัส Batch <span className="text-xs font-normal text-muted">(มาตรฐาน SRDCS002 Code Date System for Pet Food)</span></div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-xs text-muted">รหัส Batch<TextInput value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} onKeyDown={(e) => e.key === 'Enter' && read()} placeholder="เช่น 6S9KAS4KA1" className="mt-0.5 block w-44 font-mono text-base" /></label>
        <label className="text-xs text-muted">Material / โค้ดผลิตภัณฑ์ (ไม่ใส่ก็ได้)<TextInput value={material} onChange={(e) => setMaterial(e.target.value.toUpperCase())} onKeyDown={(e) => e.key === 'Enter' && read()} className="mt-0.5 block w-56 font-mono text-base" /></label>
        <Button onClick={read} disabled={busy || !code.trim()}>อ่านรหัส</Button>
      </div>
      {info && (
        <div className="mt-3 grid gap-x-6 text-sm sm:grid-cols-2">
          <div>
            {row('วันผลิต', d ? d.toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' }) : 'อ่านวันที่ไม่ได้')}
            {row('รหัสเดือน / วัน (ตัวที่ 8–9)', `${info.batch[7] ?? ''} = เดือน ${info.month ?? '?'} · ${info.batch[8] ?? ''} = วันที่ ${info.day ?? '?'}`)}
            {row('กะ (ตัวที่ 10)', info.shift ? `${info.shiftCode} = ${SHIFT_TH[info.shift] ?? info.shift}` : null)}
            {row('โรงงาน', info.plant ? `${info.plantCode} = ${info.plant}` : 'ไม่ได้ระบุในรหัสแบบนี้')}
          </div>
          <div>
            {row('รหัสเครื่อง (Seamer / Sealer)', info.lineCode)}
            {row('digit 6 (Line) ใน SAP', info.digit6)}
            {info.lines.map((l) => row(`ไลน์ ถ้าเป็น ${l.pkg}`, l.line ? <>{l.line} <span className="text-xs font-normal text-muted">({l.from})</span></> : <span className="text-amber-700">มาตรฐานไม่ได้ระบุ — ตั้งในชีต SAP Line</span>))}
          </div>
        </div>
      )}
    </div>
  );
}

type SortDir = 1 | -1;
function useSort<K extends string>(initial: K, dir: SortDir = 1) {
  const [key, setKey] = useState<K>(initial);
  const [d, setD] = useState<SortDir>(dir);
  const toggle = (k: K) => { if (k === key) setD((x) => (x === 1 ? -1 : 1)); else { setKey(k); setD(k === initial ? dir : -1); } };
  const cmp = <T,>(get: (x: T, k: K) => string | number | null) => (a: T, b: T) => {
    const x = get(a, key), y = get(b, key);
    if (x === null && y === null) return 0; if (x === null) return 1; if (y === null) return -1;
    return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'th', { numeric: true })) * d;
  };
  return { key, dir: d, toggle, cmp };
}
function Th<K extends string>({ k, s, children, right }: { k: K; s: { key: K; dir: SortDir; toggle: (k: K) => void }; children: React.ReactNode; right?: boolean }) {
  return (
    <th className={cn('cursor-pointer select-none whitespace-nowrap p-2 font-medium hover:bg-white/10', right && 'text-right')} onClick={() => s.toggle(k)}>
      {children}{s.key === k && (s.dir === 1 ? <ArrowUp className="ml-0.5 inline h-3 w-3" /> : <ArrowDown className="ml-0.5 inline h-3 w-3" />)}
    </th>
  );
}
const head = 'bg-[#0f7a8c] text-left text-xs text-white';

/** the trend chart of the slides: %RFT with value labels, the target (red) and the baseline (orange, dashed) */
function TrendChart({ series, target, baseline, height = 300, name = '%RFT (PD+PD to WH)' }: { series: LineSeries[]; target?: number; baseline?: number | null; height?: number; name?: string }) {
  const data = series.map((p) => ({ bucket: bucketLabel(p.bucket), v: p.production > 0 && p.rftPct !== null ? +(p.rftPct * 100).toFixed(2) : null, prod: p.production, nrft: p.nrftTotal }));
  const vals = data.map((d) => d.v).filter((x): x is number => x !== null);
  const refs = [target, baseline].filter((x): x is number => typeof x === 'number').map((x) => x * 100);
  const min = vals.length ? Math.max(0, Math.floor(Math.min(...vals, ...refs) - 1)) : 90;
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer>
        <ComposedChart data={data} margin={{ top: 24, right: 16, bottom: 0, left: -8 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="bucket" tick={{ fontSize: 12 }} interval="preserveStartEnd" />
          <YAxis domain={[min, 100]} tick={{ fontSize: 12 }} unit="%" />
          <Tooltip formatter={(v: number, k: string) => (k === name ? (v == null ? '–' : v.toFixed(2) + '%') : num(v))} />
          <Legend />
          {typeof target === 'number' && <ReferenceLine y={target * 100} stroke="#E11D48" strokeWidth={2} label={{ value: `เป้า ${(target * 100).toFixed(2)}%`, fontSize: 11, fill: '#E11D48', position: 'insideTopRight' }} />}
          {typeof baseline === 'number' && <ReferenceLine y={baseline * 100} stroke="#EA580C" strokeDasharray="6 4" strokeWidth={2} label={{ value: `Baseline ${(baseline * 100).toFixed(2)}%`, fontSize: 11, fill: '#EA580C', position: 'insideBottomRight' }} />}
          <Line name={name} dataKey="v" stroke="#1e3a8a" strokeWidth={2} dot={{ r: 4, fill: '#1e3a8a' }} connectNulls>
            <LabelList dataKey="v" position="top" offset={10} formatter={(v: number) => (v == null ? '' : v.toFixed(2) + '%')} style={{ fontSize: 11, fontWeight: 600, fill: '#0f7a8c' }} />
          </Line>
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

function ParetoChart({ rows, height = 300 }: { rows: ParetoRow[]; height?: number }) {
  const data = rows.slice(0, 15).map((r) => ({ k: r.key.length > 22 ? r.key.slice(0, 21) + '…' : r.key, qty: r.qty, cum: +(r.cum * 100).toFixed(1) }));
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer>
        <ComposedChart data={data} margin={{ top: 10, right: 8, bottom: 40, left: 8 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="k" tick={{ fontSize: 11 }} angle={-30} textAnchor="end" interval={0} />
          <YAxis yAxisId="q" tick={{ fontSize: 11 }} tickFormatter={(v: number) => v.toLocaleString()} />
          <YAxis yAxisId="c" orientation="right" domain={[0, 100]} unit="%" tick={{ fontSize: 11 }} />
          <Tooltip formatter={(v: number, k: string) => (k === 'สะสม %' ? v + '%' : v.toLocaleString())} />
          <Bar yAxisId="q" name="จำนวน NRFT" dataKey="qty" fill="#0f7a8c" radius={[3, 3, 0, 0]} />
          <Line yAxisId="c" name="สะสม %" dataKey="cum" stroke="#E11D48" strokeWidth={2} dot={{ r: 3 }} />
          <ReferenceLine yAxisId="c" y={80} stroke="#94a3b8" strokeDasharray="4 4" />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

function pctInput(v: number | null | undefined) { return v === null || v === undefined ? '' : (v * 100).toFixed(2); }

export default function RftLinesView({ year, month }: { year: number; month: number | null }) {
  const [by, setBy] = useState<By>(month ? 'day' : 'month');
  const [from, setFrom] = useState(month ? `${year}-${String(month).padStart(2, '0')}-01` : `${year}-01-01`);
  const [to, setTo] = useState(month ? `${year}-${String(month).padStart(2, '0')}-${new Date(year, month, 0).getDate()}` : `${year}-12-31`);
  const [plant, setPlant] = useState(''); const [pkg, setPkg] = useState(''); const [shift, setShift] = useState('');
  const [sel, setSel] = useState<string>('');
  const [rep, setRep] = useState<LinesReport | null>(null);
  const [shifts, setShifts] = useState<Record<string, LinesReport | null>>({});
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const freshNext = useRef(false);                       // only the request after "โหลดใหม่" asks the server to read the data again
  const reload = () => { freshNext.current = true; setTick((t) => t + 1); };
  const [base, setBase] = useState<Baselines>({ default: null, lines: {} });
  const [baseEdit, setBaseEdit] = useState({ def: '', line: '' });

  // the period follows the page's year / month
  useEffect(() => {
    setBy(month ? 'day' : 'month');
    setFrom(month ? `${year}-${String(month).padStart(2, '0')}-01` : `${year}-01-01`);
    setTo(month ? `${year}-${String(month).padStart(2, '0')}-${new Date(year, month, 0).getDate()}` : `${year}-12-31`);
  }, [year, month]);

  const qy: LineQuery = { year, from, to, plant, pkg, shift };
  useEffect(() => {
    let live = true;
    setLoading(true); setErr(null);
    const fresh = freshNext.current || undefined;
    freshNext.current = false;
    lineApi.report({ ...qy, by, fresh }).then((r) => { if (!live) return; setRep(r); setBase(r.baselines); })
      .catch((e) => { if (live) { setRep(null); setErr(apiError(e).message); } }).finally(() => live && setLoading(false));
    // Summary RFT (slides): the same numbers split by shift, by month
    Promise.all(['DS', 'NS'].map((s) => lineApi.report({ ...qy, shift: s, by: 'month' }).catch(() => null)))
      .then(([ds, ns]) => live && setShifts({ DS: ds, NS: ns }));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, from, to, plant, pkg, shift, by, tick]);

  const target = rep?.targets[String(year)];
  const lineSort = useSort<'line' | 'production' | 'nrftPd' | 'nrftLabel' | 'nrftTotal' | 'rftPct' | 'gap'>('line');
  const lines = useMemo(() => {
    const L = (rep?.lines ?? []).filter((l) => l.production > 0 || l.nrftTotal > 0);
    const bl = (l: LineResult) => base.lines[l.line] ?? base.default;
    return [...L].sort(lineSort.cmp<LineResult>((l, k) => (k === 'line' ? l.line : k === 'gap' ? (l.rftPct === null || bl(l) == null ? null : l.rftPct - (bl(l) as number)) : (l[k] as number | null))));
  }, [rep, lineSort.key, lineSort.dir, base]); // eslint-disable-line react-hooks/exhaustive-deps
  const chosen = rep?.lines.find((l) => l.line === sel) ?? null;
  const chosenBase = sel ? base.lines[sel] ?? base.default : base.default;

  const saveBase = async (next: Baselines) => {
    try { const b = await lineApi.saveBaselines(next); setBase(b); toast.success('บันทึก Baseline แล้ว'); } catch (e) { toast.error(apiError(e).message); }
  };
  const parse = (s: string) => { const n = Number(s.replace('%', '')); return s.trim() === '' || !Number.isFinite(n) ? null : n / 100; };

  // ---- Pareto
  const [pSrc, setPSrc] = useState<ParetoSource>('all');
  const [pGroup, setPGroup] = useState<ParetoGroup>('problem');
  const [pRows, setPRows] = useState<ParetoRow[]>([]);
  const [pKey, setPKey] = useState<string | null>(null);
  const [detail, setDetail] = useState<DetailRow[]>([]);
  useEffect(() => {
    let live = true;
    setPKey(null); setDetail([]);
    lineApi.pareto({ ...qy, line: sel || undefined, source: pSrc, group: pGroup }).then((r) => live && setPRows(r.items)).catch((e) => toast.error(apiError(e).message));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, from, to, plant, pkg, shift, sel, pSrc, pGroup, tick]);
  useEffect(() => {
    if (!pKey) return;
    let live = true;
    lineApi.pareto({ ...qy, line: sel || undefined, source: pSrc, group: pGroup, key: pKey }).then((r) => live && setDetail(r.detail)).catch(() => undefined);
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pKey]);
  const pSort = useSort<'key' | 'qty' | 'count' | 'share' | 'cum'>('qty', -1);
  const pSorted = useMemo(() => [...pRows].sort(pSort.cmp<ParetoRow>((r, k) => r[k])), [pRows, pSort.key, pSort.dir]); // eslint-disable-line react-hooks/exhaustive-deps
  const dSort = useSort<'date' | 'irNo' | 'line' | 'shift' | 'area' | 'problem' | 'qty' | 'source'>('qty', -1);
  const dSorted = useMemo(() => [...detail].sort(dSort.cmp<DetailRow>((r, k) => r[k] as string | number | null)), [detail, dSort.key, dSort.dir]); // eslint-disable-line react-hooks/exhaustive-deps

  const unmappedQty = rep?.lines.find((l) => l.line === NO_LINE)?.production ?? 0;
  const summaryRows = ['DS', 'NS'].flatMap((s) => (shifts[s]?.total.series ?? []).map((p) => ({ ...p, shift: s }))).sort((a, b) => a.bucket.localeCompare(b.bucket) || a.shift.localeCompare(b.shift));
  const tot = rep?.total;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2 rounded-xl border border-line bg-surface p-3">
        <label className="text-xs text-muted">ดูเป็น<Select value={by} onChange={(e) => setBy(e.target.value as By)} className="mt-0.5 block text-base"><option value="day">รายวัน</option><option value="month">รายเดือน</option><option value="year">รายปี</option></Select></label>
        <label className="text-xs text-muted">ตั้งแต่<TextInput type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="mt-0.5 block text-base" /></label>
        <label className="text-xs text-muted">ถึง<TextInput type="date" value={to} onChange={(e) => setTo(e.target.value)} className="mt-0.5 block text-base" /></label>
        <label className="text-xs text-muted">โรง<Select value={plant} onChange={(e) => setPlant(e.target.value)} className="mt-0.5 block text-base"><option value="">ทั้งหมด</option><option>PF1</option><option>PF2</option></Select></label>
        <label className="text-xs text-muted">PKG<Select value={pkg} onChange={(e) => setPkg(e.target.value)} className="mt-0.5 block text-base"><option value="">ทั้งหมด</option>{['Can', 'Cup', 'Pouch', 'Spout', 'Sachet'].map((x) => <option key={x}>{x}</option>)}</Select></label>
        <label className="text-xs text-muted">กะ<Select value={shift} onChange={(e) => setShift(e.target.value)} className="mt-0.5 block text-base"><option value="">ทั้งหมด</option><option>DS</option><option>NS</option></Select></label>
        <Button variant="secondary" onClick={reload} disabled={loading}><RefreshCw className={cn('mr-1 h-4 w-4', loading && 'animate-spin')} />โหลดใหม่</Button>
      </div>

      {err && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <span className="min-w-0 flex-1">โหลดข้อมูล %RFT รายไลน์ไม่สำเร็จ: {err}</span>
          <Button variant="secondary" onClick={reload} disabled={loading}><RefreshCw className="mr-1 h-4 w-4" />ลองอีกครั้ง</Button>
        </div>
      )}

      <BatchDecoder />

      {rep && unmappedQty > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          ยอดผลิต {num(unmappedQty)} ({pct(tot && tot.production ? unmappedQty / tot.production : null, 1)}) ยังไม่รู้ไลน์ (ทั้งชีต SAP Line และมาตรฐานรหัส SRDCS002 ไม่ได้บอก) — รหัส Batch (digit 6) ที่ยังไม่ได้จับคู่:{' '}
          {rep.unmappedCodes.slice(0, 12).map((u) => `${u.plant ?? ''} ${u.pkg ?? ''} ${u.code} (${num(u.qty)})`).join(' · ')}
          <div className="mt-1 text-xs">แก้ได้ที่ไฟล์ <b>RFT Report ITC-SK › RFT ตั้งค่า › ชีต SAP Line</b> (เลือกไลน์ในคอลัมน์ ไลน์) แล้วกด “โหลดใหม่”</div>
        </div>
      )}

      {/* Summary RFT like the slides */}
      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
        <div className="bg-cyan-100 p-2 text-center text-base font-semibold">Summary RFT ITC-SK {plant || pkg ? `(${[plant, pkg].filter(Boolean).join(' · ')})` : '(Total)'}</div>
        <table className="w-full text-sm">
          <thead><tr className={head}>{['Month', 'Shift', '%NRFT (PD)', '%RFT (PD)', '%NRFT (PD+WH)', '%RFT (PD+WH)', 'S-NRFT PD', 'S-NRFT Labelling', 'S-Total NRFT', 'S-PD Quantity'].map((h, i) => <th key={h} className={cn('whitespace-nowrap p-2 font-medium', i > 1 && 'text-right')}>{h}</th>)}</tr></thead>
          <tbody>
            {summaryRows.map((p, i) => (
              <tr key={p.bucket + p.shift} className={cn('border-b border-line/50', i % 2 === 0 && 'bg-cyan-50/60')}>
                <td className="p-2">{bucketLabel(p.bucket)}</td><td className="p-2">{p.shift}</td>
                <td className="p-2 text-right tabular-nums">{pct(p.rftPdPct === null ? null : 1 - p.rftPdPct)}</td><td className="p-2 text-right tabular-nums">{pct(p.rftPdPct)}</td>
                <td className="p-2 text-right tabular-nums">{pct(p.rftPct === null ? null : 1 - p.rftPct)}</td>
                <td className={cn('p-2 text-right font-medium tabular-nums', target && p.rftPct !== null && p.rftPct < target && 'text-red-600')}>{pct(p.rftPct)}</td>
                <td className="p-2 text-right tabular-nums">{num(p.nrftPd)}</td><td className="p-2 text-right tabular-nums">{num(p.nrftLabel)}</td><td className="p-2 text-right tabular-nums">{num(p.nrftTotal)}</td><td className="p-2 text-right tabular-nums">{num(p.production)}</td>
              </tr>
            ))}
            {tot && (
              <tr className="border-t-2 border-line font-semibold text-amber-900">
                <td className="p-2">Total</td><td />
                <td className="p-2 text-right tabular-nums">{pct(tot.rftPdPct === null ? null : 1 - tot.rftPdPct)}</td><td className="p-2 text-right tabular-nums">{pct(tot.rftPdPct)}</td>
                <td className="p-2 text-right tabular-nums">{pct(tot.rftPct === null ? null : 1 - tot.rftPct)}</td><td className="p-2 text-right tabular-nums">{pct(tot.rftPct)}</td>
                <td className="p-2 text-right tabular-nums">{num(tot.nrftPd)}</td><td className="p-2 text-right tabular-nums">{num(tot.nrftLabel)}</td><td className="p-2 text-right tabular-nums">{num(tot.nrftTotal)}</td><td className="p-2 text-right tabular-nums">{num(tot.production)}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* trend of the chosen line (or all lines) with target + baseline, and the baseline editor */}
      <div className="rounded-xl border border-line bg-surface p-3">
        <div className="mb-2 flex flex-wrap items-end gap-2">
          <div className="mr-auto text-sm font-medium">%RFT {sel ? `ไลน์ ${sel}` : 'ทุกไลน์รวม'} — {by === 'day' ? 'รายวัน' : by === 'month' ? 'รายเดือน' : 'รายปี'}</div>
          <label className="text-xs text-muted">ไลน์<Select value={sel} onChange={(e) => setSel(e.target.value)} className="mt-0.5 block text-base"><option value="">ทุกไลน์รวม</option>{(rep?.lines ?? []).map((l) => <option key={l.line} value={l.line}>{l.line}</option>)}</Select></label>
          <label className="text-xs text-muted">Baseline ทุกไลน์ (%)<TextInput inputMode="decimal" className="mt-0.5 block w-28 text-base" placeholder={pctInput(base.default) || 'เช่น 97.5'} value={baseEdit.def} onChange={(e) => setBaseEdit((b) => ({ ...b, def: e.target.value }))} /></label>
          {sel && <label className="text-xs text-muted">Baseline {sel} (%)<TextInput inputMode="decimal" className="mt-0.5 block w-28 text-base" placeholder={pctInput(base.lines[sel]) || 'ใช้ค่าทุกไลน์'} value={baseEdit.line} onChange={(e) => setBaseEdit((b) => ({ ...b, line: e.target.value }))} /></label>}
          <Button onClick={() => {
            const next: Baselines = { default: baseEdit.def.trim() ? parse(baseEdit.def) : base.default, lines: { ...base.lines } };
            if (sel && baseEdit.line.trim()) { const v = parse(baseEdit.line); if (v === null) delete next.lines[sel]; else next.lines[sel] = v; }
            if (sel && baseEdit.line.trim() === '-') delete next.lines[sel];
            setBaseEdit({ def: '', line: '' }); void saveBase(next);
          }}><Save className="mr-1 h-4 w-4" />บันทึก Baseline</Button>
        </div>
        <TrendChart series={chosen ? chosen.series : rep?.total.series ?? []} target={target} baseline={chosenBase} />
        <div className="mt-1 text-xs text-muted">เส้นแดง = เป้าหมายปี (ชีต Target) · เส้นส้มประ = Baseline (ตั้งบนหน้านี้ ใส่ “-” ในช่องของไลน์เพื่อกลับไปใช้ค่าทุกไลน์)</div>
      </div>

      {/* all lines × periods */}
      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="w-full text-sm">
          <thead>
            <tr className={head}>
              <Th k="line" s={lineSort}>ไลน์</Th>
              <Th k="production" s={lineSort} right>ยอดผลิต</Th>
              <Th k="nrftPd" s={lineSort} right>NRFT PD</Th>
              <Th k="nrftLabel" s={lineSort} right>NRFT ปิดฉลาก</Th>
              <Th k="nrftTotal" s={lineSort} right>รวม NRFT</Th>
              <Th k="rftPct" s={lineSort} right>%RFT</Th>
              <Th k="gap" s={lineSort} right>เทียบ Baseline</Th>
              {(rep?.buckets ?? []).map((b) => <th key={b} className="whitespace-nowrap p-2 text-right font-medium">{bucketLabel(b)}</th>)}
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => {
              const bl = base.lines[l.line] ?? base.default;
              return (
                <tr key={l.line} onClick={() => setSel(l.line === sel ? '' : l.line)} className={cn('cursor-pointer border-b border-line/50 hover:bg-cyan-50', i % 2 === 0 && 'bg-ink/[0.02]', l.line === sel && 'bg-cyan-100')}>
                  <td className="whitespace-nowrap p-2 font-medium">{l.line}<span className="ml-1 text-xs text-muted">{[l.plant, l.pkg].filter(Boolean).join(' ')}</span></td>
                  <td className="p-2 text-right tabular-nums">{num(l.production)}</td>
                  <td className="p-2 text-right tabular-nums">{num(l.nrftPd)}</td>
                  <td className="p-2 text-right tabular-nums">{num(l.nrftLabel)}</td>
                  <td className="p-2 text-right tabular-nums">{num(l.nrftTotal)}</td>
                  <td className={cn('p-2 text-right font-semibold tabular-nums', bl != null && l.rftPct !== null && (l.rftPct < bl ? 'text-red-600' : 'text-emerald-700'))}>{l.production > 0 ? pct(l.rftPct) : '–'}</td>
                  <td className="p-2 text-right tabular-nums">{bl == null || l.rftPct === null || l.production <= 0 ? '–' : `${l.rftPct - bl >= 0 ? '+' : ''}${((l.rftPct - bl) * 100).toFixed(2)}`}</td>
                  {l.series.map((p) => <td key={p.bucket} className={cn('p-2 text-right tabular-nums', bl != null && p.production > 0 && p.rftPct !== null && p.rftPct < bl && 'bg-red-50 text-red-700')}>{p.production > 0 ? pct(p.rftPct, 1) : p.nrftTotal ? <span className="text-xs text-muted">NRFT {num(p.nrftTotal)}</span> : ''}</td>)}
                </tr>
              );
            })}
            {!lines.length && <tr><td className="p-4 text-muted" colSpan={7}>{loading ? 'กำลังโหลด… (ครั้งแรกของปีอาจใช้เวลาสักครู่)' : err ? 'โหลดข้อมูลไม่สำเร็จ' : 'ไม่มีข้อมูลในช่วงนี้'}</td></tr>}
          </tbody>
        </table>
      </div>

      {/* Pareto */}
      <div className="rounded-xl border border-line bg-surface p-3">
        <div className="mb-2 flex flex-wrap items-end gap-2">
          <div className="mr-auto text-sm font-medium">Pareto NRFT {sel ? `— ${sel}` : ''}</div>
          <label className="text-xs text-muted">ข้อมูล<Select value={pSrc} onChange={(e) => setPSrc(e.target.value as ParetoSource)} className="mt-0.5 block text-base"><option value="all">PD + ปิดฉลาก</option><option value="pd">PD (IR LINE)</option><option value="label">ปิดฉลาก</option><option value="load">WH Load</option></Select></label>
          <label className="text-xs text-muted">จัดกลุ่มตาม<Select value={pGroup} onChange={(e) => setPGroup(e.target.value as ParetoGroup)} className="mt-0.5 block text-base"><option value="problem">ปัญหา</option><option value="line">ไลน์</option><option value="area">จุดตรวจสอบ</option><option value="shift">กะ</option><option value="pkg">PKG</option><option value="plant">โรง</option></Select></label>
        </div>
        <ParetoChart rows={pSorted.slice().sort((a, b) => b.qty - a.qty)} />
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className={head}><Th k="key" s={pSort}>{{ problem: 'ปัญหา', line: 'ไลน์', area: 'จุดตรวจสอบ', shift: 'กะ', pkg: 'PKG', plant: 'โรง' }[pGroup]}</Th><Th k="qty" s={pSort} right>จำนวน NRFT</Th><Th k="count" s={pSort} right>ครั้ง (IR)</Th><Th k="share" s={pSort} right>สัดส่วน</Th><Th k="cum" s={pSort} right>สะสม</Th></tr></thead>
            <tbody>{pSorted.map((r) => (
              <tr key={r.key} onClick={() => setPKey(r.key === pKey ? null : r.key)} className={cn('cursor-pointer border-b border-line/50 hover:bg-cyan-50', r.key === pKey && 'bg-cyan-100')}>
                <td className="p-2">{r.key}</td><td className="p-2 text-right tabular-nums">{num(r.qty)}</td><td className="p-2 text-right tabular-nums">{r.count}</td><td className="p-2 text-right tabular-nums">{pct(r.share, 1)}</td><td className={cn('p-2 text-right tabular-nums', r.cum <= 0.8 && 'font-semibold')}>{pct(r.cum, 1)}</td>
              </tr>
            ))}{!pSorted.length && <tr><td className="p-3 text-muted" colSpan={5}>ไม่มี NRFT ในช่วงนี้</td></tr>}</tbody>
          </table>
        </div>
        {pKey && (
          <div className="mt-3 overflow-x-auto">
            <div className="mb-1 text-sm font-medium">รายการ IR ของ “{pKey}” ({dSorted.length.toLocaleString()} รายการ{dSorted.length >= 500 ? ' แรก' : ''}) — คลิกหัวตารางเพื่อเรียง</div>
            <table className="w-full text-sm">
              <thead><tr className={head}><Th k="date" s={dSort}>วันที่</Th><Th k="source" s={dSort}>แหล่ง</Th><Th k="irNo" s={dSort}>หมายเลข IR</Th><Th k="line" s={dSort}>ไลน์</Th><Th k="shift" s={dSort}>กะ</Th><Th k="area" s={dSort}>จุดตรวจสอบ</Th><Th k="problem" s={dSort}>ปัญหา</Th><th className="p-2 font-medium">รายละเอียด</th><Th k="qty" s={dSort} right>จำนวน</Th></tr></thead>
              <tbody>{dSorted.map((r, i) => (
                <tr key={i} className="border-b border-line/50 align-top"><td className="whitespace-nowrap p-2">{r.date}</td><td className="p-2">{r.source}</td><td className="whitespace-nowrap p-2">{r.irNo}</td><td className="whitespace-nowrap p-2">{r.line}</td><td className="p-2">{r.shift}</td><td className="p-2">{r.area}</td><td className="p-2">{r.problem}</td><td className="max-w-md p-2 text-xs text-muted">{r.detail}</td><td className="p-2 text-right tabular-nums">{num(r.qty)}</td></tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
