import { ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Clock, FileDown, FileText, HelpCircle, Settings2, Snowflake, Unplug } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ReferenceArea, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { apiError } from '@/api/client';
import { Page } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/Button';
import { Segmented, Select, TextInput } from '@/components/ui/Inputs';
import { EmptyState, PageHeader, Pager, Spinner } from '@/components/ui/misc';
import { cn } from '@/lib/cn';
import { daysBefore, todayTh } from '@/lib/today';
import { useAuth } from '@/store/auth';
import { toast } from '@/store/ui';
import { coldRoomApi, deg, dm, dur, hm, Overview, RecordRow, RoomData, Verdict } from './api';
import { SettingsDialog } from './SettingsDialog';

const TEMP = '#257DE0';
export const V: Record<Verdict, { label: string; color: string; icon: ReactNode }> = {
  pass: { label: 'Pass', color: '#16A34A', icon: <CheckCircle2 /> },
  defrost: { label: 'Defrost', color: '#D97706', icon: <Snowflake /> },
  real: { label: 'เกิน Target จริง', color: '#DC2626', icon: <AlertTriangle /> },
  watch: { label: 'กำลังดูกราฟ', color: '#6B7280', icon: <Clock /> },
  unknown: { label: 'ข้อมูลไม่พอสรุป', color: '#6B7280', icon: <HelpCircle /> },
  nodata: { label: 'อ่านค่าไม่ได้', color: '#6B7280', icon: <Unplug /> },
  notarget: { label: 'ยังไม่มี Target', color: '#6B7280', icon: <HelpCircle /> },
};
const Tag = ({ v }: { v: Verdict }) => <span className="inline-flex items-center gap-1 whitespace-nowrap font-medium [&_svg]:h-4 [&_svg]:w-4"><span style={{ color: V[v].color }}>{V[v].icon}</span>{V[v].label}</span>;
const card = 'rounded-2xl border border-line bg-surface p-3 sm:p-4';
const REFRESH_MS = 60_000;

