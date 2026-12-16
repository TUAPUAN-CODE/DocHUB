import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, FileSpreadsheet, Info, ShieldCheck, UploadCloud, XCircle } from 'lucide-react';
import { apiError } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Inputs';
import { PageHeader } from '@/components/ui/misc';
import { cn } from '@/lib/cn';
import { toast } from '@/store/ui';
import { CoverageRow, PlanItem, FileReport, Issue, KIND_LABEL, LineRow, rftApi, Severity, SourceKind } from './api';
import { HlTable } from './HlTable';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const SEV: Record<Severity, { label: string; cls: string; icon: JSX.Element }> = {
  error: { label: 'ใช้ไม่ได้', cls: 'border-red-300 bg-red-50 text-red-800', icon: <XCircle className="h-4 w-4 shrink-0" /> },
  warn: { label: 'ควรแก้', cls: 'border-amber-300 bg-amber-50 text-amber-900', icon: <AlertTriangle className="h-4 w-4 shrink-0" /> },
  info: { label: 'รับทราบ', cls: 'border-sky-200 bg-sky-50 text-sky-900', icon: <Info className="h-4 w-4 shrink-0" /> },
};
const STATUS: Record<string, { text: string; cls: string; mark: string }> = {
  ok: { text: 'ปกติ', cls: 'bg-emerald-100 text-emerald-800', mark: '✓' },
  warn: { text: 'มีข้อควรแก้', cls: 'bg-amber-100 text-amber-900', mark: '!' },
  error: { text: 'ใช้ไม่ได้', cls: 'bg-red-100 text-red-800', mark: '✕' },
  missing: { text: 'ยังไม่มีไฟล์', cls: 'bg-ink/5 text-muted', mark: '–' },
};

function IssueItem({ i }: { i: Issue }) {
  const s = SEV[i.severity];
  return (
    <li className={cn('rounded-lg border p-3 text-sm', s.cls)}>
      <div className="flex items-start gap-2">
        {s.icon}
        <div className="min-w-0 flex-1">
          <div className="font-medium">{i.message} <span className="ml-1 rounded bg-white/70 px-1.5 py-0.5 text-xs font-normal">{s.label} · {i.count.toLocaleString()} แห่ง</span></div>
          {(i.sheet || i.column) && <div className="mt-0.5 text-xs opacity-80">{i.sheet && <>ชีต: {i.sheet}</>}{i.sheet && i.column && ' · '}{i.column && <>คอลัมน์: {i.column}</>}</div>}
          {i.examples.length > 0 && (
            <ul className="mt-1.5 space-y-0.5 text-xs">
              {i.examples.map((e, k) => <li key={k} className="break-words">{e.row !== undefined && <b>แถว {e.row}</b>}{e.row !== undefined && e.value ? ' : ' : ''}{e.value}</li>)}
              {i.count > i.examples.length && <li className="opacity-70">… และอีก {(i.count - i.examples.length).toLocaleString()} แห่ง</li>}
            </ul>
          )}
          {i.hint && <div className="mt-1.5 text-xs"><b>ทำอย่างไร:</b> {i.hint}</div>}
        </div>
      </div>
    </li>
  );
}

