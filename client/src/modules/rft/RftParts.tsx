import { useEffect, useMemo, useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { AlertTriangle, ChevronLeft, ChevronRight, FileSpreadsheet, Send } from 'lucide-react';
import { apiError } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Select, TextInput, Toggle } from '@/components/ui/Inputs';
import { downloadTableXlsx, XlsxCell, XlsxCol } from '@/lib/xlsxTable';
import { cn } from '@/lib/cn';
import { toast } from '@/store/ui';
import { AlertCfg, DetailRow, ParetoSource, Point, reportApi, RftReport, ShiftNrft, UncountedItem } from './api';
import { head, MultiSortToggle, Th, useSort } from './sortUtil';
import { RateChart, RateField } from './RateChart';
import { Card, num, pct } from './ui';

/** Excel button of a table: downloads what the table shows (its sort and filter) */
export function XlsxButton({ onClick, label = 'Excel' }: { onClick: () => void | Promise<void>; label?: string }) {
  const [busy, setBusy] = useState(false);
  return <Button size="sm" variant="secondary" loading={busy} icon={<FileSpreadsheet className="h-4 w-4" />} onClick={() => { setBusy(true); void Promise.resolve(onClick()).catch((e) => toast.error(apiError(e).message)).finally(() => setBusy(false)); }}>{label}</Button>;
}
export const exportXlsx = (file: string, sheet: string, cols: XlsxCol[], rows: XlsxCell[][], note?: string) => downloadTableXlsx(file, sheet, cols, rows, note);

// ------------------------------------------------------------------------------------------------ problems of a day
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (s: string, n: number) => { const d = new Date(`${s}T00:00:00`); d.setDate(d.getDate() + n); return iso(d); };
export const yesterday = () => addDays(iso(new Date()), -1);
const thDate = (s: string) => new Date(`${s}T00:00:00`).toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
const SRC: Record<ParetoSource, string> = { all: 'PD + ปิดฉลาก', pd: 'PD (IR LINE)', label: 'ปิดฉลาก', load: 'WH Load' };

