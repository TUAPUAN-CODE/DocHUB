import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowDown, ArrowUp, FileSpreadsheet, TrendingDown } from 'lucide-react';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { apiError, get, http } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Segmented, TextInput } from '@/components/ui/Inputs';
import { PageHeader } from '@/components/ui/misc';
import { cn } from '@/lib/cn';
import { toast } from '@/store/ui';

type Basis = 'pd' | 'readings';
interface Day { day: string; pd: number; lnw: number; ovf: number; readings: number }
interface Result { rows: Day[]; fileId: string | null; sheetId: string | null; source: 'db' | 'entered'; unassigned: number }
interface LineOpt { line: string; label: string; source: 'db' | 'entered'; fileName: string; main: boolean }
interface CustomerOpt { key: string; label: string; note: string; lines: LineOpt[] }
interface Options { customers: CustomerOpt[]; oldCup: Record<string, { customer: string; line: string }> }
/** the target line drawn on every chart (% of the base) */
const BASE_LINE = 0.2;

const MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const longDate = (s: string) => `${+s.slice(8)} ${MONTHS[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}`;
const shortDate = (s: string) => `${+s.slice(8)}/${+s.slice(5, 7)}`;
const pct = (n: number | null) => (n === null ? '–' : `${(n * 100).toFixed(3)}%`);
const ppm = (n: number | null) => (n === null ? '–' : n.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
const startDefault = () => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return iso(d); };

/**
 * Defect Rate (LNW, OVF) in one dashboard (switch buttons), line chart + table, with the Base Line 0.2% on the chart:
 *  pick a customer (buttons), then one of its production lines (dropdown). The list comes from the server (GET /defect-rate/options):
 *  a customer + line = the rows typed into the line's sheet (file "Defect Rate (LNW, OVF) CupN") whose column ลูกค้า is that customer, added up per day
 *  (the server sorts the rows out); Appetizer + Cup3 = the scale database only.
 */
