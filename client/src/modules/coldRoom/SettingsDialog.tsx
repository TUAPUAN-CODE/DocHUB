import { useEffect, useState } from 'react';
import { Plus, Settings2, Trash2 } from 'lucide-react';
import { apiError } from '@/api/client';
import { Button, IconButton } from '@/components/ui/Button';
import { Field, Select, TextInput, Toggle } from '@/components/ui/Inputs';
import { Spinner } from '@/components/ui/misc';
import { Modal } from '@/components/ui/Modal';
import { toast } from '@/store/ui';
import { coldRoomApi, RoomSetting, Settings, SettingsView } from './api';

const HOW = { chosen: 'เลือกเอง', layout: 'จากผังโรงงาน 3D', name: 'จากชื่ออุปกรณ์' } as const;

/** Admin: the rooms recorded, their target and XWEB device, the names of the shifts and the texts of the form */
export function SettingsDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [view, setView] = useState<SettingsView | null>(null);
  const [s, setS] = useState<Settings | null>(null);
  const [targets, setTargets] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    coldRoomApi.settings().then((v) => { setView(v); setS(v.settings); setTargets(Object.fromEntries(v.settings.rooms.map((r) => [r.key, r.target === null ? '' : String(r.target)]))); })
      .catch((e) => { toast.error(apiError(e).message); onClose(); });
  }, []);
  const set = (p: Partial<Settings>) => setS((x) => (x ? { ...x, ...p } : x));
  const setRoom = (key: string, p: Partial<RoomSetting>) => setS((x) => (x ? { ...x, rooms: x.rooms.map((r) => (r.key === key ? { ...r, ...p } : r)) } : x));
  const add = () => { const key = `r-${Date.now().toString(36)}`; setS((x) => (x ? { ...x, rooms: [...x.rooms, { key, name: '', kind: 'chill', target: 4, deviceId: null, deviceName: null }] } : x)); setTargets((t) => ({ ...t, [key]: '4' })); };
  const save = async () => {
    if (!s) return;
    const bad = s.rooms.find((r) => targets[r.key]?.trim() && Number.isNaN(Number(targets[r.key])));
    if (bad) { toast.error(`Target ของ ${bad.name || 'ห้องใหม่'} ต้องเป็นตัวเลข`); return; }
    setBusy(true);
    try { await coldRoomApi.save({ ...s, rooms: s.rooms.map((r) => ({ ...r, name: r.name.trim(), target: targets[r.key]?.trim() ? Number(targets[r.key]) : null })) }); toast.success('บันทึกแล้ว', 'ใช้กับรอบถัดไปเป็นต้นไป'); onSaved(); }
    catch (e) { toast.error(apiError(e).message, 'บันทึกไม่สำเร็จ'); } finally { setBusy(false); }
  };
  const txt = (k: 'checkedDay' | 'checkedNight' | 'verifiedDay' | 'verifiedNight' | 'department' | 'causeReal' | 'causeDefrost', label: string, className?: string) => <Field label={label} className={className}><TextInput value={s![k]} onChange={(e) => set({ [k]: e.target.value })} className="!text-base sm:!text-sm" /></Field>;

  return (
    <Modal open onClose={onClose} size="xl" icon={<Settings2 className="h-5 w-5" />} title="ตั้งค่ารายงานอุณหภูมิห้องเย็น" description="ใช้กับแถวที่บันทึกหลังจากนี้ แถวเดิมในรายงานไม่เปลี่ยน"
      footer={<><Button variant="secondary" onClick={onClose}>ยกเลิก</Button><Button onClick={() => void save()} loading={busy} disabled={!s}>บันทึก</Button></>}>
      {!s || !view ? <div className="flex justify-center py-10"><Spinner /></div> : (
        <div className="space-y-6">
          <Toggle checked={s.enabled} onChange={(enabled) => set({ enabled })} label="บันทึกอัตโนมัติทุก 4 ชั่วโมง (00 04 08 12 16 20 น.)" />
          <section>
            <h3 className="mb-2 text-sm font-semibold">ห้องที่บันทึก <span className="font-normal text-muted">(ผ่านเมื่ออุณหภูมิต่ำกว่า Target)</span></h3>
            {view.error && <p className="mb-2 text-xs text-danger">{view.error}</p>}
            {!view.devices.length && !view.error && <p className="mb-2 text-xs text-muted">ยังไม่ได้รายชื่ออุปกรณ์จาก XWEB — ปิดหน้านี้แล้วเปิดใหม่ในอีกสักครู่</p>}
            <div className="space-y-2">
              {s.rooms.map((r) => {
                const m = view.match[r.key], auto = m?.deviceId ? view.devices.find((d) => d.id === m.deviceId) : null;
                return (
                  <div key={r.key} className="grid grid-cols-[1fr_6rem_2.25rem] items-start gap-2 rounded-xl border border-line p-2 sm:grid-cols-[10rem_7rem_1fr_2.25rem]">
                    <TextInput aria-label="ชื่อห้อง" placeholder="ชื่อห้อง" value={r.name} onChange={(e) => setRoom(r.key, { name: e.target.value })} className="!text-base sm:!text-sm" />
                    <TextInput aria-label={`Target ของ ${r.name}`} inputMode="decimal" placeholder="Target °C" value={targets[r.key] ?? ''} onChange={(e) => setTargets((t) => ({ ...t, [r.key]: e.target.value }))} className="!text-base sm:!text-sm" />
                    <div className="col-span-3 row-start-2 sm:col-span-1 sm:row-start-auto">
                      <Select aria-label={`อุปกรณ์ XWEB ของ ${r.name}`} value={r.deviceId ?? ''} onChange={(e) => { const d = view.devices.find((x) => x.id === Number(e.target.value)); setRoom(r.key, { deviceId: d?.id ?? null, deviceName: d?.name ?? null }); }} className="[&>select]:text-base sm:[&>select]:text-sm">
                        <option value="">จับคู่จากชื่อเอง{r.deviceId === null && auto ? ` → ${auto.name}` : ''}</option>
                        {r.deviceId !== null && !view.devices.some((d) => d.id === r.deviceId) && <option value={r.deviceId}>{r.deviceName}</option>}
                        {view.devices.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.addr})</option>)}
                      </Select>
                      {m && (m.problem ? <span className="mt-1 block text-xs text-danger">{m.problem}</span> : m.how && r.deviceId === (m.how === 'chosen' ? m.deviceId : null) && <span className="mt-1 block text-xs text-muted">จับคู่{HOW[m.how]}</span>)}
                    </div>
                    <IconButton label={`เอา ${r.name} ออก`} onClick={() => set({ rooms: s.rooms.filter((x) => x.key !== r.key) })} className="col-start-3 row-start-1 sm:col-start-auto sm:row-start-auto"><Trash2 className="h-4 w-4" /></IconButton>
                  </div>);
              })}
            </div>
            <Button variant="secondary" size="sm" icon={<Plus className="h-4 w-4" />} onClick={add} className="mt-2">เพิ่มห้อง</Button>
          </section>
          <section className="grid gap-3 sm:grid-cols-2">
            <h3 className="text-sm font-semibold sm:col-span-2">กลางวัน / กลางคืน</h3>
            <Field label="กลางวันเริ่ม"><TextInput type="time" value={s.dayStart} onChange={(e) => set({ dayStart: e.target.value })} /></Field>
            <Field label="กลางคืนเริ่ม"><TextInput type="time" value={s.nightStart} onChange={(e) => set({ nightStart: e.target.value })} /></Field>
            {txt('checkedDay', 'ตรวจสอบโดย (กลางวัน)')}{txt('checkedNight', 'ตรวจสอบโดย (กลางคืน)')}
            {txt('verifiedDay', 'ทวนสอบโดย (กลางวัน)')}{txt('verifiedNight', 'ทวนสอบโดย (กลางคืน)')}
            {txt('department', 'ฝ่ายที่ตรวจสอบ')}
          </section>
          <section className="grid gap-3 sm:grid-cols-2">
            <h3 className="text-sm font-semibold sm:col-span-2">เมื่อเกิน Target</h3>
            <Field label="Defrost นานได้ไม่เกิน (นาที)" hint="เกินต่อเนื่องนานกว่านี้ = เกินจริง"><TextInput type="number" min={15} max={360} value={s.maxDefrostMin} onChange={(e) => set({ maxDefrostMin: Number(e.target.value) })} /></Field>
            {txt('causeDefrost', 'สาเหตุ/การแก้ไข ช่วง Defrost')}
            {txt('causeReal', 'สาเหตุ/การแก้ไข เมื่อเกินจริง', 'sm:col-span-2')}
          </section>
        </div>)}
    </Modal>
  );
}