/** the NRFT rows staff entered (IR logs) for one day — yesterday when the page opens; the date can be changed to look at any other day */
export function ProblemsTable() {
  const [date, setDate] = useState(yesterday());
  const [source, setSource] = useState<ParetoSource>('all');
  const [plant, setPlant] = useState(''); const [shift, setShift] = useState('');
  const [data, setData] = useState<{ count: number; qty: number; rows: DetailRow[]; truncated: boolean } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const s = useSort<'source' | 'irNo' | 'plant' | 'pkg' | 'line' | 'shift' | 'area' | 'problem' | 'qty'>('qty', -1);
  useEffect(() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    let live = true;
    setData(null); setErr(null);
    reportApi.problems({ from: date, source, plant, shift }).then((r) => live && setData(r)).catch((e) => live && setErr(apiError(e).message));
    return () => { live = false; };
  }, [date, source, plant, shift]);
  const rows = useMemo(() => [...(data?.rows ?? [])].sort(s.cmp<DetailRow>((r, k) => r[k] as string | number | null)), [data, s.sorts]); // eslint-disable-line react-hooks/exhaustive-deps
  const today = iso(new Date());
  const cols: XlsxCol[] = [{ header: 'วันที่', fmt: 'date' }, { header: 'แหล่ง' }, { header: 'หมายเลข IR' }, { header: 'โรง' }, { header: 'PKG' }, { header: 'ไลน์' }, { header: 'กะ' }, { header: 'จุดตรวจสอบ' }, { header: 'ปัญหา', width: 36 }, { header: 'รายละเอียด', width: 48 }, { header: 'จำนวน NRFT', fmt: 'int' }];
  return (
    <Card pad={false} title={`ตารางปัญหา · ${thDate(date)}`} sub={date === yesterday() ? 'เมื่อวาน — เลือกวันที่อื่นเพื่อดูย้อนหลัง' : 'เลือกวันที่เพื่อดูรายการ IR ของวันนั้น'}
      right={<div className="flex flex-wrap items-end gap-2">
        <div className="flex items-end gap-1">
          <Button size="sm" variant="secondary" aria-label="วันก่อนหน้า" onClick={() => setDate(addDays(date, -1))}><ChevronLeft className="h-4 w-4" /></Button>
          <label className="text-xs text-muted">วันที่<TextInput type="date" max={today} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="mt-0.5 block w-40 text-base" /></label>
          <Button size="sm" variant="secondary" aria-label="วันถัดไป" disabled={date >= today} onClick={() => setDate(addDays(date, 1))}><ChevronRight className="h-4 w-4" /></Button>
          <Button size="sm" variant="secondary" onClick={() => setDate(yesterday())}>เมื่อวาน</Button>
        </div>
        <label className="text-xs text-muted">ข้อมูล<Select value={source} onChange={(e) => setSource(e.target.value as ParetoSource)} className="mt-0.5 block text-base">{(Object.keys(SRC) as ParetoSource[]).map((k) => <option key={k} value={k}>{SRC[k]}</option>)}</Select></label>
        <label className="text-xs text-muted">โรง<Select value={plant} onChange={(e) => setPlant(e.target.value)} className="mt-0.5 block text-base"><option value="">ทุกโรง</option><option>PF1</option><option>PF2</option></Select></label>
        <label className="text-xs text-muted">กะ<Select value={shift} onChange={(e) => setShift(e.target.value)} className="mt-0.5 block text-base"><option value="">ทุกกะ</option><option>DS</option><option>NS</option></Select></label>
        <MultiSortToggle s={s} />
        <XlsxButton onClick={() => exportXlsx(`RFT_problems_${date}`, `ปัญหา ${date}`, cols, rows.map((r) => [r.date, r.source, r.irNo, r.plant, r.pkg, r.line, r.shift, r.area, r.problem, r.detail, r.qty]), `ตารางปัญหา NRFT ${date} · ${SRC[source]}${plant ? ` · ${plant}` : ''}${shift ? ` · ${shift}` : ''}`)} />
      </div>}>
      {err ? <div className="flex items-center gap-2 p-4 text-sm text-red-700"><AlertTriangle className="h-4 w-4" />โหลดไม่สำเร็จ: {err}</div>
        : !data ? <div className="p-4 text-sm text-muted">กำลังโหลด…</div> : (
          <>
            <div className="border-b border-line/60 px-4 py-2 text-sm"><b>{data.count.toLocaleString()}</b> รายการ · NRFT รวม <b>{num(data.qty)}</b>{data.truncated && <span className="ml-2 text-xs text-amber-700">แสดง 2,000 รายการแรก</span>}</div>
            <div className="max-h-[420px] overflow-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0"><tr className={head}>
                  <Th k="source" s={s}>แหล่ง</Th><Th k="irNo" s={s}>หมายเลข IR</Th><Th k="plant" s={s}>โรง</Th><Th k="pkg" s={s}>PKG</Th><Th k="line" s={s}>ไลน์</Th><Th k="shift" s={s}>กะ</Th><Th k="area" s={s}>จุดตรวจสอบ</Th><Th k="problem" s={s}>ปัญหา</Th><th className="p-2 font-medium">รายละเอียด</th><Th k="qty" s={s} right>จำนวน</Th>
                </tr></thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i} className="border-b border-line/50 align-top"><td className="p-2">{r.source}</td><td className="whitespace-nowrap p-2">{r.irNo}</td><td className="p-2">{r.plant}</td><td className="p-2">{r.pkg}</td><td className="whitespace-nowrap p-2">{r.line}</td><td className="p-2">{r.shift}</td><td className="p-2">{r.area}</td><td className="p-2">{r.problem}</td><td className="max-w-md p-2 text-xs text-muted">{r.detail}</td><td className="p-2 text-right font-medium tabular-nums">{num(r.qty)}</td></tr>
                  ))}
                  {!rows.length && <tr><td colSpan={10} className="p-4 text-muted">ไม่มี NRFT ในวันที่เลือก — ลองเลือกวันอื่น หรือเปลี่ยนแหล่งข้อมูล</td></tr>}
                </tbody>
              </table>
            </div>
          </>
        )}
    </Card>
  );
}

