import { useCallback, useEffect, useState } from 'react';
import { CloudDownload, LogIn, LogOut, PlayCircle, Search } from 'lucide-react';
import { apiError } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Field, TextInput, Toggle } from '@/components/ui/Inputs';
import { Modal } from '@/components/ui/Modal';
import { toast } from '@/store/ui';
import { cn } from '@/lib/cn';
import { SyncConfig, SyncState, SyncStatus, SyncTest, syncApi } from './api';

const when = (iso: string) => new Date(iso).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' });
const TONE = { ok: 'text-emerald-700', warn: 'text-amber-700', error: 'text-red-600' } as const;

/**
 * "ดึงยอดผลิตรายวันจาก OneDrive" (master / admin): the folders of the PF1 and PF2 production files, the Microsoft sign-in the server reads
 * them with, the daily time, and the result of the last run. The pull itself is modules/rft/sync.ts.
 */
export function SyncDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [st, setSt] = useState<SyncState | null>(null);
  const [cfg, setCfg] = useState<SyncConfig | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [test, setTest] = useState<SyncTest | null>(null);
  const [res, setRes] = useState<SyncStatus | null>(null);

  const load = useCallback(async (keepForm = false) => {
    try { const s = await syncApi.state(); setSt(s); if (!keepForm) setCfg(s.config); } catch (e) { toast.error(apiError(e).message); }
  }, []);
  useEffect(() => { if (open) { setTest(null); setRes(null); void load(); } }, [open, load]);
  // after the Microsoft popup the sign-in shows up here without a reload
  useEffect(() => {
    if (!open || !st || st.connected) return;
    const t = setInterval(() => void load(true), 3000);
    return () => clearInterval(t);
  }, [open, st, load]);

  const run = async (key: string, fn: () => Promise<void>) => { setBusy(key); try { await fn(); } catch (e) { toast.error(apiError(e).message); } finally { setBusy(null); } };
  const save = () => run('save', async () => { if (!cfg) return; setSt(await syncApi.save(cfg)); toast.success('บันทึกแล้ว'); });
  const connect = () => run('connect', async () => {
    const { url } = await syncApi.msStart();
    if (!window.open(url, 'ms-login', 'width=520,height=680')) toast.error('เบราว์เซอร์บล็อกหน้าต่างป๊อปอัป — อนุญาตป๊อปอัปแล้วลองใหม่');
  });
  const disconnect = () => run('disc', async () => { setSt(await syncApi.disconnect()); toast.success('ยกเลิกการเชื่อมแล้ว'); });
  const check = (full: boolean) => run('test', async () => { if (cfg) await syncApi.save(cfg); setTest(await syncApi.test(full)); });
  const pull = (full: boolean) => run(full ? 'full' : 'run', async () => { if (cfg) await syncApi.save(cfg); const r = await syncApi.run(full); setRes(r); await load(true); });

  const set = (patch: Partial<SyncConfig>) => setCfg((c) => (c ? { ...c, ...patch } : c));
  const last = res ?? st?.last ?? null;

  return (
    <Modal open={open} onClose={onClose} size="lg" title="ดึงยอดผลิตรายวันจาก OneDrive" icon={<CloudDownload className="h-5 w-5" />}
      description="ระบบอ่านไฟล์ F3PFPF01 (PF1) / F3PFPF06 (PF2) ในโฟลเดอร์ที่กำหนดทุกวัน แล้วเพิ่มแถวลงไฟล์ “ยอดผลิตรายวัน” ของเดือนนั้น (เอาเฉพาะวันที่ผ่านมาแล้ว ไม่เอาของวันนี้)"
      footer={<><Button variant="secondary" onClick={onClose}>ปิด</Button><Button onClick={save} loading={busy === 'save'} disabled={!cfg}>บันทึกการตั้งค่า</Button></>}>
      {!st || !cfg ? <div className="py-6 text-center text-sm text-muted">กำลังโหลด…</div> : (
        <div className="space-y-5">
          {!st.configured && <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800">เซิร์ฟเวอร์ยังไม่ได้ตั้งค่า <b>MS_CLIENT_ID / MS_CLIENT_SECRET</b> (ผู้ดูแลระบบ/IT ตั้งใน .env ตาม docs/CONNECTORS.md) จึงยังเข้าสู่ระบบ Microsoft ไม่ได้</p>}

          <section className="space-y-2">
            <h3 className="text-sm font-semibold">1) บัญชี Microsoft ที่ใช้อ่านไฟล์</h3>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              {st.connected
                ? <><span className="text-emerald-700">เชื่อมแล้ว: {st.name ?? st.account}{st.name && st.account ? ` (${st.account})` : ''}</span><Button size="sm" variant="secondary" onClick={disconnect} loading={busy === 'disc'}><LogOut className="h-4 w-4" />ยกเลิกการเชื่อม</Button></>
                : <><span className="text-muted">ยังไม่ได้เชื่อม</span><Button size="sm" onClick={connect} loading={busy === 'connect'} disabled={!st.configured}><LogIn className="h-4 w-4" />เข้าสู่ระบบ Microsoft</Button></>}
            </div>
            <p className="text-xs text-muted">ใช้บัญชีที่เปิดโฟลเดอร์ PF1 และ PF2 ได้จริง (ระบบอ่านไฟล์ในนามบัญชีนี้ และลงข้อมูลในนามผู้ที่เข้าสู่ระบบ) — ถ้ารหัสผ่านถูกเปลี่ยนหรือหมดอายุ ต้องเข้าสู่ระบบใหม่</p>
          </section>

          <section className="space-y-2">
            <h3 className="text-sm font-semibold">2) ลิงก์โฟลเดอร์ไฟล์ยอดผลิตรายวัน</h3>
            {cfg.sources.map((s, i) => (
              <Field key={s.plant} label={s.plant === 'PF1' ? 'PF1 — ไฟล์ F3PFPF01 …' : 'PF2 — ไฟล์ F3PFPF06-…'}>
                <TextInput className="text-base" placeholder="https://thaiunion-my.sharepoint.com/…" value={s.url}
                  onChange={(e) => set({ sources: cfg.sources.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)) })} />
              </Field>
            ))}
            <p className="text-xs text-muted">ใน OneDrive/SharePoint: คลิกขวาโฟลเดอร์ (แนะนำโฟลเดอร์ “ยอดผลิตประจำวัน …” ที่อยู่เหนือโฟลเดอร์ปี เพื่อให้ปีใหม่ถูกอ่านเอง) → แชร์ → คัดลอกลิงก์ แล้ววางที่นี่ ระบบเปิดโฟลเดอร์ย่อย (ปี/เดือน) ให้เอง</p>
          </section>

          <section className="space-y-3">
            <h3 className="text-sm font-semibold">3) ตั้งเวลา</h3>
            <Toggle checked={cfg.enabled} onChange={(v) => set({ enabled: v })} label="ดึงอัตโนมัติทุกวัน" />
            <div className="grid grid-cols-2 gap-3 sm:max-w-md">
              <Field label="เวลา (HH:mm)"><TextInput className="text-base" inputMode="numeric" placeholder="07:30" value={cfg.runAt} onChange={(e) => set({ runAt: e.target.value })} /></Field>
              <Field label="ย้อนหลังกี่วัน" hint="เผื่อไฟล์ที่ส่งช้า"><TextInput className="text-base" inputMode="numeric" value={String(cfg.lookbackDays)} onChange={(e) => set({ lookbackDays: Math.max(1, Math.min(31, Number(e.target.value.replace(/\D/g, '')) || 1)) })} /></Field>
            </div>
          </section>

          <section className="space-y-2">
            <h3 className="text-sm font-semibold">4) ทดสอบ / ดึงทันที</h3>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => check(false)} loading={busy === 'test'} disabled={!st.connected}><Search className="h-4 w-4" />ทดสอบลิงก์ (ไม่นำเข้า)</Button>
              <Button onClick={() => pull(false)} loading={busy === 'run'} disabled={!st.connected || st.running}><PlayCircle className="h-4 w-4" />ดึงตอนนี้</Button>
              <Button variant="secondary" onClick={() => { if (window.confirm('ดึงไฟล์ย้อนหลังตั้งแต่ 1 ม.ค. ของปีนี้ถึงเมื่อวาน? (แถวที่มีอยู่แล้วจะไม่ถูกเพิ่มซ้ำ) อาจใช้เวลาหลายนาที')) void pull(true); }} loading={busy === 'full'} disabled={!st.connected || st.running}>ดึงย้อนหลังทั้งปี</Button>
            </div>
            {test && (
              <div className="rounded-lg border border-line bg-surface p-3 text-sm">
                <div className="mb-1 text-xs text-muted">ช่วงวันที่ของไฟล์: {test.window.from} ถึง {test.window.to}</div>
                {test.sources.map((s) => (
                  <div key={s.plant} className="py-0.5">
                    <b>{s.plant}</b>{' '}
                    {s.ok ? <span className="text-emerald-700">พบไฟล์ในช่วง {s.files} · ใหม่ที่ยังไม่นำเข้า {s.fresh}{s.sample.length ? ` (เช่น ${s.sample.join(', ')})` : ''}</span> : <span className="text-red-600">{s.error}</span>}
                  </div>
                ))}
              </div>
            )}
          </section>

          {last && (
            <section className="space-y-1">
              <h3 className="text-sm font-semibold">ผลการดึงล่าสุด</h3>
              <div className="rounded-lg border border-line bg-surface p-3 text-sm">
                <div className="text-xs text-muted">{when(last.at)} · {last.trigger === 'schedule' ? 'อัตโนมัติ' : 'กดเอง'}</div>
                <div className={cn('font-medium', TONE[last.status])}>{last.message}</div>
                {last.changed.length > 0 && <details className="mt-1 text-xs text-muted"><summary>ไฟล์ที่ถูกแก้ไขหลังนำเข้า ({last.changed.length}) — ระบบไม่แตะแถวเดิม ตรวจแล้วแก้ในตารางเอง</summary><ul className="ml-4 list-disc">{last.changed.map((x) => <li key={x}>{x}</li>)}</ul></details>}
                {last.errors.length > 0 && <details className="mt-1 text-xs" open><summary className="text-red-600">ข้อผิดพลาด ({last.errors.length})</summary><ul className="ml-4 list-disc text-muted">{last.errors.map((x, i) => <li key={i}>{x}</li>)}</ul></details>}
              </div>
            </section>
          )}
        </div>
      )}
    </Modal>
  );
}
