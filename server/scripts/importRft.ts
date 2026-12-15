/**
 * Imports the factory's Excel logs into the monthly files built by scripts/buildRft.ts (RFT Report ITC-SK / IR QC DATA / …):
 *   NRFT20xx-MM-PF1/PF2.xlsx  → IR LINE PF1|PF2 yyyy-MM   (ชีต IR QC Line)
 *   IR-PD…หลุดไป WH.xlsx       → IR ปิดฉลาก yyyy-MM        (ชีต IR QC ปิดฉลาก)
 *   NRFT…-WH.xlsx / Load       → IR Load yyyy-MM           (ชีต IR QC Load)
 * Takes folders and/or .zip files (a zip is unpacked into a temp folder with `tar`, which Windows 10+ has). The Excel files are read at run
 * time and never copied into the repository. Every sheet of a workbook that has the IR header is read (one sheet per area is fine).
 * Old IR numbers are kept as they are (an IR number that does not fit the new format goes to "หมายเลข IR เดิม").
 * A row already in the sheet (same signature) is skipped, so the script can be run again.
 *
 *   cd server
 *   set DOCHUB_URL=http://localhost:4000/api & set DOCHUB_USER=<admin> & set DOCHUB_PASSWORD=…
 *   npx ts-node --transpile-only scripts/importRft.ts "D:\\...\\151226\\PF1PF2.zip" "D:\\...\\Load.zip" "D:\\...\\ปิดฉลาก.zip" [--year 2026] [--from-month 1] [--to-month 11] [--dry]
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { irLineVals, irWhVals, signature, Vals } from '../src/modules/rft/mapRows';
import { DEFAULT_LINES, LINE_TYPES, LineDef, mergeRegistry, PLANT_OF_ID } from '../src/modules/rft/lines';
import { RFT_NAMES } from '../src/modules/rft/model';
import { detectKind, targetOf } from '../src/modules/rft/naming';
import { headerIndex, parseIrLineRows, parseIrWhRows, periodOfFileName, readSheets } from '../src/modules/rft/parse';

const API = (process.env.DOCHUB_URL ?? 'http://localhost:4000/api').replace(/\/+$/, '');
const args = process.argv.slice(2);
const opt = (n: string, d: string) => { const i = args.indexOf(`--${n}`); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const YEAR = Number(opt('year', '2026')), M_FROM = Number(opt('from-month', '1')), M_TO = Number(opt('to-month', '11'));
const DRY = args.includes('--dry');
const inputs = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--') && args[i - 1] !== '--dry'));

let token = '';
async function call<T = any>(method: string, p: string, body?: unknown): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const r = await fetch(`${API}${p}`, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const j: any = await r.json().catch(() => ({}));
    if (r.status === 429 && attempt < 8) { await new Promise((s) => setTimeout(s, 3000 * (attempt + 1))); continue; }
    if (!r.ok || j.success === false) throw new Error(`${method} ${p}: ${j?.error?.message ?? r.status}`);
    return j.data as T;
  }
}

/** every .xlsx under the given folders; a .zip is unpacked first */
function collect(): string[] {
  const out: string[] = [];
  const walk = (d: string) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else if (/\.xlsx$/i.test(e.name) && !e.name.startsWith('~$')) out.push(f); } };
  for (const a of inputs) {
    if (!fs.existsSync(a)) throw new Error(`ไม่พบ ${a}`);
    if (fs.statSync(a).isDirectory()) { walk(a); continue; }
    if (/\.zip$/i.test(a)) {
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rft-import-'));
      console.log(`แตก ${path.basename(a)} → ${tmp}`);
      execFileSync('tar', ['-xf', a, '-C', tmp], { stdio: 'inherit' });
      walk(tmp);
    } else if (/\.xlsx$/i.test(a)) out.push(a);
  }
  return out;
}