// ------------------------------------------------------------------------------------------------ NRFT by shift
const SHIFT_COLOR: Record<string, string> = { DS: '#F59E0B', NS: '#4F46E5', 'ไม่ระบุ': '#94A3B8' };
const SHIFT_NAME: Record<string, string> = { DS: 'กะเช้า (DS)', NS: 'กะดึก (NS)', 'ไม่ระบุ': 'ไม่ระบุกะ' };

/** which shift causes the most NRFT in the period (a pie + a card) */
export function ShiftSplit({ data, period, title = 'NRFT แยกตามกะ' }: { data: ShiftNrft[] | undefined; period: string; title?: string }) {
  const items = (data ?? []).filter((x) => x.nrftTotal > 0);
  const total = items.reduce((a, x) => a + x.nrftTotal, 0);
  const top = [...items].sort((a, b) => b.nrftTotal - a.nrftTotal)[0];
  return (
    <Card title={`${title} · ${period}`} sub="NRFT PD + ปิดฉลาก (กะผลิตของ IR LINE · กะที่ออกรายงานของ ปิดฉลาก)">
      {!total ? <div className="text-sm text-muted">ไม่มี NRFT ในช่วงนี้</div> : (
        <div className="grid items-center gap-3 sm:grid-cols-2">
          <div className="h-52">
            <ResponsiveContainer>
              <PieChart>
                <Pie data={items} dataKey="nrftTotal" nameKey="shift" innerRadius="48%" outerRadius="85%" paddingAngle={2} label={(p) => `${((p.value / total) * 100).toFixed(0)}%`}>
                  {items.map((x) => <Cell key={x.shift} fill={SHIFT_COLOR[x.shift]} />)}
                </Pie>
                <Tooltip formatter={(v: number, n: string) => [num(v), SHIFT_NAME[n] ?? n]} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-2">
            {top && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                <div className="text-xs text-amber-800">กะที่มี NRFT มากที่สุด</div>
                <div className="text-xl font-semibold text-amber-900">{SHIFT_NAME[top.shift]} <span className="text-base font-medium">{((top.nrftTotal / total) * 100).toFixed(1)}%</span></div>
                <div className="text-xs text-amber-800">{num(top.nrftTotal)} จาก {num(total)}</div>
              </div>
            )}
            <ul className="space-y-1 text-sm">
              {items.map((x) => (
                <li key={x.shift} className="flex items-center gap-2"><span className="h-3 w-3 rounded-sm" style={{ background: SHIFT_COLOR[x.shift] }} /><span className="min-w-0 flex-1">{SHIFT_NAME[x.shift]}</span><span className="tabular-nums">{num(x.nrftTotal)}</span><span className="w-12 text-right text-xs text-muted">{((x.nrftTotal / total) * 100).toFixed(1)}%</span></li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </Card>
  );
}

// ------------------------------------------------------------------------------------------------ container types: choose + sort
const ALL_PKGS = ['Can', 'Cup', 'Pouch', 'Spout', 'Sachet'] as const;
type PkgSort = 'name' | 'rftAsc' | 'rftDesc' | 'nrftDesc' | 'prodDesc';
const PKG_SORTS: { key: PkgSort; label: string }[] = [
  { key: 'name', label: 'ชื่อ A→Z' }, { key: 'rftAsc', label: '%RFT ต่ำ → สูง (ปัญหาก่อน)' }, { key: 'rftDesc', label: '%RFT สูง → ต่ำ' }, { key: 'nrftDesc', label: 'NRFT มาก → น้อย' }, { key: 'prodDesc', label: 'ยอดผลิต มาก → น้อย' },
];

/** the container types on one chart: pick which ones to show, sort them, and see the ranking as a table */
export function PkgCompare({ rep, series, targetOf, field, each, period, height }: { rep: RftReport; series: (k: string) => Point[]; targetOf: (k: string) => number; field: RateField; each: string; period: string; height: number }) {
  const [chosen, setChosen] = useState<string[]>([...ALL_PKGS]);
  const [sort, setSort] = useState<PkgSort>('name');
  const list = useMemo(() => {
    const k = (n: string) => rep.kpi[n];
    const val = (n: string) => (field === 'rftPdPct' ? k(n)?.rftPdPct : k(n)?.rftPct) ?? null;
    const by: Record<PkgSort, (a: string, b: string) => number> = {
      name: (a, b) => a.localeCompare(b),
      rftAsc: (a, b) => (val(a) ?? 9) - (val(b) ?? 9), rftDesc: (a, b) => (val(b) ?? -1) - (val(a) ?? -1),
      nrftDesc: (a, b) => (k(b)?.nrftTotal ?? 0) - (k(a)?.nrftTotal ?? 0), prodDesc: (a, b) => (k(b)?.production ?? 0) - (k(a)?.production ?? 0),
    };
    return ALL_PKGS.filter((p) => chosen.includes(p)).sort(by[sort]);
  }, [rep, chosen, sort, field]);
  const toggle = (p: string) => setChosen((c) => (c.includes(p) ? c.filter((x) => x !== p) : [...c, p]));
  const cols: XlsxCol[] = [{ header: 'PKG' }, { header: 'ยอดผลิต', fmt: 'int' }, { header: 'NRFT PD', fmt: 'int' }, { header: 'NRFT ปิดฉลาก', fmt: 'int' }, { header: 'รวม NRFT', fmt: 'int' }, { header: '%RFT', fmt: 'pct' }, { header: 'เป้า', fmt: 'pct' }];
  const rowsOf = () => list.map((p) => { const x = rep.kpi[p]; return [p, x?.production, x?.nrftPd, x?.nrftLabel, x?.nrftTotal, (field === 'rftPdPct' ? x?.rftPdPct : x?.rftPct) ?? null, targetOf(p)] as XlsxCell[]; });
  return (
    <Card title={`แยกตามชนิดบรรจุภัณฑ์ · ${each}`} sub="เลือกชนิดที่ต้องการแสดง และเรียงลำดับได้"
      right={<div className="flex flex-wrap items-end gap-2">
        <label className="text-xs text-muted">เรียงตาม<Select value={sort} onChange={(e) => setSort(e.target.value as PkgSort)} className="mt-0.5 block text-base">{PKG_SORTS.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</Select></label>
        <XlsxButton onClick={() => exportXlsx(`RFT_by_package_${period}`, 'PKG', cols, rowsOf(), `%RFT แยกตามชนิดบรรจุภัณฑ์ · ${period}`)} />
      </div>}>
      <div className="mb-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="เลือกชนิดบรรจุภัณฑ์">
        {ALL_PKGS.map((p) => <button key={p} type="button" aria-pressed={chosen.includes(p)} onClick={() => toggle(p)} className={cn('rounded-full border px-3 py-1 text-sm font-medium transition-colors', chosen.includes(p) ? 'border-primary bg-primary text-white' : 'border-line bg-surface text-ink/70 hover:bg-ink/5')}>{p}</button>)}
        <button type="button" className="ml-1 text-xs text-primary underline" onClick={() => setChosen([...ALL_PKGS])}>เลือกทั้งหมด</button>
        <button type="button" className="text-xs text-primary underline" onClick={() => setChosen([])}>ล้าง</button>
      </div>
      {!list.length ? <div className="text-sm text-muted">ยังไม่ได้เลือกชนิดบรรจุภัณฑ์</div> : (
        <>
          <RateChart height={height} target={list.length === 1 ? targetOf(list[0]) : [...new Set(list.map(targetOf))].map((v) => ({ value: v }))} series={list.map((k) => ({ name: k, points: series(k), field }))} />
          <div className="mt-3 overflow-x-auto rounded-xl border border-line/70">
            <table className="w-full text-sm">
              <thead><tr className={head}>{['อันดับ', 'PKG', 'ยอดผลิต', 'NRFT รวม', '%RFT', 'เทียบเป้า'].map((h, i) => <th key={h} className={cn('whitespace-nowrap px-3 py-2 font-medium', i > 1 && 'text-right')}>{h}</th>)}</tr></thead>
              <tbody>{list.map((p, i) => {
                const x = rep.kpi[p]; const v = (field === 'rftPdPct' ? x?.rftPdPct : x?.rftPct) ?? null; const t = targetOf(p);
                return (
                  <tr key={p} className="border-b border-line/50"><td className="px-3 py-1.5 text-muted">{i + 1}</td><td className="px-3 py-1.5 font-medium">{p}</td><td className="px-3 py-1.5 text-right tabular-nums">{num(x?.production)}</td><td className="px-3 py-1.5 text-right tabular-nums">{num(x?.nrftTotal)}</td>
                    <td className={cn('px-3 py-1.5 text-right font-semibold tabular-nums', v !== null && (v < t ? 'text-red-600' : 'text-emerald-700'))}>{pct(v)}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{v === null ? '–' : `${v - t >= 0 ? '+' : ''}${((v - t) * 100).toFixed(2)}`}</td></tr>
                );
              })}</tbody>
            </table>
          </div>
        </>
      )}
    </Card>
  );
}

// ------------------------------------------------------------------------------------------------ rows without plant / type
/** the rows that count only in the overall numbers, so they can be fixed at the source */
export function UncountedPanel({ items, total }: { items: UncountedItem[]; total: number }) {
  const s = useSort<'source' | 'ref' | 'date' | 'line' | 'plant' | 'pkg' | 'missing' | 'qty' | 'count'>('qty', -1);
  const rows = useMemo(() => [...items].sort(s.cmp<UncountedItem>((r, k) => r[k] as string | number | null)), [items, s.sorts]); // eslint-disable-line react-hooks/exhaustive-deps
  const cols: XlsxCol[] = [{ header: 'แหล่ง' }, { header: 'อ้างอิง (IR / รหัสวัสดุ / ไลน์)', width: 30 }, { header: 'วันที่', fmt: 'date' }, { header: 'ไลน์' }, { header: 'โรง' }, { header: 'PKG' }, { header: 'ขาด' }, { header: 'จำนวน', fmt: 'int' }, { header: 'ครั้ง', fmt: 'int' }];
  return (
    <Card pad={false} title={`แถวที่ไม่รู้โรง/ชนิด (${total.toLocaleString()} แถว)`} sub={`นับเฉพาะภาพรวม · แสดง ${items.length.toLocaleString()} รายการที่มากที่สุด · ยอดผลิตรวมกลุ่มตามรหัสวัสดุ (SAP) หรือไลน์ (ไฟล์รายวัน)`}
      right={<div className="flex items-end gap-2"><MultiSortToggle s={s} /><XlsxButton onClick={() => exportXlsx('RFT_unmapped_rows', 'ไม่รู้โรง-ชนิด', cols, rows.map((r) => [r.source, r.ref, r.date, r.line, r.plant, r.pkg, r.missing, r.qty, r.count]))} /></div>}>
      <div className="border-b border-line/60 bg-amber-50 px-4 py-2 text-xs text-amber-900">วิธีแก้: IR — กรอกโรงและไลน์ให้ถูกต้องในไฟล์ IR · ยอดผลิต SAP — เพิ่มรหัสวัสดุ (ตัวที่ 12) ในชีต PKG Digit หรือโรงในไฟล์ SAP ของ “RFT ตั้งค่า” แล้วกดโหลดใหม่</div>
      <div className="max-h-[360px] overflow-auto">
        <table className="w-full text-sm">
          <thead className="sticky top-0"><tr className={head}><Th k="source" s={s}>แหล่ง</Th><Th k="ref" s={s}>อ้างอิง</Th><Th k="date" s={s}>วันที่</Th><Th k="line" s={s}>ไลน์</Th><Th k="plant" s={s}>โรง</Th><Th k="pkg" s={s}>PKG</Th><Th k="missing" s={s}>ขาด</Th><Th k="qty" s={s} right>จำนวน</Th><Th k="count" s={s} right>ครั้ง</Th></tr></thead>
          <tbody>
            {rows.map((r, i) => <tr key={i} className="border-b border-line/50"><td className="p-2">{r.source}</td><td className="whitespace-nowrap p-2 font-mono text-xs">{r.ref}</td><td className="whitespace-nowrap p-2">{r.date}</td><td className="p-2">{r.line}</td><td className="p-2">{r.plant}</td><td className="p-2">{r.pkg}</td><td className="p-2 text-amber-800">{r.missing}</td><td className="p-2 text-right tabular-nums">{num(r.qty)}</td><td className="p-2 text-right tabular-nums">{r.count}</td></tr>)}
            {!rows.length && <tr><td colSpan={9} className="p-4 text-muted">ไม่มีรายการ</td></tr>}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

// ------------------------------------------------------------------------------------------------ settings: targets per group, LINE message
export const TARGET_GROUPS: { key: string; label: string }[] = [
  { key: 'all', label: 'ITC-SK ทั้งหมด' }, { key: 'PF1', label: 'PF1' }, { key: 'PF2', label: 'PF2' }, { key: 'Can', label: 'Can' }, { key: 'Cup', label: 'Cup' },
  { key: 'Pouch', label: 'Pouch' }, { key: 'Spout', label: 'Spout' }, { key: 'Sachet', label: 'Sachet' }, { key: 'WH', label: '%RFT WH' },
];
const parsePct = (s: string) => { const n = Number(s.replace('%', '').trim()); return s.trim() === '' || !Number.isFinite(n) || n <= 0 || n > 100 ? null : n / 100; };

export function GroupTargetsEditor({ current, yearTarget, onSaved }: { current: Record<string, number>; yearTarget: number; onSaved: (t: Record<string, number>) => void }) {
  const [v, setV] = useState<Record<string, string>>({});
  useEffect(() => setV(Object.fromEntries(TARGET_GROUPS.map((g) => [g.key, current[g.key] !== undefined ? (current[g.key] * 100).toFixed(2) : '']))), [current]);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    const next: Record<string, number> = {};
    for (const g of TARGET_GROUPS) { const n = parsePct(v[g.key] ?? ''); if (n !== null) next[g.key] = n; }
    setBusy(true);
    try { onSaved(await reportApi.saveGroupTargets(next)); toast.success('บันทึกเป้าหมายแล้ว'); } catch (e) { toast.error(apiError(e).message); } finally { setBusy(false); }
  };
  return (
    <div>
      <div className="mb-2 text-xs text-muted">เป้าหมาย %RFT แยกตามกลุ่ม — เว้นว่าง = ใช้เป้าของปี ({(yearTarget * 100).toFixed(2)}% จากชีต Target) · ใช้กับเส้นเป้าในกราฟ สีเขียว/แดง และข้อความ LINE</div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {TARGET_GROUPS.map((g) => <label key={g.key} className="text-xs text-muted">{g.label} (%)<TextInput inputMode="decimal" placeholder={(yearTarget * 100).toFixed(2)} value={v[g.key] ?? ''} onChange={(e) => setV((x) => ({ ...x, [g.key]: e.target.value }))} className="mt-0.5 block text-base" /></label>)}
      </div>
      <div className="mt-3"><Button loading={busy} onClick={() => void save()}>บันทึกเป้าหมาย</Button></div>
    </div>
  );
}

export function AlertSettings() {
  const [state, setState] = useState<{ cfg: AlertCfg; lineEnabled: boolean; targets: { id: string; kind: string; label: string }[] } | null>(null);
  const [cfg, setCfg] = useState<AlertCfg | null>(null);
  const [thr, setThr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { reportApi.alert().then((r) => { setState(r); setCfg(r.cfg); setThr(r.cfg.thresholdPct === null ? '' : (r.cfg.thresholdPct * 100).toFixed(2)); }).catch((e) => toast.error(apiError(e).message)); }, []);
  if (!state || !cfg) return <div className="text-sm text-muted">กำลังโหลด…</div>;
  const body = () => ({ enabled: cfg.enabled, targetId: cfg.targetId, hour: cfg.hour, thresholdPct: parsePct(thr) });
  const save = async () => { setBusy(true); try { setCfg(await reportApi.saveAlert(body())); toast.success('บันทึกการแจ้งเตือนแล้ว'); } catch (e) { toast.error(apiError(e).message); } finally { setBusy(false); } };
  const test = async () => { setBusy(true); try { await reportApi.saveAlert(body()); const r = await reportApi.testAlert(); toast.success(`ส่งข้อความทดสอบ (ข้อมูลวันที่ ${r.date}) แล้ว`); } catch (e) { toast.error(apiError(e).message); } finally { setBusy(false); } };
  return (
    <div className="space-y-3">
      {!state.lineEnabled && <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"><AlertTriangle className="h-4 w-4 shrink-0" />ยังไม่ได้ตั้ง LINE_CHANNEL_ACCESS_TOKEN ในเครื่องเซิร์ฟเวอร์ (ไฟล์ .env) จึงยังส่งไม่ได้ — บันทึกค่าไว้ก่อนได้</div>}
      <div className="text-xs text-muted">ทุกวัน (ตั้งแต่เวลาที่เลือก) ส่งข้อความ LINE ถ้า %RFT ของเมื่อวานของกลุ่มใดต่ำกว่าเป้า พร้อมปัญหา NRFT สูงสุด 3 อันดับ{cfg.lastSent ? ` · ส่งล่าสุด ${cfg.lastSent}` : ''}</div>
      <Toggle checked={cfg.enabled} onChange={(v) => setCfg({ ...cfg, enabled: v })} label="เปิดการแจ้งเตือน %RFT ทาง LINE" />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-xs text-muted">ส่งถึง (กลุ่ม / บุคคลที่เคยคุยกับบอท)
          <Select value={state.targets.some((t) => t.id === cfg.targetId) ? cfg.targetId : ''} onChange={(e) => e.target.value && setCfg({ ...cfg, targetId: e.target.value })} className="mt-0.5 block text-base"><option value="">— เลือก —</option>{state.targets.map((t) => <option key={t.id} value={t.id}>{t.label} ({t.id.slice(0, 8)}…)</option>)}</Select></label>
        <label className="text-xs text-muted">หรือใส่ LINE ID เอง<TextInput value={cfg.targetId} onChange={(e) => setCfg({ ...cfg, targetId: e.target.value })} className="mt-0.5 block font-mono text-base" /></label>
        <label className="text-xs text-muted">ส่งตั้งแต่เวลา<Select value={cfg.hour} onChange={(e) => setCfg({ ...cfg, hour: Number(e.target.value) })} className="mt-0.5 block text-base">{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}</Select></label>
        <label className="text-xs text-muted">เตือนเมื่อต่ำกว่า (%) — เว้นว่าง = เป้าของแต่ละกลุ่ม<TextInput inputMode="decimal" value={thr} onChange={(e) => setThr(e.target.value)} placeholder="เช่น 97" className="mt-0.5 block text-base" /></label>
      </div>
      <div className="flex flex-wrap gap-2"><Button loading={busy} onClick={() => void save()}>บันทึก</Button><Button variant="secondary" loading={busy} icon={<Send className="h-4 w-4" />} onClick={() => void test()}>บันทึกและส่งทดสอบตอนนี้</Button></div>
    </div>
  );
}
