import { useEffect, useMemo, useRef, useState } from 'react';
import { Bar, CartesianGrid, Cell, ComposedChart, LabelList, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, ChevronLeft, ChevronRight, FileSpreadsheet, Maximize2, Settings, X } from 'lucide-react';
import { apiError } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Select, TextInput } from '@/components/ui/Inputs';
import { downloadTableXlsx, XlsxCell, XlsxCol } from '@/lib/xlsxTable';
import { cn } from '@/lib/cn';
import { toast } from '@/store/ui';
import { DetailRow, lineApi, Pareto, ParetoSource, Point, reportApi, RftReport, ShiftNrft, UnmappedGroup, ProdSource } from './api';
import { head, MultiSortToggle, Th, useSort } from './sortUtil';
import { BASELINE_COLOR, RateChart, RateField } from './RateChart';
import { Card, num, pct } from './ui';
import { HlTable } from './HlTable';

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
const thDate = (s: string) => new Date(`${s}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
const SRC: Record<ParetoSource, string> = { all: 'PD + ปิดฉลาก', pd: 'PD (IR LINE)', label: 'ปิดฉลาก', load: 'WH Load' };

type PCol = 'date' | 'source' | 'irNo' | 'plant' | 'pkg' | 'line' | 'shift' | 'area' | 'problem' | 'detail' | 'qty';
const PCOLS: { k: PCol; label: string; def: boolean; right?: boolean; sortable?: boolean }[] = [
  { k: 'date', label: 'วันที่', def: false, sortable: true }, { k: 'source', label: 'แหล่ง', def: true, sortable: true }, { k: 'irNo', label: 'หมายเลข IR', def: true, sortable: true },
  { k: 'plant', label: 'โรง', def: true, sortable: true }, { k: 'pkg', label: 'PKG', def: true, sortable: true }, { k: 'line', label: 'ไลน์', def: true, sortable: true }, { k: 'shift', label: 'กะ', def: true, sortable: true },
  { k: 'area', label: 'จุดตรวจสอบ', def: true, sortable: true }, { k: 'problem', label: 'ปัญหา', def: true, sortable: true }, { k: 'detail', label: 'รายละเอียด', def: true }, { k: 'qty', label: 'จำนวน', def: true, right: true, sortable: true },
];
const PCOLS_KEY = 'rft.problemCols';
const loadCols = (): PCol[] => {
  try { const v = JSON.parse(localStorage.getItem(PCOLS_KEY) ?? 'null'); if (Array.isArray(v)) return PCOLS.filter((c) => v.includes(c.k)).map((c) => c.k); } catch { /* private mode: the default columns */ }
  return PCOLS.filter((c) => c.def).map((c) => c.k);
};

/** the ⚙ button of a table: tick the columns to show (kept in this browser) */
function ColumnPicker({ chosen, onChange }: { chosen: PCol[]; onChange: (c: PCol[]) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <Button size="sm" variant="secondary" aria-label="เลือกคอลัมน์ที่แสดง" aria-expanded={open} title="เลือกคอลัมน์ที่แสดง" onClick={() => setOpen((x) => !x)}><Settings className="h-4 w-4" /></Button>
      {open && (
        <div className="absolute right-0 z-30 mt-1 w-56 rounded-xl border border-line bg-surface p-2 shadow-lg">
          <div className="px-1 pb-1 text-xs font-medium text-muted">คอลัมน์ที่แสดง</div>
          {PCOLS.map((c) => (
            <label key={c.k} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-ink/5">
              <input type="checkbox" className="h-4 w-4" checked={chosen.includes(c.k)} disabled={chosen.includes(c.k) && chosen.length === 1}
                onChange={() => onChange(PCOLS.filter((x) => (x.k === c.k ? !chosen.includes(x.k) : chosen.includes(x.k))).map((x) => x.k))} />
              {c.label}
            </label>
          ))}
          <button type="button" className="mt-1 w-full rounded-lg px-2 py-1.5 text-left text-xs text-primary hover:bg-ink/5" onClick={() => onChange(PCOLS.filter((c) => c.def).map((c) => c.k))}>คืนค่าเริ่มต้น</button>
        </div>
      )}
    </div>
  );
}

/** the NRFT rows staff entered (IR logs) for one day — yesterday when the page opens (or the day chosen in the Date list); the date can be changed to look at any other day */
export function ProblemsTable({ day }: { day?: string | null }) {
  const [date, setDate] = useState(day ?? yesterday());
  useEffect(() => { if (day) setDate(day); }, [day]);
  const [cols, setColsState] = useState<PCol[]>(loadCols);
  const setCols = (c: PCol[]) => { setColsState(c); try { localStorage.setItem(PCOLS_KEY, JSON.stringify(c)); } catch { /* not kept */ } };
  const [source, setSource] = useState<ParetoSource>('all');
  const [plant, setPlant] = useState(''); const [shift, setShift] = useState('');
  const [data, setData] = useState<{ count: number; qty: number; rows: DetailRow[]; truncated: boolean } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const s = useSort<PCol>('qty', -1);
  useEffect(() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    let live = true;
    setData(null); setErr(null);
    reportApi.problems({ from: date, source, plant, shift }).then((r) => live && setData(r)).catch((e) => live && setErr(apiError(e).message));
    return () => { live = false; };
  }, [date, source, plant, shift]);
  const rows = useMemo(() => [...(data?.rows ?? [])].sort(s.cmp<DetailRow>((r, k) => r[k] as string | number | null)), [data, s.sorts]); // eslint-disable-line react-hooks/exhaustive-deps
  const today = iso(new Date());
  const shown = PCOLS.filter((c) => cols.includes(c.k));
  const xcols: XlsxCol[] = shown.map((c) => (c.k === 'date' ? { header: c.label, fmt: 'date' as const } : c.k === 'qty' ? { header: c.label, fmt: 'int' as const } : c.k === 'problem' ? { header: c.label, width: 36 } : c.k === 'detail' ? { header: c.label, width: 48 } : { header: c.label }));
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
        <ColumnPicker chosen={cols} onChange={setCols} />
        <XlsxButton onClick={() => exportXlsx(`RFT_problems_${date}`, `ปัญหา ${date}`, xcols, rows.map((r) => shown.map((c) => r[c.k] as string | number | null)), `ตารางปัญหา NRFT ${date} · ${SRC[source]}${plant ? ` · ${plant}` : ''}${shift ? ` · ${shift}` : ''}`)} />
      </div>}>
      {err ? <div className="flex items-center gap-2 p-4 text-sm text-red-700"><AlertTriangle className="h-4 w-4" />โหลดไม่สำเร็จ: {err}</div>
        : !data ? <div className="p-4 text-sm text-muted">กำลังโหลด…</div> : (
          <>
            <div className="border-b border-line/60 px-4 py-2 text-sm"><b>{data.count.toLocaleString()}</b> รายการ · NRFT รวม <b>{num(data.qty)}</b>{data.truncated && <span className="ml-2 text-xs text-amber-700">แสดง 2,000 รายการแรก</span>}</div>
            <div className="max-h-[420px] overflow-auto">
              <HlTable className="w-full text-sm">
                <thead className="sticky top-0"><tr className={head}>
                  {shown.map((c) => (c.sortable ? <Th key={c.k} k={c.k} s={s} right={c.right}>{c.label}</Th> : <th key={c.k} className="p-2 text-left font-medium">{c.label}</th>))}
                </tr></thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i} className="border-b border-line/50 align-top">
                      {shown.map((c) => <td key={c.k} className={cn('p-2', c.right && 'text-right font-medium tabular-nums', (c.k === 'irNo' || c.k === 'line' || c.k === 'date') && 'whitespace-nowrap', c.k === 'detail' && 'max-w-md text-xs text-muted')}>{c.k === 'qty' ? num(r.qty) : (r[c.k] as string | null)}</td>)}
                    </tr>
                  ))}
                  {!rows.length && <tr><td colSpan={shown.length} className="p-4 text-muted">ไม่มี NRFT ในวันที่เลือก — ลองเลือกวันอื่น หรือเปลี่ยนแหล่งข้อมูล</td></tr>}
                </tbody>
              </HlTable>
            </div>
          </>
        )}
    </Card>
  );
}

// ------------------------------------------------------------------------------------------------ NRFT by shift
const SHIFT_COLOR: Record<string, string> = { DS: '#F28C28', NS: '#1769E0', 'ไม่ระบุ': '#94A3B8' };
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
              <PieChart margin={{ top: 14, right: 28, bottom: 14, left: 28 }}>
                <Pie data={items} dataKey="nrftTotal" nameKey="shift" innerRadius="36%" outerRadius="62%" paddingAngle={2} label={(p) => `${((p.value / total) * 100).toFixed(0)}%`}>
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
  const cols: XlsxCol[] = [{ header: 'PKG' }, { header: 'ยอดผลิต', fmt: 'int' }, { header: 'NRFT PD', fmt: 'int' }, { header: 'NRFT ปิดฉลาก', fmt: 'int' }, { header: 'รวม NRFT', fmt: 'int' }, { header: '%RFT', fmt: 'pct' }, { header: 'Baseline', fmt: 'pct' }];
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
          <RateChart height={height} target={list.length === 1 ? targetOf(list[0]) : [...new Set(list.map(targetOf))].map((v) => ({ value: v, label: `Baseline ${(v * 100).toFixed(2)}%`, color: BASELINE_COLOR }))} series={list.map((k) => ({ name: k, points: series(k), field }))} />
          <div className="mt-3 overflow-x-auto rounded-xl border border-line/70">
            <HlTable className="w-full text-sm">
              <thead><tr className={head}>{['อันดับ', 'PKG', 'ยอดผลิต', 'NRFT รวม', '%RFT', 'เทียบ Baseline (%)'].map((h, i) => <th key={h} className={cn('whitespace-nowrap px-3 py-2 font-medium', i > 1 && 'text-right')}>{h}</th>)}</tr></thead>
              <tbody>{list.map((p, i) => {
                const x = rep.kpi[p]; const v = (field === 'rftPdPct' ? x?.rftPdPct : x?.rftPct) ?? null; const t = targetOf(p);
                return (
                  <tr key={p} className="border-b border-line/50"><td className="px-3 py-1.5 text-muted">{i + 1}</td><td className="px-3 py-1.5 font-medium">{p}</td><td className="px-3 py-1.5 text-right tabular-nums">{num(x?.production)}</td><td className="px-3 py-1.5 text-right tabular-nums">{num(x?.nrftTotal)}</td>
                    <td className={cn('px-3 py-1.5 text-right font-semibold tabular-nums', v !== null && (v < t ? 'text-red-600' : 'text-emerald-700'))}>{pct(v)}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{v === null ? '–' : `${v - t >= 0 ? '+' : ''}${((v - t) * 100).toFixed(2)}%`}</td></tr>
                );
              })}</tbody>
            </HlTable>
          </div>
        </>
      )}
    </Card>
  );
}

// ------------------------------------------------------------------------------------------------ rows without plant / type
/** the rows that count only in the overall numbers, so they can be fixed at the source */
const PAGE = 200;
/** the rows that have no plant / container type, one by one with every column of the row, so each can be filled in at the source (IR file / SAP file) */
export function UnmappedRowsPanel({ year, source, total }: { year: number; source: ProdSource; total: number }) {
  const [groups, setGroups] = useState<UnmappedGroup[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState<string>('');
  const [find, setFind] = useState('');
  const [shown, setShown] = useState(PAGE);
  const s = useSort<string>('', 1);
  useEffect(() => {
    let live = true; setGroups(null); setErr(null);
    reportApi.unmappedRows(year, source).then((r) => { if (live) { setGroups(r.groups); setTab((t) => (r.groups.some((g) => g.key === t && g.total > 0) ? t : r.groups.find((g) => g.total > 0)?.key ?? r.groups[0]?.key ?? '')); } }).catch((e) => live && setErr(apiError(e).message));
    return () => { live = false; };
  }, [year, source]);
  const g = groups?.find((x) => x.key === tab);
  useEffect(() => setShown(PAGE), [tab, find, s.sorts]);
  const rows = useMemo(() => {
    if (!g) return [];
    const q = find.trim().toLowerCase();
    const r = q ? g.rows.filter((x) => x.some((c) => c !== null && String(c).toLowerCase().includes(q))) : g.rows;
    return s.sorts[0].key === '' ? r : [...r].sort(s.cmp<(string | number | null)[]>((x, k) => x[Number(k)] ?? null));
  }, [g, find, s.sorts]); // eslint-disable-line react-hooks/exhaustive-deps
  const missingAt = g ? g.columns.findIndex((c) => c.h === 'ขาด') : -1;
  const xcols: XlsxCol[] = g ? g.columns.map((c) => ({ header: c.h, fmt: c.date ? 'date' : c.num ? 'num' : undefined } as XlsxCol)) : [];
  return (
    <Card pad={false} title={`แถวที่ไม่รู้โรง/ชนิด (${total.toLocaleString()} แถว)`} sub="นับเฉพาะภาพรวม · แสดงทีละแถว ครบทุกคอลัมน์ของข้อมูลต้นทาง (ทั้งปี) · แก้ที่ไฟล์ต้นทางแล้วกดโหลดใหม่"
      right={g && <div className="flex items-end gap-2"><MultiSortToggle s={s} /><XlsxButton onClick={() => exportXlsx(`RFT_unmapped_${g.key}`, g.title, xcols, rows as XlsxCell[][], `แถวที่ไม่รู้โรง/ชนิด · ${g.title} · ${rows.length.toLocaleString()} แถว`)} /></div>}>
      <div className="border-b border-line/60 bg-amber-50 px-4 py-2 text-xs text-amber-900">วิธีแก้: IR — กรอกโรงและไลน์ให้ถูกต้องในไฟล์ IR (ไลน์ต้องตรงกับรายชื่อไลน์ของระบบ) · ยอดผลิต SAP — เพิ่มรหัสวัสดุ (ตัวที่ 12) ในชีต PKG Digit หรือโรงในไฟล์ SAP ของ “RFT ตั้งค่า” · คอลัมน์ “ไลน์ที่ระบบเข้าใจ” ว่าง = ข้อความไลน์เดิมไม่ตรงกับไลน์ใดเลย</div>
      {err && <div className="p-4 text-sm text-red-700">โหลดรายการไม่สำเร็จ: {err}</div>}
      {!err && !groups && <div className="p-4 text-sm text-muted">กำลังโหลดรายการ…</div>}
      {groups && (
        <>
          <div className="flex flex-wrap items-end gap-2 border-b border-line/60 p-3">
            {groups.map((x) => <button key={x.key} type="button" onClick={() => { setTab(x.key); setFind(''); }} className={cn('rounded-full border px-3 py-1 text-sm', x.key === tab ? 'border-primary bg-primary text-white' : 'border-line hover:bg-ink/5', !x.total && 'opacity-50')}>{x.title} <span className="tabular-nums">{x.total.toLocaleString()}</span></button>)}
            <label className="ml-auto text-xs text-muted">ค้นหาในตาราง<TextInput value={find} onChange={(e) => setFind(e.target.value)} placeholder="IR / รหัส / ไลน์ …" className="mt-0.5 block w-52 text-base" /></label>
          </div>
          {g && g.total > g.rows.length && <div className="bg-amber-50 px-4 py-1.5 text-xs text-amber-900">มี {g.total.toLocaleString()} แถว แสดง/ส่งออกได้ {g.rows.length.toLocaleString()} แถวแรก</div>}
          <div className="max-h-[480px] overflow-auto">
            <HlTable className="w-full text-sm">
              <thead className="sticky top-0"><tr className={head}>{g?.columns.map((c, i) => <Th key={i} k={String(i)} s={s} right={c.num}>{c.h}</Th>)}</tr></thead>
              <tbody>
                {rows.slice(0, shown).map((r, i) => (
                  <tr key={i} className="border-b border-line/50 align-top">
                    {r.map((c, j) => <td key={j} className={cn('p-2', g!.columns[j].num ? 'text-right tabular-nums' : 'whitespace-nowrap', j === missingAt && 'font-medium text-amber-800', g!.columns[j].h.startsWith('รายละเอียด') && 'min-w-[16rem] whitespace-normal text-xs text-muted')}>{c === null ? '' : typeof c === 'number' && g!.columns[j].num ? num(c) : c}</td>)}
                  </tr>
                ))}
                {!rows.length && <tr><td colSpan={g?.columns.length ?? 1} className="p-4 text-muted">ไม่มีรายการ</td></tr>}
              </tbody>
            </HlTable>
          </div>
          {rows.length > shown && <div className="flex items-center justify-between gap-2 border-t border-line/60 p-3 text-sm"><span className="text-muted">แสดง {shown.toLocaleString()} จาก {rows.length.toLocaleString()} แถว (Excel ส่งออกครบทุกแถว)</span><Button size="sm" variant="secondary" onClick={() => setShown((n) => n + PAGE * 5)}>แสดงเพิ่ม</Button></div>}
        </>
      )}
    </Card>
  );
}

// ------------------------------------------------------------------------------------------------ NRFT by container type
const PKG_COLOR: Record<string, string> = { Can: '#1769E0', Cup: '#F97316', Pouch: '#0EA5E9', Spout: '#F59E0B', Sachet: '#64748B' };

/** which container type causes the most NRFT in the period (a pie + a card) */
export function PkgSplit({ rep, period }: { rep: RftReport; period: string }) {
  const items = ALL_PKGS.map((p) => ({ pkg: p as string, nrft: rep.kpi[p]?.nrftTotal ?? 0 })).filter((x) => x.nrft > 0);
  const total = items.reduce((a, x) => a + x.nrft, 0);
  const top = [...items].sort((a, b) => b.nrft - a.nrft)[0];
  return (
    <Card title={`NRFT แยกตาม PKG · ${period}`} sub="NRFT PD + ปิดฉลาก ของแต่ละชนิดบรรจุภัณฑ์ (ไม่รวมแถวที่ไม่รู้ชนิด)">
      {!total ? <div className="text-sm text-muted">ไม่มี NRFT ในช่วงนี้</div> : (
        <div className="grid items-center gap-3 sm:grid-cols-2">
          <div className="h-52">
            <ResponsiveContainer>
              <PieChart margin={{ top: 14, right: 28, bottom: 14, left: 28 }}>
                <Pie data={items} dataKey="nrft" nameKey="pkg" innerRadius="36%" outerRadius="62%" paddingAngle={2} label={(p) => `${((p.value / total) * 100).toFixed(0)}%`}>
                  {items.map((x) => <Cell key={x.pkg} fill={PKG_COLOR[x.pkg]} />)}
                </Pie>
                <Tooltip formatter={(v: number, n: string) => [num(v), n]} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-2">
            {top && (
              <div className="rounded-xl border border-sky-200 bg-sky-50 p-3">
                <div className="text-xs text-[#0B3A8C]">PKG ที่มี NRFT มากที่สุด</div>
                <div className="text-xl font-semibold text-sky-900">{top.pkg} <span className="text-base font-medium">{((top.nrft / total) * 100).toFixed(1)}%</span></div>
                <div className="text-xs text-[#0B3A8C]">{num(top.nrft)} จาก {num(total)}</div>
              </div>
            )}
            <ul className="space-y-1 text-sm">
              {[...items].sort((a, b) => b.nrft - a.nrft).map((x) => (
                <li key={x.pkg} className="flex items-center gap-2"><span className="h-3 w-3 rounded-sm" style={{ background: PKG_COLOR[x.pkg] }} /><span className="min-w-0 flex-1">{x.pkg}</span><span className="tabular-nums">{num(x.nrft)}</span><span className="w-12 text-right text-xs text-muted">{((x.nrft / total) * 100).toFixed(1)}%</span></li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </Card>
  );
}

// ------------------------------------------------------------------------------------------------ Pareto of problems (expandable, click a bar for the IR rows)
export interface ParetoPeriod { year: number; month: number | null; day: number | null }
const rangeOfPeriod = (p: ParetoPeriod) => {
  if (p.month) {
    const mm = String(p.month).padStart(2, '0');
    return p.day ? { from: `${p.year}-${mm}-${String(p.day).padStart(2, '0')}`, to: `${p.year}-${mm}-${String(p.day).padStart(2, '0')}` } : { from: `${p.year}-${mm}-01`, to: `${p.year}-${mm}-${new Date(p.year, p.month, 0).getDate()}` };
  }
  return { from: `${p.year}-01-01`, to: `${p.year}-12-31` };
};

function ParetoBars({ rows, total, sel, onPick, height }: { rows: Pareto[]; total: number; sel: string | null; onPick: (k: string) => void; height: number }) {
  let cum = 0;
  const data = rows.slice(0, 20).map((r) => { cum += r.qty; return { problem: r.problem, k: r.problem.length > 24 ? r.problem.slice(0, 23) + '…' : r.problem, qty: r.qty, share: +((r.qty / total) * 100).toFixed(1), cum: +((cum / total) * 100).toFixed(1) }; });
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer>
        <ComposedChart data={data} margin={{ top: 24, right: 12, bottom: 56, left: 4 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="k" tick={{ fontSize: 11 }} angle={-30} textAnchor="end" interval={0} />
          <YAxis yAxisId="q" tick={{ fontSize: 11 }} tickFormatter={(v: number) => v.toLocaleString()} />
          <YAxis yAxisId="c" orientation="right" domain={[0, 100]} unit="%" tick={{ fontSize: 11 }} />
          <Tooltip formatter={(v: number, k: string) => (k === 'จำนวน NRFT' ? v.toLocaleString() : v + '%')} />
          <Bar yAxisId="q" name="จำนวน NRFT" dataKey="qty" radius={[4, 4, 0, 0]} cursor="pointer" onClick={(d: { problem?: string }) => d?.problem && onPick(d.problem)}>
            {data.map((d) => <Cell key={d.problem} fill={d.problem === sel ? '#EA580C' : '#1769E0'} />)}
            <LabelList dataKey="share" position="top" formatter={(v: number) => `${v}%`} style={{ fontSize: 11, fontWeight: 600, fill: '#334155' }} />
          </Bar>
          <Line yAxisId="c" name="สะสม %" dataKey="cum" stroke="#F97316" strokeWidth={2} dot={{ r: 3 }} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

/** the IR rows behind one problem */
function ProblemRows({ source, problem, period, plant, pkg }: { source: 'pd' | 'label' | 'load'; problem: string; period: ParetoPeriod; plant?: string; pkg?: string }) {
  const [rows, setRows] = useState<DetailRow[] | null>(null);
  const s = useSort<'date' | 'source' | 'irNo' | 'line' | 'plant' | 'pkg' | 'shift' | 'area' | 'qty'>('qty', -1);
  useEffect(() => {
    let live = true;
    setRows(null);
    lineApi.pareto({ year: period.year, ...rangeOfPeriod(period), plant, pkg, source, group: 'problem', key: problem }).then((r) => live && setRows(r.detail)).catch((e) => { if (live) { setRows([]); toast.error(apiError(e).message); } });
    return () => { live = false; };
  }, [problem, source, period.year, period.month, period.day, plant, pkg]); // eslint-disable-line react-hooks/exhaustive-deps
  const sorted = useMemo(() => [...(rows ?? [])].sort(s.cmp<DetailRow>((r, k) => r[k] as string | number | null)), [rows, s.sorts]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Card pad={false} title={`รายการ IR ของ “${problem}”`} sub={rows ? `${rows.length.toLocaleString()} รายการ${rows.length >= 500 ? ' แรก' : ''} · คลิกหัวตารางเพื่อเรียง` : 'กำลังโหลด…'}
      right={<div className="flex items-end gap-2"><MultiSortToggle s={s} /><XlsxButton onClick={() => exportXlsx(`RFT_IR_${problem}`, 'รายการ IR', [{ header: 'วันที่', fmt: 'date' }, { header: 'แหล่ง' }, { header: 'หมายเลข IR' }, { header: 'โรง' }, { header: 'PKG' }, { header: 'ไลน์' }, { header: 'กะ' }, { header: 'จุดตรวจสอบ' }, { header: 'ปัญหา', width: 36 }, { header: 'รายละเอียด', width: 48 }, { header: 'จำนวน', fmt: 'int' }], sorted.map((r) => [r.date, r.source, r.irNo, r.plant, r.pkg, r.line, r.shift, r.area, r.problem, r.detail, r.qty]))} /></div>}>
      <div className="max-h-[50vh] overflow-auto">
        <HlTable className="w-full text-sm">
          <thead className="sticky top-0"><tr className={head}><Th k="date" s={s}>วันที่</Th><Th k="source" s={s}>แหล่ง</Th><Th k="irNo" s={s}>หมายเลข IR</Th><Th k="line" s={s}>ไลน์</Th><Th k="plant" s={s}>โรง</Th><Th k="pkg" s={s}>PKG</Th><Th k="shift" s={s}>กะ</Th><Th k="area" s={s}>จุดตรวจสอบ</Th><th className="p-2 text-left font-medium">รายละเอียด</th><Th k="qty" s={s} right>จำนวน</Th></tr></thead>
          <tbody>
            {sorted.map((r, i) => <tr key={i} className="border-b border-line/50 align-top"><td className="whitespace-nowrap p-2">{r.date}</td><td className="p-2">{r.source}</td><td className="whitespace-nowrap p-2">{r.irNo}</td><td className="whitespace-nowrap p-2">{r.line}</td><td className="p-2">{r.plant}</td><td className="p-2">{r.pkg}</td><td className="p-2">{r.shift}</td><td className="p-2">{r.area}</td><td className="max-w-md p-2 text-xs text-muted">{r.detail}</td><td className="p-2 text-right font-medium tabular-nums">{num(r.qty)}</td></tr>)}
            {rows && !rows.length && <tr><td colSpan={10} className="p-4 text-muted">ไม่พบรายการ IR</td></tr>}
          </tbody>
        </HlTable>
      </div>
    </Card>
  );
}

/** problems of a source with the share of each (%): the list, and a button that opens the full-page Pareto chart with the IR rows of the bar you click */
export function ParetoPanel({ title, rows, source, period, plant, pkg, limit = 12, periodLabel }: { title: string; rows: Pareto[]; source: 'pd' | 'label' | 'load'; period: ParetoPeriod; plant?: string; pkg?: string; limit?: number; periodLabel: string }) {
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const sorted = useMemo(() => [...rows].sort((a, b) => b.qty - a.qty), [rows]);
  const total = sorted.reduce((a, r) => a + r.qty, 0);
  const max = Math.max(1, ...sorted.map((r) => r.qty));
  useEffect(() => { if (!open) return; const prev = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = prev; }; }, [open]);
  const expandBtn = <Button size="sm" variant="secondary" disabled={!sorted.length} onClick={() => { setSel(null); setOpen(true); }}><Maximize2 className="h-4 w-4" />ขยาย</Button>;
  return (
    <>
      <Card title={title} sub={total ? `รวม ${num(total)} ชิ้น · % = สัดส่วนของ NRFT ทั้งหมดในช่วงนี้` : undefined} right={expandBtn}>
        {!sorted.length ? <div className="text-sm text-muted">ไม่มี NRFT ในช่วงนี้</div> : (
          <ul className="space-y-2">
            {sorted.slice(0, limit).map((r, i) => (
              <li key={r.problem} className="text-sm">
                <div className="flex justify-between gap-2"><span className="min-w-0 break-words"><span className="mr-1.5 text-xs text-muted">{i + 1}.</span>{r.problem}</span><span className="shrink-0 tabular-nums font-medium">{num(r.qty)} <span className="text-xs font-semibold text-amber-700">{((r.qty / total) * 100).toFixed(1)}%</span> <span className="text-xs font-normal text-muted">({r.count} ครั้ง)</span></span></div>
                <div className="mt-1 h-1.5 rounded-full bg-ink/5"><div className="h-1.5 rounded-full bg-amber-500" style={{ width: `${(r.qty / max) * 100}%` }} /></div>
              </li>
            ))}
            {sorted.length > limit && <li className="text-xs text-muted">และอีก {sorted.length - limit} ปัญหา — กด “ขยาย” เพื่อดูทั้งหมด</li>}
          </ul>
        )}
      </Card>
      {open && (
        <div className="fixed inset-0 z-50 flex flex-col overflow-auto bg-app" role="dialog" aria-label={title}>
          <div className="sticky top-0 z-10 flex items-center gap-3 border-b border-line bg-surface/95 px-4 py-3 backdrop-blur">
            <div className="min-w-0 mr-auto"><div className="text-xs font-medium uppercase tracking-wide text-muted">Pareto · {periodLabel}</div><h2 className="text-xl font-semibold md:text-2xl">{title}</h2></div>
            <Button variant="secondary" onClick={() => setOpen(false)}><X className="h-4 w-4" />ปิด</Button>
          </div>
          <div className="space-y-4 p-4 md:p-6">
            <Card title="Pareto chart" sub={`คลิกที่แท่งเพื่อดูรายการ IR ด้านล่าง · ตัวเลขบนแท่ง = สัดส่วน % ของ NRFT ทั้งหมด (${num(total)}) · เส้นส้ม = สะสม %`}
              right={<XlsxButton onClick={() => exportXlsx(`RFT_pareto_${source}`, 'Pareto', [{ header: 'ปัญหา', width: 40 }, { header: 'จำนวน NRFT', fmt: 'int' }, { header: 'ครั้ง (IR)', fmt: 'int' }, { header: 'สัดส่วน', fmt: 'pct' }], sorted.map((r) => [r.problem, r.qty, r.count, total ? r.qty / total : null]), `${title} · ${periodLabel}`)} />}>
              <ParetoBars rows={sorted} total={total} sel={sel} onPick={(k) => setSel((c) => (c === k ? null : k))} height={Math.max(340, Math.round(window.innerHeight * 0.42))} />
              {sorted.length > 20 && <div className="text-xs text-muted">กราฟแสดง 20 ปัญหาแรก — ตารางด้านล่างมีทั้งหมด</div>}
            </Card>
            {sel ? <ProblemRows source={source} problem={sel} period={period} plant={plant} pkg={pkg} /> : (
              <Card pad={false} title="ปัญหาทั้งหมด" sub="คลิกแถวเพื่อดูรายการ IR">
                <div className="max-h-[50vh] overflow-auto">
                  <HlTable className="w-full text-sm">
                    <thead className="sticky top-0"><tr className={head}><th className="p-2 text-left font-medium">#</th><th className="p-2 text-left font-medium">ปัญหา</th><th className="p-2 text-right font-medium">จำนวน NRFT</th><th className="p-2 text-right font-medium">ครั้ง (IR)</th><th className="p-2 text-right font-medium">สัดส่วน</th></tr></thead>
                    <tbody>{sorted.map((r, i) => <tr key={r.problem} onClick={() => setSel(r.problem)} className="cursor-pointer border-b border-line/50 hover:bg-sky-50"><td className="p-2 text-muted">{i + 1}</td><td className="p-2">{r.problem}</td><td className="p-2 text-right tabular-nums">{num(r.qty)}</td><td className="p-2 text-right tabular-nums">{r.count}</td><td className="p-2 text-right tabular-nums">{pct(r.qty / total, 1)}</td></tr>)}</tbody>
                  </HlTable>
                </div>
              </Card>
            )}
          </div>
        </div>
      )}
    </>
  );
}
