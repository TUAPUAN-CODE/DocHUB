"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SYNC_STATE_COOKIE = void 0;
exports.warmRftReport = warmRftReport;
const express_1 = require("express");
const multer_1 = __importDefault(require("multer"));
const zod_1 = require("zod");
const db_1 = require("../../config/db");
const http_1 = require("../../shared/http");
const crypto_1 = __importDefault(require("crypto"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const env_1 = require("../../config/env");
const auth_1 = require("../../middleware/auth");
const audit_1 = require("../../shared/audit");
const source_1 = require("../connectors/source");
const service_1 = require("../pageAccess/service");
const data_1 = require("./data");
const sapRawPlan_1 = require("./sapRawPlan");
const importPlan_1 = require("./importPlan");
const f3Read_1 = require("./f3Read");
const summary_1 = require("./summary");
const diagnose_1 = require("./diagnose");
const lines_1 = require("./lines");
const model_1 = require("./model");
const batchCode_1 = require("./batchCode");
const naming_1 = require("./naming");
const parse_1 = require("./parse");
const registry_1 = require("./registry");
const sync_1 = require("./sync");
const report_1 = require("./report");
const lineReport_1 = require("./lineReport");
const db_2 = require("../../config/db");
const logger_1 = require("../../shared/logger");
const migrate_1 = require("../../scripts/migrate");
const router = (0, express_1.Router)();
const checkPage = (0, service_1.requirePage)('rftCheck');
const reportPage = (0, service_1.requirePage)('rftReport');
const upload = (0, multer_1.default)({ storage: multer_1.default.memoryStorage(), limits: { fileSize: 40 * 1024 * 1024, files: 10 } });
const KINDS = ['ir_line', 'ir_wh', 'sap', 'daily'];
const registry = async () => (await (0, registry_1.loadRegistry)()).registry;
const utf8 = (n) => Buffer.from(n, 'latin1').toString('utf8'); // multer gives latin1; Thai names arrive as UTF-8 bytes
/** Drop 1–10 Excel files: each is read exactly like the importer will, NOTHING is imported. The report is kept (newest per file). */
router.post('/rft/check', checkPage, upload.array('files', 10), (0, http_1.ah)(async (req, res) => {
    const body = (0, http_1.parse)(zod_1.z.object({ kind: zod_1.z.enum(KINDS).optional() }), req.body);
    const files = req.files ?? [];
    if (!files.length)
        throw (0, http_1.badRequest)('ไม่พบไฟล์ที่อัปโหลด');
    const lines = await registry();
    const reports = [];
    for (const f of files) {
        const name = utf8(f.originalname);
        const kind = body.kind ?? (0, naming_1.detectKind)(name) ?? (0, naming_1.detectKind)(f.originalname);
        if (!kind) {
            reports.push((0, importPlan_1.unknownKind)(name));
            continue;
        }
        let r;
        if (kind === 'daily') {
            let ps;
            try {
                ps = (0, parse_1.readSheets)(f.buffer);
            }
            catch (e) {
                reports.push({ ...(0, importPlan_1.unknownKind)(name), kind, issues: [{ severity: 'error', code: 'file_open', message: 'เปิดไฟล์ไม่ได้ — ไม่ใช่ไฟล์ Excel หรือไฟล์เสีย', count: 1, examples: [{ value: e.message }] }] });
                continue;
            }
            r = (0, importPlan_1.checkDailyFile)(ps, name, lines);
        }
        else
            r = (0, diagnose_1.checkFile)(f.buffer, name, kind, { lines });
        reports.push(r);
        await (0, importPlan_1.saveReport)(r, req.user.id);
    }
    (0, http_1.ok)(res, { reports });
}));
/** Checks what staff entered in DocHUB (folder RFT Report ITC-SK, every month file of the year) — nothing is changed */
router.post('/rft/check-data', checkPage, (0, http_1.ah)(async (req, res) => {
    const { year } = (0, http_1.parse)(zod_1.z.object({ year: zod_1.z.number().int().min(2000).max(2100).optional() }), req.body ?? {});
    const y = year ?? new Date().getFullYear();
    const lines = await registry();
    const reports = [];
    for (const d of data_1.DATA_SHEETS) {
        for (const f of await (0, data_1.findSheets)(d, y)) {
            const rows = await (0, data_1.sheetAsRows)(f.sheetId);
            const r = rows.length <= 1
                ? { ...(0, diagnose_1.checkSheets)([{ name: d.sheet ?? f.fileName, rows: [rows[0]], firstRow: 0 }], f.fileName, d.kind, { lines }), status: 'ok', issues: [{ severity: 'info', code: 'empty', message: 'ยังไม่มีข้อมูลกรอก', count: 1, examples: [] }] }
                : (0, diagnose_1.checkSheets)([{ name: d.sheet ?? f.fileName, rows, firstRow: 0 }], f.fileName, d.kind, { lines });
            reports.push(r);
            await (0, importPlan_1.saveReport)(r, req.user.id);
        }
    }
    (0, http_1.ok)(res, { year: y, reports });
}));
/** every report kept (newest first) and the month × source table of a year */
router.get('/rft/checks', checkPage, (0, http_1.ah)(async (req, res) => {
    const year = Number(req.query.year) || new Date().getFullYear();
    const rows = await (0, db_1.q)(`SELECT report_json, checked_at FROM RftChecks ORDER BY checked_at DESC`);
    const all = rows.map((r) => ({ ...JSON.parse(r.report_json), checkedAt: r.checked_at }));
    (0, http_1.ok)(res, { year, reports: all.slice(0, 200), coverage: (0, diagnose_1.coverage)(all, year), years: [...new Set(all.map((r) => r.period?.year).filter(Boolean))].sort() });
}));
/** the registered lines and where they come from */
router.get('/rft/lines', checkPage, (0, http_1.ah)(async (_req, res) => {
    const info = await (0, registry_1.loadRegistry)();
    (0, http_1.ok)(res, { sources: info.sources, lines: info.registry.lines.map((l) => ({ ...l, type: l.typeId ? lines_1.LINE_TYPES[l.typeId] ?? null : null, plant: l.plantId ? lines_1.PLANT_OF_ID[l.plantId] ?? null : null })) });
}));
// ---------------------------------------------------------------------------------------------------------------------------------
// Excel → DocHUB sheets. The server reads + checks the file and answers with the rows already shaped for the target sheet (column ids);
// the web page sends them to POST /sheets/:id/rows/import in chunks (so access rights, auto numbers and history are the normal ones).
// ---------------------------------------------------------------------------------------------------------------------------------
router.post('/rft/import-plan', checkPage, upload.array('files', 10), (0, http_1.ah)(async (req, res) => {
    const body = (0, http_1.parse)(zod_1.z.object({ kind: zod_1.z.enum(KINDS).optional() }), req.body);
    const files = req.files ?? [];
    if (!files.length)
        throw (0, http_1.badRequest)('ไม่พบไฟล์ที่อัปโหลด');
    const lines = await registry();
    const items = [];
    for (const f of files) {
        const name = utf8(f.originalname);
        items.push(await (0, importPlan_1.planFile)({ name, buffer: f.buffer, kindHint: body.kind ?? (0, naming_1.detectKind)(name) ?? (0, naming_1.detectKind)(f.originalname) }, lines, req.user.id));
    }
    (0, http_1.ok)(res, { items });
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
const NOLOCK = { nolock: true };
const inputCache = new Map();
/**
 * A cheap fingerprint of everything loadInputs reads (row count + last change of every source sheet and of the settings): when it has not
 * changed since the last load, the 240,000+ rows are not read again (they were re-read every 5 minutes before).
 */
async function inputsSignature(year) {
    const ids = new Set();
    for (const d of [...data_1.DATA_SHEETS, data_1.SAP_RAW_DEF, f3Read_1.F3_DEF])
        for (const f of await (0, data_1.findSheets)(d, year, NOLOCK))
            ids.add(f.sheetId);
    for (const r of await (0, db_1.q)(`SELECT s.sheet_id FROM Sheets s WITH (NOLOCK) JOIN Files f WITH (NOLOCK) ON f.file_id = s.file_id WHERE f.is_deleted = 0 AND s.is_deleted = 0 AND f.file_name IN (@a, @b)`, { a: db_1.T.text(model_1.RFT_NAMES.settingsFile), b: db_1.T.text('Line / PKG') }))
        ids.add(String(r.sheet_id).toLowerCase());
    const r = await (0, db_1.q)(`SELECT COUNT_BIG(*) AS n, ISNULL(CONVERT(varchar(30), MAX(updated_at), 126), '') AS t, COUNT_BIG(DISTINCT sheet_id) AS s FROM Rows WITH (NOLOCK)
                     WHERE is_deleted = 0 AND sheet_id IN (SELECT CAST(value AS uniqueidentifier) FROM STRING_SPLIT(@ids, ','))`, { ids: db_1.T.text([...ids].join(',')) });
    const d = await (0, db_1.q)(`SELECT COUNT_BIG(*) AS n FROM Rows WITH (NOLOCK) WHERE is_deleted = 1 AND sheet_id IN (SELECT CAST(value AS uniqueidentifier) FROM STRING_SPLIT(@ids, ','))`, { ids: db_1.T.text([...ids].join(',')) });
    return [ids.size, r[0]?.n, r[0]?.t, r[0]?.s, d[0]?.n].join('|');
}
function startLoad(year, prev) {
    const entry = { done: null, p: Promise.resolve(null), ready: prev?.done ? prev.p : null };
    entry.p = (async () => {
        const sig = await inputsSignature(year).catch(() => null);
        if (sig && prev?.done && prev.sig === sig)
            return prev.p; // nothing changed since the last load
        const inp = await loadInputs(year);
        entry.sig = sig;
        void (async () => { try {
            await (0, summary_1.writeSummary)(year, sig, inp, await registry());
        }
        catch (e) {
            logger_1.logger.warn(`RFT ${year}: เขียนตารางสรุปรายวันไม่สำเร็จ — ${e.message}`);
        } })();
        return inp;
    })();
    inputCache.set(year, entry);
    entry.p.then(() => { entry.done = Date.now(); entry.ready = null; }, (e) => {
        logger_1.logger.error(`RFT ${year}: อ่านข้อมูลไม่สำเร็จ — ${e?.message}`);
        if (inputCache.get(year) === entry) {
            if (prev?.done)
                inputCache.set(year, prev);
            else
                inputCache.delete(year);
        }
    });
    return entry;
}
let lastUsed = 0;
function cachedInputs(year, fresh = false) {
    lastUsed = Date.now();
    const c = inputCache.get(year);
    if (c && c.done === null)
        return fresh || !c.ready ? c.p : c.ready; // a load is running: serve the previous one meanwhile
    if (c && c.done !== null && !fresh) {
        if (Date.now() - c.done > (migrate_1.seedState.running ? 30_000 : 300_000))
            startLoad(year, c);
        return c.p;
    }
    return startLoad(year, c).p;
}
/** keep the current year warm so nobody waits for the first load (started once the start-up seeds are done) */
let warming = false;
function warmRftReport() {
    if (warming)
        return;
    warming = true;
    const warm = () => { const y = new Date().getFullYear(); const c = inputCache.get(y); if (!c || (c.done !== null && Date.now() - c.done > 240_000))
        startLoad(y, c).p.catch(() => undefined); };
    warm();
    setInterval(() => { if (Date.now() - lastUsed < 30 * 60_000)
        warm(); }, 600_000).unref?.();
}
async function sapLineMap() {
    const rows = (await (0, data_1.sheetObjects)(model_1.RFT_NAMES.settingsFile, 'SAP Line', NOLOCK)) ?? [];
    return rows.filter((r) => r['ไลน์'] && r['รหัส (digit 6)']).map((r) => ({ plant: String(r['Plant'] ?? ''), pkg: String(r['PKG'] ?? ''), code: String(r['รหัส (digit 6)']), line: String(r['ไลน์']) }));
}
/** run fn over items, at most n at a time, results in the order of items */
async function inBatches(items, n, fn) {
    const out = new Array(items.length);
    let next = 0;
    await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
    } }));
    return out;
}
async function loadInputs(year, light = false) {
    const t0 = Date.now();
    let sheets = 0;
    const read = async (key) => {
        const def = data_1.DATA_SHEETS.find((d) => d.key === key);
        const found = await (0, data_1.findSheets)(def, year, NOLOCK);
        sheets += found.length;
        return inBatches(found, 4, (f) => (0, data_1.sheetAsRows)(f.sheetId, NOLOCK));
    };
    const objs = (rows) => { const h = (rows[0] ?? []); return rows.slice(1).map((r) => Object.fromEntries(h.map((x, i) => [x, r[i]]))); };
    const pd = (await read('pd')).flatMap((r) => (r.length > 1 ? (0, parse_1.parseIrLineRows)(r) : []));
    const label = (await read('label')).flatMap((r) => (r.length > 1 ? (0, parse_1.parseIrWhRows)(r) : []));
    const load = (await read('load')).flatMap((r) => (r.length > 1 ? (0, parse_1.parseIrWhRows)(r) : []));
    const sapMain = light ? [] : (await read('sap')).flatMap((r) => (r.length > 1 ? (0, parse_1.parseSapRows)(r) : []));
    // the folder "SAP Raw": the SAP export as it is — line / shift from the batch code, plant from the history of PKG + line code (then "SAP Line", then the product); a row that "SAP Quantity" has too is counted once
    const rawFound = light ? [] : await (0, data_1.findSheets)(data_1.SAP_RAW_DEF, year, NOLOCK);
    sheets += rawFound.length;
    const rawRows = (await inBatches(rawFound, 4, (f) => (0, data_1.sheetAsRows)(f.sheetId, NOLOCK))).flatMap((r) => (r.length > 1 ? (0, parse_1.parseSapRows)(r).map(sapRawPlan_1.deriveFromBatch) : []));
    const sap = rawRows.length ? [...sapMain, ...(0, sapRawPlan_1.withoutKnown)((0, sapRawPlan_1.fillPlantsByMaterial)((0, sapRawPlan_1.fillPlants)((0, sapRawPlan_1.fillPlantsByLine)(rawRows, sapMain), await sapLineMap()), sapMain), sapMain)] : sapMain;
    const daily = []; // legacy daily files: not used any more
    const f3Found = light ? [] : await (0, data_1.findSheets)(f3Read_1.F3_DEF, year, NOLOCK);
    sheets += f3Found.length;
    const f3 = (await inBatches(f3Found, 4, (f) => (0, data_1.sheetAsRows)(f.sheetId, NOLOCK))).flatMap((r) => (r.length > 1 ? (0, f3Read_1.parseF3)(objs(r)) : []));
    const tg = (await (0, data_1.sheetObjects)(model_1.RFT_NAMES.settingsFile, model_1.RFT_NAMES.targetSheet, NOLOCK)) ?? [];
    const targets = {};
    for (const r of tg)
        if (typeof r['ปี'] === 'number' && typeof r['เป้าหมาย %RFT'] === 'number')
            targets[r['ปี']] = r['เป้าหมาย %RFT'];
    logger_1.logger.info(`RFT ${year}: read ${sheets} sheets (PD ${pd.length} · ปิดฉลาก ${label.length} · Load ${load.length} · SAP ${sap.length} (Raw ${rawRows.length}) · รายวัน ${daily.length}) in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    return { pd, label, load, sap, daily, f3, targets };
}
/** the line events of a year depend only on its inputs + the SAP Line map + the lines: the 4 requests of the per-line page share them */
const evCache = new WeakMap();
function eventsOf(inputs, map, lines) {
    const key = JSON.stringify([map, lines.lines]);
    const c = evCache.get(inputs);
    if (c && c.key === key)
        return c.ev;
    const ev = (0, lineReport_1.lineEvents)(inputs.pd, inputs.label, inputs.load, inputs.sap, map, lines);
    evCache.set(inputs, { key, ev });
    return ev;
}
/** the last month of the year that has production, per source: the page opens there when the current month has none yet */
function latestMonth(inp, year) {
    const last = (ds) => ds.reduce((m, d) => (d && d.startsWith(`${year}-`) ? Math.max(m ?? 0, Number(d.slice(5, 7)) || 0) : m), null);
    return { sap: last([...inp.sap.map((r) => r.postingDate), ...(inp.prodSap ?? []).map((r) => r.date)]), daily: last([...inp.daily.map((r) => r.date), ...(inp.f3 ?? []).map((r) => r.date), ...(inp.prodF3 ?? []).map((r) => r.date)]) };
}
/** all numbers of the %RFT pages for a year (and a month): source = sap (monthly) or daily (daily files) */
router.get('/rft/report', reportPage, (0, http_1.ah)(async (req, res) => {
    const o = (0, http_1.parse)(zod_1.z.object({ year: zod_1.z.coerce.number().int().min(2000).max(2100), month: zod_1.z.coerce.number().int().min(1).max(12).optional(), day: zod_1.z.coerce.number().int().min(1).max(31).optional(), source: zod_1.z.enum(['sap', 'daily']).default('daily') }), req.query);
    const lines = await registry();
    const inputs = await reportInputs(o.year);
    (0, http_1.ok)(res, { ...(0, report_1.buildReport)(inputs, lines, { source: o.source, year: o.year, month: o.month ?? null, day: o.day ?? null }), latestMonth: latestMonth(inputs, o.year) });
}));
/**
 * Inputs for /rft/report only: the production (SAP + F3QCPF02, the 190,000+ rows) comes from the daily summary table when it was made from the same sheets
 * (same fingerprint), so every worker reads ~50,000 NRFT rows instead of ~240,000. Else the full load runs (and writes the summary).
 */
const reportCache = new Map();
async function reportInputs(year) {
    const c = reportCache.get(year);
    if (c && Date.now() - c.at < 10_000)
        return c.inp;
    const sig = await inputsSignature(year).catch(() => null);
    if (!sig)
        return cachedInputs(year);
    if (c && c.sig === sig) {
        c.at = Date.now();
        return c.inp;
    }
    const full = inputCache.get(year);
    if (full && full.done !== null && full.sig === sig)
        return full.p; // the full copy in memory is current
    if (await (0, summary_1.summaryMatches)(year, sig).catch(() => false)) {
        const [inp, prod] = await Promise.all([loadInputs(year, true), (0, summary_1.readProd)(year)]);
        inp.prodSap = prod.sap;
        inp.prodF3 = prod.f3;
        reportCache.set(year, { at: Date.now(), sig, inp });
        return inp;
    }
    return cachedInputs(year, true); // first time / sheets changed: a fresh full load (shared by everybody who asks meanwhile), then the summary is written
}
/** the daily summary table of a year (kind: sap · f3 · pd · label · load) — a few thousand rows, for pages that only need totals */
router.get('/rft/summary', reportPage, (0, http_1.ah)(async (req, res) => {
    const o = (0, http_1.parse)(zod_1.z.object({ year: zod_1.z.coerce.number().int().min(2000).max(2100) }), req.query);
    await cachedInputs(o.year); // the table is written when the year is loaded
    (0, http_1.ok)(res, { year: o.year, rows: await (0, summary_1.readSummary)(o.year) });
}));
/** every row that has no plant / container type (so it counts only in the overall numbers), one by one with all its columns */
router.get('/rft/unmapped-rows', reportPage, (0, http_1.ah)(async (req, res) => {
    const o = (0, http_1.parse)(zod_1.z.object({ year: zod_1.z.coerce.number().int().min(2000).max(2100), source: zod_1.z.enum(['sap', 'daily']).default('daily') }), req.query);
    const [lines, inputs] = await Promise.all([registry(), cachedInputs(o.year)]);
    (0, http_1.ok)(res, { year: o.year, source: o.source, groups: (0, report_1.unmappedRows)(inputs, lines, o.source) });
}));
/** where the data comes from: lines (start-up / DelayHUB / sheet), rows per source of the year */
router.get('/rft/sources', reportPage, (0, http_1.ah)(async (req, res) => {
    const year = Number(req.query.year) || new Date().getFullYear();
    const info = await (0, registry_1.loadRegistry)();
    const counts = {};
    for (const d of data_1.DATA_SHEETS) {
        const fs = await (0, data_1.findSheets)(d, year, NOLOCK);
        let rows = 0;
        for (const f of fs) {
            const r = await (0, db_1.q)(`SELECT COUNT_BIG(*) AS n FROM Rows WITH (NOLOCK) WHERE sheet_id = @s AND is_deleted = 0`, { s: db_1.T.uuid(f.sheetId) });
            rows += Number(r[0]?.n ?? 0);
        }
        counts[d.key] = { files: fs.length, rows };
    }
    {
        const fs = await (0, data_1.findSheets)(f3Read_1.F3_DEF, year, NOLOCK);
        let rows = 0;
        for (const f of fs) {
            const r = await (0, db_1.q)(`SELECT COUNT_BIG(*) AS n FROM Rows WITH (NOLOCK) WHERE sheet_id = @s AND is_deleted = 0`, { s: db_1.T.uuid(f.sheetId) });
            rows += Number(r[0]?.n ?? 0);
        }
        counts.daily = { files: counts.daily.files + fs.length, rows: counts.daily.rows + rows };
    }
    (0, http_1.ok)(res, { year, lines: info.sources, counts, seeding: migrate_1.seedState.running ? { current: migrate_1.seedState.current, done: migrate_1.seedState.done, total: migrate_1.seedState.total } : null });
}));
// ---------------------------------------------------------------------------------------------------------------------------------
// %RFT per line (day / month / year), Pareto with the rows behind it, baselines kept in SystemSettings (edited on the page)
// ---------------------------------------------------------------------------------------------------------------------------------
const lineFilter = zod_1.z.object({
    year: zod_1.z.coerce.number().int().min(2000).max(2100),
    from: zod_1.z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), to: zod_1.z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    plant: zod_1.z.string().max(10).optional(), pkg: zod_1.z.string().max(20).optional(), shift: zod_1.z.string().max(5).optional(), line: zod_1.z.string().max(60).optional(),
    // z.coerce.boolean() reads the string "false" as true (the page sent fresh=false on every request and reloaded the whole year each time)
    fresh: zod_1.z.preprocess((v) => v === true || v === 'true' || v === '1', zod_1.z.boolean()).optional(),
});
const range = (o) => ({ from: o.from ?? `${o.year}-01-01`, to: o.to ?? `${o.year}-12-31`, plant: o.plant || null, pkg: o.pkg || null, shift: o.shift || null, line: o.line || null });
router.get('/rft/lines-report', reportPage, (0, http_1.ah)(async (req, res) => {
    const o = (0, http_1.parse)(lineFilter.extend({ by: zod_1.z.enum(['day', 'month', 'year']).default('month') }), req.query);
    const [inputs, lines, map] = await Promise.all([cachedInputs(o.year, o.fresh), registry(), sapLineMap()]);
    const ev = eventsOf(inputs, map, lines);
    (0, http_1.ok)(res, { ...(0, lineReport_1.buildLineReport)(ev, range(o), o.by), targets: inputs.targets, mapped: map.length, baselines: await getBaselines() });
}));
/** read a batch code (SRDCS002): production date, shift, plant, seamer / sealer → line for each container type (or the one of `material`) */
router.get('/rft/batch', reportPage, (0, http_1.ah)(async (req, res) => {
    const o = (0, http_1.parse)(zod_1.z.object({ code: zod_1.z.string().min(1).max(40), material: zod_1.z.string().max(40).optional() }), req.query);
    const info = (0, batchCode_1.decodeBatch)(o.code);
    if (!info)
        throw (0, http_1.badRequest)('รหัส Batch สั้นเกินไป (ต้องมีอย่างน้อย 9 ตัว)');
    const lines = await registry();
    const pkgOfMat = o.material ? (0, model_1.pkgOfMaterial)(o.material) : null;
    const pkgs = pkgOfMat ? [pkgOfMat] : ['Can', 'Cup', 'Pouch'];
    const map = await sapLineMap();
    const byPkg = pkgs.map((pkg) => {
        const sheet = map.find((m) => m.pkg.toUpperCase() === pkg.toUpperCase() && m.code.toUpperCase() === (info.digit6 ?? '').toUpperCase());
        const rule = (0, batchCode_1.lineOfBatch)(info.batch, pkg);
        const name = sheet?.line ?? rule;
        return { pkg, line: name ? lines.resolve(name, [pkg]).line?.name ?? name : null, from: sheet ? 'SAP Line' : rule ? 'SRDCS002' : null, plantOfSheet: sheet?.plant ?? null };
    });
    (0, http_1.ok)(res, { ...info, pkgOfMaterial: pkgOfMat, lines: byPkg });
}));
router.get('/rft/pareto', reportPage, (0, http_1.ah)(async (req, res) => {
    const o = (0, http_1.parse)(lineFilter.extend({ source: zod_1.z.enum(['pd', 'label', 'load', 'all']).default('all'), group: zod_1.z.enum(['problem', 'line', 'area', 'shift', 'pkg', 'plant']).default('problem'), key: zod_1.z.string().max(300).optional() }), req.query);
    const [inputs, lines] = await Promise.all([cachedInputs(o.year, o.fresh), registry()]);
    const rows = (0, lineReport_1.detailRows)(inputs.pd, inputs.label, inputs.load, lines, o.source);
    const f = range(o);
    const items = (0, lineReport_1.pareto)(rows, f, o.group);
    const inF = (r) => r.date >= f.from && r.date <= f.to && (!f.plant || r.plant === f.plant) && (!f.pkg || r.pkg === f.pkg) && (!f.shift || r.shift === f.shift) && (!f.line || r.line === f.line);
    const pick = (r) => { const g = o.group; const v = g === 'problem' ? r.problem : g === 'line' ? r.line : g === 'area' ? r.area : g === 'shift' ? r.shift : g === 'pkg' ? r.pkg : r.plant; return (v || '(ไม่ระบุ)') === o.key; };
    const detail = o.key ? rows.filter((r) => inF(r) && pick(r)).sort((a, b) => b.qty - a.qty).slice(0, 500) : [];
    (0, http_1.ok)(res, { items, detail });
}));
const BASE_KEY = 'rft.baselines';
async function getBaselines() {
    const r = await (0, db_2.q1)(`SELECT setting_value FROM SystemSettings WHERE setting_key = @k`, { k: BASE_KEY });
    try {
        const j = JSON.parse(String(r?.setting_value ?? '{}'));
        return { default: typeof j.default === 'number' ? j.default : null, lines: j.lines ?? {} };
    }
    catch {
        return { default: null, lines: {} };
    }
}
router.get('/rft/baselines', reportPage, (0, http_1.ah)(async (_req, res) => (0, http_1.ok)(res, await getBaselines())));
router.put('/rft/baselines', reportPage, (0, http_1.ah)(async (req, res) => {
    const b = (0, http_1.parse)(zod_1.z.object({ default: zod_1.z.number().min(0).max(1).nullable(), lines: zod_1.z.record(zod_1.z.string().max(60), zod_1.z.number().min(0).max(1)) }), req.body);
    await (0, db_1.q)(`MERGE SystemSettings AS t USING (SELECT @k AS setting_key) AS s ON t.setting_key = s.setting_key
           WHEN MATCHED THEN UPDATE SET setting_value = @v, updated_by = @u, updated_at = SYSUTCDATETIME()
           WHEN NOT MATCHED THEN INSERT (setting_key, setting_value, updated_by) VALUES (@k, @v, @u);`, { k: BASE_KEY, v: JSON.stringify(b), u: db_1.T.uuid(req.user.id) });
    (0, http_1.ok)(res, b);
}));
// ---------------------------------------------------------------------------------------------------------------------------------
// The NRFT rows of a period (yesterday by default on the page), the tables of the monthly slides, targets per group, the daily LINE message
// ---------------------------------------------------------------------------------------------------------------------------------
const day = zod_1.z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
/** the IR rows (what staff typed) with NRFT in a period, largest first: the "problems of yesterday" table */
router.get('/rft/problems', reportPage, (0, http_1.ah)(async (req, res) => {
    const o = (0, http_1.parse)(zod_1.z.object({ from: day, to: day.optional(), source: zod_1.z.enum(['pd', 'label', 'load', 'all']).default('all'), plant: zod_1.z.string().max(10).optional(), pkg: zod_1.z.string().max(20).optional(), shift: zod_1.z.string().max(5).optional(), line: zod_1.z.string().max(60).optional() }), req.query);
    const from = o.from, to = o.to ?? o.from;
    const [inputs, lines] = await Promise.all([cachedInputs(Number(from.slice(0, 4))), registry()]);
    const f = { from, to, plant: o.plant || null, pkg: o.pkg || null, shift: o.shift || null, line: o.line || null };
    const rows = (0, lineReport_1.detailRows)(inputs.pd, inputs.label, inputs.load, lines, o.source)
        .filter((r) => r.date >= f.from && r.date <= f.to && (!f.plant || r.plant === f.plant) && (!f.pkg || r.pkg === f.pkg) && (!f.shift || r.shift === f.shift) && (!f.line || r.line === f.line))
        .sort((a, b) => b.qty - a.qty);
    (0, http_1.ok)(res, { from, to, count: rows.length, qty: rows.reduce((a, r) => a + r.qty, 0), rows: rows.slice(0, 2000), truncated: rows.length > 2000 });
}));
/** the tables behind the monthly slides: Summary RFT (total / PF1 / PF2 by shift) and Warehouse (by shift, by shift × PKG) */
router.get('/rft/export-data', reportPage, (0, http_1.ah)(async (req, res) => {
    const o = (0, http_1.parse)(zod_1.z.object({ year: zod_1.z.coerce.number().int().min(2000).max(2100), month: zod_1.z.coerce.number().int().min(1).max(12) }), req.query);
    const [inputs, lines, map] = await Promise.all([cachedInputs(o.year), registry(), sapLineMap()]);
    const ev = eventsOf(inputs, map, lines);
    const mm = String(o.month).padStart(2, '0');
    const range = { from: `${o.year}-${mm}-01`, to: `${o.year}-${mm}-31` };
    const shiftKey = (e) => (e.shift === 'DS' || e.shift === 'NS' ? e.shift : '');
    const withTotal = (m) => {
        const rows = ['DS', 'NS', ''].filter((k) => m.has(k)).map((k) => ({ shift: k, ...m.get(k) }));
        return { rows, total: (0, lineReport_1.sumNumbers)([...m.values()]) };
    };
    const scopeRows = (plant) => withTotal((0, lineReport_1.groupNumbers)(ev, { ...range, plant }, shiftKey));
    const whByShift = withTotal((0, lineReport_1.groupNumbers)(ev, range, shiftKey));
    const byPkg = (0, lineReport_1.groupNumbers)(ev, range, (e) => `${shiftKey(e)}|${e.pkg ?? ''}`);
    const whPkg = [...byPkg].map(([k, v]) => { const [shift, pkg] = k.split('|'); return { shift, pkg, ...v }; })
        .sort((a, b) => (a.shift || '~').localeCompare(b.shift || '~') || (a.pkg || '~').localeCompare(b.pkg || '~'));
    (0, http_1.ok)(res, { year: o.year, month: o.month, total: scopeRows(null), PF1: scopeRows('PF1'), PF2: scopeRows('PF2'), warehouse: { byShift: whByShift, byShiftPkg: whPkg, total: whByShift.total } });
}));
/** the tables of the Summary / Warehouse pages (as the Power BI tables): month × shift (× plant / PKG) for a year, a month or one day */
router.get('/rft/summary-tables', reportPage, (0, http_1.ah)(async (req, res) => {
    const o = (0, http_1.parse)(zod_1.z.object({ year: zod_1.z.coerce.number().int().min(2000).max(2100), month: zod_1.z.coerce.number().int().min(1).max(12).optional(), day: zod_1.z.coerce.number().int().min(1).max(31).optional() }), req.query);
    const [inputs, lines, map] = await Promise.all([cachedInputs(o.year), registry(), sapLineMap()]);
    const ev = eventsOf(inputs, map, lines);
    const mm = o.month ? String(o.month).padStart(2, '0') : null;
    const range = !mm ? { from: `${o.year}-01-01`, to: `${o.year}-12-31` }
        : o.day ? { from: `${o.year}-${mm}-${String(o.day).padStart(2, '0')}`, to: `${o.year}-${mm}-${String(o.day).padStart(2, '0')}` }
            : { from: `${o.year}-${mm}-01`, to: `${o.year}-${mm}-31` };
    const sh = (e) => (e.shift === 'DS' || e.shift === 'NS' ? e.shift : '');
    const table = (m, make) => {
        const rows = [...m].map(([k, v]) => ({ month: '', shift: '', ...make(k.split('|')), ...v }));
        return { rows, total: (0, lineReport_1.sumNumbers)([...m.values()]) };
    };
    const ord = (x) => `${x.month}|${x.shift || '~'}`;
    const byScope = (plant) => {
        const t = table((0, lineReport_1.groupNumbers)(ev, { ...range, plant }, (e) => `${e.date.slice(0, 7)}|${sh(e)}`), ([month, shift]) => ({ month, shift }));
        t.rows.sort((a, b) => ord(a).localeCompare(ord(b)));
        return t;
    };
    const wh = table((0, lineReport_1.groupNumbers)(ev, range, (e) => `${e.date.slice(0, 7)}|${sh(e)}`), ([month, shift]) => ({ month, shift }));
    wh.rows.sort((a, b) => ord(a).localeCompare(ord(b)));
    const whPkg = table((0, lineReport_1.groupNumbers)(ev, range, (e) => `${e.date.slice(0, 7)}|${sh(e)}|${e.pkg ?? ''}`), ([month, shift, pkg]) => ({ month, shift, pkg }));
    whPkg.rows.sort((a, b) => `${a.month}|${a.shift || '~'}|${a.pkg || '~'}`.localeCompare(`${b.month}|${b.shift || '~'}|${b.pkg || '~'}`));
    (0, http_1.ok)(res, { year: o.year, month: o.month ?? null, day: o.day ?? null, total: byScope(null), PF1: byScope('PF1'), PF2: byScope('PF2'), warehouse: { byShift: wh, byShiftPkg: whPkg } });
}));
// ---------------------------------------------------------------------------------------------------------------------------------
// Daily pull of the production files (PF1 / PF2) from OneDrive / SharePoint — see sync.ts. Master / admin only.
// ---------------------------------------------------------------------------------------------------------------------------------
const syncAdmin = (0, auth_1.requireRole)('master', 'admin');
exports.SYNC_STATE_COOKIE = 'ms_connector_state';
(0, sync_1.onSynced)(() => { for (const [y, c] of inputCache)
    startLoad(y, c); }); // new rows: the report reloads its numbers
router.get('/rft/sync', syncAdmin, (0, http_1.ah)(async (_req, res) => (0, http_1.ok)(res, await (0, sync_1.syncState)())));
router.put('/rft/sync', syncAdmin, (0, http_1.ah)(async (req, res) => {
    const b = (0, http_1.parse)(zod_1.z.object({
        enabled: zod_1.z.boolean().optional(), runAt: zod_1.z.string().optional(), lookbackDays: zod_1.z.number().int().min(1).max(31).optional(),
        sources: zod_1.z.array(zod_1.z.object({ plant: zod_1.z.enum(['PF1', 'PF2']), url: zod_1.z.string().max(2000) })).max(2).optional(),
    }), req.body ?? {});
    try {
        await (0, sync_1.saveSyncConfig)(b, req.user.id);
    }
    catch (e) {
        throw (0, http_1.badRequest)(e.message);
    }
    await (0, audit_1.audit)({ userId: req.user.id, action: 'rft_sync_config', entityType: 'rft', entityId: req.user.id }, req);
    (0, http_1.ok)(res, await (0, sync_1.syncState)());
}));
router.get('/rft/sync/ms/start', syncAdmin, (0, http_1.ah)(async (req, res) => {
    if (!(0, source_1.msConfigured)())
        throw (0, http_1.badRequest)('ยังไม่ได้ตั้งค่า MS_CLIENT_ID / MS_CLIENT_SECRET บนเซิร์ฟเวอร์ (docs/CONNECTORS.md)');
    const nonce = crypto_1.default.randomBytes(16).toString('hex');
    const st = jsonwebtoken_1.default.sign({ k: 'rftsync', u: req.user.id, n: nonce }, env_1.env.jwt.secret, { expiresIn: '10m' });
    res.cookie(exports.SYNC_STATE_COOKIE, st, { httpOnly: true, sameSite: 'lax', secure: env_1.env.cookieSecure, maxAge: 600_000, path: '/api/connectors/ms' });
    (0, http_1.ok)(res, { url: (0, source_1.msAuthorizeUrl)(env_1.env.publicUrl || `${req.protocol}://${req.get('host')}`, nonce) });
}));
router.delete('/rft/sync/ms', syncAdmin, (0, http_1.ah)(async (req, res) => { await (0, sync_1.syncDisconnect)(req.user.id); (0, http_1.ok)(res, await (0, sync_1.syncState)()); }));
router.post('/rft/sync/test', syncAdmin, (0, http_1.ah)(async (req, res) => {
    const b = (0, http_1.parse)(zod_1.z.object({ full: zod_1.z.boolean().optional() }), req.body ?? {});
    try {
        (0, http_1.ok)(res, await (0, sync_1.testSources)(!!b.full));
    }
    catch (e) {
        throw (0, http_1.badRequest)(e.message);
    }
}));
router.post('/rft/sync/run', syncAdmin, (0, http_1.ah)(async (req, res) => {
    const b = (0, http_1.parse)(zod_1.z.object({ full: zod_1.z.boolean().optional() }), req.body ?? {});
    try {
        (0, http_1.ok)(res, await (0, sync_1.runSync)({ trigger: 'manual', full: !!b.full }));
    }
    catch (e) {
        throw (0, http_1.badRequest)(e.message);
    }
}));
exports.default = router;
//# sourceMappingURL=routes.js.map