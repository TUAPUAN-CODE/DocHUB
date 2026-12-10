import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, FileSpreadsheet, TrendingDown } from 'lucide-react';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { apiError, get } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { TextInput } from '@/components/ui/Inputs';
import { PageHeader } from '@/components/ui/misc';
import { cn } from '@/lib/cn';
import { toast } from '@/store/ui';

interface Day { day: string; pd: number; lnw: number; ovf: number; records: number }

const MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const longDate = (s: string) => `${+s.slice(8)} ${MONTHS[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}`;
const shortDate = (s: string) => `${+s.slice(8)}/${+s.slice(5, 7)}`;
const pct = (n: number | null) => (n === null ? '–' : `${(n * 100).toFixed(3)}%`);
const ppm = (n: number | null) => (n === null ? '–' : n.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
const startDefault = () => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return iso(d); };

/** Defect Rate (LNW, OVF) of Cup 2 — the rows typed into the file "Defect Rate (LNW, OVF) Cup2", added up per day: line chart + table (same design as Cup 3). */
export default function DefectRateCup2Page() {
  const [from, setFrom] = useState(startDefault());
  const [to, setTo] = useState(iso(new Date()));
  const [rows, setRows] = useState<Day[]>([]);
  const [fileId, setFileId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const r = await get<{ rows: Day[]; fileId: string }>('/defect-rate-cup2', { from, to });
      setRows(r.rows);
      setFileId(r.fileId);
    } catch (e) { toast.error(apiError(e).message, 'ดึงข้อมูลไม่สำเร็จ'); } finally { setBusy(false); }
  }, [from, to]);
  useEffect(() => { void load(); }, [load]);

  const data = useMemo(() => rows.map((r) => {
    const total = r.lnw + r.ovf;
    const rate = (n: number) => (r.pd > 0 ? n / r.pd : null);
    return { ...r, total, pLnw: rate(r.lnw), pOvf: rate(r.ovf), pTotal: rate(total), ppm: r.pd > 0 ? (total / r.pd) * 1_000_000 : null };
  }), [rows]);

  const chart = data.map((d) => ({ date: shortDate(d.day), 'LNW': d.pLnw === null ? null : +(d.pLnw * 100).toFixed(3), 'Over NW': d.pOvf === null ? null : +(d.pOvf * 100).toFixed(3), 'Total Defect': d.pTotal === null ? null : +(d.pTotal * 100).toFixed(3) }));
  const th = 'border border-line p-2 text-center font-semibold text-ink';

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <PageHeader
        icon={<TrendingDown />}
        title="Defect Rate (LNW, OVF) Cup2"
        subtitle="Cup 2 · LNW = ชั่งต่ำกว่าน้ำหนักบนฉลาก · OVF = ชั่งเกินน้ำหนักสูงสุด (รวมรายวันจากไฟล์ที่ QC กรอก)"
        actions={fileId && <Link to={`/files/${fileId}`} className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-sm font-medium hover:bg-primary/10"><FileSpreadsheet className="h-4 w-4" />เปิดไฟล์กรอกข้อมูล</Link>}
      />
      <section className="flex flex-wrap items-end gap-3 rounded-2xl border border-line bg-surface p-4">
        <label className="text-xs text-muted">ตั้งแต่<TextInput type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="mt-0.5 block text-base" /></label>
        <label className="text-xs text-muted">ถึง<TextInput type="date" value={to} onChange={(e) => setTo(e.target.value)} className="mt-0.5 block text-base" /></label>
        <Button loading={busy} onClick={() => void load()}>ดึงข้อมูล</Button>
      </section>

      <section className="rounded-2xl border border-line bg-surface p-3">
        <div className="mb-1 text-sm font-medium">Defect Rate รายวัน (% ของ PD Quantity)</div>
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
        {data.some((d) => d.pd === 0) && <div className="mt-1 text-xs text-amber-700">บางวันไม่มี PD Quantity ในไฟล์ จึงไม่มีจุดของวันนั้นในกราฟ — กรอก PD Quantity ของวันนั้นให้ครบ</div>}
      </section>

      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr>
              <th className={cn(th, 'bg-sky-100')}>Date</th>
              <th className={cn(th, 'bg-slate-300')}>PD Quantity</th>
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
                  <td className="border border-line p-2 text-center tabular-nums">{d.pd.toLocaleString()}</td>
                  <td className="border border-line p-2 text-center tabular-nums">{d.lnw.toLocaleString()}</td>
                  <td className="border border-line p-2 text-center tabular-nums">{d.ovf.toLocaleString()}</td>
                  <td className="border border-line bg-emerald-300/70 p-2 text-center tabular-nums">{d.total.toLocaleString()}</td>
                  <td className="border border-line p-2 text-center tabular-nums">{ppm(d.ppm)}</td>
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
            {!data.length && <tr><td colSpan={10} className="p-4 text-center text-muted">{busy ? 'กำลังโหลด…' : 'ไม่พบข้อมูลในช่วงนี้ — กรอกข้อมูลในไฟล์ Defect Rate (LNW, OVF) Cup2'}</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted">รวมทุกแถวของวันเดียวกันในไฟล์ (ทุกลูกค้า/Code/กะ) · Total Defect = LNW + OVF · %LNW = LNW ÷ PD Quantity · %Over NW = OVF ÷ PD Quantity · %Defect rate = Total Defect ÷ PD Quantity · PPM = Total Defect ÷ PD Quantity × 1,000,000 · แถวสีเหลือง = วันล่าสุด · ลูกศร = เทียบ %Defect rate กับวันก่อนหน้า</p>
    </div>
  );
}
