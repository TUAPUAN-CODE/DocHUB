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
interface Result { lines?: string[]; from?: string; to?: string; summary?: Summary; byLine?: Summary; byCustomer?: Summary; rows: Day[]; fileId: string | null; sheetId: string | null; noLine: number; missing: string[]; span: Span | null }
interface CustomerOpt { key: string; label: string; note: string; fileName: string }
interface LineOpt { line: string; label: string }
interface Options { customers: CustomerOpt[]; lines: LineOpt[]; oldCup: Record<string, string> }
/** the target line drawn on every chart (% of the base) */
const BASE_LINE = 0.2;

const MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const longDate = (s: string) => `${+s.slice(8)} ${MONTHS[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}`;
const TH_MONTH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
/** a dot colour per row of the summary (lines / customers), the same one each time */
/** the colour of a line (by its number) or a customer (by its place in the buttons): the same in the compare chart and the summary */
const LINE_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11'];
const CUST_KEYS = ['soup', 'appetizer', 'selection', 'greenies', 'nutro', 'trio'];
const colorOf = (by: 'line' | 'customer', key: string) => {
  const i = (by === 'line' ? LINE_KEYS : CUST_KEYS).indexOf(key);
  return i < 0 ? '#94A3B8' : DOTS[i % DOTS.length];
};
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

type Step = 'day' | 'week' | 'month';
/** the bucket of a day: itself, the Monday of its week, or its month */
const bucketOf = (day: string, step: Step) => {
  if (step === 'day') return day;
  if (step === 'month') return day.slice(0, 7);
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
};
const bucketLabel = (k: string, step: Step) => (step === 'month' ? `${TH_MONTH[+k.slice(5, 7) - 1]} ${k.slice(2, 4)}` : `${+k.slice(8, 10)}/${+k.slice(5, 7)}`);

interface Series { key: string; name: string; color: string; days: Record<string, SumCell>; part: (c: SumCell) => number }
const STEP_NAME: Record<Step, string> = { day: 'รายวัน', week: 'รายสัปดาห์', month: 'รายเดือน' };
const BASE_NAME = 'Base Line 0.2%';

/**
 * The one chart style of the page: % of PD Quantity per day / week / month (a long period starts per week: there are gaps, and days jump
 * a lot); every bucket of the period is on the axis, so a bucket without data is a gap, not bridged by a straight line. Smooth thin lines,
 * small dots, the dashed Base Line; pointing at a name in the legend brings its line forward.
 */
