import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowDown, ArrowUp, FileSpreadsheet, TrendingDown } from 'lucide-react';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { apiError, get } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Segmented, TextInput } from '@/components/ui/Inputs';
import { PageHeader } from '@/components/ui/misc';
import { cn } from '@/lib/cn';
import { toast } from '@/store/ui';

type Cup = '2' | '3' | '9';
type Basis = 'pd' | 'readings';
type Src = 'db' | 'entered' | 'both';
interface Day { day: string; pd: number; lnw: number; ovf: number; readings: number; src: Src }
interface Result { rows: Day[]; fileId: string | null; sheetId: string | null; db: 'ok' | 'off' | 'error' | 'none'; dbMessage: string | null }

const CUPS: { value: Cup; label: string }[] = [{ value: '2', label: 'Cup2' }, { value: '3', label: 'Cup3' }, { value: '9', label: 'Cup9' }];
/** the target line drawn on every chart (% of the base) */
const BASE_LINE = 0.2;
const SRC_LABEL: Record<Src, string> = { db: 'ฐานเครื่องชั่ง', entered: 'กรอกในตาราง', both: 'ฐาน + ตาราง' };

const MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const longDate = (s: string) => `${+s.slice(8)} ${MONTHS[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}`;
const shortDate = (s: string) => `${+s.slice(8)}/${+s.slice(5, 7)}`;
const pct = (n: number | null) => (n === null ? '–' : `${(n * 100).toFixed(3)}%`);
const ppm = (n: number | null) => (n === null ? '–' : n.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
const startDefault = () => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return iso(d); };

/**
 * Defect Rate (LNW, OVF) of Cup 2 / Cup 3 / Cup 9 in one dashboard (switch buttons): line chart + table, with the Base Line 0.2% on the chart.
 * Cup 2 / 9 = the rows typed into their sheet of the file "Defect Rate (LNW, OVF)", added up per day.
 * Cup 3 = the scale database + the rows typed into its sheet.
 */
