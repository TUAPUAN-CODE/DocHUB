import { useEffect, useState } from 'react';
import { Download, Scale, Search } from 'lucide-react';
import { apiError } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Segmented, Select, TextInput } from '@/components/ui/Inputs';
import { PageHeader } from '@/components/ui/misc';
import { toast } from '@/store/ui';
import { Filter, netweightApi, Reading, Summary } from './api';

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const PAGE = 1000;
const f2 = (v: number | null) => (v === null ? '' : v.toFixed(2));

function csv(name: string, head: string[], rows: (string | number | null)[][]) {
  const esc = (v: string | number | null) => { const s = v === null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const text = '﻿' + [head, ...rows].map((r) => r.map(esc).join(',')).join('\r\n');   // BOM so Excel reads the Thai text
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  a.download = name; a.click(); URL.revokeObjectURL(a.href);
}

/** "Netweight QC": what QC weighed (scale database), with line, customer and product code. Read only. */
export default function NetweightPage() {
  const [f, setF] = useState<Filter>({ from: today(), to: today() });
  const [mode, setMode] = useState<'summary' | 'readings'>('summary');
  const [lines, setLines] = useState<string[]>([]);
  const [customers, setCustomers] = useState<string[]>([]);
  const [sum, setSum] = useState<Summary[]>([]);
  const [rd, setRd] = useState<Reading[]>([]);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => { netweightApi.options().then((o) => { setLines(o.lines); setCustomers(o.customers); }).catch((e) => toast.error(apiError(e).message, 'โหลดตัวเลือกไม่สำเร็จ')); }, []);

  const run = async (more = false) => {
    setBusy(true);
    try {
      if (mode === 'summary') { setSum((await netweightApi.summary(f)).rows); setDone(true); return; }
      const off = more ? rd.length : 0;
      const r = await netweightApi.readings(f, PAGE, off);
      setRd(more ? [...rd, ...r.rows] : r.rows); setTotal(r.total); setDone(true);
    } catch (e) { toast.error(apiError(e).message, 'ดึงข้อมูลไม่สำเร็จ'); } finally { setBusy(false); }
  };
  const set = (k: keyof Filter, v: string) => { setF({ ...f, [k]: v }); setDone(false); };

  const download = async () => {
    if (mode === 'summary') return csv(`netweight-summary-${f.from}_${f.to}.csv`, ['วันที่', 'Line', 'ลูกค้า', 'Code ผลิต', 'จำนวนครั้งที่ชั่ง', 'Netweight เฉลี่ย', 'ต่ำสุด', 'สูงสุด', 'เป้า'], sum.map((s) => [s.day, s.line, s.customer, s.code, s.n, f2(s.avg), f2(s.min), f2(s.max), f2(s.target)]));
    setBusy(true);
    try {
      const all: Reading[] = [];
      for (let off = 0; ; off += 5000) { const r = await netweightApi.readings(f, 5000, off); all.push(...r.rows); if (all.length >= r.total || !r.rows.length) break; }
      csv(`netweight-${f.from}_${f.to}.csv`, ['เวลา', 'Line', 'ลูกค้า', 'Code ผลิต', 'รายละเอียด', 'Work Order', 'รอบ', 'Netweight', 'เป้า'], all.map((r) => [r.at.replace('T', ' ').slice(0, 19), r.line, r.customer, r.code, r.description, r.workOrder, r.round, f2(r.netWeight), f2(r.target)]));
    } catch (e) { toast.error(apiError(e).message, 'ดาวน์โหลดไม่สำเร็จ'); } finally { setBusy(false); }
  };

  const rows = mode === 'summary' ? sum.length : rd.length;
  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <PageHeader icon={<Scale />} title="Netweight QC" subtitle="ค่า Netweight ที่ QC ชั่ง พร้อม Line, ลูกค้า, Code ผลิต — อ่านจากฐานเครื่องชั่ง (อ่านอย่างเดียว) เลือกได้ครั้งละไม่เกิน 31 วัน" />
      <section className="flex flex-wrap items-end gap-3 rounded-2xl border border-line bg-surface p-4">
        <label className="text-xs text-muted">ตั้งแต่<TextInput type="date" value={f.from} onChange={(e) => set('from', e.target.value)} className="mt-0.5 block text-base" /></label>
        <label className="text-xs text-muted">ถึง<TextInput type="date" value={f.to} onChange={(e) => set('to', e.target.value)} className="mt-0.5 block text-base" /></label>
        <label className="text-xs text-muted">Line<Select value={f.line ?? ''} onChange={(e) => set('line', e.target.value)} className="mt-0.5 block text-base"><option value="">ทุก Line</option>{lines.map((l) => <option key={l} value={l}>{l}</option>)}</Select></label>
        <label className="text-xs text-muted">ลูกค้า<Select value={f.customer ?? ''} onChange={(e) => set('customer', e.target.value)} className="mt-0.5 block text-base"><option value="">ทุกลูกค้า</option>{customers.map((c) => <option key={c} value={c}>{c}</option>)}</Select></label>
        <label className="text-xs text-muted">Code ผลิต<TextInput value={f.code ?? ''} onChange={(e) => set('code', e.target.value)} placeholder="บางส่วนของ Code" className="mt-0.5 block text-base" /></label>
        <Segmented value={mode} onChange={(v) => { setMode(v); setDone(false); }} options={[{ value: 'summary', label: 'สรุปรายวัน' }, { value: 'readings', label: 'ทุกค่าที่ชั่ง' }]} />
        <Button loading={busy} icon={<Search className="h-4 w-4" />} onClick={() => void run()}>ดึงข้อมูล</Button>
        <Button variant="secondary" loading={busy} disabled={!done || !rows} icon={<Download className="h-4 w-4" />} onClick={() => void download()}>ดาวน์โหลด CSV</Button>
      </section>

      {done && (mode === 'summary' ? (
        <div className="overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-line text-left text-xs text-muted"><th className="p-2">วันที่</th><th className="p-2">Line</th><th className="p-2">ลูกค้า</th><th className="p-2">Code ผลิต</th><th className="p-2 text-right">ครั้งที่ชั่ง</th><th className="p-2 text-right">เฉลี่ย</th><th className="p-2 text-right">ต่ำสุด</th><th className="p-2 text-right">สูงสุด</th><th className="p-2 text-right">เป้า</th></tr></thead>
            <tbody>{sum.map((s, i) => <tr key={i} className="border-b border-line/50"><td className="p-2">{s.day}</td><td className="p-2">{s.line}</td><td className="p-2">{s.customer}</td><td className="p-2 break-all">{s.code}</td><td className="p-2 text-right tabular-nums">{s.n.toLocaleString()}</td><td className="p-2 text-right tabular-nums">{f2(s.avg)}</td><td className="p-2 text-right tabular-nums">{f2(s.min)}</td><td className="p-2 text-right tabular-nums">{f2(s.max)}</td><td className="p-2 text-right tabular-nums">{f2(s.target)}</td></tr>)}
              {!sum.length && <tr><td colSpan={9} className="p-4 text-center text-muted">ไม่พบข้อมูลในช่วงนี้</td></tr>}</tbody>
          </table>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="text-xs text-muted">แสดง {rd.length.toLocaleString()} จาก {total.toLocaleString()} ค่า</div>
          <div className="overflow-x-auto rounded-xl border border-line bg-surface">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-line text-left text-xs text-muted"><th className="p-2">เวลา</th><th className="p-2">Line</th><th className="p-2">ลูกค้า</th><th className="p-2">Code ผลิต</th><th className="p-2">Work Order</th><th className="p-2 text-right">รอบ</th><th className="p-2 text-right">Netweight</th><th className="p-2 text-right">เป้า</th></tr></thead>
              <tbody>{rd.map((r) => <tr key={r.id} className="border-b border-line/50"><td className="p-2 whitespace-nowrap">{r.at.replace('T', ' ').slice(0, 19)}</td><td className="p-2">{r.line}</td><td className="p-2">{r.customer}</td><td className="p-2 break-all">{r.code}</td><td className="p-2">{r.workOrder}</td><td className="p-2 text-right tabular-nums">{r.round}</td><td className="p-2 text-right tabular-nums">{f2(r.netWeight)}</td><td className="p-2 text-right tabular-nums">{f2(r.target)}</td></tr>)}
                {!rd.length && <tr><td colSpan={8} className="p-4 text-center text-muted">ไม่พบข้อมูลในช่วงนี้</td></tr>}</tbody>
            </table>
          </div>
          {rd.length < total && <Button variant="secondary" loading={busy} onClick={() => void run(true)}>โหลดเพิ่ม</Button>}
        </div>
      ))}
    </div>
  );
}
