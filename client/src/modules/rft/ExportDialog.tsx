import { useRef, useState } from 'react';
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
const ART_KEY = 'rft.exportArt', CREDIT_KEY = 'rft.exportArtCredit';
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* storage full or blocked: the picture just isn't remembered */ } };

/** the bundled illustrations (cat + dog on the cover, a row of pets on the closing page) as data URLs */
async function assetData(which: 'pair' | 'group'): Promise<string | null> {
  try {
    const url = which === 'pair' ? (await import('./assets/pets-pair.png?url')).default : (await import('./assets/pets-group.png?url')).default;
    const blob = await (await fetch(url)).blob();
    return await new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
  } catch { return null; }
}

/** the picture the user chose (e.g. a 3D character from Freepik), shrunk to 900 px and kept as PNG so a transparent background survives */
function loadArt(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, 900 / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); resolve(c.toDataURL('image/png'));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('เปิดไฟล์ภาพไม่ได้')); };
    img.src = url;
  });
}

/** the monthly RFT deck (cover, %RFT trends per container type, Warehouse, Summary RFT tables) as PowerPoint or PDF — always from SAP production like the Power BI deck */
export function ExportDialog({ open, onClose, year, defaultMonth, baseline }: { open: boolean; onClose: () => void; year: number; defaultMonth: number; baseline: number }) {
  const [fmt, setFmt] = useState<Fmt>('pptx');
  const [month, setMonth] = useState(defaultMonth);
  const [busy, setBusy] = useState(false);
  const [art, setArt] = useState<string | null>(() => read(ART_KEY));
  const [credit, setCredit] = useState(() => read(CREDIT_KEY) ?? '');
  const pick = useRef<HTMLInputElement>(null);
  const run = async () => {
    setBusy(true);
    try {
      const [rep, tables] = await Promise.all([reportApi.report(year, null, 'daily'), reportApi.exportData(year, month)]);
      const [pair, group] = await Promise.all([art ? Promise.resolve(art) : assetData('pair'), assetData('group')]);
      const deco = { art: pair, artWide: group, credit: art && credit ? credit : undefined };
      const slides = buildDeck({ year, month, monthly: rep.monthly, target: baseline, tables });
      const name = `RFT_ITC-SK_${MONTH_EN_FULL[month - 1]}_${year}`;
      if (fmt === 'pptx') {
        const { buildPptx } = await import('./exportPptx');
        saveBlob(new Blob([await buildPptx(slides, deco)], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' }), `${name}.pptx`);
      } else {
        const { buildPdf } = await import('./exportPdf');
        saveBlob(await buildPdf(slides, deco), `${name}.pdf`);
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
    <Modal open={open} onClose={onClose} title="Export รายงาน RFT ITC-SK" description="สไลด์รายเดือนตามรูปแบบไฟล์ RFT_November_2026: ปก · %RFT ITC-SK · Can / Cup / Pouch / Spout / Sachet · Warehouse · ตาราง Summary PF1-PF2 · ตาราง Warehouse (ดีไซน์เรียบ ขาว-น้ำเงิน-ส้ม)"
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>ยกเลิก</Button><Button loading={busy} onClick={() => void run()}>สร้างไฟล์</Button></>}>
      <div className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row">
          {opt('pptx', <Presentation className="h-6 w-6" />, 'PowerPoint (.pptx)', 'กราฟและตารางแก้ไขต่อใน PowerPoint ได้')}
          {opt('pdf', <FileText className="h-6 w-6" />, 'PDF (.pdf)', 'พร้อมส่ง/พิมพ์ ฟอนต์ไทยฝังในไฟล์')}
        </div>
        <label className="block text-sm">เดือนที่ต้องการ (ปี {year})
          <Select value={month} onChange={(e) => setMonth(Number(e.target.value))} className="mt-1 block text-base">{MONTHS_FULL.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}</Select>
        </label>
        <div className="rounded-xl border border-line p-3 text-sm">
          <div className="font-semibold">รูปตกแต่งหน้าปก</div>
          <div className="mt-0.5 text-xs text-muted">ปกติใช้ภาพหมา-แมวที่ระบบมีให้ ถ้าต้องการเปลี่ยนให้เลือกรูป PNG พื้นหลังโปร่งใส (เช่นจาก Freepik) รูปเก็บในเครื่องนี้เท่านั้น ไม่ถูกอัปโหลดขึ้นเซิร์ฟเวอร์หรือ GitHub</div>
          <div className="mt-2 flex items-center gap-3">
            {art && <img src={art} alt="" className="h-16 w-16 rounded-lg bg-[#1769E0] object-contain" />}
            <input ref={pick} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => {
              const f = e.target.files?.[0]; e.target.value = '';
              if (f) loadArt(f).then((d) => { setArt(d); write(ART_KEY, d); }).catch((er) => toast.error(er.message));
            }} />
            <Button variant="secondary" onClick={() => pick.current?.click()}>{art ? 'เปลี่ยนรูป' : 'เลือกรูป'}</Button>
            {art && <Button variant="secondary" onClick={() => { setArt(null); write(ART_KEY, null); }}>เอารูปออก</Button>}
          </div>
          {art && <label className="mt-2 block text-xs text-muted">เครดิตรูปที่พิมพ์ไว้ท้ายสไลด์ (ถ้าใช้รูปฟรีที่ต้องให้เครดิต เช่น Freepik)
            <input value={credit} onChange={(e) => { setCredit(e.target.value); write(CREDIT_KEY, e.target.value); }} className="mt-1 block w-full rounded-lg border border-line bg-transparent px-3 py-2 text-base text-ink" />
          </label>}
        </div>
        <div className="text-xs text-muted">กราฟแสดงตั้งแต่ ม.ค. ถึงเดือนที่เลือก · ยอดผลิตจาก SAP (Posting Date) · เส้นส้มประ = Baseline</div>
      </div>
    </Modal>
  );
}