async function main() {
  if (!inputs.length) throw new Error('ระบุโฟลเดอร์หรือไฟล์ .zip / .xlsx อย่างน้อย 1 อย่าง');
  const u = process.env.DOCHUB_USER, p = process.env.DOCHUB_PASSWORD;
  if (!u || !p) throw new Error('ตั้ง DOCHUB_USER และ DOCHUB_PASSWORD (บัญชี master/admin)');
  token = (await call('POST', '/auth/login', { username: u, password: p })).accessToken;

  // 1) file ids by name: walk the RFT folder once
  const tree = await call<any[]>('GET', '/folders/tree');
  const rootF = tree.find((f) => !f.parentId && f.name === RFT_NAMES.root);
  if (!rootF) throw new Error(`ไม่พบโฟลเดอร์ ${RFT_NAMES.root} — รัน scripts/buildRft.ts ก่อน`);
  const fileIds = new Map<string, string>();
  const stack = [rootF.id as string];
  while (stack.length) { const c = await call<any>('GET', `/folders/${stack.pop()}/contents`); for (const f of c.files) fileIds.set(f.name, f.id); for (const s of c.subfolders) stack.push(s.id); }
  const sheetOf = async (file: string, sheet: string) => {
    const id = fileIds.get(file); if (!id) return null;
    const sh = (await call('GET', `/files/${id}`)).sheets.find((x: any) => x.name === sheet); return sh ? (sh.id as string) : null;
  };

  // 2) the line registry = start-up lines + the sheet "ไลน์" of RFT ตั้งค่า (same as the web importer)
  const extra: LineDef[] = [];
  const setId = fileIds.get(RFT_NAMES.settingsFile);
  const lineSheet = setId ? (await call('GET', `/files/${setId}`)).sheets.find((x: any) => x.name === 'ไลน์') : null;
  if (lineSheet) {
    const det = await call('GET', `/sheets/${lineSheet.id}`);
    const nm = new Map<string, string>(det.columns.map((c: any) => [c.id, c.name]));
    const q = await call('POST', `/sheets/${lineSheet.id}/rows/query`, { page: 1, pageSize: 1000 });
    const typeId = new Map(Object.entries(LINE_TYPES).map(([id, n]) => [n, +id])), plantId = new Map(Object.entries(PLANT_OF_ID).map(([id, n]) => [n, +id]));
    for (const r of q.rows) {
      const o: Record<string, any> = Object.fromEntries(Object.entries(r.values).map(([k, v]) => [nm.get(k) ?? k, v]));
      if (String(o['ชื่อไลน์'] ?? '').trim()) extra.push({ id: Number(o['line_id']) || 0, name: String(o['ชื่อไลน์']).trim(), typeId: typeId.get(String(o['ประเภท'] ?? '')) ?? null, plantId: plantId.get(String(o['โรง'] ?? '')) ?? null, pkg: o['นับเป็น PKG'] ? String(o['นับเป็น PKG']) : null });
    }
  }
  const lines = mergeRegistry([...DEFAULT_LINES, ...extra]);

  // 3) read every workbook and group its rows by target month file
  const groups = new Map<string, { sheet: string; kind: 'ir_line' | 'ir_wh'; vals: Vals[]; from: string[] }>();
  const unresolved = new Set<string>();
  for (const file of collect()) {
    const name = path.basename(file);
    const kind = detectKind(name);
    if (kind !== 'ir_line' && kind !== 'ir_wh') { console.log(`- ข้าม ${name} (ไม่ใช่ไฟล์ IR)`); continue; }
    const per = periodOfFileName(name);
    if (!per) { console.log(`- ข้าม ${name} (อ่านเดือนจากชื่อไฟล์ไม่ได้)`); continue; }
    if (per.year !== YEAR || per.month < M_FROM || per.month > M_TO) { console.log(`- ข้าม ${name} (นอกช่วง ${YEAR} เดือน ${M_FROM}-${M_TO})`); continue; }
    let sheets: ReturnType<typeof readSheets>;
    try { sheets = readSheets(fs.readFileSync(file)); } catch (e) { console.warn(`! เปิด ${name} ไม่ได้: ${(e as Error).message}`); continue; }
    const plant = /PF\s*([12])/i.exec(name);
    const t = targetOf(kind, name, plant ? `PF${plant[1]}` : null, null);
    if (!t) { console.warn(`! ${name}: บอกโรงจากชื่อไฟล์ไม่ได้ (ต้องมี PF1 / PF2)`); continue; }
    let used = 0;
    for (const sh of sheets) {
      try { headerIndex(sh.rows, kind === 'ir_line' ? ['หมายเลข IR', 'วันผลิต'] : ['จำนวน Rework', 'หมายเลข IR#']); } catch { continue; }
      const vals = kind === 'ir_line'
        ? parseIrLineRows(sh.rows).map((r) => irLineVals({ ...r, checkpoint: r.checkpoint ?? sh.name }, lines, unresolved))
        : parseIrWhRows(sh.rows).map((r) => irWhVals(r, lines, unresolved));
      const g = groups.get(t.file) ?? { sheet: t.sheet, kind, vals: [], from: [] };
      g.vals.push(...vals); g.from.push(`${name}:${sh.name}`); groups.set(t.file, g); used++;
    }
    console.log(`${used ? '✓' : '!'} ${name} → ${t.file} (${used} ชีต)`);
  }

  // 4) write each month file (rows already there are skipped)
  let total = 0;
  for (const [fileName, g] of [...groups.entries()].sort()) {
    const sheetId = await sheetOf(fileName, g.sheet);
    if (!sheetId) { console.warn(`! ไม่พบไฟล์ "${fileName}" (ชีต ${g.sheet}) — รัน scripts/buildRft.ts --from ${YEAR} ก่อน`); continue; }
    const det = await call('GET', `/sheets/${sheetId}`);
    const idByName = new Map<string, string>(det.columns.map((c: any) => [c.name, c.id]));
    const nameById = new Map<string, string>(det.columns.map((c: any) => [c.id, c.name]));
    const seen = new Set<string>();
    for (let page = 1; ; page++) {
      const r = await call('POST', `/sheets/${sheetId}/rows/query`, { page, pageSize: 1000 });
      for (const row of r.rows) seen.add(signature(g.kind, Object.fromEntries(Object.entries(row.values).map(([k, v]) => [nameById.get(k) ?? k, v]))));
      if (r.rows.length < 1000) break;
    }
    const rows: { rowNo: number; values: Record<string, unknown> }[] = [];
    let dup = 0, no = seen.size;
    for (const v of g.vals) {
      const sig = signature(g.kind, v);
      if (seen.has(sig)) { dup++; continue; }
      seen.add(sig);
      const values: Record<string, unknown> = {};
      for (const [k, val] of Object.entries(v)) { const id = idByName.get(k); if (id && val !== null && val !== undefined && val !== '') values[id] = val; }
      rows.push({ rowNo: no++, values });
    }
    if (!DRY) {
      for (let i = 0; i < rows.length; i += 400) {
        const r = await call('POST', `/sheets/${sheetId}/rows/import`, { rows: rows.slice(i, i + 400), skipInvalid: true });
        if (r.invalid) console.warn(`  ! ${fileName}: ${r.invalid} แถวไม่ผ่านการตรวจ — ${JSON.stringify(r.errors.slice(0, 3))}`);
      }
    }
    total += rows.length;
    console.log(`${DRY ? '[dry] ' : ''}✓ ${fileName}: เพิ่ม ${rows.length} แถว (ซ้ำที่มีอยู่แล้ว ${dup}) จาก ${g.from.length} ชีต`);
  }
  if (unresolved.size) console.log(`\nไลน์ที่ไม่อยู่ในทะเบียน (เว้นว่างไว้ + จดใน หมายเหตุนำเข้า): ${[...unresolved].join(', ')}`);
  console.log(`\nเสร็จ — ${DRY ? 'จะเพิ่ม' : 'เพิ่ม'} ${total} แถว`);
}
main().catch((e) => { console.error('✗', e.message); process.exit(1); });
