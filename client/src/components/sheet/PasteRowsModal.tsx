import { useMemo, useState } from 'react';
import { ClipboardPaste } from 'lucide-react';
import { parseTsv } from '@/lib/csv';
import type { Column } from '@/types';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { addPastedRows, pasteToRows } from './pasteRows';

/** Paste rows copied from Excel / Google Sheets into a box (when Ctrl+V on the grid is not convenient) — they become new rows, columns in the order of the table */
export function PasteRowsModal({ open, onClose, sheetId, columns, onDone }: { open: boolean; onClose: () => void; sheetId: string; columns: Column[]; onDone: () => void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const rows = useMemo(() => (text.trim() ? pasteToRows(columns, parseTsv(text), 0) : []), [text, columns]);
  const close = () => { setText(''); onClose(); };
  const run = async () => {
    setBusy(true);
    const n = await addPastedRows(sheetId, columns, parseTsv(text), 0);
    setBusy(false);
    if (n) { onDone(); close(); }
  };
  return (
    <Modal open={open} onClose={close} size="lg" icon={<ClipboardPaste />} title="วางข้อมูลจาก Excel"
      description={`ใน Excel เลือกช่วงเซลล์ (ทุกแถวที่ต้องการ เริ่มจากคอลัมน์ ${columns[0]?.name ?? ''}) → Ctrl+C แล้ววางที่ช่องด้านล่าง → Ctrl+V · ช่องที่คำนวณอัตโนมัติจะถูกข้ามและคำนวณใหม่ให้`}
      footer={<><Button variant="secondary" onClick={close}>ยกเลิก</Button><Button loading={busy} disabled={!rows.length} onClick={() => void run()}>เพิ่ม {rows.length ? rows.length.toLocaleString() : ''} แถว</Button></>}>
      <textarea autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="วางข้อมูลที่ copy จาก Excel ที่นี่ (Ctrl+V)" spellCheck={false}
        className="h-64 w-full resize-y rounded-xl border border-line bg-surface p-3 font-mono text-[16px] outline-none focus:ring-2 focus:ring-primary/40 sm:text-xs" />
      <p className="mt-2 text-xs text-muted">{rows.length ? `พบ ${rows.length.toLocaleString()} แถว (ข้ามแถวหัวตารางให้เอง)` : 'ยังไม่มีข้อมูล'}</p>
    </Modal>
  );
}
