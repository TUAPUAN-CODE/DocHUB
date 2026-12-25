import { ReactNode, useState } from 'react';
import { AlertTriangle, Search, Thermometer } from 'lucide-react';
import { Page } from '@/components/layout/AppShell';
import { Select, TextInput } from '@/components/ui/Inputs';
import { EmptyState, PageHeader, Spinner } from '@/components/ui/misc';
import { Modal } from '@/components/ui/Modal';
import { cn } from '@/lib/cn';
import { Detail, Device, Overview, State, xwebApi } from './api';
import { clock, KINDS, ORDER, STATE, usePoll } from './shared';

const StateTag = ({ state }: { state: State }) => (
  <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium [&>svg]:h-4 [&>svg]:w-4"><span className={cn('[&>svg]:h-4 [&>svg]:w-4', STATE[state].tone)}>{STATE[state].icon}</span>{STATE[state].label}</span>
);

/** "XWEB Monitor": live values and alarms of the XWEB EVO supervisor. Read only; nothing is stored. */
export default function XwebPage() {
  const { data, error } = usePoll<Overview>(xwebApi.overview, 0);
  const [state, setState] = useState<State | ''>('');
  const [group, setGroup] = useState('');
  const [text, setText] = useState('');
  const [open, setOpen] = useState<Device | null>(null);

  const all = data?.devices ?? [];
  const groups = [...new Set(all.map((d) => d.group).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'th'));
  const word = text.trim().toLowerCase();
  const inScope = all.filter((d) => (!group || d.group === group) && (!word || `${d.addr} ${d.name}`.toLowerCase().includes(word)));
  const shown = inScope.filter((d) => !state || d.state === state).sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state));
  const count = (s: State) => inScope.filter((d) => d.state === s).length;
  const fresh = !!data?.connected && !error;
  const problem = error ?? data?.error ?? (data && all.length > 0 && !data.connected ? 'ไม่ได้รับค่าใหม่จาก XWEB' : data?.connected && !data.acquiring ? 'XWEB หยุดเก็บค่าอยู่ (Acquisition OFF)' : null);

  return (
    <Page><div className="space-y-4">
      <PageHeader icon={<Thermometer />} title={data?.systemName ? `XWEB Monitor — ${data.systemName}` : 'XWEB Monitor'} subtitle="ค่าสดและ Alarm จาก XWEB EVO — ดูอย่างเดียว ไม่บันทึกค่า"
        actions={data && <div className="text-xs text-muted sm:text-right"><div className="font-medium text-ink">{fresh ? 'เชื่อมต่ออยู่' : 'ยังไม่เชื่อมต่อ'}</div><div className="tabular-nums">เวลาของ XWEB {clock(data.at)}</div></div>} />

      {problem && <div role="alert" className="flex items-start gap-2 rounded-xl border border-danger/40 bg-danger/5 p-3 text-sm"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-danger" /><span>{problem}{all.length > 0 && ' — ค่าด้านล่างอาจไม่ใช่ค่าปัจจุบัน'}</span></div>}

      {!all.length ? (!problem && <div className="flex items-center justify-center gap-3 py-16 text-sm text-muted"><Spinner />กำลังเข้าสู่ระบบ XWEB และโหลดรายชื่ออุปกรณ์…</div>) : (
        <>
          <section className="flex flex-wrap items-end gap-3">
            <TextInput icon={<Search />} value={text} onChange={(e) => setText(e.target.value)} placeholder="ค้นหาชื่อหรือที่อยู่อุปกรณ์" aria-label="ค้นหาอุปกรณ์" className="w-full sm:w-72 [&>input]:text-base" />
            {groups.length > 0 && <Select value={group} onChange={(e) => setGroup(e.target.value)} aria-label="กลุ่ม" className="w-full sm:w-56 [&>select]:text-base"><option value="">ทุกกลุ่ม</option>{groups.map((g) => <option key={g} value={g}>{g}</option>)}</Select>}
          </section>

          <section className="grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fit,minmax(8rem,1fr))]" aria-label="จำนวนอุปกรณ์ตามสถานะ">
            <Tile label="ทั้งหมด" n={inScope.length} active={!state} onClick={() => setState('')} />
            {ORDER.filter((s) => (s !== 'waiting' && s !== 'disabled') || count(s) > 0 || state === s).map((s) => <Tile key={s} label={STATE[s].label} icon={STATE[s].icon} tone={STATE[s].tone} n={count(s)} active={state === s} onClick={() => setState(state === s ? '' : s)} />)}
          </section>

          {shown.length ? (
            <section className={cn('grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4', !fresh && 'opacity-60')}>
              {shown.map((d) => <Card key={d.id} d={d} onOpen={() => setOpen(d)} />)}
            </section>
          ) : <EmptyState icon={<Search />} title="ไม่มีอุปกรณ์ตามตัวกรองนี้" />}
        </>
      )}
      <Modal open={!!open} onClose={() => setOpen(null)} size="lg" title={open ? `${open.addr} ${open.name}` : ''} description={open?.group || undefined}>{open && <DetailView id={open.id} />}</Modal>
    </div></Page>
  );
}