/** "อุณหภูมิห้องเย็น (F3QCRM02)": the temperature of each room against its target, with every time it was too warm marked as a defrost or a real problem */
export default function ColdRoomPage() {
  const user = useAuth((s) => s.user);
  const [from, setFrom] = useState(todayTh());
  const [to, setTo] = useState(todayTh());
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [room, setRoom] = useState('');
  const [kind, setKind] = useState<'real' | 'all'>('all');
  const [settings, setSettings] = useState(false);
  const [pdf, setPdf] = useState(false);
  const [page, setPage] = useState(1);

  const load = useCallback(async (quiet = false) => {
    if (!from || !to) return;
    if (!quiet) setBusy(true);
    try { setData(await coldRoomApi.overview(from, to)); setError(null); } catch (e) { setError(apiError(e).message); } finally { setBusy(false); }
  }, [from, to]);
  useEffect(() => { void load(); const t = setInterval(() => { if (!document.hidden) void load(true); }, REFRESH_MS); return () => clearInterval(t); }, [load]);
  useEffect(() => setPage(1), [from, to, room, kind]);

  const rooms = data?.rooms ?? [], shown = rooms.filter((r) => !room || r.key === room);
  const list = useMemo(() => shown.flatMap((r) => r.episodes.map((e) => ({ ...e, room: r }))).filter((e) => kind === 'all' || e.verdict === 'real').sort((a, b) => b.from - a.from), [data, room, kind]);
  const records = useMemo(() => (data?.records ?? []).filter((r) => !room || r.key === room).sort((a, b) => b.slot - a.slot), [data, room]);
  const days = data ? Math.round((data.to - data.from) / 86_400_000) : 1;
  const quick = to === todayTh() ? (from === to ? '1' : from === daysBefore(to, 6) ? '7' : from === daysBefore(to, 29) ? '30' : '') : '';
  const lost = data && !data.status.configured ? 'ยังไม่ได้ตั้งค่า XWEB ใน .env ของ server (XWEB_URL / XWEB_USER / XWEB_PASSWORD) — ยังไม่มีการบันทึกค่า'
    : data && !data.enabled ? 'ปิดการบันทึกอัตโนมัติอยู่ (เปิดได้ที่ ตั้งค่า)' : data && !data.status.connected ? `ยังไม่ได้รับค่าจาก XWEB${data.status.error ? ` — ${data.status.error}` : ''}` : null;
  const unmatched = rooms.filter((r) => r.live?.problem);

  const doPdf = async () => {
    if (!data) return;
    setPdf(true);
    try {
      const { exportForm } = await import('./exportPdf');
      let n = 0;
      for (const f of data.files) {
        const blob = await exportForm(f, from, to, user?.displayName ?? '');
        if (!blob) continue;
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
        a.download = `F3QCRM02 ${from}${to === from ? '' : `_${to}`}${data.files.length > 1 ? ` (${f.month})` : ''}.pdf`; a.click(); n++;
        setTimeout(() => URL.revokeObjectURL(a.href), 3000);
      }
      if (n) toast.success('สร้าง PDF แล้ว'); else toast.info('ไม่มีข้อมูล', 'ช่วงวันที่นี้ยังไม่มีแถวในรายงาน');
    } catch (e) { toast.error(apiError(e).message || (e as Error).message, 'สร้าง PDF ไม่สำเร็จ'); } finally { setPdf(false); }
  };

  return (
    <Page><div className="space-y-4">
      <PageHeader icon={<Snowflake />} title="อุณหภูมิห้องเย็น (F3QCRM02)" subtitle={data ? `อ่านจาก XWEB ทุก 5 นาที · บันทึกลงรายงานทุก ${data.everyHours} ชั่วโมง รอบต่อไป ${hm(data.nextRound)} น.` : 'กราฟอุณหภูมิเทียบ Target และรายงานจาก XWEB'}
        actions={<div className="flex flex-wrap gap-2">
          {data?.canEdit && <Button variant="secondary" icon={<Settings2 className="h-4 w-4" />} onClick={() => setSettings(true)}>ตั้งค่า</Button>}
          <Button icon={<FileDown className="h-4 w-4" />} loading={pdf} disabled={!data} onClick={() => void doPdf()}>ส่งออก PDF</Button>
        </div>} />

      <section className="flex flex-wrap items-end gap-3">
        <Segmented value={quick} onChange={(v) => { setTo(todayTh()); setFrom(daysBefore(todayTh(), +v - 1)); }} options={[{ value: '1', label: 'วันนี้' }, { value: '7', label: '7 วัน' }, { value: '30', label: '30 วัน' }]} />
        <label className="text-xs text-muted">ตั้งแต่<TextInput type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className="mt-0.5 block !text-base sm:w-44" /></label>
        <label className="text-xs text-muted">ถึง<TextInput type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className="mt-0.5 block !text-base sm:w-44" /></label>
        <label className="text-xs text-muted">ห้อง<Select value={room} onChange={(e) => setRoom(e.target.value)} className="mt-0.5 w-40 [&>select]:text-base"><option value="">ทุกห้อง</option>{rooms.map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}</Select></label>
        {busy && <Spinner className="mb-2.5" />}
      </section>

      {(error || lost || unmatched.length > 0) && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-warning/50 bg-warning/5 p-3 text-sm"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          <div>{error ?? lost}{unmatched.map((r) => <div key={r.key}>{r.name}: {r.live!.problem} — ห้องนี้ยังไม่ถูกบันทึก</div>)}</div></div>
      )}

      {!data ? (!error && <div className="flex justify-center py-16"><Spinner /></div>) : <>
        <section className="grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fit,minmax(8.25rem,1fr))]" aria-label="ค่าตอนนี้ของแต่ละห้อง">
          {rooms.map((r) => <RoomTile key={r.key} r={r} active={room === r.key} onClick={() => setRoom(room === r.key ? '' : r.key)} />)}
        </section>

        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
          <span className="inline-flex items-center gap-1.5"><i className="h-0.5 w-4" style={{ background: TEMP }} />อุณหภูมิ (Probe)</span>
          <span className="inline-flex items-center gap-1.5"><i className="w-4 border-t-2 border-dashed border-ink/60" />Target</span>
          {(['defrost', 'real', 'watch'] as Verdict[]).map((v) => <span key={v} className="inline-flex items-center gap-1.5"><i className="h-3 w-3 rounded-sm" style={{ background: V[v].color, opacity: 0.35 }} />ช่วง {V[v].label}</span>)}
          {days <= 7 && <span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full border-2 bg-surface" style={{ borderColor: TEMP }} />รอบที่บันทึกลงรายงาน</span>}
        </div>
        <section className={cn('grid gap-4', shown.length > 1 && 'lg:grid-cols-2')}>
          {shown.map((r) => <RoomChart key={r.key} r={r} data={data} days={days} records={data.records.filter((x) => x.key === r.key)} tall={shown.length === 1} />)}
        </section>

        <section className={card}>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">ช่วงที่อุณหภูมิเกิน Target ({list.length.toLocaleString()})</h2>
            <Segmented size="sm" value={kind} onChange={setKind} options={[{ value: 'all', label: 'ทั้งหมด' }, { value: 'real', label: 'เฉพาะเกินจริง' }]} />
          </div>
          {list.length ? <><Table head={['ห้อง', 'เริ่ม', 'สิ้นสุด', 'นาน', 'สูงสุด', 'Target', 'สรุปจากกราฟ']}>
            {list.slice((page - 1) * 20, page * 20).map((e) => (
              <tr key={`${e.room.key}${e.from}`} className="border-t border-line">
                <Td>{e.room.name}</Td><Td>{dm(e.from)} {hm(e.from)}</Td><Td>{e.ended ? `${dm(e.to)} ${hm(e.to)}` : 'ยังเกินอยู่'}</Td><Td>{dur(e.to - e.from)}</Td><Td>{deg(e.peak)}</Td><Td>&lt;{deg(e.room.target)}</Td><Td><Tag v={e.verdict} /></Td>
              </tr>))}
          </Table>{list.length > 20 && <Pager page={page} pageSize={20} total={list.length} onPage={setPage} />}</> : <p className="py-6 text-center text-sm text-muted">ไม่มีช่วงที่เกิน Target</p>}
          <p className="mt-2 text-xs text-muted">Defrost = ขึ้นแล้วลงกลับมาภายใน {data.maxDefrostMin} นาที · เกินจริง = เกิน Target ต่อเนื่องนานกว่านั้น หรือเกินเป็นส่วนใหญ่ของช่วงหลายชั่วโมง</p>
        </section>

        <section className={card}>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">รอบที่บันทึกลงรายงาน ({records.length.toLocaleString()})</h2>
            <div className="flex flex-wrap gap-3 text-sm">{data.files.map((f) => <Link key={f.month} to={`/files/${f.fileId}`} className="inline-flex items-center gap-1 text-primary hover:underline"><FileText className="h-4 w-4" />เปิดรายงาน {f.month.slice(5)}/{f.month.slice(0, 4)}</Link>)}</div>
          </div>
          <Records rows={records} />
        </section>
      </>}
      {settings && <SettingsDialog onClose={() => setSettings(false)} onSaved={() => { setSettings(false); void load(); }} />}
    </div></Page>
  );
}

