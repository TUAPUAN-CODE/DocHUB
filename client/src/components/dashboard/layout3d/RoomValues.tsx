import { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { apiError } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Inputs';
import { Spinner } from '@/components/ui/misc';
import { Modal } from '@/components/ui/Modal';
import { cn } from '@/lib/cn';
import { Detail, Device, Match, Rooms, State, xwebApi } from '@/modules/xweb/api';
import { KINDS, STATE, usePoll } from '@/modules/xweb/shared';
import { toast } from '@/store/ui';
import { suggestRoom } from './roomMatch';

/** Live values of the XWEB EVO on the rooms of the 3D layout (docs/XWEB.md). Read only, nothing is stored but which device is in which room. */
export interface RoomValue { state: State; text: string; more: number; devices: Device[] }
/** a room with several devices shows the worst one */
const WORST: State[] = ['alarm', 'nolink', 'maintenance', 'waiting', 'ok', 'off', 'disabled'];
const TONE: Partial<Record<State, string>> = { alarm: 'bg-red-600', nolink: 'bg-red-600', maintenance: 'bg-amber-700' };
export const toneOf = (s: State) => TONE[s] ?? 'bg-slate-900/85';

export const isFresh = (d: Rooms | null, error: string | null) => !!d?.connected && d.acquiring && !error;
/** room name → what its label shows; a value that is not current is never shown as one */
export function valuesByRoom(data: Rooms | null, fresh: boolean): Map<string, RoomValue> {
  const out = new Map<string, RoomValue>();
  for (const { room, ...d } of data?.devices ?? []) {
    const v = out.get(room) ?? { state: 'disabled' as State, text: '-', more: 0, devices: [] };
    v.devices.push(d); out.set(room, v);
  }
  for (const v of out.values()) {
    const first = [...v.devices].sort((a, b) => WORST.indexOf(a.state) - WORST.indexOf(b.state))[0];
    v.state = fresh ? first.state : 'waiting'; v.text = fresh ? first.probe?.text ?? '-' : '-'; v.more = v.devices.length - 1;
  }
  return out;
}

export const ValueLine = ({ v }: { v: RoomValue }) => (
  <span className="flex items-center justify-center gap-1 text-[13px] font-bold leading-5 [&>svg]:h-3.5 [&>svg]:w-3.5">{STATE[v.state].icon}{v.text === '-' ? STATE[v.state].label : v.text}{v.more > 0 && <span className="text-[10px] font-medium">+{v.more}</span>}</span>
);

/** the devices of the chosen room, each opens to all of its points */
export function RoomDevices({ v, fresh }: { v: RoomValue; fresh: boolean }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <ul className="max-h-[min(16rem,40vh)] divide-y divide-white/10 overflow-y-auto overscroll-contain" onWheel={(e) => e.stopPropagation()}>
      {v.devices.map((d) => (
        <li key={d.id} className="py-1.5">
          <button type="button" aria-expanded={open === d.id} onClick={() => setOpen(open === d.id ? null : d.id)} className="flex w-full items-center gap-3 text-left">
            <span className="min-w-0 flex-1"><span className="block truncate text-xs font-medium">{d.name}</span>
              <span className="flex items-center gap-1 text-[11px] text-white/75 [&>svg]:h-3 [&>svg]:w-3">{STATE[fresh ? d.state : 'waiting'].icon}{fresh ? STATE[d.state].label : 'ไม่ได้รับค่าใหม่'}{fresh && d.setpoint && ` · ${d.setpoint.label} ${d.setpoint.text}`}</span></span>
            <span className="shrink-0 text-lg font-semibold">{fresh ? d.probe?.text ?? '-' : '-'}</span>
            <ChevronDown className={cn('h-4 w-4 shrink-0 transition-transform', open === d.id && 'rotate-180')} />
          </button>
          {fresh && d.alarms.length > 0 && <p className="mt-1 rounded-md bg-red-600 px-2 py-0.5 text-[11px] font-medium">{d.alarms.map((a) => a.label).join(', ')}</p>}
          {open === d.id && <Points id={d.id} fresh={fresh} />}
        </li>
      ))}
    </ul>
  );
}

