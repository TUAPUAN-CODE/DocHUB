/**
 * Builds the data-entry structure of "RFT Report ITC-SK" inside DocHUB (folders, files, sheets, columns, settings rows):
 *
 *   RFT Report ITC-SK / RFT ตั้งค่า                      (ไลน์ · PKG Digit · Target · ตั้งค่าเลข IR)
 *   RFT Report ITC-SK / IR QC DATA / IR LINE / PF1 | PF2 / <ปี> / <เดือน> / IR LINE <PF> <ปี>-<MM>   (ชีต IR QC Line — 1 ไฟล์ต่อเดือน)
 *   RFT Report ITC-SK / IR QC DATA / IR LINE / PF1 | PF2 / <ปี> / สรุป <PF> <ปี>                      (รวมทั้ง 12 เดือน อ่านอย่างเดียว)
 *   RFT Report ITC-SK / IR QC DATA / IR Load / <ปี> / <เดือน> / IR Load <ปี>-<MM>                 (ชีต IR QC Load)
 *   RFT Report ITC-SK / IR QC DATA / IR ปิดฉลาก / <ปี> / <เดือน> / IR ปิดฉลาก <ปี>-<MM>            (ชีต IR QC ปิดฉลาก)
 *   RFT Report ITC-SK / Quantity SAP / <ปี> / <เดือน> / Product Quantity <ปี>-<MM> SAP     (ชีต SAP)
 *   RFT Report ITC-SK / ยอดผลิตรายวัน / <ปี> / <เดือน> / ยอดผลิตรายวัน <ปี>-<MM>              (ชีต ยอดผลิตรายวัน)
 *
 * Safe to run again: what exists is skipped, nothing is deleted or overwritten. Data entry only — no company data is written except the
 * start-up settings (line list, PKG digits, IR prefixes, targets), which the factory edits in "RFT ตั้งค่า" afterwards.
 *
 *   DOCHUB_URL=http://host:4000/api DOCHUB_USER=<admin> DOCHUB_PASSWORD=… npx ts-node --transpile-only scripts/buildRft.ts [--from 2026] [--to 2026] [--dry]
 */
import { AREAS, ColSpec, IR_LINE_COLS, DAILY_COLS, IR_WH_COLS, SAP_COLS, SETTINGS_SHEETS } from '../src/modules/rft/columns';
import { irLabelFile, irLineFile, irLoadFile, RFT_NAMES } from '../src/modules/rft/model';

const API = (process.env.DOCHUB_URL ?? 'http://localhost:4000/api').replace(/\/+$/, '');
const arg = (n: string, d: string) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const FROM = Number(arg('from', '2026')), TO = Number(arg('to', String(FROM)));
const DRY = process.argv.includes('--dry');
const COLORS = ['#1552F0', '#16A34A', '#F59E0B', '#E5484D', '#8B5CF6', '#0EA5E9'];
const MONTHS = ['01 มกราคม', '02 กุมภาพันธ์', '03 มีนาคม', '04 เมษายน', '05 พฤษภาคม', '06 มิถุนายน', '07 กรกฎาคม', '08 สิงหาคม', '09 กันยายน', '10 ตุลาคม', '11 พฤศจิกายน', '12 ธันวาคม'];
const pad = (n: number) => String(n).padStart(2, '0');

let token = '';
async function call<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const r = await fetch(`${API}${path}`, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const j: any = await r.json().catch(() => ({}));
    if (r.status === 429 && attempt < 8) { await new Promise((s) => setTimeout(s, 3000 * (attempt + 1))); continue; }
    if (!r.ok || j.success === false) throw new Error(`${method} ${path}: ${j?.error?.message ?? r.status}`);
    return j.data as T;
  }
}
const contents = (id: string) => call<{ subfolders: { id: string; name: string }[]; files: { id: string; name: string }[] }>('GET', `/folders/${id}/contents`);
async function folder(parent: string | null, name: string, desc?: string): Promise<string> {
  const sib = parent ? (await contents(parent)).subfolders : (await call<any[]>('GET', '/folders/tree')).filter((f) => !f.parentId);
  const hit = sib.find((f) => f.name === name);
  if (hit) return hit.id;
  const f = await call('POST', '/folders', { name, parentId: parent, description: desc ?? null, color: '#1552F0' });
  console.log(`✓ โฟลเดอร์ ${name}`);
  return f.id;
}

type Resolve = (sheet: string, column: string) => { sheetId: string; columnId: string };
const toApi = (c: ColSpec, resolve: Resolve | null) => ({
  name: c.name, dataType: c.dataType, width: c.width, isRequired: !!c.required, ...(c.description ? { description: c.description } : {}),
  ...(c.options ? { options: c.options.map((v, i) => ({ value: v, label: v, color: COLORS[i % COLORS.length] })) } : {}),
  validation: {
    ...(c.autoFill ? { autoFill: c.autoFill } : {}),
    ...(c.notMoreThan ? { notMoreThan: c.notMoreThan } : {}),
    ...(c.lookup && resolve ? { lookup: { ...resolve(c.lookup.sheet, c.lookup.column), parent: null } } : {}),
  },
});

