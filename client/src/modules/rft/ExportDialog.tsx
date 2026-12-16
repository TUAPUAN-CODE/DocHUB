import { useState } from 'react';
import { FileText, Presentation } from 'lucide-react';
import { apiError } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Inputs';
import { saveBlob } from '@/lib/xlsxTable';
import { cn } from '@/lib/cn';
import { toast } from '@/store/ui';
import { reportApi } from './api';
import { buildDeck, MONTH_EN_FULL } from './deck';
import { MONTHS_FULL } from './ui';

type Fmt = 'pptx' | 'pdf';

/** the monthly RFT deck (cover, %RFT trends per container type, Warehouse, Summary RFT tables) as PowerPoint or PDF — always from SAP production like the Power BI deck */
export function ExportDialog({ open, onClose, year, defaultMonth }: { open: boolean; onClose: () => void; year: number; defaultMonth: number }) {
  const [fmt, setFmt] = useState<Fmt>('pptx');
  const [month, setMonth] = useState(defaultMonth);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      const [rep, tables] = await Promise.all([reportApi.report(year, null, 'sap'), reportApi.exportData(year, month)]);
      const slides = buildDeck({ year, month, monthly: rep.monthly, target: rep.targets[String(year)] ?? 0.97, groupTargets: rep.groupTargets, tables });
      const name = `RFT_ITC-SK_${MONTH_EN_FULL[month - 1]}_${year}`;
      if (fmt === 'pptx') {
        const { buildPptx } = await import('./exportPptx');
        saveBlob(new Blob([await buildPptx(slides)], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' }), `${name}.pptx`);
      } else {
        const { buildPdf } = await import('./exportPdf');
        saveBlob(await buildPdf(slides), `${name}.pdf`);
      }
      toast.success('สร้างไฟล์แล้ว');
      onClose();
    } catch (e) { toast.error(apiError(e).message); } finally { setBusy(false); }
  };
  const opt = (k: Fmt, icon: React.ReactNode, title: string, sub: string) => (
    <button type="button" onClick={() => setFmt(k)} aria-pressed={fmt === k} className={cn('flex flex-1 items-center gap-3 rounded-xl border p-3 text-left transition-colors', fmt === k ? 'border-primary bg-primary/5' : 'border-line hover:bg-ink/5')}>
      <span className="text-primary">{icon}</span><span><span className="block text-sm font-semibold">{title}</span><span className="block text-xs text-muted">{sub}</span></span>
    </button>
  );
  return (
    <Modal open={open} onClose={onClose} title="Export รายงาน RFT ITC-SK" description="สไลด์รายเดือนตามรูปแบบไฟล์ RFT_November_2026: ปก · %RFT ITC-SK · Can / Cup / Pouch / Spout / Sachet · Warehouse · ตาราง Summary PF1-PF2 · ตาราง Warehouse"
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>ยกเลิก</Button><Button loading={busy} onClick={() => void run()}>สร้างไฟล์</Button></>}>
      <div className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row">
          {opt('pptx', <Presentation className="h-6 w-6" />, 'PowerPoint (.pptx)', 'กราฟและตารางแก้ไขต่อใน PowerPoint ได้')}
          {opt('pdf', <FileText className="h-6 w-6" />, 'PDF (.pdf)', 'พร้อมส่ง/พิมพ์ ฟอนต์ไทยฝังในไฟล์')}
        </div>
        <label className="block text-sm">เดือนที่ต้องการ (ปี {year})
          <Select value={month} onChange={(e) => setMonth(Number(e.target.value))} className="mt-1 block text-base">{MONTHS_FULL.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}</Select>
        </label>
        <div className="text-xs text-muted">กราฟแสดงตั้งแต่ ม.ค. ถึงเดือนที่เลือก · ยอดผลิตจาก SAP (Posting Date) · เส้นแดง = เป้าหมาย (ตั้งแยกกลุ่มได้ที่ท้ายหน้า)</div>
      </div>
    </Modal>
  );
}
