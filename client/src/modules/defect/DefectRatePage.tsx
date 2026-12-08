import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, TrendingDown } from 'lucide-react';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { apiError, get } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Segmented, TextInput } from '@/components/ui/Inputs';
import { PageHeader } from '@/components/ui/misc';
import { cn } from '@/lib/cn';
import { toast } from '@/store/ui';

interface Day { day: string; pd: number; lnw: number; ovf: number; readings: number }
type Basis = 'pd' | 'readings';

const MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const longDate = (s: string) => `${+s.slice(8)} ${MONTHS[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}`;
const shortDate = (s: string) => `${+s.slice(8)}/${+s.slice(5, 7)}`;
const pct = (n: number | null) => (n === null ? '–' : `${(n * 100).toFixed(3)}%`);
const startDefault = () => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return iso(d); };

/** Defect Rate (LNW, OVF) of Cup 3 — Mars customers: line chart + table (design of the QC sheet). */
export default function DefectRatePage() {
  const [from, setFrom] = useState(startDefault());
  const [to, setTo] = useState(iso(new Date()));
  const [basis, setBasis] = useState<Basis>('readings');
  const [rows, setRows] = useState<Day[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    try { setRows((await get<{ rows: Day[] }>('/defect-rate', { from, to })).rows); }
    catch (e) { toast.error(apiError(e).message, 'ดึงข้อมูลไม่สำเร็จ'); } finally { setBusy(false); }
  }, [from, to]);
  useEffect(() => { void load(); }, [load]);

  const data = useMemo(() => rows.map((r) => {
    const base = basis === 'pd' ? r.pd : r.readings;
    const total = r.lnw + r.ovf;
    const rate = (n: number) => (base > 0 ? n / base : null);
    return { ...r, base, total, pLnw: rate(r.lnw), pOvf: rate(r.ovf), pTotal: rate(total) };
  }), [rows, basis]);

  const chart = data.map((d) => ({ date: shortDate(d.day), 'LNW': d.pLnw === null ? null : +(d.pLnw * 100).toFixed(3), 'Over NW': d.pOvf === null ? null : +(d.pOvf * 100).toFixed(3), 'Total Defect': d.pTotal === null ? null : +(d.pTotal * 100).toFixed(3) }));
  const baseName = basis === 'pd' ? 'PD Quantity' : 'จำนวนที่สุ่ม';
  const noPd = basis === 'pd' && data.some((d) => d.base === 0);
  const th = 'border border-line p-2 text-center font-semibold text-ink';

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <PageHeader icon={<TrendingDown />} title="Defect Rate (LNW, OVF) Cup3" subtitle="Cup 3 · ลูกค้า Mars — LNW = ชั่งต่ำกว่าน้ำหนักบนฉลาก · OVF = ชั่งเกินน้ำหนักสูงสุด (อ่านจากฐานเครื่องชั่ง)" />
      <section className="flex flex-wrap items-end gap-3 rounded-2xl border border-line bg-surface p-4">
        <label className="text-xs text-muted">ตั้งแต่<TextInput type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="mt-0.5 block text-base" /></label>
        <label className="text-xs text-muted">ถึง<TextInput type="date" value={to} onChange={(e) => setTo(e.target.value)} className="mt-0.5 block text-base" /></label>
        <div className="text-xs text-muted">คิด % จาก<div className="mt-0.5"><Segmented value={basis} onChange={setBasis} options={[{ value: 'readings', label: 'จำนวนที่สุ่ม' }, { value: 'pd', label: 'PD Quantity' }]} /></div></div>
        <Button loading={busy} onClick={() => void load()}>ดึงข้อมูล</Button>
      </section>

      <section className="rounded-2xl border border-line bg-surface p-3">
        <div className="mb-1 text-sm font-medium">Defect Rate รายวัน (% ของ {baseName})</div>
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
            </LineChart>
          </ResponsiveContainer>
        </div>
        {noPd && <div className="mt-1 text-xs text-amber-700">บางวันไม่มี PD Quantity ในฐาน (ใบสั่งผลิตบางใบไม่ได้กรอกจำนวน) จึงไม่มีจุดของวันนั้น — เลือก "จำนวนที่สุ่ม" เพื่อดูครบทุกวัน</div>}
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
                  <td className="border border-line p-2 text-center tabular-nums">{pct(d.pLnw)}</td>
                  <td className="border border-line p-2 text-center tabular-nums">{pct(d.pOvf)}</td>
                  <td className="border border-line p-2 text-center font-medium tabular-nums">{pct(d.pTotal)}</td>
                  <td className="border border-line p-2 text-center">
                    {trend < 0 && <ArrowDown className="mx-auto h-5 w-5 text-emerald-600" aria-label="ลดลง" />}
                    {trend > 0 && <ArrowUp className="mx-auto h-5 w-5 text-red-600" aria-label="เพิ่มขึ้น" />}
                  </td>
                </tr>
              );
            })}
            {!data.length && <tr><td colSpan={9} className="p-4 text-center text-muted">{busy ? 'กำลังโหลด…' : 'ไม่พบข้อมูลในช่วงนี้'}</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted">%LNW = LNW ÷ จำนวนที่สุ่ม · %Over NW = OVF ÷ จำนวนที่สุ่ม · %Defect rate = (LNW + OVF) ÷ จำนวนที่สุ่ม · จำนวนที่สุ่ม = จำนวนครั้งที่ QC ชั่ง · PD Quantity (ถ้าเลือก) นับครั้งเดียวในวันที่ใบสั่งผลิตถูกชั่งเป็นครั้งแรก · แถวสีเหลือง = วันล่าสุด · ลูกศร = เทียบ %Defect rate กับวันก่อนหน้า</p>
    </div>
  );
}