function ReportCard({ r, open: o }: { r: FileReport; open?: boolean }) {
  const [open, setOpen] = useState(!!o);
  const st = STATUS[r.status];
  const counts = (['error', 'warn', 'info'] as Severity[]).map((s) => [s, r.issues.filter((x) => x.severity === s).length] as const).filter(([, n]) => n);
  return (
    <div className="rounded-xl border border-line bg-surface">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-start gap-3 p-3 text-left">
        <span className={cn('mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm font-bold', st.cls)} aria-label={st.text}>{st.mark}</span>
        <div className="min-w-0 flex-1">
          <div className="break-all font-medium">{r.file}</div>
          <div className="mt-0.5 text-xs text-muted">
            {KIND_LABEL[r.kind]}{r.period && ` · ${MONTHS[r.period.month - 1]} ${r.period.year}`}{r.plant && ` · ${r.plant}`} · {st.text}
            {r.rowsRead > 0 && <> · อ่านได้ {r.rowsKept.toLocaleString()} จาก {r.rowsRead.toLocaleString()} แถว</>}
          </div>
          {counts.length > 0 && <div className="mt-1 flex flex-wrap gap-1.5 text-xs">{counts.map(([s, n]) => <span key={s} className={cn('rounded border px-1.5 py-0.5', SEV[s].cls)}>{SEV[s].label} {n} เรื่อง</span>)}</div>}
        </div>
        <ChevronDown className={cn('mt-1 h-4 w-4 shrink-0 text-muted transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="space-y-3 border-t border-line p-3">
          <div className="text-xs text-muted">
            {r.usedSheet ? <>ใช้ชีต <b className="text-ink">{r.usedSheet}</b> (หัวตารางอยู่แถว {r.headerRow})</> : 'ไม่ได้ใช้ชีตใดเลย'}
            {r.sheets.length > 1 && <> · ชีตทั้งหมด: {r.sheets.map((s) => `${s.name}${s.used ? ' ✓' : ''}`).join(', ')}</>}
          </div>
          {r.columnsMissing.length > 0 && <div className="rounded-lg border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900">คอลัมน์ที่หาไม่เจอ: {r.columnsMissing.join(', ')}</div>}
          {r.issues.length === 0 ? <div className="flex items-center gap-2 text-sm text-emerald-700"><CheckCircle2 className="h-4 w-4" /> ไม่พบปัญหา</div> : <ul className="space-y-2">{r.issues.map((i, k) => <IssueItem key={`${i.code}${k}`} i={i} />)}</ul>}
        </div>
      )}
    </div>
  );
}