function Tile({ label, n, icon, tone, active, onClick }: { label: string; n: number; icon?: ReactNode; tone?: string; active: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick} className={cn('rounded-xl border bg-surface p-3 text-left hover:border-primary/60', active ? 'border-primary ring-1 ring-primary' : 'border-line')}>
      <span className="flex items-center gap-1.5 text-xs text-muted">{icon && <span className={cn('[&>svg]:h-4 [&>svg]:w-4', tone)}>{icon}</span>}{label}</span>
      <span className="mt-1 block text-2xl font-semibold">{n}</span>
    </button>
  );
}

function Card({ d, onOpen }: { d: Device; onOpen: () => void }) {
  const bad = d.state === 'alarm' || d.state === 'nolink';
  return (
    <button type="button" onClick={onOpen} className={cn('flex min-w-0 flex-col rounded-xl border bg-surface p-4 text-left hover:border-primary/60', bad ? 'border-danger/60' : 'border-line')}>
      <span className="flex w-full items-start justify-between gap-2"><span className="min-w-0"><span className="block truncate text-sm font-semibold">{d.name}</span><span className="block truncate text-xs text-muted">ที่อยู่ {d.addr}{d.group && ` · ${d.group}`}</span></span><StateTag state={d.state} /></span>
      <span className="mt-3 text-2xl font-semibold">{d.probe?.text ?? '-'}</span>
      <span className="truncate text-xs text-muted">{d.probe?.label ?? 'ไม่มีค่าที่วัด'}</span>
      {d.setpoint && <span className="mt-2 truncate text-xs">{d.setpoint.label}: <span className="font-medium tabular-nums">{d.setpoint.text}</span></span>}
      {d.alarms.length > 0 && <span className="mt-2 line-clamp-2 text-xs font-medium">{d.alarms.map((a) => a.label).join(', ')}</span>}
    </button>
  );
}

function DetailView({ id }: { id: number }) {
  const { data, error } = usePoll<Detail>(() => xwebApi.device(id), id);
  if (!data) return error ? <p role="alert" className="text-sm text-danger">{error}</p> : <div className="flex justify-center py-10"><Spinner /></div>;
  const d = data.device;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><StateTag state={d.state} /><span className="text-xs tabular-nums text-muted">เวลาของ XWEB {clock(data.at)}</span></div>
      {(error || !data.connected) && <p role="alert" className="text-sm text-danger">{error ?? 'ไม่ได้รับค่าใหม่จาก XWEB — ค่าอาจไม่ใช่ค่าปัจจุบัน'}</p>}
      {d.alarms.length > 0 && <div className="rounded-xl border border-danger/40 bg-danger/5 p-3 text-sm"><b>Alarm ที่ยังอยู่:</b> {d.alarms.map((a) => a.label).join(', ')}</div>}
      <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
        {KINDS.map(([kind, label]) => { const list = d.points.filter((p) => p.kind === kind); return list.length > 0 && (
          <section key={kind}>
            <h3 className="mb-1 text-xs font-semibold text-muted">{label}</h3>
            <table className="w-full text-sm"><tbody>{list.map((p) => <tr key={p.id} className="border-b border-line/50"><td className="py-1.5 pr-3">{p.label}</td><td className="whitespace-nowrap py-1.5 text-right font-medium tabular-nums">{p.text}</td></tr>)}</tbody></table>
          </section>); })}
      </div>
    </div>
  );
}
