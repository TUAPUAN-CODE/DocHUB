import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { q, T } from '../../config/db';
import { loadColumns } from '../../services/cellWriter';
import { ah, badRequest, ok, parse } from '../../shared/http';
import { requirePage } from '../pageAccess/service';
import { DATA_SHEETS, findSheets, sheetAsRows, sheetObjects } from './data';
import { parseDaily } from './daily';
import { checkFile, checkSheets, coverage, FileReport, SourceKind } from './diagnose';
import { LINE_TYPES, PLANT_OF_ID } from './lines';
import { dailyVals, irLineVals, irWhVals, sapVals, signature, Vals } from './mapRows';
import { pkgOfMaterial, RFT_NAMES } from './model';
import { decodeBatch, lineOfBatch } from './batchCode';
import { detectKind, targetOf } from './naming';
import { parseIrLineRows, parseIrWhRows, parseSapRows, periodOfFileName, readSheets } from './parse';
import { loadRegistry } from './registry';
import { buildReport, Inputs, ProdSource } from './report';
import { buildLineReport, By, detailRows, groupNumbers, lineEvents, pareto, ParetoGroup, ParetoSource, SapLineMap, sumNumbers } from './lineReport';
import { AlertRow, buildRftMessage, DEFAULT_ALERT, isDue, localParts, previousDay, RftAlertCfg } from './alert';
import { requireRole } from '../../middleware/auth';
import { lineConfig, lineEnabled } from '../lineAlerts/config';
import { pushText } from '../lineAlerts/line';
import { q1 } from '../../config/db';
import { logger } from '../../shared/logger';
import { seedState } from '../../scripts/migrate';

const router = Router();
const checkPage = requirePage('rftCheck');
const reportPage = requirePage('rftReport');
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 40 * 1024 * 1024, files: 10 } });
const KINDS = ['ir_line', 'ir_wh', 'sap', 'daily'] as const;
const registry = async () => (await loadRegistry()).registry;
const utf8 = (n: string) => Buffer.from(n, 'latin1').toString('utf8');           // multer gives latin1; Thai names arrive as UTF-8 bytes

const SAVE = `DELETE FROM RftChecks WHERE file_name = @n AND kind = @k;
  INSERT INTO RftChecks (file_name, kind, period_year, period_month, plant, status, rows_read, rows_kept, report_json, checked_by)
  VALUES (@n, @k, @y, @m, @p, @s, @rr, @rk, @j, @u)`;
const saveReport = (r: FileReport, userId: string) => q(SAVE, {
  n: T.text(r.file), k: T.text(r.kind), y: T.int(r.period?.year), m: T.int(r.period?.month), p: T.text(r.plant), s: T.text(r.status),
  rr: T.int(r.rowsRead), rk: T.int(r.rowsKept), j: T.text(JSON.stringify(r)), u: T.uuid(userId) });
const unknownKind = (name: string): FileReport => ({ file: name, kind: 'ir_line', period: null, plant: null, status: 'error', sheets: [], usedSheet: null, headerRow: null, rowsRead: 0, rowsKept: 0, rowsSkipped: 0, columnsFound: [], columnsMissing: [],
  issues: [{ severity: 'error', code: 'kind_unknown', message: 'ดูจากชื่อไฟล์ไม่ออกว่าเป็นไฟล์ประเภทไหน', hint: 'เลือกประเภทไฟล์เอง หรือตั้งชื่อแบบ NRFT2026-11-PF1.xlsx · IR-PD2026-11-….xlsx · NRFT2026-11-WH.xlsx · Product Quantity2026-11-SAP.xlsx · F3PFPF06-02-11-26 DS.xlsx', count: 1, examples: [{ value: name }] }] });

/** Drop 1–10 Excel files: each is read exactly like the importer will, NOTHING is imported. The report is kept (newest per file). */
router.post('/rft/check', checkPage, upload.array('files', 10), ah(async (req, res) => {
  const body = parse(z.object({ kind: z.enum(KINDS).optional() }), req.body);
  const files = (req.files as Express.Multer.File[] | undefined) ?? [];
  if (!files.length) throw badRequest('ไม่พบไฟล์ที่อัปโหลด');
  const lines = await registry();
  const reports: FileReport[] = [];
  for (const f of files) {
    const name = utf8(f.originalname);
    const kind = body.kind ?? detectKind(name) ?? detectKind(f.originalname);
    if (!kind) { reports.push(unknownKind(name)); continue; }
    let r: FileReport;
    if (kind === 'daily') {
      let ps; try { ps = readSheets(f.buffer); } catch (e) { reports.push({ ...unknownKind(name), kind, issues: [{ severity: 'error', code: 'file_open', message: 'เปิดไฟล์ไม่ได้ — ไม่ใช่ไฟล์ Excel หรือไฟล์เสีย', count: 1, examples: [{ value: (e as Error).message }] }] }); continue; }
      r = checkDailyFile(ps, name, lines);
    } else r = checkFile(f.buffer, name, kind, { lines });
    reports.push(r);
    await saveReport(r, req.user!.id);
  }
  ok(res, { reports });
}));