const Td = ({ children }: { children?: ReactNode }) => <td className="whitespace-nowrap px-2 py-1.5 tabular-nums">{children}</td>;
const Table = ({ head, children }: { head: string[]; children: ReactNode }) => (
  <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-xs text-muted">{head.map((h) => <th key={h} className="whitespace-nowrap px-2 py-1.5 font-medium">{h}</th>)}</tr></thead><tbody>{children}</tbody></table></div>
);

function Records({ rows }: { rows: RecordRow[] }) {
  const [page, setPage] = useState(1), size = 21;
  useEffect(() => { if ((page - 1) * size >= rows.length) setPage(1); }, [rows, page]);
  if (!rows.length) return <p className="py-6 text-center text-sm text-muted">ยังไม่มีรอบที่บันทึกในช่วงนี้</p>;
  return <><Table head={['เวลา', 'ห้อง', 'Probe', 'SetPoint', 'Target', 'สรุป']}>
    {rows.slice((page - 1) * size, page * size).map((r) => <tr key={`${r.key}${r.slot}`} className="border-t border-line"><Td>{dm(r.readAt ?? r.slot)} {hm(r.readAt ?? r.slot)}</Td><Td>{r.name}</Td><Td>{deg(r.temp)}</Td><Td>{deg(r.setpoint)}</Td><Td>{r.target === null ? '–' : `<${deg(r.target)}`}</Td><Td><Tag v={r.verdict} /></Td></tr>)}
  </Table>{rows.length > size && <Pager page={page} pageSize={size} total={rows.length} onPage={setPage} />}</>;
}

function RoomTile({ r, active, onClick }: { r: RoomData; active: boolean; onClick: () => void }) {
  const t = r.live?.temp ?? null, now = r.episodes.find((e) => !e.ended), over = t !== null && r.target !== null && t >= r.target;
  const v: Verdict = t === null ? 'nodata' : r.target === null ? 'notarget' : over ? now?.verdict ?? 'watch' : 'pass';
  const real = r.episodes.filter((e) => e.verdict === 'real').length, defrost = r.episodes.filter((e) => e.verdict === 'defrost').length;
  return (
    <button type="button" aria-pressed={active} onClick={onClick} className={cn('flex flex-col items-start rounded-xl border bg-surface p-3 text-left hover:border-primary/60', active ? 'border-primary ring-1 ring-primary' : v === 'real' ? 'border-danger/60' : 'border-line')}>
      <span className="block text-sm font-semibold">{r.name}</span>
      <span className="mt-1 block text-2xl font-semibold tabular-nums">{t === null ? '–' : t.toFixed(1)}<span className="ml-1 text-sm font-normal text-muted">°C</span></span>
      <span className="block text-xs text-muted">Target {r.target === null ? '–' : `<${r.target}`} · Set {r.live?.setpoint ?? '–'}</span>
      <span className="mt-1.5 block text-xs"><Tag v={v} /></span>
      <span className="mt-1 block text-xs text-muted">เกินจริง {real} · Defrost {defrost}</span>
    </button>
  );
}

