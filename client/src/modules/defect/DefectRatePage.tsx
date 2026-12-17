import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowDown, ArrowUp, FileSpreadsheet, TrendingDown } from 'lucide-react';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { apiError, get } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Segmented, TextInput } from '@/components/ui/Inputs';
import { PageHeader } from '@/components/ui/misc';
import { cn } from '@/lib/cn';
import { useAuth } from '@/store/auth';
import { toast } from '@/store/ui';

interface Day { day: string; pd: number; lnw: number; ovf: number }
interface Span { first: string; last: string; rows: number; future: number }
interface SumCell { pd: number; lnw: number; ovf: number }
interface Summary { by: 'line' | 'customer'; months: string[]; rows: { key: string; label: string; months: Record<string, SumCell>; days: Record<string, SumCell>; total: SumCell }[]; total: { months: Record<string, SumCell>; total: SumCell } }
interface Result { summary?: Summary; rows: Day[]; fileId: string | null; sheetId: string | null; noLine: number; missing: string[]; span: Span | null }
interface CustomerOpt { key: string; label: string; note: string; fileName: string }
interface LineOpt { line: string; label: string }
interface Options { customers: CustomerOpt[]; lines: LineOpt[]; oldCup: Record<string, string> }
/** the target line drawn on every chart (% of the base) */
const BASE_LINE = 0.2;

const MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const longDate = (s: string) => `${+s.slice(8)} ${MONTHS[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}`;
const shortDate = (s: string) => `${+s.slice(8)}/${+s.slice(5, 7)}`;
const TH_MONTH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
/** a dot colour per row of the summary (lines / customers), the same one each time */
const DOTS = ['#0EA5E9', '#16A34A', '#7C3AED', '#EA580C', '#0D9488', '#DB2777', '#CA8A04', '#4F46E5', '#059669', '#9333EA', '#64748B', '#B45309']; // no blue #2563EB: that is the Base Line