export default function DefectRatePage() {
  const [sp, setSp] = useSearchParams();
  const [opts, setOpts] = useState<Options | null>(null);
  const [from, setFrom] = useState(startDefault());
  const [to, setTo] = useState(iso(new Date()));
  const [basis, setBasis] = useState<Basis>('readings');
  const [res, setRes] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    get<Options>('/defect-rate/options').then(setOpts).catch((e) => toast.error(apiError(e).message, 'โหลดรายชื่อลูกค้าไม่สำเร็จ'));
  }, []);

  // ?customer=soup&line=2 (an old link ?cup=2 | 3 | 3wh | 9 | 10 | 11 is turned into one)
  const old = opts && sp.get('cup') ? opts.oldCup[sp.get('cup')!] : undefined;
  const customer = opts?.customers.find((c) => c.key === (sp.get('customer') ?? old?.customer)) ?? opts?.customers[0];
  const lineOpt = customer?.lines.find((l) => l.line === (sp.get('line') ?? old?.line)) ?? customer?.lines[0];
  const line = lineOpt?.line;
  const scale = lineOpt?.source === 'db';
  const title = customer && lineOpt ? `${customer.label} · ${lineOpt.label}` : '';
  const go = useCallback((c: string, l: string) => setSp((p) => { const n = new URLSearchParams(p); n.delete('cup'); n.set('customer', c); n.set('line', l); return n; }, { replace: true }), [setSp]);
  const setCustomer = (key: string) => {
    const c = opts?.customers.find((x) => x.key === key);
    if (c) go(key, c.lines.some((l) => l.line === line) ? line! : c.lines[0]?.line ?? '');
  };

  const load = useCallback(async () => {
    if (!customer || !line) return;
    setBusy(true);
    setErr(null);
    try { // a year of the scale database is read in several pieces: allow it more than the usual 60 s
      setRes((await http.get('/defect-rate', { params: { customer: customer.key, line, from, to }, timeout: 180_000 })).data.data as Result); }
    catch (e) { const m = apiError(e).message; setRes(null); setErr(m); toast.error(m, 'ดึงข้อมูลไม่สำเร็จ'); } finally { setBusy(false); }
  }, [customer?.key, line, from, to]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void load(); }, [load]);

  const rows = res?.rows ?? [];
  // only the scale database has a second base (the sampled count); typed rows have PD Quantity only
  const useBasis: Basis = scale ? basis : 'pd';
  const data = useMemo(() => rows.map((r) => {
    const base = useBasis === 'pd' ? r.pd : r.readings;
    const total = r.lnw + r.ovf;
    const rate = (n: number) => (base > 0 ? n / base : null);
    return { ...r, base, total, pLnw: rate(r.lnw), pOvf: rate(r.ovf), pTotal: rate(total), ppm: base > 0 ? (total / base) * 1_000_000 : null };
  }), [rows, useBasis]);

  const chart = data.map((d) => ({
    date: shortDate(d.day),
    'LNW': d.pLnw === null ? null : +(d.pLnw * 100).toFixed(3),
    'Over NW': d.pOvf === null ? null : +(d.pOvf * 100).toFixed(3),
    'Total Defect': d.pTotal === null ? null : +(d.pTotal * 100).toFixed(3),
    'Base Line 0.2%': BASE_LINE,
  }));
  const baseName = useBasis === 'pd' ? 'PD Quantity' : 'จำนวนที่สุ่ม';
  const noBase = data.some((d) => d.base === 0);
  const th = 'border border-line p-2 text-center font-semibold text-ink';
  const fileLink = res?.fileId ? `/files/${res.fileId}${res.sheetId ? `?sheet=${res.sheetId}` : ''}` : null;

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <PageHeader
        icon={<TrendingDown />}
        title="Defect Rate (LNW, OVF)"
        subtitle={`Base Line 0.2% · ${title}${customer?.note ? ` (${customer.note})` : ''} — LNW = ชั่งต่ำกว่าน้ำหนักบนฉลาก · OVF = ชั่งเกินน้ำหนักสูงสุด ${scale ? '(อ่านจากฐานเครื่องชั่ง)' : '(รวมรายวันจากตารางที่ QC กรอก)'}`}
        actions={fileLink && <Link to={fileLink} className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-sm font-medium hover:bg-primary/10"><FileSpreadsheet className="h-4 w-4" />เปิดตารางกรอกข้อมูล {lineOpt?.label}</Link>}
      />
      <section className="flex flex-wrap items-end gap-3 rounded-2xl border border-line bg-surface p-4">
        <div className="max-w-full text-xs text-muted">ลูกค้า (Customer)<div className="mt-0.5 max-w-full overflow-x-auto whitespace-nowrap">{opts ? <Segmented value={customer?.key ?? ''} onChange={setCustomer} options={opts.customers.map((c) => ({ value: c.key, label: c.label }))} /> : <span className="inline-block h-10" />}</div></div>
        <label className="text-xs text-muted">ไลน์ผลิต
          <select value={line ?? ''} onChange={(e) => customer && go(customer.key, e.target.value)} disabled={!customer} className="ds-input mt-0.5 block h-10 min-w-[7.5rem] pl-3 pr-3 text-base">
            {customer?.lines.map((l) => <option key={l.line} value={l.line}>{l.label}{l.source === 'db' ? ' (ฐานเครื่องชั่ง)' : ''}</option>)}
          </select>
        </label>
        <label className="text-xs text-muted">ตั้งแต่<TextInput type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="mt-0.5 block text-base" /></label>
        <label className="text-xs text-muted">ถึง<TextInput type="date" value={to} onChange={(e) => setTo(e.target.value)} className="mt-0.5 block text-base" /></label>
        {scale && <div className="text-xs text-muted">คิด % จาก<div className="mt-0.5"><Segmented value={basis} onChange={setBasis} options={[{ value: 'readings', label: 'จำนวนที่สุ่ม' }, { value: 'pd', label: 'PD Quantity' }]} /></div></div>}
        <Button loading={busy} onClick={() => void load()}>ดึงข้อมูล</Button>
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
        {!!res?.unassigned && <div className="mt-1 text-xs text-amber-700">ตาราง {lineOpt?.label} มี {res.unassigned.toLocaleString()} แถวในช่วงนี้ที่ช่อง "ลูกค้า" ไม่ระบุชื่อลูกค้า และไลน์นี้ยังไม่ได้กำหนดลูกค้าหลัก — แถวเหล่านี้ไม่ได้นับในกราฟของลูกค้าใด</div>}
        {noBase && <div className="mt-1 text-xs text-amber-700">บางวันไม่มี {baseName} จึงไม่มีจุดของวันนั้นในกราฟ{scale ? ' — เลือก "จำนวนที่สุ่ม" เพื่อดูครบทุกวัน' : ' — กรอก PD Quantity ของวันนั้นให้ครบ'}</div>}
      </section>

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
            {!data.length && <tr><td colSpan={10} className="p-4 text-center text-muted">{busy || !opts ? 'กำลังโหลด…' : err ? <span className="font-medium text-red-700">ดึงข้อมูลไม่สำเร็จ — {err}</span> : scale ? 'ไม่พบข้อมูลในช่วงนี้' : `ไม่พบข้อมูลในช่วงนี้ — กรอกข้อมูลในไฟล์ ${lineOpt?.fileName ?? ''}`}</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted">
        Total Defect = LNW + OVF · %LNW = LNW ÷ {baseName} · %Over NW = OVF ÷ {baseName} · %Defect rate = Total Defect ÷ {baseName} · PPM = Total Defect ÷ {baseName} × 1,000,000 · เส้นประสีน้ำเงิน = Base Line 0.2% (%Defect rate ที่เกินเส้นแสดงเป็นสีแดง) · แถวสีเหลือง = วันล่าสุด · ลูกศร = เทียบ %Defect rate กับวันก่อนหน้า
        {scale ? ' · ข้อมูลจากฐานเครื่องชั่งเท่านั้น (ไม่รวมตาราง Cup3 ที่ QC กรอก) · PD Quantity จากฐานนับครั้งเดียวในวันที่ใบสั่งผลิตถูกชั่งเป็นครั้งแรก' : ` · รวมแถวของวันเดียวกันในตาราง ${lineOpt?.label ?? ''} เฉพาะที่ช่อง "ลูกค้า" เป็น ${customer?.label ?? ''} (ทุก Code/กะ)${lineOpt?.main ? ` · แถวที่ช่องลูกค้าเขียนแค่ประเทศ (เช่น Mars EU) นับเป็น ${customer?.label} เพราะเป็นลูกค้าหลักของไลน์นี้` : ''}`}
      </p>
    </div>
  );
}