function CoverageTable({ rows, onPick }: { rows: CoverageRow[]; onPick: (file: string) => void }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-line bg-surface">
      <HlTable className="w-full min-w-[640px] text-center text-xs">
        <thead><tr className="text-muted"><th className="p-2 text-left font-medium">แหล่งข้อมูล</th>{MONTHS.map((m) => <th key={m} className="p-2 font-medium">{m}</th>)}</tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-t border-line">
              <td className="whitespace-nowrap p-2 text-left font-medium">{r.label}</td>
              {r.months.map((c, k) => (
                <td key={k} className="p-1">
                  <button type="button" disabled={!c.file} onClick={() => c.file && onPick(c.file)} title={`${r.label} ${MONTHS[k]} — ${STATUS[c.status].text}${c.file ? `\n${c.file}` : ''}`}
                    className={cn('h-8 w-full min-w-[34px] rounded-md font-bold', STATUS[c.status].cls, c.file && 'hover:ring-2 hover:ring-primary/40')}>{STATUS[c.status].mark}</button>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </HlTable>
    </div>
  );
}

/**
 * "ตรวจข้อมูล RFT": drop the Excel files of the RFT Report (nothing is imported) and read, in Thai, which file / sheet / column / row /
 * line cannot be used and what to do. The table shows which month of which source still has no file or has problems.
 */
export default function RftCheckPage() {
  const input = useRef<HTMLInputElement>(null);
  const imp = useRef<HTMLInputElement>(null);
  const [done, setDone] = useState<{ item: PlanItem; added: number; failed: number }[]>([]);
  const [kind, setKind] = useState<SourceKind | ''>('');
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [fresh, setFresh] = useState<FileReport[]>([]);
  const [year, setYear] = useState(new Date().getFullYear());
  const [years, setYears] = useState<number[]>([]);
  const [cov, setCov] = useState<CoverageRow[]>([]);
  const [saved, setSaved] = useState<FileReport[]>([]);
  const [pick, setPick] = useState<string | null>(null);
  const [lines, setLines] = useState<LineRow[] | null>(null);

  const load = useCallback(async (y: number) => {
    try { const r = await rftApi.checks(y); setCov(r.coverage); setSaved(r.reports); setYears(r.years); }
    catch (e) { toast.error(apiError(e).message, 'โหลดสรุปไม่สำเร็จ'); }
  }, []);
  useEffect(() => { void load(year); }, [load, year]);

  const run = async (files: File[]) => {
    const ok = files.filter((f) => /\.xlsx?$/i.test(f.name));
    if (!ok.length) return void toast.error('ต้องเป็นไฟล์ Excel (.xlsx)');
    setBusy(true);
    try { const r = await rftApi.check(ok, kind || undefined); setFresh(r.reports); setPick(null); await load(year); }
    catch (e) { toast.error(apiError(e).message, 'ตรวจไฟล์ไม่สำเร็จ'); } finally { setBusy(false); }
  };
  const importFiles = async (files: File[]) => {
    const ok = files.filter((f) => /\.xlsx?$/i.test(f.name));
    if (!ok.length) return void toast.error('ต้องเป็นไฟล์ Excel (.xlsx)');
    setBusy(true);
    try {
      const plan = await rftApi.importPlan(ok, kind || undefined);
      const out: { item: PlanItem; added: number; failed: number }[] = [];
      for (const item of plan.items) {
        let added = 0, failed = 0;
        if (!item.error && item.sheetId) {
          for (let i = 0; i < item.rows.length; i += 400) {
            const chunk = item.rows.slice(i, i + 400);
            try { await rftApi.importRows(item.sheetId, chunk); added += chunk.length; } catch (e) { failed += chunk.length; toast.error(apiError(e).message, `นำเข้า ${item.file} ไม่สำเร็จบางส่วน`); }
          }
        }
        out.push({ item, added, failed });
      }
      setDone(out); setFresh(plan.items.map((x) => x.report)); await load(year);
    } catch (e) { toast.error(apiError(e).message, 'นำเข้าไม่สำเร็จ'); } finally { setBusy(false); }
  };
  const checkData = async () => {
    setBusy(true);
    try { const r = await rftApi.checkData(year); setFresh(r.reports.filter((x) => x.status !== 'ok' || x.rowsRead > 0)); setPick(null); await load(year); if (!r.reports.length) toast.error('ยังไม่พบไฟล์ของปีนี้ในโฟลเดอร์ RFT Report ITC-SK (ให้ผู้ดูแลรัน scripts/buildRft.ts ก่อน)'); }
    catch (e) { toast.error(apiError(e).message, 'ตรวจข้อมูลไม่สำเร็จ'); } finally { setBusy(false); }
  };
  const picked = pick ? saved.find((r) => r.file === pick) : null;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader icon={<ShieldCheck />} title="ตรวจข้อมูล RFT" subtitle="ตรวจข้อมูลที่พนักงานกรอกใน DocHUB (โฟลเดอร์ RFT Report ITC-SK) ว่าไฟล์ / ชีต / คอลัมน์ / แถว / ไลน์ไหนมีปัญหา — ตรวจอย่างเดียว ไม่แก้ข้อมูล" />

      <section className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface p-4">
        <div className="min-w-0 flex-1 text-sm">ตรวจข้อมูลที่กรอกแล้วทุกไฟล์ของปี <b>{year}</b> (NRFT PF1 / PF2 · ปิดฉลาก · Load · SAP)</div>
        <Button loading={busy} icon={<ShieldCheck className="h-4 w-4" />} onClick={() => void checkData()}>ตรวจข้อมูลที่กรอก</Button>
      </section>

      <details className="rounded-2xl border border-line bg-surface p-4">
        <summary className="cursor-pointer text-sm font-medium">ตรวจไฟล์ Excel ก่อนนำเข้า (ไม่บังคับ)</summary>
        <div className="mt-3 space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm">
            <span className="mb-1 block text-muted">ประเภทไฟล์</span>
            <Select value={kind} onChange={(e) => setKind(e.target.value as SourceKind | '')} className="min-w-[220px] text-base">
              <option value="">ดูจากชื่อไฟล์ (อัตโนมัติ)</option>
              {(Object.keys(KIND_LABEL) as SourceKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
            </Select>
          </label>
        </div>
        <div
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); void run([...e.dataTransfer.files]); }}
          className={cn('flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed p-8 text-center', drag ? 'border-primary bg-primary/5' : 'border-line bg-surface')}>
          <UploadCloud className="h-9 w-9 text-primary" />
          <div className="text-sm">วางไฟล์ที่นี่ (ได้ครั้งละหลายไฟล์) หรือ</div>
          <Button loading={busy} icon={<FileSpreadsheet className="h-4 w-4" />} onClick={() => input.current?.click()}>เลือกไฟล์ Excel</Button>
          <input ref={input} type="file" accept=".xlsx,.xls" multiple hidden onChange={(e) => { void run([...(e.target.files ?? [])]); e.target.value = ''; }} />
          <div className="text-xs text-muted">NRFT2026-11-PF1.xlsx · IR-PD2026-11-….xlsx · NRFT2026-11-WH.xlsx · Product Quantity2026-11-SAP.xlsx</div>
        </div>
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line p-3 text-sm">
          <div className="min-w-0 flex-1">นำเข้าไฟล์เข้า DocHUB: ระบบอ่าน แปลงชื่อไลน์ ตัดแถวซ้ำ แล้วเพิ่มลงชีตของเดือนนั้น (ต้องรัน buildRft.ts ของปีนั้นแล้ว)</div>
          <Button loading={busy} variant="secondary" icon={<UploadCloud className="h-4 w-4" />} onClick={() => imp.current?.click()}>เลือกไฟล์เพื่อนำเข้า</Button>
          <input ref={imp} type="file" accept=".xlsx,.xls" multiple hidden onChange={(e) => { void importFiles([...(e.target.files ?? [])]); e.target.value = ''; }} />
        </div>
        </div>
      </details>

      {done.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-base font-semibold">ผลการนำเข้า</h2>
          {done.map(({ item, added, failed }) => (
            <div key={item.file} className={cn('rounded-xl border p-3 text-sm', item.error || failed ? 'border-red-300 bg-red-50 text-red-800' : 'border-emerald-300 bg-emerald-50 text-emerald-900')}>
              <div className="break-all font-medium">{item.file}{item.targetFile && <> → {item.targetFile}</>}</div>
              {item.error ? <div>{item.error}</div> : <div>เพิ่ม {added.toLocaleString()} แถว · ข้ามแถวซ้ำ {item.duplicates.toLocaleString()}{failed > 0 && <> · ไม่สำเร็จ {failed.toLocaleString()}</>}</div>}
              {item.unresolvedLines.length > 0 && <div className="mt-1 text-xs">ไลน์ที่ระบบไม่รู้จัก (เว้นว่างไว้ และจดชื่อเดิมในหมายเหตุนำเข้า): {item.unresolvedLines.join(', ')}</div>}
            </div>
          ))}
        </section>
      )}

      {fresh.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-base font-semibold">ผลการตรวจครั้งนี้</h2>
          {fresh.map((r) => <ReportCard key={r.file} r={r} open={fresh.length === 1 || r.status !== 'ok'} />)}
        </section>
      )}

      <section className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">เดือนไหนมีไฟล์ / มีปัญหา</h2>
          <Select value={year} onChange={(e) => setYear(+e.target.value)} className="w-28 text-base">
            {[...new Set([year, new Date().getFullYear(), ...years])].sort().map((y) => <option key={y} value={y}>{y}</option>)}
          </Select>
        </div>
        <CoverageTable rows={cov} onPick={setPick} />
        <div className="flex flex-wrap gap-2 text-xs text-muted">{(['ok', 'warn', 'error', 'missing'] as const).map((s) => <span key={s} className={cn('rounded px-1.5 py-0.5', STATUS[s].cls)}>{STATUS[s].mark} {STATUS[s].text}</span>)}<span>แตะช่องเพื่อดูรายงานของไฟล์นั้น</span></div>
        {picked && <ReportCard r={picked} open />}
      </section>

      <section className="space-y-2">
        <button type="button" className="text-sm text-primary" onClick={() => { if (!lines) void rftApi.lines().then((r) => setLines(r.lines)).catch((e) => toast.error(apiError(e).message)); else setLines(null); }}>
          {lines ? 'ซ่อน' : 'ดู'}รายชื่อไลน์ที่ระบบรู้จัก (ชื่อในไฟล์จะถูกเทียบกับรายการนี้)
        </button>
        {lines && (
          <div className="overflow-x-auto rounded-xl border border-line bg-surface"><HlTable className="w-full text-sm">
            <thead><tr className="text-left text-muted"><th className="p-2">ไลน์</th><th className="p-2">ประเภท</th><th className="p-2">โรง</th></tr></thead>
            <tbody>{lines.map((l) => <tr key={l.id} className="border-t border-line"><td className="p-2">{l.name}</td><td className="p-2">{l.type ?? '—'}</td><td className="p-2">{l.plant ?? <span className="text-amber-700">ยังไม่ระบุ</span>}</td></tr>)}</tbody>
          </HlTable></div>
        )}
      </section>
    </div>
  );
}
