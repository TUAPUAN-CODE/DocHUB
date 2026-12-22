import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { q, T } from '../../config/db';
import { loadColumns } from '../../services/cellWriter';
import { ah, badRequest, ok, parse } from '../../shared/http';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env';
import { requireRole } from '../../middleware/auth';
import { audit } from '../../shared/audit';
import { msAuthorizeUrl, msConfigured } from '../connectors/source';
import { requirePage } from '../pageAccess/service';
import { DATA_SHEETS, findSheets, SAP_RAW_DEF, sheetAsRows, sheetObjects } from './data';
import { deriveFromBatch, fillPlants, fillPlantsByLine, fillPlantsByMaterial, withoutKnown } from './sapRawPlan';
import { checkDailyFile, planFile, PlanItem, saveReport, unknownKind } from './importPlan';
import { parseDaily } from './daily';
import { F3_DEF, parseF3 } from './f3Read';
import { readProd, readSummary, summaryMatches, writeSummary } from './summary';
import { checkFile, checkSheets, coverage, FileReport, SourceKind } from './diagnose';
import { LINE_TYPES, PLANT_OF_ID } from './lines';
import { dailyVals, irLineVals, irWhVals, sapVals, signature, Vals } from './mapRows';
import { pkgOfMaterial, RFT_NAMES } from './model';
import { decodeBatch, lineOfBatch } from './batchCode';
import { detectKind, targetOf } from './naming';
import { parseIrLineRows, parseIrWhRows, parseSapRows, periodOfFileName, readSheets } from './parse';
import { loadRegistry } from './registry';
import { onSynced, runSync, saveSyncConfig, syncDisconnect, syncState, testSources } from './sync';
import { buildReport, Inputs, ProdSource, unmappedRows } from './report';
import { buildLineReport, By, detailRows, groupNumbers, lineEvents, pareto, ParetoGroup, ParetoSource, SapLineMap, sumNumbers } from './lineReport';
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
router.post('/rft/import-plan', checkPage, upload.array('files', 10), ah(async (req, res) => {
  const body = parse(z.object({ kind: z.enum(KINDS).optional() }), req.body);
  const files = (req.files as Express.Multer.File[] | undefined) ?? [];
  if (!files.length) throw badRequest('ไม่พบไฟล์ที่อัปโหลด');
  const lines = await registry();
  const items: PlanItem[] = [];
  for (const f of files) {
    const name = utf8(f.originalname);
    items.push(await planFile({ name, buffer: f.buffer, kindHint: body.kind ?? detectKind(name) ?? detectKind(f.originalname) }, lines, req.user!.id));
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
type Entry = { done: number | null; p: Promise<Inputs>; ready: Promise<Inputs> | null; sig?: string | null };
const inputCache = new Map<number, Entry>();
/**
 * A cheap fingerprint of everything loadInputs reads (row count + last change of every source sheet and of the settings): when it has not
 * changed since the last load, the 240,000+ rows are not read again (they were re-read every 5 minutes before).
 */
async function inputsSignature(year: number): Promise<string> {
  const ids = new Set<string>();
  for (const d of [...DATA_SHEETS, SAP_RAW_DEF, F3_DEF]) for (const f of await findSheets(d, year, NOLOCK)) ids.add(f.sheetId);
  for (const r of await q(`SELECT s.sheet_id FROM Sheets s WITH (NOLOCK) JOIN Files f WITH (NOLOCK) ON f.file_id = s.file_id WHERE f.is_deleted = 0 AND s.is_deleted = 0 AND f.file_name IN (@a, @b)`,
    { a: T.text(RFT_NAMES.settingsFile), b: T.text('Line / PKG') })) ids.add(String(r.sheet_id).toLowerCase());
  const r = await q(`SELECT COUNT_BIG(*) AS n, ISNULL(CONVERT(varchar(30), MAX(updated_at), 126), '') AS t, COUNT_BIG(DISTINCT sheet_id) AS s FROM Rows WITH (NOLOCK)
                     WHERE is_deleted = 0 AND sheet_id IN (SELECT CAST(value AS uniqueidentifier) FROM STRING_SPLIT(@ids, ','))`, { ids: T.text([...ids].join(',')) });
  const d = await q(`SELECT COUNT_BIG(*) AS n FROM Rows WITH (NOLOCK) WHERE is_deleted = 1 AND sheet_id IN (SELECT CAST(value AS uniqueidentifier) FROM STRING_SPLIT(@ids, ','))`, { ids: T.text([...ids].join(',')) });
  return [ids.size, r[0]?.n, r[0]?.t, r[0]?.s, d[0]?.n].join('|');
}
function startLoad(year: number, prev: Entry | undefined): Entry {
  const entry: Entry = { done: null, p: Promise.resolve(null as unknown as Inputs), ready: prev?.done ? prev.p : null };
  entry.p = (async () => {
    const sig = await inputsSignature(year).catch(() => null);
    if (sig && prev?.done && prev.sig === sig) return prev.p;           // nothing changed since the last load
    const inp = await loadInputs(year);
    entry.sig = sig;
    void (async () => { try { await writeSummary(year, sig, inp, await registry()); } catch (e) { logger.warn(`RFT ${year}: เขียนตารางสรุปรายวันไม่สำเร็จ — ${(e as Error).message}`); } })();
    return inp;
  })();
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
async function loadInputs(year: number, light = false): Promise<Inputs> {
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
  const sapMain = light ? [] : (await read('sap')).flatMap((r) => (r.length > 1 ? parseSapRows(r) : []));
  // the folder "SAP Raw": the SAP export as it is — line / shift from the batch code, plant from the history of PKG + line code (then "SAP Line", then the product); a row that "SAP Quantity" has too is counted once
  const rawFound = light ? [] : await findSheets(SAP_RAW_DEF, year, NOLOCK);
  sheets += rawFound.length;
  const rawRows = (await inBatches(rawFound, 4, (f) => sheetAsRows(f.sheetId, NOLOCK))).flatMap((r) => (r.length > 1 ? parseSapRows(r).map(deriveFromBatch) : []));
  const sap = rawRows.length ? [...sapMain, ...withoutKnown(fillPlantsByMaterial(fillPlants(fillPlantsByLine(rawRows, sapMain), await sapLineMap()), sapMain), sapMain)] : sapMain;
  const daily: Inputs['daily'] = [];   // legacy daily files: not used any more
  const f3Found = light ? [] : await findSheets(F3_DEF, year, NOLOCK);
  sheets += f3Found.length;
  const f3 = (await inBatches(f3Found, 4, (f) => sheetAsRows(f.sheetId, NOLOCK))).flatMap((r) => (r.length > 1 ? parseF3(objs(r) as Record<string, unknown>[]) : []));
  const tg = (await sheetObjects(RFT_NAMES.settingsFile, RFT_NAMES.targetSheet, NOLOCK)) ?? [];
  const targets: Record<number, number> = {};
  for (const r of tg) if (typeof r['ปี'] === 'number' && typeof r['เป้าหมาย %RFT'] === 'number') targets[r['ปี'] as number] = r['เป้าหมาย %RFT'] as number;
  logger.info(`RFT ${year}: read ${sheets} sheets (PD ${pd.length} · ปิดฉลาก ${label.length} · Load ${load.length} · SAP ${sap.length} (Raw ${rawRows.length}) · รายวัน ${daily.length}) in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  return { pd, label, load, sap, daily, f3, targets };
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
  return { sap: last([...inp.sap.map((r) => r.postingDate), ...(inp.prodSap ?? []).map((r) => r.date)]), daily: last([...inp.daily.map((r) => r.date), ...(inp.f3 ?? []).map((r) => r.date), ...(inp.prodF3 ?? []).map((r) => r.date)]) };
}

/** all numbers of the %RFT pages for a year (and a month): source = sap (monthly) or daily (daily files) */
router.get('/rft/report', reportPage, ah(async (req, res) => {
  const o = parse(z.object({ year: z.coerce.number().int().min(2000).max(2100), month: z.coerce.number().int().min(1).max(12).optional(), day: z.coerce.number().int().min(1).max(31).optional(), source: z.enum(['sap', 'daily']).default('daily') }), req.query);
  const lines = await registry();
  const inputs = await reportInputs(o.year);
  ok(res, { ...buildReport(inputs, lines, { source: o.source as ProdSource, year: o.year, month: o.month ?? null, day: o.day ?? null }), latestMonth: latestMonth(inputs, o.year) });
}));

/**
 * Inputs for /rft/report only: the production (SAP + F3QCPF02, the 190,000+ rows) comes from the daily summary table when it was made from the same sheets
 * (same fingerprint), so every worker reads ~50,000 NRFT rows instead of ~240,000. Else the full load runs (and writes the summary).
 */
const reportCache = new Map<number, { at: number; sig: string; inp: Inputs }>();
async function reportInputs(year: number): Promise<Inputs> {
  const c = reportCache.get(year);
  if (c && Date.now() - c.at < 10_000) return c.inp;
  const sig = await inputsSignature(year).catch(() => null);
  if (!sig) return cachedInputs(year);
  if (c && c.sig === sig) { c.at = Date.now(); return c.inp; }
  const full = inputCache.get(year);
  if (full && full.done !== null && full.sig === sig) return full.p;               // the full copy in memory is current
  if (await summaryMatches(year, sig).catch(() => false)) {
    const [inp, prod] = await Promise.all([loadInputs(year, true), readProd(year)]);
    inp.prodSap = prod.sap; inp.prodF3 = prod.f3;
    reportCache.set(year, { at: Date.now(), sig, inp });
    return inp;
  }
  return cachedInputs(year, true);                                                 // first time / sheets changed: a fresh full load (shared by everybody who asks meanwhile), then the summary is written
}

/** the daily summary table of a year (kind: sap · f3 · pd · label · load) — a few thousand rows, for pages that only need totals */
router.get('/rft/summary', reportPage, ah(async (req, res) => {
  const o = parse(z.object({ year: z.coerce.number().int().min(2000).max(2100) }), req.query);
  await cachedInputs(o.year);                                          // the table is written when the year is loaded
  ok(res, { year: o.year, rows: await readSummary(o.year) });
}));

/** every row that has no plant / container type (so it counts only in the overall numbers), one by one with all its columns */
router.get('/rft/unmapped-rows', reportPage, ah(async (req, res) => {
  const o = parse(z.object({ year: z.coerce.number().int().min(2000).max(2100), source: z.enum(['sap', 'daily']).default('daily') }), req.query);
  const [lines, inputs] = await Promise.all([registry(), cachedInputs(o.year)]);
  ok(res, { year: o.year, source: o.source, groups: unmappedRows(inputs, lines, o.source as ProdSource) });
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
  {
    const fs = await findSheets(F3_DEF, year, NOLOCK);
    let rows = 0;
    for (const f of fs) { const r = await q(`SELECT COUNT_BIG(*) AS n FROM Rows WITH (NOLOCK) WHERE sheet_id = @s AND is_deleted = 0`, { s: T.uuid(f.sheetId) }); rows += Number(r[0]?.n ?? 0); }
    counts.daily = { files: counts.daily.files + fs.length, rows: counts.daily.rows + rows };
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
  const pkgs = pkgOfMat ? [pkgOfMat] : ['Can', 'Cup', 'Pouch'];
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

/** the tables of the Summary / Warehouse pages (as the Power BI tables): month × shift (× plant / PKG) for a year, a month or one day */
router.get('/rft/summary-tables', reportPage, ah(async (req, res) => {
  const o = parse(z.object({ year: z.coerce.number().int().min(2000).max(2100), month: z.coerce.number().int().min(1).max(12).optional(), day: z.coerce.number().int().min(1).max(31).optional() }), req.query);
  const [inputs, lines, map] = await Promise.all([cachedInputs(o.year), registry(), sapLineMap()]);
  const ev = eventsOf(inputs, map, lines);
  const mm = o.month ? String(o.month).padStart(2, '0') : null;
  const range = !mm ? { from: `${o.year}-01-01`, to: `${o.year}-12-31` }
    : o.day ? { from: `${o.year}-${mm}-${String(o.day).padStart(2, '0')}`, to: `${o.year}-${mm}-${String(o.day).padStart(2, '0')}` }
    : { from: `${o.year}-${mm}-01`, to: `${o.year}-${mm}-31` };
  const sh = (e: { shift: string | null }) => (e.shift === 'DS' || e.shift === 'NS' ? e.shift : '');
  const table = (m: Map<string, ReturnType<typeof sumNumbers>>, make: (parts: string[]) => Record<string, string>) => {
    const rows: (ReturnType<typeof sumNumbers> & { month: string; shift: string; pkg?: string })[] = [...m].map(([k, v]) => ({ month: '', shift: '', ...make(k.split('|')), ...v }));
    return { rows, total: sumNumbers([...m.values()]) };
  };
  const ord = (x: { month: string; shift: string }) => `${x.month}|${x.shift || '~'}`;
  const byScope = (plant: string | null) => {
    const t = table(groupNumbers(ev, { ...range, plant }, (e) => `${e.date.slice(0, 7)}|${sh(e)}`), ([month, shift]) => ({ month, shift }));
    t.rows.sort((a, b) => ord(a).localeCompare(ord(b)));
    return t;
  };
  const wh = table(groupNumbers(ev, range, (e) => `${e.date.slice(0, 7)}|${sh(e)}`), ([month, shift]) => ({ month, shift }));
  wh.rows.sort((a, b) => ord(a).localeCompare(ord(b)));
  const whPkg = table(groupNumbers(ev, range, (e) => `${e.date.slice(0, 7)}|${sh(e)}|${e.pkg ?? ''}`), ([month, shift, pkg]) => ({ month, shift, pkg }));
  whPkg.rows.sort((a, b) => `${a.month}|${a.shift || '~'}|${a.pkg || '~'}`.localeCompare(`${b.month}|${b.shift || '~'}|${b.pkg || '~'}`));
  ok(res, { year: o.year, month: o.month ?? null, day: o.day ?? null, total: byScope(null), PF1: byScope('PF1'), PF2: byScope('PF2'), warehouse: { byShift: wh, byShiftPkg: whPkg } });
}));

// ---------------------------------------------------------------------------------------------------------------------------------
// Daily pull of the production files (PF1 / PF2) from OneDrive / SharePoint — see sync.ts. Master / admin only.
// ---------------------------------------------------------------------------------------------------------------------------------
const syncAdmin = requireRole('master', 'admin');
export const SYNC_STATE_COOKIE = 'ms_connector_state';
onSynced(() => { for (const [y, c] of inputCache) startLoad(y, c); });            // new rows: the report reloads its numbers
router.get('/rft/sync', syncAdmin, ah(async (_req, res) => ok(res, await syncState())));
router.put('/rft/sync', syncAdmin, ah(async (req, res) => {
  const b = parse(z.object({
    enabled: z.boolean().optional(), runAt: z.string().optional(), lookbackDays: z.number().int().min(1).max(31).optional(),
    sources: z.array(z.object({ plant: z.enum(['PF1', 'PF2']), url: z.string().max(2000) })).max(2).optional(),
  }), req.body ?? {});
  try { await saveSyncConfig(b, req.user!.id); } catch (e) { throw badRequest((e as Error).message); }
  await audit({ userId: req.user!.id, action: 'rft_sync_config', entityType: 'rft', entityId: req.user!.id }, req);
  ok(res, await syncState());
}));
router.get('/rft/sync/ms/start', syncAdmin, ah(async (req, res) => {
  if (!msConfigured()) throw badRequest('ยังไม่ได้ตั้งค่า MS_CLIENT_ID / MS_CLIENT_SECRET บนเซิร์ฟเวอร์ (docs/CONNECTORS.md)');
  const nonce = crypto.randomBytes(16).toString('hex');
  const st = jwt.sign({ k: 'rftsync', u: req.user!.id, n: nonce }, env.jwt.secret, { expiresIn: '10m' });
  res.cookie(SYNC_STATE_COOKIE, st, { httpOnly: true, sameSite: 'lax', secure: env.cookieSecure, maxAge: 600_000, path: '/api/connectors/ms' });
  ok(res, { url: msAuthorizeUrl(env.publicUrl || `${req.protocol}://${req.get('host')}`, nonce) });
}));
router.delete('/rft/sync/ms', syncAdmin, ah(async (req, res) => { await syncDisconnect(req.user!.id); ok(res, await syncState()); }));
router.post('/rft/sync/test', syncAdmin, ah(async (req, res) => {
  const b = parse(z.object({ full: z.boolean().optional() }), req.body ?? {});
  try { ok(res, await testSources(!!b.full)); } catch (e) { throw badRequest((e as Error).message); }
}));
router.post('/rft/sync/run', syncAdmin, ah(async (req, res) => {
  const b = parse(z.object({ full: z.boolean().optional() }), req.body ?? {});
  try { ok(res, await runSync({ trigger: 'manual', full: !!b.full })); } catch (e) { throw badRequest((e as Error).message); }
}));

export default router;