function Points({ id, fresh }: { id: number; fresh: boolean }) {
  const { data, error } = usePoll<Detail>(() => xwebApi.device(id), id);
  if (!data) return <p className="py-2 text-[11px] text-white/75">{error ?? 'กำลังโหลด…'}</p>;
  return (
    <div className="mt-1 space-y-2 rounded-lg bg-white/5 p-2 text-[11px]">
      {KINDS.map(([kind, label]) => { const list = data.device.points.filter((p) => p.kind === kind); return list.length > 0 && (
        <dl key={kind}><dt className="font-semibold text-white/70">{label}</dt>{list.map((p) => <dd key={p.id} className="flex justify-between gap-3 py-0.5"><span className="min-w-0 truncate">{p.label}</span><span className="shrink-0 font-medium tabular-nums">{fresh && !error ? p.text : '-'}</span></dd>)}</dl>); })}
    </div>
  );
}

/** admin: puts every device of the XWEB in a room. Names that look alike are filled in, but nothing is shown on the model before "บันทึก". */
export function MatchDialog({ rooms, onClose, onSaved }: { rooms: string[]; onClose: () => void; onSaved: () => void }) {
  const [data, setData] = useState<Match | null>(null);
  const [pick, setPick] = useState<Record<number, string>>({});
  const [guess, setGuess] = useState<Record<number, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let dead = false;
    xwebApi.match().then((m) => {
      if (dead) return;
      const g: Record<number, string> = {}, p: Record<number, string> = {}, first = m.devices.every((d) => !d.room);
      for (const d of m.devices) {
        if (d.room && !d.renamedFrom && rooms.includes(d.room)) { p[d.id] = d.room; continue; }
        const s = suggestRoom(d.name, rooms); if (!s) continue;
        g[d.id] = s; if (first) p[d.id] = s; // later on, a device left out on purpose stays out
      }
      setGuess(g); setPick(p); setData(m);
    }).catch((e) => { if (!dead) setError(apiError(e).message); });
    return () => { dead = true; };
  }, [rooms]);
  const save = async () => {
    setBusy(true); setError('');
    try { const r = await xwebApi.saveMatch(Object.fromEntries(Object.entries(pick).filter(([, v]) => v))); toast.success(`บันทึกแล้ว ${r.saved} อุปกรณ์`); onSaved(); onClose(); }
    catch (e) { setError(apiError(e).message); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} size="lg" title="จับคู่อุปกรณ์ XWEB กับห้องในผัง" description="ค่าจะขึ้นบนผังเฉพาะอุปกรณ์ที่เลือกห้องไว้ — ตรวจให้ตรงกับหน้างานก่อนบันทึก"
      footer={<><Button variant="ghost" onClick={onClose}>ยกเลิก</Button><Button onClick={() => void save()} loading={busy} disabled={!data?.devices.length}>บันทึก</Button></>}>
      {error && <p role="alert" className="mb-3 text-sm text-danger">{error}</p>}
      {!data ? !error && <div className="flex justify-center py-10"><Spinner /></div> : !data.devices.length ? <p className="py-6 text-center text-sm text-muted">ยังไม่ได้รับรายชื่ออุปกรณ์จาก XWEB — รอสักครู่แล้วเปิดใหม่</p> : (
        <ul className="divide-y divide-line">
          {data.devices.map((d) => (
            <li key={d.id} className="grid items-center gap-2 py-2 sm:grid-cols-[1fr_16rem]">
              <span className="min-w-0 text-sm"><span className="block truncate font-medium">{d.name}</span>
                <span className="block text-xs text-muted">ที่อยู่ {d.addr}{d.group && ` · ${d.group}`}{pick[d.id] && guess[d.id] === pick[d.id] && ' · เดาจากชื่อ โปรดตรวจ'}</span>
                {d.renamedFrom && <span className="block text-xs text-danger">เดิมชื่อ "{d.renamedFrom}" ({d.room}) — เลือกห้องใหม่เพื่อยืนยัน</span>}</span>
              <Select aria-label={`ห้องของ ${d.name}`} value={pick[d.id] ?? ''} onChange={(e) => setPick({ ...pick, [d.id]: e.target.value })}><option value="">ไม่แสดงบนผัง</option>{rooms.map((r) => <option key={r} value={r}>{r}</option>)}</Select>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