/** a daily production file (DS / NS): the product sheets are parsed, then the rows are checked like the DocHUB sheet of ยอดผลิตรายวัน */
function checkDailyFile(sheets: ReturnType<typeof readSheets>, name: string, lines: Awaited<ReturnType<typeof registry>>): FileReport {
  const p = parseDaily(sheets, name);
  const head = ['วันที่', 'กะ', 'ไลน์', 'โค้ด', 'Production Order', 'รับเข้าสโตร์'];
  const rows: unknown[][] = [head, ...p.rows.map((r) => [r.date, r.shift, r.lineRaw ? (lines.resolve(r.lineRaw, ['Auto', 'Pouch']).line?.name ?? r.lineRaw) : null, r.code, r.order, r.received])];
  const rep = checkSheets([{ name: 'ยอดผลิตรายวัน', rows, firstRow: 0 }], 'ยอดผลิตรายวัน ' + (p.fileDate ?? '').slice(0, 7), 'daily', { lines });
  rep.file = name; rep.period = p.fileDate ? { year: +p.fileDate.slice(0, 4), month: +p.fileDate.slice(5, 7) } : null;
  rep.sheets = p.sheets.map((s) => ({ name: s.name, used: s.used, rows: 0, note: s.note }));
  rep.usedSheet = p.sheets.filter((s) => s.used).map((s) => s.name).join(', ') || null;
  for (const pr of p.problems) rep.issues.push({ severity: 'warn', code: 'daily_form', message: pr.message, sheet: pr.sheet, count: 1, examples: [{ row: pr.row, value: pr.value }] });
  if (!p.sheets.some((s) => s.used)) rep.issues.unshift({ severity: 'error', code: 'no_product_sheet', message: 'ไม่พบชีตยอดผลิต (ชีตที่มีหัว "CAN IN PUT" / รับเข้าสโตร์)', hint: 'ตรวจว่าเป็นไฟล์ F3PFPF01 / F3PFPF06 ของ PF1 / PF2', count: 1, examples: [] });
  rep.status = rep.issues.some((i) => i.severity === 'error') ? 'error' : rep.issues.some((i) => i.severity === 'warn') ? 'warn' : 'ok';
  return rep;
}

/** Checks what staff entered in DocHUB (folder RFT Report ITC-SK, every month file of the year) — nothing is changed */
router.post('/rft/check-data', checkPage, ah(async (req, res) => {
  const { year } = parse(z.object({ year: z.number().int().min(2000).max(2100).optional() }), req.body ?? {});
  const y = year ?? new Date().getFullYear();
  const lines = await registry();
  const reports: FileReport[] = [];
  for (const d of DATA_SHEETS) {
    for (const f of await findSheets(d, y)) {
      const rows = await sheetAsRows(f.sheetId);
      const r = rows.length <= 1
        ? { ...checkSheets([{ name: d.sheet ?? f.fileName, rows: [rows[0]], firstRow: 0 }], f.fileName, d.kind, { lines }), status: 'ok' as const, issues: [{ severity: 'info' as const, code: 'empty', message: 'ยังไม่มีข้อมูลกรอก', count: 1, examples: [] }] }
        : checkSheets([{ name: d.sheet ?? f.fileName, rows, firstRow: 0 }], f.fileName, d.kind, { lines });
      reports.push(r);
      await saveReport(r, req.user!.id);
    }
  }
  ok(res, { year: y, reports });
}));

/** every report kept (newest first) and the month × source table of a year */
router.get('/rft/checks', checkPage, ah(async (req, res) => {
  const year = Number(req.query.year) || new Date().getFullYear();
  const rows = await q(`SELECT report_json, checked_at FROM RftChecks ORDER BY checked_at DESC`);
  const all = rows.map((r: any) => ({ ...(JSON.parse(r.report_json) as FileReport), checkedAt: r.checked_at }));
  ok(res, { year, reports: all.slice(0, 200), coverage: coverage(all, year), years: [...new Set(all.map((r) => r.period?.year).filter(Boolean))].sort() });
}));

/** the registered lines and where they come from */
router.get('/rft/lines', checkPage, ah(async (_req, res) => {
  const info = await loadRegistry();
  ok(res, { sources: info.sources, lines: info.registry.lines.map((l) => ({ ...l, type: l.typeId ? LINE_TYPES[l.typeId] ?? null : null, plant: l.plantId ? PLANT_OF_ID[l.plantId] ?? null : null })) });
}));

// ---------------------------------------------------------------------------------------------------------------------------------
// Excel → DocHUB sheets. The server reads + checks the file and answers with the rows already shaped for the target sheet (column ids);
// the web page sends them to POST /sheets/:id/rows/import in chunks (so access rights, auto numbers and history are the normal ones).
// ---------------------------------------------------------------------------------------------------------------------------------
interface PlanItem {
  file: string; kind: SourceKind; targetFile: string | null; sheetId: string | null; report: FileReport; error?: string;
  rows: { rowNo: number; values: Record<string, unknown> }[]; duplicates: number; unresolvedLines: string[];
}

