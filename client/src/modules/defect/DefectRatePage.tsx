import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowDown, ArrowUp, ChevronDown, FileSpreadsheet, TrendingDown } from 'lucide-react';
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
interface Result { lines?: string[]; from?: string; to?: string; summary?: Summary; byLine?: Summary; byCustomer?: Summary; rows: Day[]; fileId: string | null; sheetId: string | null; fileName: string | null; noLine: number; noCustomer: number; span: Span | null }
interface CustomerOpt { key: string; label: string; note: string }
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
/** the colour of a line (by its number) or a customer (by its place in the buttons): the same in the compare chart and the summary */
const LINE_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11'];
const CUST_KEYS = ['soup', 'appetizer', 'selection', 'greenies', 'nutro', 'trio'];
const colorOf = (by: 'line' | 'customer', key: string) => {
  const i = (by === 'line' ? LINE_KEYS : CUST_KEYS).indexOf(key);
  return i < 0 ? '#94A3B8' : DOTS[i % DOTS.length];
};
// 12 colours far apart from each other (Cup1 … Cup11, and the customers take the first six); no blue #2563EB: that is the Base Line
const DOTS = ['#0EA5E9', '#16A34A', '#7C3AED', '#EA580C', '#DB2777', '#CA8A04', '#0F766E', '#92400E', '#84CC16', '#1F2937', '#DC2626', '#F472B6'];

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
            {sum.rows.map((row) => (
              <tr key={row.key}>
                <td className="sticky left-0 z-10 whitespace-nowrap border border-line bg-surface px-3 py-1.5 font-medium" style={{ color: colorOf(sum.by, row.key) }}>
                  <span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: colorOf(sum.by, row.key) }} />{row.label}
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


const BASE_NAME = `Base Line ${BASE_LINE}%`;
interface Series { key: string; name: string; color: string; width?: number }

/**
 * A daily chart with the dashed Base Line. Pressing a line (or its name in the legend) makes it bold and fades the others; pressing it
 * again, or the "ดูทุกเส้น" button, shows them all again (owner's request 2026-12-18). smooth = curved lines (the charts with one line per line / customer).
 */
function SeriesChart({ data, series, smooth = false }: { data: Record<string, number | string | null>[]; series: Series[]; smooth?: boolean }) {
  const [focus, setFocus] = useState<string | null>(null);
  const flip = (k: unknown) => { if (typeof k === 'string' && series.some((s) => s.key === k)) setFocus((f) => (f === k ? null : k)); };
  const fade = (k: string) => focus !== null && focus !== k;
  return (
    <>
      <div className="h-80 w-full">
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 10, right: 16, bottom: 0, left: -6 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="date" tick={{ fontSize: 12 }} />
            <YAxis tick={{ fontSize: 12 }} unit="%" />
            <Tooltip formatter={(v: number) => (v === null ? '–' : `${v.toFixed(3)}%`)} />
            <Legend onClick={(e) => flip((e as { dataKey?: unknown }).dataKey)} wrapperStyle={{ cursor: 'pointer' }}
              formatter={(value: string, e) => {
                const k = (e as { dataKey?: unknown }).dataKey as string;
                return <span style={{ opacity: fade(k) ? 0.35 : 1, fontWeight: focus === k ? 700 : undefined }}>{value}</span>;
              }} />
            {series.map((s) => {
              const w = s.width ?? 2.5, dim = fade(s.key), on = focus === s.key, o = dim ? 0.12 : 1;
              return (
                <Line key={s.key} dataKey={s.key} name={s.name} type={smooth ? 'monotone' : 'linear'} stroke={s.color} connectNulls
                  strokeWidth={on ? w + 1.5 : w} strokeOpacity={o} dot={{ r: on ? 4 : 3, strokeOpacity: o, fillOpacity: o }}
                  activeDot={dim ? false : { r: 6, onClick: () => flip(s.key) }} onClick={() => flip(s.key)} style={{ cursor: 'pointer' }} />
              );
            })}
            <Line dataKey={BASE_NAME} stroke="#2563EB" strokeWidth={2} strokeDasharray="6 4" dot={false} activeDot={false} legendType="plainline" />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-1 text-xs text-muted">
        {focus ? <>เน้นเส้น <b>{series.find((s) => s.key === focus)?.name}</b> · <button type="button" className="font-medium text-primary underline" onClick={() => setFocus(null)}>ดูทุกเส้น</button></>
          : 'กดที่เส้นกราฟหรือชื่อเส้นด้านล่างกราฟ เพื่อเน้นเส้นนั้นให้เห็นชัด (กดซ้ำเพื่อยกเลิก)'}
      </div>
    </>
  );
}

/**
 * %Defect rate per day, one coloured curved line per row of a summary: per line (lines ticked, or "แยกตามไลน์") or per customer ("แยกตามลูกค้า").
 * One point per day that has data, joined across the days a row has no data (a row with one day only is one dot). Rows ticked with no data are named under the chart.
 */
function SplitChart({ sum, title, empty = [] }: { sum: Summary; title: string; empty?: string[] }) {
  const rows = useMemo(() => sum.rows.filter((r) => r.total.pd > 0), [sum]);
  const data = useMemo(() => {
    const days = [...new Set(rows.flatMap((r) => Object.keys(r.days)))].sort();
    return days.map((day) => {
      const o: Record<string, number | string | null> = { date: shortDate(day), [BASE_NAME]: BASE_LINE };
      for (const r of rows) { const c = r.days[day]; o[`k${r.key}`] = c && c.pd ? +(((c.lnw + c.ovf) / c.pd) * 100).toFixed(3) : null; }
      return o;
    });
  }, [rows]);
  const series = useMemo(() => rows.map((r) => ({ key: `k${r.key}`, name: r.label, color: colorOf(sum.by, r.key) })), [rows, sum.by]);
  const one = rows.filter((r) => Object.values(r.days).filter((c) => c.pd > 0).length === 1).map((r) => r.label);
  return (
    <>
      <div className="mb-1 text-sm font-medium">{title} · %Defect rate รายวัน {sum.by === 'line' ? 'แยกตามไลน์' : 'แยกตามลูกค้า'} (% ของ PD Quantity)</div>
      {rows.length ? <SeriesChart data={data} series={series} smooth /> : <div className="grid h-40 place-items-center text-sm text-muted">ไม่มีข้อมูล{sum.by === 'line' ? 'ของไลน์ที่เลือก' : ''}ในช่วงนี้</div>}
      {!!rows.length && !!empty.length && <div className="mt-1 text-xs text-muted">ไม่มีข้อมูลในช่วงนี้: {empty.join(', ')}</div>}
      {!!one.length && <div className="mt-1 text-xs text-muted">มีข้อมูลแค่วันเดียวในช่วงนี้ (จึงเห็นเป็นจุดเดียว ไม่มีเส้น): {one.join(', ')}</div>}
    </>
  );
}

/**
 * The production line: a dropdown of small checkboxes. Nothing ticked (or "All") = every line added up; one line = that line;
 * two or more = the chart compares them (one coloured line each). Each tick applies at once.
 */
function LinePicker({ lines, picked, onChange, disabled }: { lines: LineOpt[]; picked: string[]; onChange: (v: string[]) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  const set = new Set(picked);
  const toggle = (k: string) => onChange(lines.map((l) => l.line).filter((x) => (x === k ? !set.has(x) : set.has(x))));
  const label = !picked.length ? 'All' : picked.length <= 2 ? lines.filter((l) => set.has(l.line)).map((l) => l.label).join(', ') : `${picked.length} ไลน์`;
  const item = 'flex h-9 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm text-ink hover:bg-primary/10';
  return (
    <div ref={box} className="relative mt-1">
      <button type="button" disabled={disabled} onClick={() => setOpen((o) => !o)} aria-haspopup="listbox" aria-expanded={open}
        className="ds-input flex h-10 w-full items-center justify-between gap-2 pl-3 pr-2 text-left text-base sm:w-40">
        <span className="truncate">{label}</span><ChevronDown className="h-4 w-4 shrink-0 text-muted" />
      </button>
      {open && (
        <div className="absolute left-0 z-30 mt-1 max-h-80 w-full min-w-[11rem] overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-lg sm:w-48" role="listbox" aria-multiselectable="true">
          <label className={item}>
            <input type="checkbox" className="h-4 w-4 accent-primary" checked={!picked.length} onChange={() => onChange([])} />All (ทุกไลน์รวมกัน)
          </label>
          <div className="my-1 h-px bg-line" />
          {lines.map((l) => (
            <label key={l.line} className={item}>
              <input type="checkbox" className="h-4 w-4 accent-primary" checked={set.has(l.line)} onChange={() => toggle(l.line)} />
              <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: colorOf('line', l.line) }} />{l.label}
            </label>
          ))}
          <div className="px-2 pb-1 pt-1.5 text-[11px] leading-snug text-muted">ติก 2 ไลน์ขึ้นไป = กราฟเปรียบเทียบไลน์</div>
        </div>
      )}
    </div>
  );
}