export default function DefectRatePage() {
  const [sp, setSp] = useSearchParams();
  const cup: Cup = sp.get('cup') === '2' ? '2' : sp.get('cup') === '9' ? '9' : '3';
  const [from, setFrom] = useState(startDefault());
  const [to, setTo] = useState(iso(new Date()));
  const [basis, setBasis] = useState<Basis>('readings');
  const [res, setRes] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    try { setRes(await get<Result>('/defect-rate', { cup, from, to })); }
    catch (e) { setRes(null); toast.error(apiError(e).message, 'ดึงข้อมูลไม่สำเร็จ'); } finally { setBusy(false); }
  }, [cup, from, to]);
  useEffect(() => { void load(); }, [load]);

  const rows = res?.rows ?? [];
  // only Cup 3 has a second base (the sampled count from the scale database); typed rows have PD Quantity only
  const useBasis: Basis = cup === '3' ? basis : 'pd';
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
  const showSrc = cup === '3';
  const th = 'border border-line p-2 text-center font-semibold text-ink';
  const fileLink = res?.fileId ? `/files/${res.fileId}${res.sheetId ? `?sheet=${res.sheetId}` : ''}` : null;
  const setCup = (c: Cup) => setSp((p) => { const n = new URLSearchParams(p); n.set('cup', c); return n; }, { replace: true });
  const cols = 9 + (showSrc ? 1 : 0);

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <PageHeader
        icon={<TrendingDown />}
        title="Defect Rate (LNW, OVF)"
        subtitle={`Base Line 0.2% · Cup ${cup} — LNW = ชั่งต่ำกว่าน้ำหนักบนฉลาก · OVF = ชั่งเกินน้ำหนักสูงสุด ${cup === '3' ? '(ฐานเครื่องชั่ง + ตารางที่ QC กรอก)' : '(รวมรายวันจากตารางที่ QC กรอก)'}`}
        actions={fileLink && <Link to={fileLink} className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-sm font-medium hover:bg-primary/10"><FileSpreadsheet className="h-4 w-4" />เปิดตารางกรอกข้อมูล Cup{cup}</Link>}
      />
      <section className="flex flex-wrap items-end gap-3 rounded-2xl border border-line bg-surface p-4">
        <div className="text-xs text-muted">แสดง<div className="mt-0.5"><Segmented value={cup} onChange={setCup} options={CUPS} /></div></div>
        <label className="text-xs text-muted">ตั้งแต่<TextInput type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="mt-0.5 block text-base" /></label>
        <label className="text-xs text-muted">ถึง<TextInput type="date" value={to} onChange={(e) => setTo(e.target.value)} className="mt-0.5 block text-base" /></label>
        {cup === '3' && <div className="text-xs text-muted">คิด % จาก<div className="mt-0.5"><Segmented value={basis} onChange={setBasis} options={[{ value: 'readings', label: 'จำนวนที่สุ่ม' }, { value: 'pd', label: 'PD Quantity' }]} /></div></div>}
        <Button loading={busy} onClick={() => void load()}>ดึงข้อมูล</Button>
      </section>
      {res?.dbMessage && <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800">{res.dbMessage}</div>}

      <section className="rounded-2xl border border-line bg-surface p-3">
        <div className="mb-1 text-sm font-medium">Cup{cup} · Defect Rate รายวัน (% ของ {baseName})</div>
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
        {noBase && <div className="mt-1 text-xs text-amber-700">บางวันไม่มี {baseName} จึงไม่มีจุดของวันนั้นในกราฟ{cup === '3' ? ' — เลือก "จำนวนที่สุ่ม" เพื่อดูครบทุกวัน' : ' — กรอก PD Quantity ของวันนั้นให้ครบ'}</div>}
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
              {showSrc && <th className={cn(th, 'bg-slate-100')}>ที่มา</th>}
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
                  {showSrc && <td className="border border-line p-2 text-center text-xs text-muted">{SRC_LABEL[d.src]}</td>}
                  <td className="border border-line p-2 text-center">
                    {trend < 0 && <ArrowDown className="mx-auto h-5 w-5 text-emerald-600" aria-label="ลดลง" />}
                    {trend > 0 && <ArrowUp className="mx-auto h-5 w-5 text-red-600" aria-label="เพิ่มขึ้น" />}
                  </td>
                </tr>
              );
            })}
            {!data.length && <tr><td colSpan={cols + 1} className="p-4 text-center text-muted">{busy ? 'กำลังโหลด…' : `ไม่พบข้อมูลในช่วงนี้ — กรอกข้อมูลในไฟล์ Defect Rate (LNW, OVF) แท็บ Cup${cup}`}</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted">
        Total Defect = LNW + OVF · %LNW = LNW ÷ {baseName} · %Over NW = OVF ÷ {baseName} · %Defect rate = Total Defect ÷ {baseName} · PPM = Total Defect ÷ {baseName} × 1,000,000 · เส้นประสีน้ำเงิน = Base Line 0.2% (%Defect rate ที่เกินเส้นแสดงเป็นสีแดง) · แถวสีเหลือง = วันล่าสุด · ลูกศร = เทียบ %Defect rate กับวันก่อนหน้า
        {cup === '3' ? ' · Cup3 รวมข้อมูลจากฐานเครื่องชั่งกับแถวที่กรอกในตาราง (วันที่ซ้ำกันบวกรวมกัน; แถวที่กรอกใช้ PD Quantity เป็นฐานทั้งสองแบบ) · PD Quantity จากฐานนับครั้งเดียวในวันที่ใบสั่งผลิตถูกชั่งเป็นครั้งแรก' : ' · รวมทุกแถวของวันเดียวกัน (ทุกลูกค้า/Code/กะ)'}
      </p>
    </div>
  );
}