/** a file with one sheet; returns file id + sheet id + column ids by name. An existing file of that name in the folder is reused. */
async function file(folderId: string, name: string, sheetName: string, cols: ColSpec[], resolve: Resolve | null, desc: string) {
  const have = (await contents(folderId)).files.find((f) => f.name === name);
  let id = have?.id;
  if (!id) { id = (await call('POST', '/files', { name, folderId, color: '#1552F0', description: desc, sheets: [{ name: sheetName, columns: cols.map((c) => toApi(c, resolve)) }] })).id as string; }
  const sheet = (await call('GET', `/files/${id}`)).sheets.find((s: any) => s.name === sheetName);
  const det = await call('GET', `/sheets/${sheet.id}`);
  return { fileId: id as string, sheetId: sheet.id as string, created: !have, col: new Map<string, string>(det.columns.map((c: any) => [c.name, c.id])) };
}

async function main() {
  if (!Number.isInteger(FROM) || !Number.isInteger(TO) || FROM > TO || FROM < 2000 || TO > 2100) throw new Error('--from / --to ไม่ถูกต้อง');
  if (DRY) { console.log(`[dry] ${RFT_NAMES.root} › ตั้งค่า + IR QC DATA (IR LINE PF1/PF2 + IR Load + IR ปิดฉลาก) + Quantity SAP + ยอดผลิตรายวัน × ปี ${FROM}–${TO} × 12 เดือน = ${(TO - FROM + 1) * 12 * 6} ไฟล์ + ไฟล์สรุปปี`); return; }
  const u = process.env.DOCHUB_USER, p = process.env.DOCHUB_PASSWORD;
  if (!u || !p) throw new Error('ตั้ง DOCHUB_USER และ DOCHUB_PASSWORD (บัญชี master/admin)');
  token = (await call('POST', '/auth/login', { username: u, password: p })).accessToken;

  const root = await folder(null, RFT_NAMES.root, 'RFT Report ITC-SK — กรอกข้อมูล NRFT / WH / SAP ใน DocHUB แล้วดูแดชบอร์ด %RFT');

  // 1) settings file (its sheets are the options of the entry sheets)
  const setFile = (await contents(root)).files.find((f) => f.name === RFT_NAMES.settingsFile);
  let settingsId = setFile?.id as string | undefined;
  if (!settingsId) {
    settingsId = (await call('POST', '/files', { name: RFT_NAMES.settingsFile, folderId: root, color: '#F59E0B', description: 'ทะเบียนไลน์ · PKG Digit · เป้าหมาย %RFT · Prefix เลข IR — แก้ที่นี่ ไม่ต้องแก้โค้ด',
      sheets: SETTINGS_SHEETS.map((s) => ({ name: s.name, columns: s.cols.map((c) => toApi(c, null)) })) })).id as string;
    for (const s of SETTINGS_SHEETS) {
      const sh = (await call('GET', `/files/${settingsId}`)).sheets.find((x: any) => x.name === s.name);
      const col = new Map<string, string>((await call('GET', `/sheets/${sh.id}`)).columns.map((c: any) => [c.name, c.id]));
      const rows = s.rows.map((r, i) => ({ rowNo: i + 1, values: Object.fromEntries(Object.entries(r).filter(([, v]) => v !== null).map(([k, v]) => [col.get(k)!, v])) }));
      for (let i = 0; i < rows.length; i += 400) await call('POST', `/sheets/${sh.id}/rows/import`, { rows: rows.slice(i, i + 400) });
    }
    console.log(`✓ ไฟล์ ${RFT_NAMES.settingsFile}`);
  }
  const sets = new Map<string, { sheetId: string; col: Map<string, string> }>();
  for (const sh of (await call('GET', `/files/${settingsId}`)).sheets) sets.set(sh.name, { sheetId: sh.id, col: new Map<string, string>((await call('GET', `/sheets/${sh.id}`)).columns.map((c: any) => [c.name, c.id])) });
  const resolve: Resolve = (sheet, column) => { const s = sets.get(sheet); const c = s?.col.get(column); if (!s || !c) throw new Error(`ไม่พบ ${sheet} / ${column} ในไฟล์ตั้งค่า`); return { sheetId: s.sheetId, columnId: c }; };
  const irSet = sets.get(RFT_NAMES.irSheet)!;
  const irData = await folder(root, RFT_NAMES.irData, 'IR QC DATA — ข้อมูล IR รายเดือน (IR LINE PF1/PF2 · IR Load · IR ปิดฉลาก)');
  const irLineRoot = await folder(irData, RFT_NAMES.irLine), irLoadRoot = await folder(irData, RFT_NAMES.irLoad), irLabelRoot = await folder(irData, RFT_NAMES.irLabel);

  // 2) the IR number: {PREFIX}-{YYMMDD}-{SEQ:3}, prefix picked from "ตั้งค่าเลข IR" for the plant of the row, date = วันรายงาน
  const addIrNo = async (sheetId: string, col: Map<string, string>) => {
    if (col.has('หมายเลข IR')) return;
    await call('POST', `/sheets/${sheetId}/columns`, { name: 'หมายเลข IR', dataType: 'doc_number', width: 170, description: 'ออกเลขให้เอง: เลือก Prefix ตามโรง/พื้นที่ → PREFIX-yymmdd-001 (วันที่ = วันรายงาน, เลขเริ่มใหม่ทุกวันของแต่ละ Prefix)',
      validation: { docNumber: { template: '{PREFIX}-{YYMMDD}-{SEQ:3}', dateColumnId: col.get('วันรายงาน'),
        prefixLookup: { sheetId: irSet.sheetId, columnId: irSet.col.get('Prefix')!, parent: { localColumnId: col.get('โรง')!, foreignColumnId: irSet.col.get('โรง')! } } } } });
  };

  for (let y = FROM; y <= TO; y++) {
    for (const pf of ['PF1', 'PF2']) {
      const pfRoot = await folder(irLineRoot, pf);
      const yf = await folder(pfRoot, String(y));
      const sheetIds: string[] = [];
      for (let m = 1; m <= 12; m++) {
        const mf = await folder(yf, MONTHS[m - 1]);
        const f = await file(mf, irLineFile(pf, `${y}-${pad(m)}`), 'IR QC Line', IR_LINE_COLS, resolve, `IR QC Line ${pf} ${y}-${pad(m)} — พนักงานกรอก/วางจาก Excel (หัวคอลัมน์ตรงกับไฟล์ NRFT${y}-${pad(m)}-${pf}.xlsx)`);
        await addIrNo(f.sheetId, f.col);
        sheetIds.push(f.sheetId);
      }
      const sumName = `สรุป ${pf} ${y}`;
      if (!(await contents(yf)).files.some((x) => x.name === sumName)) {      // union file: gathers the 12 months (read only)
        try {
          const f = await call('POST', '/union/files', { name: sumName, folderId: yf, color: '#16A34A', description: `รวมข้อมูลทั้ง 12 เดือนของ ${pf} ปี ${y} (อ่านอย่างเดียว — แก้ในไฟล์รายเดือน)`, sources: sheetIds });
          const sh = (await call('GET', `/files/${f.id}`)).sheets[0];
          await call('PUT', `/sheets/${sh.id}`, { name: 'ตามไฟล์ที่ฉันเคยส่งให้' });
        } catch (e) { console.warn('! ไฟล์สรุป', sumName, (e as Error).message); }
      }
      console.log(`✓ ${pf} ${y}`);
    }
    const loadY = await folder(irLoadRoot, String(y)), labelY = await folder(irLabelRoot, String(y));
    const sap = await folder(root, RFT_NAMES.sap), sapY = await folder(sap, String(y));
    for (let m = 1; m <= 12; m++) {
      const lf = await folder(labelY, MONTHS[m - 1]), mf = await folder(loadY, MONTHS[m - 1]);
      await file(lf, irLabelFile(`${y}-${pad(m)}`), 'IR QC ปิดฉลาก', IR_WH_COLS, resolve, `หลุดไป WH (ปิดฉลาก) ${y}-${pad(m)} — หัวคอลัมน์ตรงกับ IR-PD${y}-${pad(m)}-….xlsx`);
      await file(mf, irLoadFile(`${y}-${pad(m)}`), 'IR QC Load', IR_WH_COLS, resolve, `Load ${y}-${pad(m)} — หัวคอลัมน์ตรงกับ NRFT${y}-${pad(m)}-WH.xlsx`);
      const sf = await folder(sapY, MONTHS[m - 1]);
      await file(sf, `Product Quantity ${y}-${pad(m)} SAP`, 'SAP', SAP_COLS, null, `ยอดผลิตจาก SAP ${y}-${pad(m)} — หัวคอลัมน์ตรงกับ Product Quantity${y}-${pad(m)}-SAP.xlsx`);
    }
    // daily production (F3PFPF01 / F3PFPF06 of PF1 + PF2): one file per month, one row per product per line per day
    const dl = await folder(root, 'ยอดผลิตรายวัน'), dlY = await folder(dl, String(y));
    for (let m = 1; m <= 12; m++) {
      const mf = await folder(dlY, MONTHS[m - 1]);
      await file(mf, `ยอดผลิตรายวัน ${y}-${pad(m)}`, 'ยอดผลิตรายวัน', DAILY_COLS, resolve, `ยอดผลิตรายวัน ${y}-${pad(m)} — รับเข้าสโตร์ (CAN IN PUT) จากไฟล์ F3PFPF06 / F3PFPF01 ของ PF1 และ PF2`);
    }
    console.log(`✓ WH Load / Quantity SAP / ยอดผลิตรายวัน ${y}`);
  }
  void AREAS;
}
main().catch((e) => { console.error('✗', e.message); process.exit(1); });