/** %Defect rate of a month per line (a customer chosen) or per customer (a line chosen), like the monthly tables of the RFT report */
function SummaryTable({ sum }: { sum: Summary }) {
  if (!sum.rows.length) return null;
  const years = new Set(sum.months.map((m) => m.slice(0, 4))).size > 1;
  const cell = (c: SumCell | undefined, strong = false) => {
    if (!c || !c.pd) return <td className="border border-line px-2 py-1.5 text-center text-muted">–</td>;
    const v = (c.lnw + c.ovf) / c.pd;
    return (
      <td className={cn('border border-line px-2 py-1.5 text-center tabular-nums', strong && 'font-semibold', v * 100 > BASE_LINE ? 'text-red-600' : 'text-ink')}
        title={`PD ${c.pd.toLocaleString()} · LNW ${c.lnw.toLocaleString()} · OVF ${c.ovf.toLocaleString()}`}>
        {(v * 100).toFixed(3)}%
      </td>
    );
  };
  return (
    <section className="rounded-2xl border border-line bg-surface p-3">
      <div className="mb-2 text-sm font-medium">สรุป %Defect rate รายเดือน {sum.by === 'line' ? 'แยกตามไลน์' : 'แยกตามลูกค้า'} <span className="text-xs font-normal text-muted">(สีแดง = เกิน Base Line {BASE_LINE}% · ชี้ที่ตัวเลขเพื่อดู PD / LNW / OVF)</span></div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-max border-collapse text-sm">
          <thead>
            <tr className="bg-primary/5">
              <th className="sticky left-0 z-10 border border-line bg-surface px-3 py-1.5 text-left font-medium">{sum.by === 'line' ? 'ไลน์' : 'ลูกค้า'}</th>
              {sum.months.map((m) => <th key={m} className="border border-line px-2 py-1.5 font-semibold">{TH_MONTH[+m.slice(5, 7) - 1]}{years ? ` ${m.slice(2, 4)}` : ''}</th>)}
              <th className="border border-line px-2 py-1.5 font-semibold">รวม</th>
            </tr>
          </thead>
          <tbody>
            {sum.rows.map((row, i) => (
              <tr key={row.key}>
                <td className="sticky left-0 z-10 whitespace-nowrap border border-line bg-surface px-3 py-1.5 font-medium" style={{ color: DOTS[i % DOTS.length] }}>
                  <span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: DOTS[i % DOTS.length] }} />{row.label}
                </td>
                {sum.months.map((m) => <Fragment key={m}>{cell(row.months[m])}</Fragment>)}
                {cell(row.total, true)}
              </tr>
            ))}
            {sum.rows.length > 1 && (
              <tr className="bg-primary/5">
                <td className="sticky left-0 z-10 border border-line bg-surface px-3 py-1.5 font-semibold">รวม</td>
                {sum.months.map((m) => <Fragment key={m}>{cell(sum.total.months[m], true)}</Fragment>)}
                {cell(sum.total.total, true)}
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** %Defect rate per day, one line per row of the summary (lines of the customer, or customers of the line), colours as in the summary */
function SplitChart({ sum, title }: { sum: Summary; title: string }) {
  const [hidden, setHidden] = useState<string[]>([]);
  const data = useMemo(() => {
    const days = [...new Set(sum.rows.flatMap((r) => Object.keys(r.days)))].sort();
    return days.map((day) => {
      const o: Record<string, number | string | null> = { date: `${+day.slice(8, 10)}/${+day.slice(5, 7)}`, 'Base Line 0.2%': BASE_LINE };
      for (const r of sum.rows) { const c = r.days[day]; o[r.label] = c && c.pd ? +(((c.lnw + c.ovf) / c.pd) * 100).toFixed(3) : null; }
      return o;
    });
  }, [sum]);
  if (sum.rows.length < 1 || !data.length) return null;
  const toggle = (k: string) => setHidden((h) => (h.includes(k) ? h.filter((x) => x !== k) : [...h, k]));
  return (
    <section className="rounded-2xl border border-line bg-surface p-3">
      <div className="mb-1 text-sm font-medium">{title} · %Defect rate รายวัน {sum.by === 'line' ? 'แยกตามไลน์' : 'แยกตามลูกค้า'} <span className="text-xs font-normal text-muted">(กดชื่อด้านล่างเพื่อซ่อน / แสดงเส้น)</span></div>
      <div className="h-80 w-full">
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 10, right: 16, bottom: 0, left: -6 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="date" tick={{ fontSize: 12 }} />
            <YAxis tick={{ fontSize: 12 }} unit="%" />
            <Tooltip formatter={(v: number) => (v === null ? '–' : `${v.toFixed(3)}%`)} />
            <Legend onClick={(e) => toggle(String((e as { dataKey?: unknown }).dataKey ?? ''))} wrapperStyle={{ cursor: 'pointer' }}
              formatter={(v: string) => <span style={{ opacity: hidden.includes(v) ? 0.35 : 1, textDecoration: hidden.includes(v) ? 'line-through' : undefined }}>{v}</span>} />
            {sum.rows.map((r, i) => (
              <Line key={r.key} dataKey={r.label} stroke={DOTS[i % DOTS.length]} strokeWidth={2} dot connectNulls hide={hidden.includes(r.label)} />
            ))}
            <Line dataKey="Base Line 0.2%" stroke="#2563EB" strokeWidth={2} strokeDasharray="6 4" dot={false} activeDot={false} hide={hidden.includes('Base Line 0.2%')} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}

const pct = (n: number | null) => (n === null ? '–' : `${(n * 100).toFixed(3)}%`);
const ppm = (n: number | null) => (n === null ? '–' : n.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
const startDefault = () => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return iso(d); };

/**
 * What this user last looked at (customer or line + period): going to another page of DocHUB and back keeps it; reloading the web (F5) or
 * opening it again starts from the defaults (owner's request 2026-12-16).
 * The page is often shown inside a frame of the Application / Workspace page, which loads it again each time that page is opened, so a
 * load of this page says nothing: what counts is the load of the whole web (the top window). The choice is kept in sessionStorage (this tab)
 * with the time the top window was loaded; a later load of the top window (F5, a new visit) drops it — except the app's own reload for a new
 * build (lib/staleBuild.ts), which keeps it. Per user.
 */
interface Saved { customer?: string; line?: string; from?: string; to?: string; boot?: string }
const PREFIX = 'dsp.defectRate.';
const savedKey = () => `${PREFIX}${useAuth.getState().user?.id ?? 'anon'}`;
const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
/** the window of the whole web: the top one when this page is in a frame of DocHUB (same site), else this one */
function topWindow(): Window {
  try { return window.top && window.top.performance ? window.top : window; } catch { return window; }
}
/** when the whole web was loaded */
const bootOf = () => String(Math.round(topWindow().performance.timeOrigin));
/** that load was the app's own reload for a new build (reloadForNewBuild wrote the time just before it) */
function autoReloaded(): boolean {
  try {
    const t = Number(sessionStorage.getItem('dsp.newBuildReload') || 0), o = topWindow().performance.timeOrigin;
    return t > 0 && t <= o + 1000 && o - t < 3_000; // the reload starts right after the write
  } catch { return false; }
}
const loadSaved = (): Saved => {
  try {
    const x = JSON.parse(sessionStorage.getItem(savedKey()) ?? '{}');
    if (!x || typeof x !== 'object') return {};
    return x.boot === bootOf() || autoReloaded() ? x : {};
  } catch { return {}; }
};
const save = (v: Saved) => { try { sessionStorage.setItem(savedKey(), JSON.stringify({ ...v, boot: bootOf() })); } catch { /* storage full or off */ } };

/**
 * Defect Rate (LNW, OVF): line chart + table, with the Base Line 0.2% on the chart. Data typed by QC, one file per customer
 * ("Defect Rate (LNW, OVF) <customer>"), each row with its production line in the column Line. Two separate views:
 *  - pick a customer → line "-": every line of that customer;
 *  - pick a line → customer "-": that line, every customer.
 * The lists come from the server (GET /defect-rate/options).
 */
const dmy = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
/** the period to jump to: the rows' dates, at most 366 days, never past today (a mistyped future year would hide the rest) */
function spanPeriod(sp: Span): [string, string] {
  const today = iso(new Date());
  const last = sp.last > today ? (sp.first > today ? sp.last : today) : sp.last;
  const min = iso(new Date(Date.parse(`${last}T00:00:00`) - 365 * 86_400_000));
  return [sp.first < min ? min : sp.first, last];
}

export default function DefectRatePage() {
  const [sp, setSp] = useSearchParams();
  const [opts, setOpts] = useState<Options | null>(null);
  const [saved] = useState(loadSaved);
  const [from, setFrom] = useState(isDate(saved.from) ? saved.from : startDefault());
  const [to, setTo] = useState(isDate(saved.to) ? saved.to : iso(new Date()));
  const [res, setRes] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    get<Options>('/defect-rate/options').then(setOpts).catch((e) => toast.error(apiError(e).message, 'โหลดรายชื่อลูกค้าไม่สำเร็จ'));
  }, []);

  // ?customer=soup or ?line=2 (an old link ?cup=2 | 3 | 3wh | 9 | 10 | 11 opens that line); nothing → the first customer
  // opened without a choice in the address (from the app list or the left bar): bring back what this user looked at last
  // (or the first customer), and put it in the address so that it is what gets kept
  useEffect(() => {
    if (!opts || sp.get('customer') || sp.get('line') || sp.get('cup')) return;
    const n = new URLSearchParams();
    if (saved.line) n.set('line', saved.line); else n.set('customer', saved.customer ?? opts.customers[0]?.key ?? '');
    setSp(n, { replace: true });
  }, [opts]); // eslint-disable-line react-hooks/exhaustive-deps

  const pCust = sp.get('customer'), pLine = sp.get('line') ?? (sp.get('cup') ? opts?.oldCup[sp.get('cup')!] : null);
  const line = opts?.lines.find((l) => l.line === pLine) ?? null;
  const customer = opts?.customers.find((c) => c.key === pCust) ?? (line || !opts ? null : opts.customers[0]);
  const title = customer && line ? `${customer.label} · ${line.label}` : customer ? `${customer.label} · ทุกไลน์` : line ? `${line.label} · ทุกลูกค้า` : '';
  const pick = (k: 'customer' | 'line', v: string) => setSp(() => {
    const n = new URLSearchParams();
    if (v !== '-') n.set(k, v);
    return n;
  }, { replace: true });

  useEffect(() => {
    // only a choice that is in the address: while leaving the page the address is already the next page's, which must not be kept
    if (!opts || (!customer && !line) || !(sp.get('customer') || sp.get('line') || sp.get('cup'))) return;
    save({ customer: customer?.key, line: line?.line, from, to });
  }, [opts, customer?.key, line?.line, from, to]); // eslint-disable-line react-hooks/exhaustive-deps

  const load = useCallback(async () => {
    if (!customer && !line) return;
    setBusy(true);
    setErr(null);
    // 502 / 503 / 504 = the tunnel could not reach the server for a moment (restart, busy start-up): try again twice before showing an error
    const params = { customer: customer?.key ?? '', line: line?.line ?? '', from, to };
    const fetchOnce = () => get<Result>('/defect-rate', params);
    try {
      let out: Result | null = null;
      for (let i = 0; ; i++) {
        try { out = await fetchOnce(); break; } catch (e) {
          const st = (e as { response?: { status?: number } })?.response?.status;
          if (i >= 2 || !(st === 502 || st === 503 || st === 504)) throw e;
          await new Promise((ok) => setTimeout(ok, 1500 * (i + 1)));
        }
      }
      setRes(out);
    }
    catch (e) { const m = apiError(e).message; setRes(null); setErr(m); toast.error(m, 'ดึงข้อมูลไม่สำเร็จ'); } finally { setBusy(false); }
  }, [customer?.key, line?.line, from, to]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void load(); }, [load]);

  const rows = res?.rows ?? [];
  const data = useMemo(() => rows.map((r) => {
    const base = r.pd;
    const total = r.lnw + r.ovf;
    const rate = (n: number) => (base > 0 ? n / base : null);
    return { ...r, base, total, pLnw: rate(r.lnw), pOvf: rate(r.ovf), pTotal: rate(total), ppm: base > 0 ? (total / base) * 1_000_000 : null };
  }), [rows]);

  const chart = data.map((d) => ({
    date: shortDate(d.day),
    'LNW': d.pLnw === null ? null : +(d.pLnw * 100).toFixed(3),
    'Over NW': d.pOvf === null ? null : +(d.pOvf * 100).toFixed(3),
    'Total Defect': d.pTotal === null ? null : +(d.pTotal * 100).toFixed(3),
    'Base Line 0.2%': BASE_LINE,
  }));
  const baseName = 'PD Quantity';
  const noBase = data.some((d) => d.base === 0);
  const th = 'border border-line p-2 text-center font-semibold text-ink';
  const fileLink = res?.fileId ? `/files/${res.fileId}${res.sheetId ? `?sheet=${res.sheetId}` : ''}` : null;

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <PageHeader
        icon={<TrendingDown />}
        title="Defect Rate (LNW, OVF)"
        subtitle={`Base Line 0.2% · ${title}${customer?.note ? ` (${customer.note})` : ''} — LNW = ชั่งต่ำกว่าน้ำหนักบนฉลาก · OVF = ชั่งเกินน้ำหนักสูงสุด (รวมรายวันจากตารางที่ QC กรอก)`}
      />
      {/* two rows: what to look at (customer, and the file to type into) · then the line, the period and the button */}
      <section className="space-y-3 rounded-2xl border border-line bg-surface p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0 max-w-full text-xs font-medium text-muted">ลูกค้า (Customer)<div className="mt-1 max-w-full overflow-x-auto whitespace-nowrap">{opts ? <Segmented value={customer?.key ?? '-'} onChange={(v) => pick('customer', v)} options={[{ value: '-', label: 'All' }, ...opts.customers.map((c) => ({ value: c.key, label: c.label }))]} /> : <span className="inline-block h-10" />}</div></div>
          {fileLink && <Link to={fileLink} className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-sm font-medium hover:bg-primary/10"><FileSpreadsheet className="h-4 w-4" />เปิดตารางกรอกข้อมูล {customer?.label}</Link>}
        </div>
        <div className="grid grid-cols-2 items-end gap-3 border-t border-line pt-3 sm:flex sm:flex-wrap">
          <label className="col-span-2 text-xs font-medium text-muted sm:col-span-1">ไลน์ผลิต
            <select value={line?.line ?? '-'} onChange={(e) => pick('line', e.target.value)} disabled={!opts} className="ds-input mt-1 block h-10 w-full pl-3 pr-3 text-base sm:w-40">
              <option value="-">All</option>
              {opts?.lines.map((l) => <option key={l.line} value={l.line}>{l.label}</option>)}
            </select>
          </label>
          <label className="text-xs font-medium text-muted">ตั้งแต่<TextInput type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="mt-1 block h-10 w-full text-base sm:w-44" /></label>
          <label className="text-xs font-medium text-muted">ถึง<TextInput type="date" value={to} onChange={(e) => setTo(e.target.value)} className="mt-1 block h-10 w-full text-base sm:w-44" /></label>
          <Button loading={busy} onClick={() => void load()} className="col-span-2 h-10 sm:col-span-1">ดึงข้อมูล</Button>
        </div>
      </section>

      <section className="rounded-2xl border border-line bg-surface p-3">
        <div className="mb-1 text-sm font-medium">{title} · Defect Rate รายวัน (% ของ {baseName})</div>
        <div className="h-80 w-full">
          <ResponsiveContainer>
            <LineChart data={chart} margin={{ top: 10, right: 16, bottom: 0, left: -6 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="date" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} unit="%" />
              <Tooltip formatter={(v: number) => (v === null ? '–' : `${v.toFixed(3)}%`)} />
              <Legend />
              <Line dataKey="LNW" stroke="#16A34A" strokeWidth={2} dot connectNulls />
              <Line dataKey="Over NW" stroke="#F59E0B" strokeWidth={2} dot connectNulls />
              <Line dataKey="Total Defect" stroke="#DC2626" strokeWidth={2.5} dot connectNulls />
              <Line dataKey="Base Line 0.2%" stroke="#2563EB" strokeWidth={2} strokeDasharray="6 4" dot={false} activeDot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
        {!!line && !!res?.noLine && <div className="mt-1 text-xs text-amber-700">มี {res.noLine.toLocaleString()} แถวในช่วงนี้ที่ช่อง Line ว่างหรือไม่ใช่ Cup1–Cup11 — ไม่ได้นับในไลน์ใด (ยังนับในกราฟของลูกค้านั้น) · แก้ช่อง Line ในไฟล์ลูกค้าให้เป็นเลขไลน์</div>}
        {!busy && !!res?.span && (rows.length
          ? <div className="mt-2 text-xs text-muted">ข้อมูลที่กรอกไว้ทั้งหมด{line ? ` ของ ${line.label}` : ''}: <b>{dmy(res.span.first)} – {dmy(res.span.last)}</b> ({res.span.rows.toLocaleString()} แถว)</div>
          : <div className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">ไม่มีข้อมูลในช่วง {dmy(from)} – {dmy(to)} · ข้อมูลที่กรอกไว้อยู่ช่วง <b>{dmy(res.span.first)} – {dmy(res.span.last)}</b> ({res.span.rows.toLocaleString()} แถว) <button type="button" className="ml-1 font-medium text-primary underline" onClick={() => { const [x, y] = spanPeriod(res.span!); setFrom(x); setTo(y); }}>ดูช่วงนี้</button></div>)}
        {!!res?.span?.future && <div className="mt-1 text-xs text-red-700">มี {res.span.future.toLocaleString()} แถวที่ช่อง Date เป็นวันในอนาคต (ล่าสุด {dmy(res.span.last)}) — น่าจะพิมพ์ปีผิด ตรวจช่อง Date ในไฟล์</div>}
        {!!res?.missing?.length && <div className="mt-1 text-xs text-amber-700">ไม่พบไฟล์ {res.missing.join(', ')} — ข้อมูลของลูกค้าเหล่านี้ไม่ได้นับ</div>}
        {noBase && <div className="mt-1 text-xs text-amber-700">บางวันไม่มี {baseName} จึงไม่มีจุดของวันนั้นในกราฟ{' — กรอก PD Quantity ของวันนั้นให้ครบ'}</div>}
      </section>

      {!busy && res?.summary && <SplitChart key={`${customer?.key}|${line?.line}`} sum={res.summary} title={title} />}
      {!busy && res?.summary && <SummaryTable sum={res.summary} />}

      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr>
              <th className={cn(th, 'bg-sky-100')}>Date</th>
              <th className={cn(th, 'bg-slate-300')}>{baseName}</th>
              <th className={cn(th, 'bg-emerald-200')}>LNW</th>
              <th className={cn(th, 'bg-emerald-200')}>OVF</th>
              <th className={cn(th, 'bg-emerald-200')}>Total Defect</th>
              <th className={cn(th, 'bg-slate-200')}>PPM</th>
              <th className={cn(th, 'bg-rose-300')}>%LNW</th>
              <th className={cn(th, 'bg-amber-200')}>%Over NW</th>
              <th className={cn(th, 'bg-cyan-400')}>%Defect rate</th>
              <th className={cn(th, 'w-10')} aria-label="แนวโน้ม" />
            </tr>
          </thead>
          <tbody>
            {data.map((d, i) => {
              const prev = i > 0 ? data[i - 1].pTotal : null;
              const trend = d.pTotal === null || prev === null || d.pTotal === prev ? 0 : d.pTotal < prev ? -1 : 1;
              const last = i === data.length - 1;
              return (
                <tr key={d.day} className={cn(last && 'bg-yellow-200')}>
                  <td className="border border-line p-2 text-center">{longDate(d.day)}</td>
                  <td className="border border-line p-2 text-center tabular-nums">{d.base.toLocaleString()}</td>
                  <td className="border border-line p-2 text-center tabular-nums">{d.lnw.toLocaleString()}</td>
                  <td className="border border-line p-2 text-center tabular-nums">{d.ovf.toLocaleString()}</td>
                  <td className="border border-line bg-emerald-300/70 p-2 text-center tabular-nums">{d.total.toLocaleString()}</td>
                  <td className="border border-line p-2 text-center tabular-nums">{ppm(d.ppm)}</td>
                  <td className="border border-line p-2 text-center tabular-nums">{pct(d.pLnw)}</td>
                  <td className="border border-line p-2 text-center tabular-nums">{pct(d.pOvf)}</td>
                  <td className={cn('border border-line p-2 text-center font-medium tabular-nums', d.pTotal !== null && d.pTotal * 100 > BASE_LINE && 'text-red-700')}>{pct(d.pTotal)}</td>
                  <td className="border border-line p-2 text-center">
                    {trend < 0 && <ArrowDown className="mx-auto h-5 w-5 text-emerald-600" aria-label="ลดลง" />}
                    {trend > 0 && <ArrowUp className="mx-auto h-5 w-5 text-red-600" aria-label="เพิ่มขึ้น" />}
                  </td>
                </tr>
              );
            })}
            {!data.length && <tr><td colSpan={10} className="p-4 text-center text-muted">{busy || !opts ? 'กำลังโหลด…' : err ? <span className="font-medium text-red-700">ดึงข้อมูลไม่สำเร็จ — {/50[234]/.test(err) ? 'เชื่อมต่อ server ไม่ได้ชั่วคราว (server อาจกำลังเริ่มใหม่) ลองกด "ดึงข้อมูล" อีกครั้ง' : err}</span> : res?.span ? 'ไม่มีข้อมูลในช่วงที่เลือก — ดูช่วงที่มีข้อมูลใต้กราฟ' : customer ? `ไม่พบข้อมูลในช่วงนี้ — กรอกข้อมูลในไฟล์ ${customer.fileName}` : `ไม่พบข้อมูลของ ${line?.label ?? ''} ในช่วงนี้ — ช่อง Line ในไฟล์ลูกค้าต้องเป็น ${line?.line ?? ''} หรือ ${line?.label ?? ''}`}</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted">
        Total Defect = LNW + OVF · %LNW = LNW ÷ {baseName} · %Over NW = OVF ÷ {baseName} · %Defect rate = Total Defect ÷ {baseName} · PPM = Total Defect ÷ {baseName} × 1,000,000 · เส้นประสีน้ำเงิน = Base Line 0.2% (%Defect rate ที่เกินเส้นแสดงเป็นสีแดง) · แถวสีเหลือง = วันล่าสุด · ลูกศร = เทียบ %Defect rate กับวันก่อนหน้า
        {customer && line ? ` · แถวในไฟล์ ${customer.label} ที่ช่อง Line เป็น ${line.label}` : customer ? ` · ทุกแถวในไฟล์ ${customer.label} (ทุกไลน์ ทุก Code/กะ) รวมรายวัน` : line ? ` · แถวที่ช่อง Line เป็น ${line.label} จากไฟล์ของทุกลูกค้า รวมรายวัน` : ''}
      </p>
    </div>
  );
}