function RoomChart({ r, data, days, records, tall }: { r: RoomData; data: Overview; days: number; records: RecordRow[]; tall: boolean }) {
  const pts = useMemo(() => r.points.map(([t, v, sp]) => ({ t, v, sp })), [r]);
  const vals = pts.map((p) => p.v).filter((x): x is number => x !== null);
  const end = Math.min(data.to, Math.max(data.now, data.from + 3_600_000));
  const step = days <= 1 ? 4 * 3_600_000 : Math.ceil(days / 7) * 86_400_000;
  const ticks: number[] = []; for (let t = data.from; t <= data.to + 1000; t += step) ticks.push(t);
  const lo = Math.floor(Math.min(...vals, r.target ?? Infinity, 99) - 1), hi = Math.ceil(Math.max(...vals, r.target ?? -Infinity, -99) + 1);
  const real = r.episodes.filter((e) => e.verdict === 'real');
  return (
    <figure className={card}>
      <figcaption className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3 text-sm"><span className="font-semibold">{r.name}</span>
        <span className="text-xs text-muted">{real.length ? `เกินจริง ${real.length} ช่วง รวม ${dur(real.reduce((s, e) => s + e.to - e.from, 0))} สูงสุด ${deg(Math.max(...real.map((e) => e.peak)))}` : vals.length ? 'ไม่มีช่วงเกินจริง' : ''}</span></figcaption>
      <div className={tall ? 'h-80' : 'h-56'}>
        {!vals.length ? <EmptyState icon={<Snowflake />} title="ยังไม่มีค่าในช่วงนี้" className="h-full" /> : (
          <ResponsiveContainer>
            <LineChart data={pts} margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
              <CartesianGrid vertical={false} stroke="rgb(var(--c-border))" />
              <XAxis dataKey="t" type="number" domain={[data.from, days <= 1 ? data.to + 1000 : end]} ticks={ticks} tickFormatter={(t) => (days <= 1 ? hm(t) : dm(t))} tick={{ fontSize: 11, fill: 'rgb(var(--c-muted))' }} tickLine={false} axisLine={{ stroke: 'rgb(var(--c-border))' }} />
              <YAxis domain={[lo, hi]} allowDecimals={false} width={48} tick={{ fontSize: 11, fill: 'rgb(var(--c-muted))' }} tickLine={false} axisLine={false} unit="°" />
              {r.episodes.map((e) => <ReferenceArea key={e.from} x1={Math.max(e.from, data.from)} x2={Math.min(e.to, end)} fill={V[e.verdict].color} fillOpacity={0.2} stroke={V[e.verdict].color} strokeOpacity={0.5} ifOverflow="hidden" />)}
              {r.target !== null && <ReferenceLine y={r.target} stroke="rgb(var(--c-text))" strokeOpacity={0.6} strokeDasharray="5 4" label={{ value: `Target <${r.target}°`, position: 'insideTopRight', fontSize: 11, fill: 'rgb(var(--c-muted))' }} />}
              <Tooltip isAnimationActive={false} content={({ active, payload }) => {
                const p = active ? (payload?.[0]?.payload as { t: number; v: number | null; sp: number | null } | undefined) : undefined;
                if (!p) return null;
                const e = r.episodes.find((x) => p.t >= x.from && p.t <= x.to);
                return <div className="rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-lg"><div className="text-muted">{dm(p.t)} {hm(p.t)} น.</div><div className="text-sm font-semibold">{deg(p.v)}</div><div className="text-muted">Set {deg(p.sp)}</div>{e && <div className="mt-1"><Tag v={e.verdict} /> <span className="text-muted">{dur(e.to - e.from)}</span></div>}</div>;
              }} />
              <Line dataKey="v" stroke={TEMP} strokeWidth={2} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} connectNulls={false} />
              {days <= 7 && records.filter((x) => x.temp !== null && x.readAt).map((x) => <ReferenceDot key={x.slot} x={x.readAt!} y={x.temp!} r={4} fill="rgb(var(--c-surface))" stroke={x.verdict === 'pass' ? TEMP : V[x.verdict].color} strokeWidth={2} />)}
            </LineChart>
          </ResponsiveContainer>)}
      </div>
    </figure>
  );
}
