import { useEffect, useMemo, useState } from 'react';
import { Check, FolderPlus, FolderPen, Pencil, Search, Sparkles, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Field, TextInput } from '@/components/ui/Inputs';
import { Modal } from '@/components/ui/Modal';
import { ColorInput } from '@/components/ui/misc';
import { cn } from '@/lib/cn';
import { confirmDialog, toast } from '@/store/ui';
import { AppIcon } from './AppIcon';
import { appsApi, type AppFolder, type AppItem } from './api';

/** An app tile dragged onto a folder (admin) */
export const APP_DRAG_MIME = 'application/x-dochub-app';
const DEFAULT_COLOR = '#F59E0B';

/** A folder on the page: the first four apps inside as small icons, like a phone. An admin can drop an app on it. */
export function FolderTile({ folder, apps, size, admin, onOpen, onEdit, onDropApp }: {
  folder: AppFolder; apps: AppItem[]; size: number; admin: boolean; onOpen: () => void; onEdit: () => void; onDropApp: (key: string) => void;
}) {
  const [over, setOver] = useState(false);
  const color = folder.color || DEFAULT_COLOR;
  const pad = Math.round(size * 0.1), gap = Math.round(size * 0.07), mini = Math.floor((size - pad * 2 - gap) / 2);
  const drop = admin ? {
    onDragOver: (e: React.DragEvent) => { if (e.dataTransfer.types.includes(APP_DRAG_MIME)) { e.preventDefault(); setOver(true); } },
    onDragLeave: (e: React.DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); },
    onDrop: (e: React.DragEvent) => { setOver(false); const k = e.dataTransfer.getData(APP_DRAG_MIME); if (k) { e.preventDefault(); onDropApp(k); } },
  } : {};
  return (
    <div className="group relative flex flex-col items-center" {...drop}>
      <button type="button" onClick={onOpen} title={`โฟลเดอร์ ${folder.name} · ${apps.length} แอป`}
        className={cn('app-tile flex w-full flex-1 flex-col items-center gap-2.5 rounded-3xl px-2 pb-4 pt-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary', over && 'ring-2 ring-primary')}>
        <span className="grid shrink-0 grid-cols-2 content-start rounded-[22%]" style={{ width: size, height: size, padding: pad, gap, background: `${color}38`, boxShadow: `inset 0 0 0 1.5px ${color}80` }}>
          {apps.slice(0, 4).map((a) => <AppIcon key={a.key} app={a} size={mini} />)}
        </span>
        <span className="w-full text-center leading-tight">
          <span className="line-clamp-2 break-words font-medium" style={{ fontSize: size >= 88 ? 15 : size <= 48 ? 12 : 13 }}>{folder.name}</span>
          <span className="mt-0.5 block text-[11px] text-muted">{apps.length} แอป</span>
        </span>
      </button>
      {admin && (
        <button type="button" onClick={onEdit} aria-label={`แก้ไขโฟลเดอร์ ${folder.name}`} title="แก้ไขโฟลเดอร์"
          className="absolute right-1 top-0 grid h-7 w-7 place-items-center rounded-full bg-surface text-muted shadow ring-1 ring-line hover:text-primary sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100">
          <Pencil className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

/** Create / edit a folder: its name, colour, order and which apps are in it (folder = null → a new one) */
export function FolderDialog({ open, folder, folders, apps, onClose, onDone }: {
  open: boolean; folder: AppFolder | null; folders: AppFolder[]; apps: AppItem[]; onClose: () => void; onDone: (deleted?: boolean) => void;
}) {
  const [name, setName] = useState('');
  const [color, setColor] = useState<string | null>(null);
  const [order, setOrder] = useState<number | null>(null);
  const [keys, setKeys] = useState<Set<string>>(new Set());
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setName(folder?.name ?? ''); setColor(folder?.color ?? null); setOrder(folder?.sortOrder ?? null); setQ('');
    setKeys(new Set(folder ? apps.filter((a) => a.folderId === folder.id).map((a) => a.key) : []));
    // only when it opens: a reload of the list must not wipe what is being typed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, folder]);
  const folderName = useMemo(() => new Map(folders.map((f) => [f.id, f.name])), [folders]);
  const list = useMemo(() => { const s = q.trim().toLowerCase(); return apps.filter((a) => !s || a.name.toLowerCase().includes(s)); }, [apps, q]);
  // "Delay" typed as the name → offer every app called … Delay … that is not in another folder
  const word = name.trim().toLowerCase();
  const similar = word.length < 2 ? [] : apps.filter((a) => !keys.has(a.key) && (!a.folderId || a.folderId === folder?.id) && a.name.toLowerCase().includes(word));
  const toggle = (k: string) => setKeys((s) => { const n = new Set(s); if (!n.delete(k)) n.add(k); return n; });

  const save = async () => {
    setBusy(true);
    try {
      const b = { name: name.trim(), color, sortOrder: order, keys: [...keys] };
      if (folder) await appsApi.updateFolder(folder.id, b); else await appsApi.addFolder(b);
      toast.success(folder ? 'บันทึกโฟลเดอร์แล้ว' : 'สร้างโฟลเดอร์แล้ว'); onDone();
    } catch (e) { toast.error(e, 'บันทึกโฟลเดอร์ไม่สำเร็จ'); } finally { setBusy(false); }
  };
  const remove = async () => {
    if (!folder || !(await confirmDialog({ title: 'ลบโฟลเดอร์นี้?', message: `ลบโฟลเดอร์ "${folder.name}" — แอปข้างในไม่ถูกลบ จะกลับไปอยู่หน้ารวม`, danger: true }))) return;
    try { await appsApi.removeFolder(folder.id); toast.success('ลบโฟลเดอร์แล้ว'); onDone(true); } catch (e) { toast.error(e, 'ลบโฟลเดอร์ไม่สำเร็จ'); }
  };
  return (
    <Modal open={open} onClose={onClose} size="lg" icon={folder ? <FolderPen className="h-5 w-5" /> : <FolderPlus className="h-5 w-5" />}
      title={folder ? 'แก้ไขโฟลเดอร์' : 'สร้างโฟลเดอร์'} description="จัดกลุ่มแอปให้ทุกคนเห็นเหมือนกัน — ไม่เปลี่ยนสิทธิ์การเปิดแอป"
      footer={<>
        {folder && <Button variant="secondary" icon={<Trash2 className="h-4 w-4" />} onClick={() => void remove()} className="mr-auto">ลบโฟลเดอร์</Button>}
        <Button variant="secondary" onClick={onClose}>ยกเลิก</Button>
        <Button onClick={() => void save()} loading={busy} disabled={!name.trim()}>{folder ? 'บันทึก' : 'สร้าง'}</Button>
      </>}>
      <div className="space-y-4">
        <div className="grid grid-cols-[1fr_110px] gap-3">
          <Field label="ชื่อโฟลเดอร์" required><TextInput value={name} maxLength={100} autoFocus onChange={(e) => setName(e.target.value)} placeholder="เช่น Delay" /></Field>
          <Field label="ลำดับ"><TextInput type="number" min={0} value={order ?? ''} onChange={(e) => setOrder(e.target.value === '' ? null : Number(e.target.value))} placeholder="ตามชื่อ" /></Field>
        </div>
        <Field group label="สี"><ColorInput value={color} onChange={setColor} allowEmpty /></Field>
        <Field group label={`แอปในโฟลเดอร์ (เลือกแล้ว ${keys.size})`}>
          {similar.length > 0 && (
            <button type="button" onClick={() => setKeys((s) => new Set([...s, ...similar.map((a) => a.key)]))}
              className="mb-2 flex w-full items-center gap-2 rounded-xl bg-primary/10 px-3 py-2.5 text-left text-sm font-medium text-primary hover:bg-primary/15">
              <Sparkles className="h-4 w-4 shrink-0" />เลือกแอปที่ชื่อมี “{name.trim()}” ทั้งหมด ({similar.length})
            </button>
          )}
          <TextInput icon={<Search />} value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหาแอป…" />
          <ul className="mt-2 grid max-h-[38vh] gap-1.5 overflow-auto p-0.5 sm:grid-cols-2">
            {list.map((a) => {
              const on = keys.has(a.key), other = a.folderId && a.folderId !== folder?.id ? folderName.get(a.folderId) : null;
              return (
                <li key={a.key} className="min-w-0">
                  <button type="button" role="checkbox" aria-checked={on} onClick={() => toggle(a.key)}
                    className={cn('flex w-full items-center gap-2.5 rounded-xl border p-2 text-left transition-colors', on ? 'border-primary bg-primary/10' : 'border-line hover:border-primary/50')}>
                    <AppIcon app={a} size={32} />
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 break-words text-sm font-medium leading-tight">{a.name}</span>
                      {(other || a.hidden) && <span className="block truncate text-[11px] text-muted">{[other && `${on ? 'ย้ายจาก' : 'อยู่ใน'} ${other}`, a.hidden && 'ซ่อนอยู่'].filter(Boolean).join(' · ')}</span>}
                    </span>
                    <span className={cn('grid h-5 w-5 shrink-0 place-items-center rounded-md border', on ? 'border-primary bg-primary text-white' : 'border-ink/25')}>{on && <Check className="h-3.5 w-3.5" strokeWidth={3} />}</span>
                  </button>
                </li>
              );
            })}
            {!list.length && <li className="p-2 text-sm text-muted">ไม่พบแอป</li>}
          </ul>
        </Field>
      </div>
    </Modal>
  );
}