const pct = (n: number | null) => (n === null ? '–' : `${(n * 100).toFixed(3)}%`);
const ppm = (n: number | null) => (n === null ? '–' : n.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 }));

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
 *  - tick two lines or more (LinePicker) → the chart compares them, one coloured line each; the day table adds them up.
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
  // '' = not chosen: the server shows every date the chosen rows cover and says which (res.from / res.to)
  const [from, setFrom] = useState(isDate(saved.from) && isDate(saved.to) ? saved.from : '');
  const [to, setTo] = useState(isDate(saved.from) && isDate(saved.to) ? saved.to : '');
  const [res, setRes] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  /** All lines and/or All customers: the chart as one total (LNW / Over NW / Total Defect), or one line per line / per customer */
  const [split, setSplit] = useState<'all' | 'line' | 'customer'>('all');

  useEffect(() => {
    get<Options>('/defect-rate/options').then(setOpts).catch((e) => toast.error(apiError(e).message, 'โหลดรายชื่อลูกค้าไม่สำเร็จ'));
  }, []);

  // ?customer=soup or ?line=2 (an old link ?cup=2 | 3 | 3wh | 9 | 10 | 11 opens that line); nothing → the first customer
  // opened without a choice in the address (from the app list or the left bar): bring back what this user looked at last
  // (or the first customer), and put it in the address so that it is what gets kept
  useEffect(() => {
    if (!opts || sp.get('customer') || sp.get('line') || sp.get('cup')) return;
    const n = new URLSearchParams();
    n.set('customer', saved.customer ?? (saved.line ? 'all' : opts.customers[0]?.key ?? 'all'));
    n.set('line', saved.line ?? 'all');
    setSp(n, { replace: true });
  }, [opts]); // eslint-disable-line react-hooks/exhaustive-deps

  // customer and lines are chosen separately and together: ?customer=soup&line=1 or &line=1,3,5 (several = compare them) · 'all' (or missing) = every one
  const chosen = !!(sp.get('customer') || sp.get('line') || sp.get('cup'));
  const pCust = sp.get('customer'), pLine = sp.get('line') ?? (sp.get('cup') ? opts?.oldCup[sp.get('cup')!] : null);
  const pLines = new Set((pLine ?? '').split(','));
  const picked = opts?.lines.filter((l) => pLines.has(l.line)) ?? [];
  const pickedKey = picked.map((l) => l.line).join(',');
  /** one line ticked (null: none = every line, or several) */
  const line = picked.length === 1 ? picked[0] : null;
  const several = picked.length > 1;
  const customer = opts?.customers.find((c) => c.key === pCust) ?? null;
  const linesLabel = picked.length ? picked.map((l) => l.label).join(', ') : 'ทุกไลน์';
  const title = `${customer ? customer.label : 'ทุกลูกค้า'} · ${linesLabel}`;
  // one line per line: when no line is ticked (every line) · one line per customer: when no customer is chosen (All)
  const splits = several ? [] : [
    { value: 'all' as const, label: 'รวม' },
    ...(picked.length ? [] : [{ value: 'line' as const, label: 'แยกตามไลน์' }]),
    ...(customer ? [] : [{ value: 'customer' as const, label: 'แยกตามลูกค้า' }]),
  ];
  const view = splits.some((o) => o.value === split) ? split : 'all';
  const pick = (k: 'customer' | 'line', v: string) => setSp((p) => {
    const n = new URLSearchParams();
    n.set('customer', k === 'customer' ? (v === '-' ? 'all' : v) : (p.get('customer') ?? 'all'));
    n.set('line', k === 'line' ? (v === '-' ? 'all' : v) : (p.get('line') ?? (p.get('cup') ? opts?.oldCup[p.get('cup')!] ?? 'all' : 'all')));
    return n;
  }, { replace: true });
  /** a date typed while the other one is still "not chosen" takes the other from the period shown */
  const setPeriod = (f: string, t: string) => { setFrom(f); setTo(t); };

  useEffect(() => {
    // only a choice that is in the address: while leaving the page the address is already the next page's, which must not be kept
    if (!opts || !chosen) return;
    save({ customer: customer?.key, line: pickedKey || undefined, from: from || undefined, to: to || undefined });
  }, [opts, customer?.key, pickedKey, from, to]); // eslint-disable-line react-hooks/exhaustive-deps

  // ticking several lines quickly sends several requests: only the newest one's answer is shown
  const seq = useRef(0);
  const load = useCallback(async () => {
    if (!opts || !chosen) return;
    const mine = ++seq.current;
    setBusy(true);
    setErr(null);
    // 502 / 503 / 504 = the tunnel could not reach the server for a moment (restart, busy start-up): try again twice before showing an error
    const params = { customer: customer?.key ?? '', line: pickedKey, from, to };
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
      if (mine === seq.current) setRes(out);
    }
    catch (e) { if (mine !== seq.current) return; const m = apiError(e).message; setRes(null); setErr(m); toast.error(m, 'ดึงข้อมูลไม่สำเร็จ'); } finally { if (mine === seq.current) setBusy(false); }
  }, [opts, chosen, customer?.key, pickedKey, from, to]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void load(); }, [load]);
  const shownFrom = from || res?.from || '', shownTo = to || res?.to || '';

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
    [BASE_NAME]: BASE_LINE,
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
          {fileLink && <Link to={fileLink} className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-sm font-medium hover:bg-primary/10"><FileSpreadsheet className="h-4 w-4" />เปิดตารางกรอกข้อมูล {res?.fileName}</Link>}
        </div>
        <div className="grid grid-cols-2 items-end gap-3 border-t border-line pt-3 sm:flex sm:flex-wrap">
          <label className="col-span-2 text-xs font-medium text-muted sm:col-span-1">ไลน์ผลิต
            <LinePicker lines={opts?.lines ?? []} picked={picked.map((l) => l.line)} onChange={(v) => pick('line', v.length ? v.join(',') : '-')} disabled={!opts} />
          </label>
          <label className="text-xs font-medium text-muted">ตั้งแต่<TextInput type="date" value={shownFrom} onChange={(e) => setPeriod(e.target.value, to || shownTo)} className="mt-1 block h-10 w-full text-base sm:w-44" /></label>
          <label className="text-xs font-medium text-muted">ถึง<TextInput type="date" value={shownTo} onChange={(e) => setPeriod(from || shownFrom, e.target.value)} className="mt-1 block h-10 w-full text-base sm:w-44" /></label>
          <Button loading={busy} onClick={() => void load()} className="col-span-2 h-10 sm:col-span-1">ดึงข้อมูล</Button>
        </div>
      </section>

      <section className="rounded-2xl border border-line bg-surface p-3">
        {/* two lines or more ticked: one coloured line each · All: the total (LNW / Over NW / Total Defect), or split per line / per customer */}
        {splits.length > 1 && <div className="mb-2 flex justify-end"><Segmented size="sm" value={view} onChange={setSplit} options={splits} /></div>}
        {several || view !== 'all' ? (() => {
          const sum = several || view === 'line' ? res?.byLine : res?.byCustomer;
          return sum && (!several || (res?.lines?.join(',') ?? '') === pickedKey)
            ? <SplitChart key={`${customer?.key}|${pickedKey}|${view}`} sum={sum} title={title}
                empty={several ? picked.filter((l) => !sum.rows.some((r) => r.key === l.line && r.total.pd > 0)).map((l) => l.label) : []} />
            : <div className="grid h-80 place-items-center text-sm text-muted">{busy ? 'กำลังโหลด…' : ''}</div>;
        })() : (<>
        <div className="mb-1 text-sm font-medium">{title} · Defect Rate รายวัน (% ของ {baseName})</div>
        <SeriesChart key={`${customer?.key}|${pickedKey}`} data={chart} series={[
          { key: 'LNW', name: 'LNW', color: '#16A34A', width: 2 },
          { key: 'Over NW', name: 'Over NW', color: '#F59E0B', width: 2 },
          { key: 'Total Defect', name: 'Total Defect', color: '#DC2626', width: 2.5 },
        ]} /></>)}
        {!!picked.length && !!res?.noLine && <div className="mt-1 text-xs text-amber-700">มี {res.noLine.toLocaleString()} แถวในช่วงนี้ที่ช่อง Line ว่างหรือไม่ใช่ Cup1–Cup11 — ไม่ได้นับในไลน์ใด (ยังนับในกราฟของลูกค้านั้น) · แก้ช่อง Line ในไฟล์เดือนนั้นให้เป็นเลขไลน์</div>}
        {!busy && !!res?.span && (rows.length
          ? <div className="mt-2 text-xs text-muted">ข้อมูลที่กรอกไว้ทั้งหมด{picked.length ? ` ของ ${linesLabel}` : ''}: <b>{dmy(res.span.first)} – {dmy(res.span.last)}</b> ({res.span.rows.toLocaleString()} แถว)</div>
          : <div className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">ไม่มีข้อมูลในช่วง {dmy(shownFrom)} – {dmy(shownTo)} · ข้อมูลที่กรอกไว้อยู่ช่วง <b>{dmy(res.span.first)} – {dmy(res.span.last)}</b> ({res.span.rows.toLocaleString()} แถว) <button type="button" className="ml-1 font-medium text-primary underline" onClick={() => { const [x, y] = spanPeriod(res.span!); setFrom(x); setTo(y); }}>ดูช่วงนี้</button></div>)}
        {!!res?.span?.future && <div className="mt-1 text-xs text-red-700">มี {res.span.future.toLocaleString()} แถวที่ช่อง Date เป็นวันในอนาคต (ล่าสุด {dmy(res.span.last)}) — น่าจะพิมพ์ปีผิด ตรวจช่อง Date ในไฟล์</div>}
        {!!res?.noCustomer && <div className="mt-1 text-xs text-amber-700">มี {res.noCustomer.toLocaleString()} แถวในช่วงนี้ที่ช่อง Customer ว่าง — นับเฉพาะตอนเลือกลูกค้า All · เลือกช่อง Customer ในไฟล์เดือนนั้นให้ครบ</div>}
        {noBase && <div className="mt-1 text-xs text-amber-700">บางวันไม่มี {baseName} จึงไม่มีจุดของวันนั้นในกราฟ{' — กรอก PD Quantity ของวันนั้นให้ครบ'}</div>}
      </section>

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
            {!data.length && <tr><td colSpan={10} className="p-4 text-center text-muted">{busy || !opts ? 'กำลังโหลด…' : err ? <span className="font-medium text-red-700">ดึงข้อมูลไม่สำเร็จ — {/50[234]/.test(err) ? 'เชื่อมต่อ server ไม่ได้ชั่วคราว (server อาจกำลังเริ่มใหม่) ลองกด "ดึงข้อมูล" อีกครั้ง' : err}</span> : res?.span ? 'ไม่มีข้อมูลในช่วงที่เลือก — ดูช่วงที่มีข้อมูลใต้กราฟ' : customer ? `ไม่พบข้อมูลในช่วงนี้ — กรอกข้อมูลในไฟล์ของเดือนนั้น และเลือกช่อง Customer เป็น ${customer.label}` : `ไม่พบข้อมูลของ ${linesLabel} ในช่วงนี้ — ช่อง Line ในไฟล์ต้องเป็นเลขไลน์ เช่น ${picked[0]?.line ?? '1'} หรือ ${picked[0]?.label ?? 'Cup1'}`}</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted">
        Total Defect = LNW + OVF · %LNW = LNW ÷ {baseName} · %Over NW = OVF ÷ {baseName} · %Defect rate = Total Defect ÷ {baseName} · PPM = Total Defect ÷ {baseName} × 1,000,000 · เส้นประสีน้ำเงิน = Base Line 0.2% (%Defect rate ที่เกินเส้นแสดงเป็นสีแดง) · แถวสีเหลือง = วันล่าสุด · ลูกศร = เทียบ %Defect rate กับวันก่อนหน้า
        {customer && picked.length ? ` · แถวของ ${customer.label} ที่ช่อง Line เป็น ${linesLabel}${several ? ' (ตารางรายวันรวมไลน์ที่เลือก)' : ''}` : customer ? ` · ทุกแถวของ ${customer.label} (ทุกไลน์ ทุก Code/กะ) รวมรายวัน` : picked.length ? ` · แถวที่ช่อง Line เป็น ${linesLabel} ของทุกลูกค้า รวมรายวัน` : ''}
        {' · ติกไลน์ผลิต 2 ไลน์ขึ้นไป = กราฟเปรียบเทียบ %Defect rate รายวัน ไลน์ละสี · ปุ่ม "แยกตามไลน์" / "แยกตามลูกค้า" เหนือกราฟ = แยกเส้นตอนเลือก All · กดที่เส้นกราฟเพื่อเน้นเส้นนั้น'}
      </p>
    </div>
  );
}