async function sheetByNames(file: string, sheet: string | null): Promise<string | null> {
  const r = await q(`WITH t AS (SELECT folder_id FROM Folders WHERE folder_name = @root AND parent_id IS NULL AND is_deleted = 0
                              UNION ALL SELECT c.folder_id FROM Folders c JOIN t ON c.parent_id = t.folder_id WHERE c.is_deleted = 0)
                     SELECT TOP 1 s.sheet_id FROM Files f JOIN Sheets s ON s.file_id = f.file_id AND s.is_deleted = 0
                     WHERE f.is_deleted = 0 AND f.folder_id IN (SELECT folder_id FROM t) AND f.file_name = @f AND (@s IS NULL OR s.sheet_name = @s) ORDER BY s.sort_order`, { root: T.text(RFT_NAMES.root), f: T.text(file), s: T.text(sheet) });
  return r.length ? String(r[0].sheet_id).toLowerCase() : null;
}

router.post('/rft/import-plan', checkPage, upload.array('files', 10), ah(async (req, res) => {
  const body = parse(z.object({ kind: z.enum(KINDS).optional() }), req.body);
  const files = (req.files as Express.Multer.File[] | undefined) ?? [];
  if (!files.length) throw badRequest('ไม่พบไฟล์ที่อัปโหลด');
  const lines = await registry();
  const items: PlanItem[] = [];
  for (const f of files) {
    const name = utf8(f.originalname);
    const kind = body.kind ?? detectKind(name) ?? detectKind(f.originalname);
    if (!kind) { items.push({ file: name, kind: 'ir_line', targetFile: null, sheetId: null, report: unknownKind(name), error: 'ไม่รู้ประเภทไฟล์', rows: [], duplicates: 0, unresolvedLines: [] }); continue; }
    const unresolved = new Set<string>();
    let sheets: ReturnType<typeof readSheets>;
    try { sheets = readSheets(f.buffer); } catch { items.push({ file: name, kind, targetFile: null, sheetId: null, report: { ...unknownKind(name), kind }, error: 'เปิดไฟล์ไม่ได้', rows: [], duplicates: 0, unresolvedLines: [] }); continue; }
    const report = kind === 'daily' ? checkDailyFile(sheets, name, lines) : checkFile(f.buffer, name, kind, { lines });
    await saveReport(report, req.user!.id);
    const item: PlanItem = { file: name, kind, targetFile: null, sheetId: null, report, rows: [], duplicates: 0, unresolvedLines: [] };
    items.push(item);
    if (report.status === 'error') { item.error = 'ไฟล์มีปัญหาที่ทำให้นำเข้าไม่ได้ — ดูรายงาน'; continue; }

    // read the rows by the layout of the file
    let vals: Vals[] = [];
    let plant: string | null = report.plant, fileDate: string | null = null;
    const sh = sheets.find((s) => s.name === report.usedSheet) ?? sheets[0];
    if (kind === 'ir_line') vals = parseIrLineRows(sh.rows, undefined).map((r) => irLineVals(r, lines, unresolved));
    else if (kind === 'ir_wh') vals = parseIrWhRows(sh.rows, undefined).map((r) => irWhVals(r, lines, unresolved));
    else if (kind === 'sap') vals = parseSapRows(sh.rows, undefined).map(sapVals);
    else { const p = parseDaily(sheets, name); fileDate = p.fileDate; plant = null; vals = p.rows.map((r) => dailyVals(r, name, lines, unresolved)); }
    const t = targetOf(kind, name, plant, fileDate);
    if (!t) { item.error = kind === 'daily' ? 'อ่านวันที่จากชื่อไฟล์ไม่ได้ (ต้องเป็นแบบ F3PFPF06-02-11-26 DS.xlsx)' : 'บอกเดือน/โรงจากชื่อไฟล์ไม่ได้ — ตั้งชื่อแบบ NRFT2026-11-PF1.xlsx'; continue; }
    item.targetFile = t.file;
    const sheetId = await sheetByNames(t.file, t.sheet);
    if (!sheetId) { item.error = `ไม่พบไฟล์ "${t.file}" (ชีต ${t.sheet}) ในโฟลเดอร์ ${RFT_NAMES.root} — ให้ผู้ดูแลรัน scripts/buildRft.ts สำหรับปีนี้ก่อน`; continue; }
    item.sheetId = sheetId;

    // rows already there are skipped (the same file sent twice)
    const sigKind = kind === 'daily' ? 'daily' : kind;
    const existing = await sheetAsRows(sheetId);
    const head = (existing[0] ?? []) as string[];
    const seen = new Set(existing.slice(1).map((r) => signature(sigKind, Object.fromEntries(head.map((h, i) => [h, r[i]])))));
    const cols = new Map<string, string>((await loadColumns(sheetId)).map((c: any) => [String(c.column_name), String(c.column_id).toLowerCase()]));
    let no = existing.length;
    for (const v of vals) {
      const sig = signature(sigKind, v);
      if (seen.has(sig)) { item.duplicates++; continue; }
      seen.add(sig);
      const values: Record<string, unknown> = {};
      for (const [k, val] of Object.entries(v)) { const id = cols.get(k); if (id && val !== null && val !== undefined && val !== '') values[id] = val; }
      item.rows.push({ rowNo: no++, values });
    }
    item.unresolvedLines = [...unresolved];
  }
  ok(res, { items });
}));