function RateChart({ title, series, empty }: { title: (step: string) => string; series: Series[]; empty?: string }) {
  const [hover, setHover] = useState<string | null>(null);
  const allDays = useMemo(() => [...new Set(series.flatMap((x) => Object.keys(x.days)))].sort(), [series]);
  const long = allDays.length > 1 && (Date.parse(allDays[allDays.length - 1]) - Date.parse(allDays[0])) / 86_400_000 > 45;
  const [step, setStep] = useState<Step>(long ? 'week' : 'day');
  const data = useMemo(() => {
    const keys: string[] = [];
    if (allDays.length) {
      for (let d = new Date(`${allDays[0]}T00:00:00Z`); d.toISOString().slice(0, 10) <= allDays[allDays.length - 1]; d.setUTCDate(d.getUTCDate() + 1)) {
        const k = bucketOf(d.toISOString().slice(0, 10), step);
        if (keys[keys.length - 1] !== k) keys.push(k);
      }
    }
    // each series' cells added up per bucket
    const sums = series.map((x) => {
      const m = new Map<string, SumCell>();
      for (const [day, c] of Object.entries(x.days)) {
        const k = bucketOf(day, step), t = m.get(k) ?? { pd: 0, lnw: 0, ovf: 0 };
        t.pd += c.pd; t.lnw += c.lnw; t.ovf += c.ovf; m.set(k, t);
      }
      return { x, m };
    });
    return keys.map((k) => {
      const o: Record<string, number | string | null> = { date: bucketLabel(k, step), [BASE_NAME]: BASE_LINE };
      for (const { x, m } of sums) { const c = m.get(k); o[x.name] = c && c.pd ? +((x.part(c) / c.pd) * 100).toFixed(3) : null; }
      return o;
    });
  }, [series, allDays, step]);
  return (
    <>
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm font-medium">{title(STEP_NAME[step])}</div>
        <Segmented value={step} onChange={(v) => setStep(v as Step)} options={(['day', 'week', 'month'] as Step[]).map((v) => ({ value: v, label: STEP_NAME[v] }))} />
      </div>
      {series.length && allDays.length ? (
        <div className="h-80 w-full">
          <ResponsiveContainer>
            <LineChart data={data} margin={{ top: 10, right: 16, bottom: 0, left: -6 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="date" tick={{ fontSize: 12 }} minTickGap={16} />
              <YAxis tick={{ fontSize: 12 }} unit="%" width={56} />
              <Tooltip formatter={(v: number) => (v === null ? '–' : `${v.toFixed(3)}%`)} itemSorter={(x) => -(Number(x.value) || 0)} />
              <Legend onMouseEnter={(o) => setHover(String(o.dataKey ?? ''))} onMouseLeave={() => setHover(null)} />
              {series.map((x) => {
                const dim = hover && hover !== x.name && hover !== BASE_NAME;
                return (
                  <Line key={x.key} type="monotone" dataKey={x.name} stroke={x.color} strokeOpacity={dim ? 0.15 : 1}
                    strokeWidth={hover === x.name ? 3 : 1.75} dot={{ r: 2.5, strokeWidth: 0, fill: x.color, fillOpacity: dim ? 0.15 : 1 }}
                    activeDot={{ r: 4 }} connectNulls={false} isAnimationActive={false} />
                );
              })}
              <Line dataKey={BASE_NAME} stroke="#2563EB" strokeWidth={1.5} strokeDasharray="6 4" dot={false} activeDot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : <div className="grid h-40 place-items-center text-sm text-muted">{empty ?? 'ไม่มีข้อมูลในช่วงนี้'}</div>}
    </>
  );
}

/** All / one line: LNW, Over NW and Total Defect (% of PD Quantity) of the rows chosen */
function DefectChart({ rows, title }: { rows: Day[]; title: string }) {
  const series = useMemo<Series[]>(() => {
    const days: Record<string, SumCell> = {};
    for (const r of rows) days[r.day] = { pd: r.pd, lnw: r.lnw, ovf: r.ovf };
    return [
      { key: 'lnw', name: 'LNW', color: '#16A34A', days, part: (c) => c.lnw },
      { key: 'ovf', name: 'Over NW', color: '#F59E0B', days, part: (c) => c.ovf },
      { key: 'total', name: 'Total Defect', color: '#DC2626', days, part: (c) => c.lnw + c.ovf },
    ];
  }, [rows]);
  return <RateChart series={series} title={(step) => `${title} · Defect Rate ${step} (% ของ PD Quantity)`} />;
}

/**
 * Compare the lines ticked in the line picker: %Defect rate, one coloured line per line (the server sends only those in byLine).
 * Lines ticked that have no data in the period are named under the chart.
 */
function CompareChart({ sum, picked, title }: { sum: Summary; picked: LineOpt[]; title: string }) {
  const series = useMemo<Series[]>(() => sum.rows.filter((r) => r.total.pd > 0)
    .map((r) => ({ key: r.key, name: r.label, color: colorOf('line', r.key), days: r.days, part: (c: SumCell) => c.lnw + c.ovf })), [sum]);
  const empty = picked.filter((l) => !series.some((x) => x.key === l.line));
  return (
    <>
      <RateChart series={series} title={(step) => `${title} · เปรียบเทียบ %Defect rate ${step} แยกตามไลน์`} empty="ไม่มีข้อมูลของไลน์ที่เลือกในช่วงนี้" />
      {!!series.length && !!empty.length && <div className="mt-1 text-xs text-muted">ไม่มีข้อมูลในช่วงนี้: {empty.map((l) => l.label).join(', ')}</div>}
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
            <LinePicker lines={opts?.lines ?? []} picked={picked.map((l) => l.line)} onChange={(v) => pick('line', v.length ? v.join(',') : '-')} disabled={!opts} />
          </label>
          <label className="text-xs font-medium text-muted">ตั้งแต่<TextInput type="date" value={shownFrom} onChange={(e) => setPeriod(e.target.value, to || shownTo)} className="mt-1 block h-10 w-full text-base sm:w-44" /></label>
          <label className="text-xs font-medium text-muted">ถึง<TextInput type="date" value={shownTo} onChange={(e) => setPeriod(from || shownFrom, e.target.value)} className="mt-1 block h-10 w-full text-base sm:w-44" /></label>
          <Button loading={busy} onClick={() => void load()} className="col-span-2 h-10 sm:col-span-1">ดึงข้อมูล</Button>
        </div>
      </section>

      <section className="rounded-2xl border border-line bg-surface p-3">
        {/* two lines or more ticked: one coloured line each; else LNW / Over NW / Total Defect of the rows chosen — the same chart style */}
        {several ? (res?.byLine && (res.lines?.join(',') ?? '') === pickedKey
          ? <CompareChart key={`${customer?.key}|${pickedKey}|${res.from}|${res.to}`} sum={res.byLine} picked={picked} title={customer?.label ?? 'ทุกลูกค้า'} />
          : <div className="grid h-80 place-items-center text-sm text-muted">{busy ? 'กำลังโหลด…' : ''}</div>)
          : <DefectChart key={`${customer?.key}|${pickedKey}|${res?.from}|${res?.to}`} rows={rows} title={title} />}
        {!!picked.length && !!res?.noLine && <div className="mt-1 text-xs text-amber-700">มี {res.noLine.toLocaleString()} แถวในช่วงนี้ที่ช่อง Line ว่างหรือไม่ใช่ Cup1–Cup11 — ไม่ได้นับในไลน์ใด (ยังนับในกราฟของลูกค้านั้น) · แก้ช่อง Line ในไฟล์ลูกค้าให้เป็นเลขไลน์</div>}
        {!busy && !!res?.span && (rows.length
          ? <div className="mt-2 text-xs text-muted">ข้อมูลที่กรอกไว้ทั้งหมด{picked.length ? ` ของ ${linesLabel}` : ''}: <b>{dmy(res.span.first)} – {dmy(res.span.last)}</b> ({res.span.rows.toLocaleString()} แถว)</div>
          : <div className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">ไม่มีข้อมูลในช่วง {dmy(shownFrom)} – {dmy(shownTo)} · ข้อมูลที่กรอกไว้อยู่ช่วง <b>{dmy(res.span.first)} – {dmy(res.span.last)}</b> ({res.span.rows.toLocaleString()} แถว) <button type="button" className="ml-1 font-medium text-primary underline" onClick={() => { const [x, y] = spanPeriod(res.span!); setFrom(x); setTo(y); }}>ดูช่วงนี้</button></div>)}
        {!!res?.span?.future && <div className="mt-1 text-xs text-red-700">มี {res.span.future.toLocaleString()} แถวที่ช่อง Date เป็นวันในอนาคต (ล่าสุด {dmy(res.span.last)}) — น่าจะพิมพ์ปีผิด ตรวจช่อง Date ในไฟล์</div>}
        {!!res?.missing?.length && <div className="mt-1 text-xs text-amber-700">ไม่พบไฟล์ {res.missing.join(', ')} — ข้อมูลของลูกค้าเหล่านี้ไม่ได้นับ</div>}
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
            {!data.length && <tr><td colSpan={10} className="p-4 text-center text-muted">{busy || !opts ? 'กำลังโหลด…' : err ? <span className="font-medium text-red-700">ดึงข้อมูลไม่สำเร็จ — {/50[234]/.test(err) ? 'เชื่อมต่อ server ไม่ได้ชั่วคราว (server อาจกำลังเริ่มใหม่) ลองกด "ดึงข้อมูล" อีกครั้ง' : err}</span> : res?.span ? 'ไม่มีข้อมูลในช่วงที่เลือก — ดูช่วงที่มีข้อมูลใต้กราฟ' : customer ? `ไม่พบข้อมูลในช่วงนี้ — กรอกข้อมูลในไฟล์ ${customer.fileName}` : `ไม่พบข้อมูลของ ${linesLabel} ในช่วงนี้ — ช่อง Line ในไฟล์ลูกค้าต้องเป็นเลขไลน์ เช่น ${picked[0]?.line ?? '1'} หรือ ${picked[0]?.label ?? 'Cup1'}`}</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted">
        Total Defect = LNW + OVF · %LNW = LNW ÷ {baseName} · %Over NW = OVF ÷ {baseName} · %Defect rate = Total Defect ÷ {baseName} · PPM = Total Defect ÷ {baseName} × 1,000,000 · เส้นประสีน้ำเงิน = Base Line 0.2% (%Defect rate ที่เกินเส้นแสดงเป็นสีแดง) · แถวสีเหลือง = วันล่าสุด · ลูกศร = เทียบ %Defect rate กับวันก่อนหน้า
        {customer && picked.length ? ` · แถวในไฟล์ ${customer.label} ที่ช่อง Line เป็น ${linesLabel}${several ? ' (ตารางรายวันรวมไลน์ที่เลือก)' : ''}` : customer ? ` · ทุกแถวในไฟล์ ${customer.label} (ทุกไลน์ ทุก Code/กะ) รวมรายวัน` : picked.length ? ` · แถวที่ช่อง Line เป็น ${linesLabel} จากไฟล์ของทุกลูกค้า รวมรายวัน` : ''}
        {several ? ' · ติกไลน์ผลิต 2 ไลน์ขึ้นไป = กราฟเปรียบเทียบ %Defect rate ไลน์ละสี (ชี้ที่ชื่อไลน์ใต้กราฟเพื่อดูเส้นนั้นชัดขึ้น)' : ''}
      </p>
    </div>
  );
}