// ---------------------------------------------------------------------------------------------------------------------------------
// The report pages
// ---------------------------------------------------------------------------------------------------------------------------------
/**
 * The year's rows are read from many sheets (~240k rows, about a minute on the factory server). So the page never waits for that:
 *  - one load per year at a time; requests that come while it runs share it;
 *  - a finished load is served at once; when it is older than 5 minutes (30 s while seeds run) a new load starts in the background and
 *    replaces it when done ("โหลดใหม่" = fresh waits for a new load);
 *  - the current year is loaded in the background after the start-up seeds, and kept fresh every 10 minutes while the pages are in use.
 */
const NOLOCK = { nolock: true } as const;
type Entry = { done: number | null; p: Promise<Inputs>; ready: Promise<Inputs> | null };
const inputCache = new Map<number, Entry>();
function startLoad(year: number, prev: Entry | undefined): Entry {
  const entry: Entry = { done: null, p: loadInputs(year), ready: prev?.done ? prev.p : null };
  inputCache.set(year, entry);
  entry.p.then(() => { entry.done = Date.now(); entry.ready = null; }, (e) => {
    logger.error(`RFT ${year}: อ่านข้อมูลไม่สำเร็จ — ${(e as Error)?.message}`);
    if (inputCache.get(year) === entry) { if (prev?.done) inputCache.set(year, prev); else inputCache.delete(year); }
  });
  return entry;
}
let lastUsed = 0;
function cachedInputs(year: number, fresh = false): Promise<Inputs> {
  lastUsed = Date.now();
  const c = inputCache.get(year);
  if (c && c.done === null) return fresh || !c.ready ? c.p : c.ready;        // a load is running: serve the previous one meanwhile
  if (c && c.done !== null && !fresh) {
    if (Date.now() - c.done > (seedState.running ? 30_000 : 300_000)) startLoad(year, c);
    return c.p;
  }
  return startLoad(year, c).p;
}
/** keep the current year warm so nobody waits for the first load (started once the start-up seeds are done) */
let warming = false;
export function warmRftReport() {
  if (warming) return;
  warming = true;
  const warm = () => { const y = new Date().getFullYear(); const c = inputCache.get(y); if (!c || (c.done !== null && Date.now() - c.done > 240_000)) startLoad(y, c).p.catch(() => undefined); };
  warm();
  setInterval(() => { if (Date.now() - lastUsed < 30 * 60_000) warm(); }, 600_000).unref?.();
}
async function sapLineMap(): Promise<SapLineMap[]> {
  const rows = (await sheetObjects(RFT_NAMES.settingsFile, 'SAP Line', NOLOCK)) ?? [];
  return rows.filter((r) => r['ไลน์'] && r['รหัส (digit 6)']).map((r) => ({ plant: String(r['Plant'] ?? ''), pkg: String(r['PKG'] ?? ''), code: String(r['รหัส (digit 6)']), line: String(r['ไลน์']) }));
}
/** run fn over items, at most n at a time, results in the order of items */
async function inBatches<T, R>(items: T[], n: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (next < items.length) { const i = next++; out[i] = await fn(items[i]); } }));
  return out;
}
async function loadInputs(year: number): Promise<Inputs> {
  const t0 = Date.now();
  let sheets = 0;
  const read = async (key: (typeof DATA_SHEETS)[number]['key']) => {
    const def = DATA_SHEETS.find((d) => d.key === key)!;
    const found = await findSheets(def, year, NOLOCK);
    sheets += found.length;
    return inBatches(found, 4, (f) => sheetAsRows(f.sheetId, NOLOCK));
  };
  const objs = (rows: unknown[][]) => { const h = (rows[0] ?? []) as string[]; return rows.slice(1).map((r) => Object.fromEntries(h.map((x, i) => [x, r[i]]))); };
  const pd = (await read('pd')).flatMap((r) => (r.length > 1 ? parseIrLineRows(r) : []));
  const label = (await read('label')).flatMap((r) => (r.length > 1 ? parseIrWhRows(r) : []));
  const load = (await read('load')).flatMap((r) => (r.length > 1 ? parseIrWhRows(r) : []));
  const sap = (await read('sap')).flatMap((r) => (r.length > 1 ? parseSapRows(r) : []));
  const daily = (await read('daily')).flatMap((r) => objs(r).map((o, i) => ({
    row: i + 1, date: o['วันที่'] ? String(o['วันที่']).slice(0, 10) : null, shift: o['กะ'] ? String(o['กะ']) : null, sheet: String(o['ชีตต้นทาง'] ?? ''), lineRaw: String(o['ไลน์'] ?? ''),
    code: null, description: null, order: null, received: typeof o['รับเข้าสโตร์'] === 'number' ? (o['รับเข้าสโตร์'] as number) : null, toWarehouse: null,
  })));
  const tg = (await sheetObjects(RFT_NAMES.settingsFile, RFT_NAMES.targetSheet, NOLOCK)) ?? [];
  const targets: Record<number, number> = {};
  for (const r of tg) if (typeof r['ปี'] === 'number' && typeof r['เป้าหมาย %RFT'] === 'number') targets[r['ปี'] as number] = r['เป้าหมาย %RFT'] as number;
  logger.info(`RFT ${year}: read ${sheets} sheets (PD ${pd.length} · ปิดฉลาก ${label.length} · Load ${load.length} · SAP ${sap.length} · รายวัน ${daily.length}) in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  return { pd, label, load, sap, daily, targets };
}

/** the line events of a year depend only on its inputs + the SAP Line map + the lines: the 4 requests of the per-line page share them */
const evCache = new WeakMap<Inputs, { key: string; ev: ReturnType<typeof lineEvents> }>();
function eventsOf(inputs: Inputs, map: SapLineMap[], lines: Awaited<ReturnType<typeof registry>>) {
  const key = JSON.stringify([map, lines.lines]);
  const c = evCache.get(inputs);
  if (c && c.key === key) return c.ev;
  const ev = lineEvents(inputs.pd, inputs.label, inputs.load, inputs.sap, map, lines);
  evCache.set(inputs, { key, ev });
  return ev;
}

/** the last month of the year that has production, per source: the page opens there when the current month has none yet */
function latestMonth(inp: Inputs, year: number): Record<ProdSource, number | null> {
  const last = (ds: (string | null)[]) => ds.reduce<number | null>((m, d) => (d && d.startsWith(`${year}-`) ? Math.max(m ?? 0, Number(d.slice(5, 7)) || 0) : m), null);
  return { sap: last(inp.sap.map((r) => r.postingDate)), daily: last(inp.daily.map((r) => r.date)) };
}

/** all numbers of the %RFT pages for a year (and a month): source = sap (monthly) or daily (daily files) */
router.get('/rft/report', reportPage, ah(async (req, res) => {
  const o = parse(z.object({ year: z.coerce.number().int().min(2000).max(2100), month: z.coerce.number().int().min(1).max(12).optional(), source: z.enum(['sap', 'daily']).default('sap') }), req.query);
  const lines = await registry();
  const inputs = await cachedInputs(o.year);
  ok(res, { ...buildReport(inputs, lines, { source: o.source as ProdSource, year: o.year, month: o.month ?? null }), latestMonth: latestMonth(inputs, o.year), groupTargets: await getGroupTargets() });
}));

/** where the data comes from: lines (start-up / DelayHUB / sheet), rows per source of the year */
router.get('/rft/sources', reportPage, ah(async (req, res) => {
  const year = Number(req.query.year) || new Date().getFullYear();
  const info = await loadRegistry();
  const counts: Record<string, { files: number; rows: number }> = {};
  for (const d of DATA_SHEETS) {
    const fs = await findSheets(d, year, NOLOCK);
    let rows = 0;
    for (const f of fs) { const r = await q(`SELECT COUNT_BIG(*) AS n FROM Rows WITH (NOLOCK) WHERE sheet_id = @s AND is_deleted = 0`, { s: T.uuid(f.sheetId) }); rows += Number(r[0]?.n ?? 0); }
    counts[d.key] = { files: fs.length, rows };
  }
  ok(res, { year, lines: info.sources, counts, seeding: seedState.running ? { current: seedState.current, done: seedState.done, total: seedState.total } : null });
}));

// ---------------------------------------------------------------------------------------------------------------------------------
// %RFT per line (day / month / year), Pareto with the rows behind it, baselines kept in SystemSettings (edited on the page)
// ---------------------------------------------------------------------------------------------------------------------------------
const lineFilter = z.object({
  year: z.coerce.number().int().min(2000).max(2100),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  plant: z.string().max(10).optional(), pkg: z.string().max(20).optional(), shift: z.string().max(5).optional(), line: z.string().max(60).optional(),
  // z.coerce.boolean() reads the string "false" as true (the page sent fresh=false on every request and reloaded the whole year each time)
  fresh: z.preprocess((v) => v === true || v === 'true' || v === '1', z.boolean()).optional(),
});
const range = (o: z.infer<typeof lineFilter>) => ({ from: o.from ?? `${o.year}-01-01`, to: o.to ?? `${o.year}-12-31`, plant: o.plant || null, pkg: o.pkg || null, shift: o.shift || null, line: o.line || null });

router.get('/rft/lines-report', reportPage, ah(async (req, res) => {
  const o = parse(lineFilter.extend({ by: z.enum(['day', 'month', 'year']).default('month') }), req.query);
  const [inputs, lines, map] = await Promise.all([cachedInputs(o.year, o.fresh), registry(), sapLineMap()]);
  const ev = eventsOf(inputs, map, lines);
  ok(res, { ...buildLineReport(ev, range(o), o.by as By), targets: inputs.targets, mapped: map.length, baselines: await getBaselines() });
}));

/** read a batch code (SRDCS002): production date, shift, plant, seamer / sealer → line for each container type (or the one of `material`) */
router.get('/rft/batch', reportPage, ah(async (req, res) => {
  const o = parse(z.object({ code: z.string().min(1).max(40), material: z.string().max(40).optional() }), req.query);
  const info = decodeBatch(o.code);
  if (!info) throw badRequest('รหัส Batch สั้นเกินไป (ต้องมีอย่างน้อย 9 ตัว)');
  const lines = await registry();
  const pkgOfMat = o.material ? pkgOfMaterial(o.material) : null;
  const pkgs = pkgOfMat ? [pkgOfMat] : ['Can', 'Cup', 'Pouch', 'Sachet'];
  const map = await sapLineMap();
  const byPkg = pkgs.map((pkg) => {
    const sheet = map.find((m) => m.pkg.toUpperCase() === pkg.toUpperCase() && m.code.toUpperCase() === (info.digit6 ?? '').toUpperCase());
    const rule = lineOfBatch(info.batch, pkg);
    const name = sheet?.line ?? rule;
    return { pkg, line: name ? lines.resolve(name, [pkg]).line?.name ?? name : null, from: sheet ? 'SAP Line' : rule ? 'SRDCS002' : null, plantOfSheet: sheet?.plant ?? null };
  });
  ok(res, { ...info, pkgOfMaterial: pkgOfMat, lines: byPkg });
}));

router.get('/rft/pareto', reportPage, ah(async (req, res) => {
  const o = parse(lineFilter.extend({ source: z.enum(['pd', 'label', 'load', 'all']).default('all'), group: z.enum(['problem', 'line', 'area', 'shift', 'pkg', 'plant']).default('problem'), key: z.string().max(300).optional() }), req.query);
  const [inputs, lines] = await Promise.all([cachedInputs(o.year, o.fresh), registry()]);
  const rows = detailRows(inputs.pd, inputs.label, inputs.load, lines, o.source as ParetoSource);
  const f = range(o);
  const items = pareto(rows, f, o.group as ParetoGroup);
  const inF = (r: (typeof rows)[number]) => r.date >= f.from && r.date <= f.to && (!f.plant || r.plant === f.plant) && (!f.pkg || r.pkg === f.pkg) && (!f.shift || r.shift === f.shift) && (!f.line || r.line === f.line);
  const pick = (r: (typeof rows)[number]) => { const g = o.group; const v = g === 'problem' ? r.problem : g === 'line' ? r.line : g === 'area' ? r.area : g === 'shift' ? r.shift : g === 'pkg' ? r.pkg : r.plant; return (v || '(ไม่ระบุ)') === o.key; };
  const detail = o.key ? rows.filter((r) => inF(r) && pick(r)).sort((a, b) => b.qty - a.qty).slice(0, 500) : [];
  ok(res, { items, detail });
}));

type Baselines = { default: number | null; lines: Record<string, number> };
const BASE_KEY = 'rft.baselines';
async function getBaselines(): Promise<Baselines> {
  const r = await q1(`SELECT setting_value FROM SystemSettings WHERE setting_key = @k`, { k: BASE_KEY });
  try { const j = JSON.parse(String(r?.setting_value ?? '{}')); return { default: typeof j.default === 'number' ? j.default : null, lines: j.lines ?? {} }; } catch { return { default: null, lines: {} }; }
}
router.get('/rft/baselines', reportPage, ah(async (_req, res) => ok(res, await getBaselines())));
router.put('/rft/baselines', reportPage, ah(async (req, res) => {
  const b = parse(z.object({ default: z.number().min(0).max(1).nullable(), lines: z.record(z.string().max(60), z.number().min(0).max(1)) }), req.body);
  await q(`MERGE SystemSettings AS t USING (SELECT @k AS setting_key) AS s ON t.setting_key = s.setting_key
           WHEN MATCHED THEN UPDATE SET setting_value = @v, updated_by = @u, updated_at = SYSUTCDATETIME()
           WHEN NOT MATCHED THEN INSERT (setting_key, setting_value, updated_by) VALUES (@k, @v, @u);`,
    { k: BASE_KEY, v: JSON.stringify(b), u: T.uuid(req.user!.id) });
  ok(res, b);
}));

// ---------------------------------------------------------------------------------------------------------------------------------
// The NRFT rows of a period (yesterday by default on the page), the tables of the monthly slides, targets per group, the daily LINE message
// ---------------------------------------------------------------------------------------------------------------------------------
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
/** the IR rows (what staff typed) with NRFT in a period, largest first: the "problems of yesterday" table */
router.get('/rft/problems', reportPage, ah(async (req, res) => {
  const o = parse(z.object({ from: day, to: day.optional(), source: z.enum(['pd', 'label', 'load', 'all']).default('all'), plant: z.string().max(10).optional(), pkg: z.string().max(20).optional(), shift: z.string().max(5).optional(), line: z.string().max(60).optional() }), req.query);
  const from = o.from, to = o.to ?? o.from;
  const [inputs, lines] = await Promise.all([cachedInputs(Number(from.slice(0, 4))), registry()]);
  const f = { from, to, plant: o.plant || null, pkg: o.pkg || null, shift: o.shift || null, line: o.line || null };
  const rows = detailRows(inputs.pd, inputs.label, inputs.load, lines, o.source as ParetoSource)
    .filter((r) => r.date >= f.from && r.date <= f.to && (!f.plant || r.plant === f.plant) && (!f.pkg || r.pkg === f.pkg) && (!f.shift || r.shift === f.shift) && (!f.line || r.line === f.line))
    .sort((a, b) => b.qty - a.qty);
  ok(res, { from, to, count: rows.length, qty: rows.reduce((a, r) => a + r.qty, 0), rows: rows.slice(0, 2000), truncated: rows.length > 2000 });
}));

/** the tables behind the monthly slides: Summary RFT (total / PF1 / PF2 by shift) and Warehouse (by shift, by shift × PKG) */
router.get('/rft/export-data', reportPage, ah(async (req, res) => {
  const o = parse(z.object({ year: z.coerce.number().int().min(2000).max(2100), month: z.coerce.number().int().min(1).max(12) }), req.query);
  const [inputs, lines, map] = await Promise.all([cachedInputs(o.year), registry(), sapLineMap()]);
  const ev = eventsOf(inputs, map, lines);
  const mm = String(o.month).padStart(2, '0');
  const range = { from: `${o.year}-${mm}-01`, to: `${o.year}-${mm}-31` };
  const shiftKey = (e: { shift: string | null }) => (e.shift === 'DS' || e.shift === 'NS' ? e.shift : '');
  const withTotal = (m: ReturnType<typeof groupNumbers>) => {
    const rows = ['DS', 'NS', ''].filter((k) => m.has(k)).map((k) => ({ shift: k, ...m.get(k)! }));
    return { rows, total: sumNumbers([...m.values()]) };
  };
  const scopeRows = (plant: string | null) => withTotal(groupNumbers(ev, { ...range, plant }, shiftKey));
  const whByShift = withTotal(groupNumbers(ev, range, shiftKey));
  const byPkg = groupNumbers(ev, range, (e) => `${shiftKey(e)}|${e.pkg ?? ''}`);
  const whPkg = [...byPkg].map(([k, v]) => { const [shift, pkg] = k.split('|'); return { shift, pkg, ...v }; })
    .sort((a, b) => (a.shift || '~').localeCompare(b.shift || '~') || (a.pkg || '~').localeCompare(b.pkg || '~'));
  ok(res, { year: o.year, month: o.month, total: scopeRows(null), PF1: scopeRows('PF1'), PF2: scopeRows('PF2'), warehouse: { byShift: whByShift, byShiftPkg: whPkg, total: whByShift.total } });
}));

/** targets per group (PF1, PF2, Can … Sachet, WH): they replace the yearly target of the sheet Target on that group's charts */
const GROUP_KEY = 'rft.groupTargets';
async function getGroupTargets(): Promise<Record<string, number>> {
  const r = await q1(`SELECT setting_value FROM SystemSettings WHERE setting_key = @k`, { k: GROUP_KEY });
  try { const j = JSON.parse(String(r?.setting_value ?? '{}')); return Object.fromEntries(Object.entries(j).filter(([, v]) => typeof v === 'number')) as Record<string, number>; } catch { return {}; }
}
const saveSetting = (key: string, value: unknown, userId: string | null) => q(
  `MERGE SystemSettings AS t USING (SELECT @k AS setting_key) AS s ON t.setting_key = s.setting_key
   WHEN MATCHED THEN UPDATE SET setting_value = @v, updated_by = @u, updated_at = SYSUTCDATETIME()
   WHEN NOT MATCHED THEN INSERT (setting_key, setting_value, updated_by) VALUES (@k, @v, @u);`, { k: key, v: JSON.stringify(value), u: T.uuid(userId) });
router.get('/rft/group-targets', reportPage, ah(async (_req, res) => ok(res, await getGroupTargets())));
router.put('/rft/group-targets', reportPage, ah(async (req, res) => {
  const b = parse(z.record(z.string().max(30), z.number().min(0).max(1)), req.body);
  await saveSetting(GROUP_KEY, b, req.user!.id);
  ok(res, b);
}));

// ---- daily LINE message about yesterday's %RFT (needs LINE_CHANNEL_ACCESS_TOKEN like the other LINE alerts)
const ALERT_KEY = 'rft.alert';
async function getAlertCfg(): Promise<RftAlertCfg> {
  const r = await q1(`SELECT setting_value FROM SystemSettings WHERE setting_key = @k`, { k: ALERT_KEY });
  try { const j = JSON.parse(String(r?.setting_value ?? '{}')); return { ...DEFAULT_ALERT, ...j }; } catch { return { ...DEFAULT_ALERT }; }
}
const ALERT_SCOPES: { key: string; label: string }[] = [
  { key: 'all', label: 'ITC-SK' }, { key: 'PF1', label: 'PF1' }, { key: 'PF2', label: 'PF2' },
  ...(['Can', 'Cup', 'Pouch', 'Spout', 'Sachet'] as const).map((k) => ({ key: k, label: k })),
];
/** yesterday's rows under their limit (null limit in the config = the scope's own target) + the biggest problems of that day */
async function alertSummary(cfg: RftAlertCfg, date: string): Promise<{ rows: AlertRow[]; problems: { problem: string; qty: number }[] }> {
  const y = Number(date.slice(0, 4)), m = Number(date.slice(5, 7));
  const [inputs, lines, gt] = await Promise.all([cachedInputs(y), registry(), getGroupTargets()]);
  const rep = buildReport(inputs, lines, { source: 'sap', year: y, month: m });
  const yearTarget = inputs.targets[y] ?? 0.97;
  const rows: AlertRow[] = [];
  for (const sc of ALERT_SCOPES) {
    const p = (rep.daily[sc.key] ?? []).find((x) => x.bucket === date);
    if (!p || p.production <= 0 || p.rftPct === null) continue;
    rows.push({ label: sc.label, rft: p.rftPct, limit: cfg.thresholdPct ?? gt[sc.key] ?? yearTarget, production: p.production, nrft: p.nrftTotal });
  }
  const detail = detailRows(inputs.pd, inputs.label, inputs.load, lines, 'all').filter((r) => r.date === date);
  const problems = pareto(detail, { from: date, to: date }, 'problem').map((r) => ({ problem: r.key, qty: r.qty }));
  return { rows, problems };
}
let alertBusy = false;
async function alertTick(now = new Date()) {
  if (alertBusy) return;
  alertBusy = true;
  try {
    const cfg = await getAlertCfg();
    const local = localParts(now, lineConfig.tzOffsetMinutes);
    if (!isDue(cfg, local)) return;
    const date = previousDay(local.date);
    const { rows, problems } = await alertSummary(cfg, date);
    if (!rows.length) return;                                            // no production of that day yet: look again at the next tick
    const text = buildRftMessage(date, rows, problems, lineConfig.appUrl ? `${lineConfig.appUrl}/rft` : null);
    // claim the day first: a failed save must never turn into a message every 5 minutes; a failed send gives the day back
    await saveSetting(ALERT_KEY, { ...cfg, lastSent: local.date }, null);
    if (text) {
      try { await pushText(cfg.targetId, text); } catch (e) { await saveSetting(ALERT_KEY, cfg, null).catch(() => undefined); throw e; }
    }
  } catch (e) { logger.error(`RFT LINE alert failed: ${(e as Error).message}`); } finally { alertBusy = false; }
}
export function startRftAlertWorker(): (() => void) | void {
  if (!lineEnabled()) return;
  const timer = setInterval(() => void alertTick(), 5 * 60_000);
  timer.unref?.();
  logger.info('RFT LINE alert on (checked every 5 min)');
  return () => clearInterval(timer);
}
router.get('/rft/alert', reportPage, requireRole('admin'), ah(async (_req, res) => {
  const targets = await q(`SELECT TOP 100 target_id, kind, label, last_seen FROM LineTargets ORDER BY last_seen DESC`).catch(() => []);
  ok(res, { cfg: await getAlertCfg(), lineEnabled: lineEnabled(), targets: targets.map((r: any) => ({ id: r.target_id, kind: r.kind, label: r.label })) });
}));
router.put('/rft/alert', reportPage, requireRole('admin'), ah(async (req, res) => {
  const b = parse(z.object({ enabled: z.boolean(), targetId: z.string().max(80), hour: z.number().int().min(0).max(23), thresholdPct: z.number().min(0).max(1).nullable() }), req.body);
  const old = await getAlertCfg();
  const cfg: RftAlertCfg = { ...b, targetId: b.targetId.trim(), lastSent: old.lastSent };
  await saveSetting(ALERT_KEY, cfg, req.user!.id);
  ok(res, cfg);
}));
/** sends the message about yesterday now (also when everything is above its limit, so the group sees that it works) */
router.post('/rft/alert/test', reportPage, requireRole('admin'), ah(async (_req, res) => {
  if (!lineEnabled()) throw badRequest('ยังไม่ได้ตั้ง LINE_CHANNEL_ACCESS_TOKEN ในเครื่องเซิร์ฟเวอร์');
  const cfg = await getAlertCfg();
  if (!cfg.targetId) throw badRequest('ยังไม่ได้ใส่ LINE ID ปลายทาง');
  const date = previousDay(localParts(new Date(), lineConfig.tzOffsetMinutes).date);
  const { rows, problems } = await alertSummary(cfg, date);
  const text = buildRftMessage(date, rows, problems, lineConfig.appUrl ? `${lineConfig.appUrl}/rft` : null)
    ?? `✅ ทดสอบ %RFT · ${date}: ${rows.length ? 'ทุกกลุ่มไม่ต่ำกว่าเป้า' : 'ยังไม่มียอดผลิตของวันนี้'}`;
  await pushText(cfg.targetId, text);
  ok(res, { sent: true, date });
}));

export default router;
