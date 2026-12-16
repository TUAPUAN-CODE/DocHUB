"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.warmRftReport = warmRftReport;
exports.startRftAlertWorker = startRftAlertWorker;
const express_1 = require("express");
const multer_1 = __importDefault(require("multer"));
const zod_1 = require("zod");
const db_1 = require("../../config/db");
const cellWriter_1 = require("../../services/cellWriter");
const http_1 = require("../../shared/http");
const service_1 = require("../pageAccess/service");
const data_1 = require("./data");
const daily_1 = require("./daily");
const diagnose_1 = require("./diagnose");
const lines_1 = require("./lines");
const mapRows_1 = require("./mapRows");
const model_1 = require("./model");
const batchCode_1 = require("./batchCode");
const naming_1 = require("./naming");
const parse_1 = require("./parse");
const registry_1 = require("./registry");
const report_1 = require("./report");
const lineReport_1 = require("./lineReport");
const alert_1 = require("./alert");
const auth_1 = require("../../middleware/auth");
const config_1 = require("../lineAlerts/config");
const line_1 = require("../lineAlerts/line");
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
const SAVE = `DELETE FROM RftChecks WHERE file_name = @n AND kind = @k;
  INSERT INTO RftChecks (file_name, kind, period_year, period_month, plant, status, rows_read, rows_kept, report_json, checked_by)
  VALUES (@n, @k, @y, @m, @p, @s, @rr, @rk, @j, @u)`;
const saveReport = (r, userId) => (0, db_1.q)(SAVE, {
    n: db_1.T.text(r.file), k: db_1.T.text(r.kind), y: db_1.T.int(r.period?.year), m: db_1.T.int(r.period?.month), p: db_1.T.text(r.plant), s: db_1.T.text(r.status),
    rr: db_1.T.int(r.rowsRead), rk: db_1.T.int(r.rowsKept), j: db_1.T.text(JSON.stringify(r)), u: db_1.T.uuid(userId)
});
const unknownKind = (name) => ({ file: name, kind: 'ir_line', period: null, plant: null, status: 'error', sheets: [], usedSheet: null, headerRow: null, rowsRead: 0, rowsKept: 0, rowsSkipped: 0, columnsFound: [], columnsMissing: [],
    issues: [{ severity: 'error', code: 'kind_unknown', message: 'ดูจากชื่อไฟล์ไม่ออกว่าเป็นไฟล์ประเภทไหน', hint: 'เลือกประเภทไฟล์เอง หรือตั้งชื่อแบบ NRFT2026-11-PF1.xlsx · IR-PD2026-11-….xlsx · NRFT2026-11-WH.xlsx · Product Quantity2026-11-SAP.xlsx · F3PFPF06-02-11-26 DS.xlsx', count: 1, examples: [{ value: name }] }] });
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
            reports.push(unknownKind(name));
            continue;
        }
        let r;
        if (kind === 'daily') {
            let ps;
            try {
                ps = (0, parse_1.readSheets)(f.buffer);
            }
            catch (e) {
                reports.push({ ...unknownKind(name), kind, issues: [{ severity: 'error', code: 'file_open', message: 'เปิดไฟล์ไม่ได้ — ไม่ใช่ไฟล์ Excel หรือไฟล์เสีย', count: 1, examples: [{ value: e.message }] }] });
                continue;
            }
            r = checkDailyFile(ps, name, lines);
        }
        else
            r = (0, diagnose_1.checkFile)(f.buffer, name, kind, { lines });
        reports.push(r);
        await saveReport(r, req.user.id);
    }
    (0, http_1.ok)(res, { reports });
}));
/** a daily production file (DS / NS): the product sheets are parsed, then the rows are checked like the DocHUB sheet of ยอดผลิตรายวัน */
function checkDailyFile(sheets, name, lines) {
    const p = (0, daily_1.parseDaily)(sheets, name);
    const head = ['วันที่', 'กะ', 'ไลน์', 'โค้ด', 'Production Order', 'รับเข้าสโตร์'];
    const rows = [head, ...p.rows.map((r) => [r.date, r.shift, r.lineRaw ? (lines.resolve(r.lineRaw, ['Auto', 'Pouch']).line?.name ?? r.lineRaw) : null, r.code, r.order, r.received])];
    const rep = (0, diagnose_1.checkSheets)([{ name: 'ยอดผลิตรายวัน', rows, firstRow: 0 }], 'ยอดผลิตรายวัน ' + (p.fileDate ?? '').slice(0, 7), 'daily', { lines });
    rep.file = name;
    rep.period = p.fileDate ? { year: +p.fileDate.slice(0, 4), month: +p.fileDate.slice(5, 7) } : null;
    rep.sheets = p.sheets.map((s) => ({ name: s.name, used: s.used, rows: 0, note: s.note }));
    rep.usedSheet = p.sheets.filter((s) => s.used).map((s) => s.name).join(', ') || null;
    for (const pr of p.problems)
        rep.issues.push({ severity: 'warn', code: 'daily_form', message: pr.message, sheet: pr.sheet, count: 1, examples: [{ row: pr.row, value: pr.value }] });
    if (!p.sheets.some((s) => s.used))
        rep.issues.unshift({ severity: 'error', code: 'no_product_sheet', message: 'ไม่พบชีตยอดผลิต (ชีตที่มีหัว "CAN IN PUT" / รับเข้าสโตร์)', hint: 'ตรวจว่าเป็นไฟล์ F3PFPF01 / F3PFPF06 ของ PF1 / PF2', count: 1, examples: [] });
    rep.status = rep.issues.some((i) => i.severity === 'error') ? 'error' : rep.issues.some((i) => i.severity === 'warn') ? 'warn' : 'ok';
    return rep;
}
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
            await saveReport(r, req.user.id);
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
async function sheetByNames(file, sheet) {
    const r = await (0, db_1.q)(`WITH t AS (SELECT folder_id FROM Folders WHERE folder_name = @root AND parent_id IS NULL AND is_deleted = 0
                              UNION ALL SELECT c.folder_id FROM Folders c JOIN t ON c.parent_id = t.folder_id WHERE c.is_deleted = 0)
                     SELECT TOP 1 s.sheet_id FROM Files f JOIN Sheets s ON s.file_id = f.file_id AND s.is_deleted = 0
                     WHERE f.is_deleted = 0 AND f.folder_id IN (SELECT folder_id FROM t) AND f.file_name = @f AND (@s IS NULL OR s.sheet_name = @s) ORDER BY s.sort_order`, { root: db_1.T.text(model_1.RFT_NAMES.root), f: db_1.T.text(file), s: db_1.T.text(sheet) });
    return r.length ? String(r[0].sheet_id).toLowerCase() : null;
}
router.post('/rft/import-plan', checkPage, upload.array('files', 10), (0, http_1.ah)(async (req, res) => {
    const body = (0, http_1.parse)(zod_1.z.object({ kind: zod_1.z.enum(KINDS).optional() }), req.body);
    const files = req.files ?? [];
    if (!files.length)
        throw (0, http_1.badRequest)('ไม่พบไฟล์ที่อัปโหลด');
    const lines = await registry();
    const items = [];
    for (const f of files) {
        const name = utf8(f.originalname);
        const kind = body.kind ?? (0, naming_1.detectKind)(name) ?? (0, naming_1.detectKind)(f.originalname);
        if (!kind) {
            items.push({ file: name, kind: 'ir_line', targetFile: null, sheetId: null, report: unknownKind(name), error: 'ไม่รู้ประเภทไฟล์', rows: [], duplicates: 0, unresolvedLines: [] });
            continue;
        }
        const unresolved = new Set();
        let sheets;
        try {
            sheets = (0, parse_1.readSheets)(f.buffer);
        }
        catch {
            items.push({ file: name, kind, targetFile: null, sheetId: null, report: { ...unknownKind(name), kind }, error: 'เปิดไฟล์ไม่ได้', rows: [], duplicates: 0, unresolvedLines: [] });
            continue;
        }
        const report = kind === 'daily' ? checkDailyFile(sheets, name, lines) : (0, diagnose_1.checkFile)(f.buffer, name, kind, { lines });
        await saveReport(report, req.user.id);
        const item = { file: name, kind, targetFile: null, sheetId: null, report, rows: [], duplicates: 0, unresolvedLines: [] };
        items.push(item);
        if (report.status === 'error') {
            item.error = 'ไฟล์มีปัญหาที่ทำให้นำเข้าไม่ได้ — ดูรายงาน';
            continue;
        }
        // read the rows by the layout of the file
        let vals = [];
        let plant = report.plant, fileDate = null;
        const sh = sheets.find((s) => s.name === report.usedSheet) ?? sheets[0];
        if (kind === 'ir_line')
            vals = (0, parse_1.parseIrLineRows)(sh.rows, undefined).map((r) => (0, mapRows_1.irLineVals)(r, lines, unresolved));
        else if (kind === 'ir_wh')
            vals = (0, parse_1.parseIrWhRows)(sh.rows, undefined).map((r) => (0, mapRows_1.irWhVals)(r, lines, unresolved));
        else if (kind === 'sap')
            vals = (0, parse_1.parseSapRows)(sh.rows, undefined).map(mapRows_1.sapVals);
        else {
            const p = (0, daily_1.parseDaily)(sheets, name);
            fileDate = p.fileDate;
            plant = null;
            vals = p.rows.map((r) => (0, mapRows_1.dailyVals)(r, name, lines, unresolved));
        }
        const t = (0, naming_1.targetOf)(kind, name, plant, fileDate);
        if (!t) {
            item.error = kind === 'daily' ? 'อ่านวันที่จากชื่อไฟล์ไม่ได้ (ต้องเป็นแบบ F3PFPF06-02-11-26 DS.xlsx)' : 'บอกเดือน/โรงจากชื่อไฟล์ไม่ได้ — ตั้งชื่อแบบ NRFT2026-11-PF1.xlsx';
            continue;
        }
        item.targetFile = t.file;
        const sheetId = await sheetByNames(t.file, t.sheet);
        if (!sheetId) {
            item.error = `ไม่พบไฟล์ "${t.file}" (ชีต ${t.sheet}) ในโฟลเดอร์ ${model_1.RFT_NAMES.root} — ให้ผู้ดูแลรัน scripts/buildRft.ts สำหรับปีนี้ก่อน`;
            continue;
        }
        item.sheetId = sheetId;
        // rows already there are skipped (the same file sent twice)
        const sigKind = kind === 'daily' ? 'daily' : kind;
        const existing = await (0, data_1.sheetAsRows)(sheetId);
        const head = (existing[0] ?? []);
        const seen = new Set(existing.slice(1).map((r) => (0, mapRows_1.signature)(sigKind, Object.fromEntries(head.map((h, i) => [h, r[i]])))));
        const cols = new Map((await (0, cellWriter_1.loadColumns)(sheetId)).map((c) => [String(c.column_name), String(c.column_id).toLowerCase()]));
        let no = existing.length;
        for (const v of vals) {
            const sig = (0, mapRows_1.signature)(sigKind, v);
            if (seen.has(sig)) {
                item.duplicates++;
                continue;
            }
            seen.add(sig);
            const values = {};
            for (const [k, val] of Object.entries(v)) {
                const id = cols.get(k);
                if (id && val !== null && val !== undefined && val !== '')
                    values[id] = val;
            }
            item.rows.push({ rowNo: no++, values });
        }
        item.unresolvedLines = [...unresolved];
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
function startLoad(year, prev) {
    const entry = { done: null, p: loadInputs(year), ready: prev?.done ? prev.p : null };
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
async function loadInputs(year) {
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
    const sap = (await read('sap')).flatMap((r) => (r.length > 1 ? (0, parse_1.parseSapRows)(r) : []));
    const daily = (await read('daily')).flatMap((r) => objs(r).map((o, i) => ({
        row: i + 1, date: o['วันที่'] ? String(o['วันที่']).slice(0, 10) : null, shift: o['กะ'] ? String(o['กะ']) : null, sheet: String(o['ชีตต้นทาง'] ?? ''), lineRaw: String(o['ไลน์'] ?? ''),
        code: null, description: null, order: null, received: typeof o['รับเข้าสโตร์'] === 'number' ? o['รับเข้าสโตร์'] : null, toWarehouse: null,
    })));
    const tg = (await (0, data_1.sheetObjects)(model_1.RFT_NAMES.settingsFile, model_1.RFT_NAMES.targetSheet, NOLOCK)) ?? [];
    const targets = {};
    for (const r of tg)
        if (typeof r['ปี'] === 'number' && typeof r['เป้าหมาย %RFT'] === 'number')
            targets[r['ปี']] = r['เป้าหมาย %RFT'];
    logger_1.logger.info(`RFT ${year}: read ${sheets} sheets (PD ${pd.length} · ปิดฉลาก ${label.length} · Load ${load.length} · SAP ${sap.length} · รายวัน ${daily.length}) in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    return { pd, label, load, sap, daily, targets };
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
    return { sap: last(inp.sap.map((r) => r.postingDate)), daily: last(inp.daily.map((r) => r.date)) };
}
/** all numbers of the %RFT pages for a year (and a month): source = sap (monthly) or daily (daily files) */
router.get('/rft/report', reportPage, (0, http_1.ah)(async (req, res) => {
    const o = (0, http_1.parse)(zod_1.z.object({ year: zod_1.z.coerce.number().int().min(2000).max(2100), month: zod_1.z.coerce.number().int().min(1).max(12).optional(), source: zod_1.z.enum(['sap', 'daily']).default('sap') }), req.query);
    const lines = await registry();
    const inputs = await cachedInputs(o.year);
    (0, http_1.ok)(res, { ...(0, report_1.buildReport)(inputs, lines, { source: o.source, year: o.year, month: o.month ?? null }), latestMonth: latestMonth(inputs, o.year), groupTargets: await getGroupTargets() });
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
    const pkgs = pkgOfMat ? [pkgOfMat] : ['Can', 'Cup', 'Pouch', 'Sachet'];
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
/** targets per group (PF1, PF2, Can … Sachet, WH): they replace the yearly target of the sheet Target on that group's charts */
const GROUP_KEY = 'rft.groupTargets';
async function getGroupTargets() {
    const r = await (0, db_2.q1)(`SELECT setting_value FROM SystemSettings WHERE setting_key = @k`, { k: GROUP_KEY });
    try {
        const j = JSON.parse(String(r?.setting_value ?? '{}'));
        return Object.fromEntries(Object.entries(j).filter(([, v]) => typeof v === 'number'));
    }
    catch {
        return {};
    }
}
const saveSetting = (key, value, userId) => (0, db_1.q)(`MERGE SystemSettings AS t USING (SELECT @k AS setting_key) AS s ON t.setting_key = s.setting_key
   WHEN MATCHED THEN UPDATE SET setting_value = @v, updated_by = @u, updated_at = SYSUTCDATETIME()
   WHEN NOT MATCHED THEN INSERT (setting_key, setting_value, updated_by) VALUES (@k, @v, @u);`, { k: key, v: JSON.stringify(value), u: db_1.T.uuid(userId) });
router.get('/rft/group-targets', reportPage, (0, http_1.ah)(async (_req, res) => (0, http_1.ok)(res, await getGroupTargets())));
router.put('/rft/group-targets', reportPage, (0, http_1.ah)(async (req, res) => {
    const b = (0, http_1.parse)(zod_1.z.record(zod_1.z.string().max(30), zod_1.z.number().min(0).max(1)), req.body);
    await saveSetting(GROUP_KEY, b, req.user.id);
    (0, http_1.ok)(res, b);
}));
// ---- daily LINE message about yesterday's %RFT (needs LINE_CHANNEL_ACCESS_TOKEN like the other LINE alerts)
const ALERT_KEY = 'rft.alert';
async function getAlertCfg() {
    const r = await (0, db_2.q1)(`SELECT setting_value FROM SystemSettings WHERE setting_key = @k`, { k: ALERT_KEY });
    try {
        const j = JSON.parse(String(r?.setting_value ?? '{}'));
        return { ...alert_1.DEFAULT_ALERT, ...j };
    }
    catch {
        return { ...alert_1.DEFAULT_ALERT };
    }
}
const ALERT_SCOPES = [
    { key: 'all', label: 'ITC-SK' }, { key: 'PF1', label: 'PF1' }, { key: 'PF2', label: 'PF2' },
    ...['Can', 'Cup', 'Pouch', 'Spout', 'Sachet'].map((k) => ({ key: k, label: k })),
];
/** yesterday's rows under their limit (null limit in the config = the scope's own target) + the biggest problems of that day */
async function alertSummary(cfg, date) {
    const y = Number(date.slice(0, 4)), m = Number(date.slice(5, 7));
    const [inputs, lines, gt] = await Promise.all([cachedInputs(y), registry(), getGroupTargets()]);
    const rep = (0, report_1.buildReport)(inputs, lines, { source: 'sap', year: y, month: m });
    const yearTarget = inputs.targets[y] ?? 0.97;
    const rows = [];
    for (const sc of ALERT_SCOPES) {
        const p = (rep.daily[sc.key] ?? []).find((x) => x.bucket === date);
        if (!p || p.production <= 0 || p.rftPct === null)
            continue;
        rows.push({ label: sc.label, rft: p.rftPct, limit: cfg.thresholdPct ?? gt[sc.key] ?? yearTarget, production: p.production, nrft: p.nrftTotal });
    }
    const detail = (0, lineReport_1.detailRows)(inputs.pd, inputs.label, inputs.load, lines, 'all').filter((r) => r.date === date);
    const problems = (0, lineReport_1.pareto)(detail, { from: date, to: date }, 'problem').map((r) => ({ problem: r.key, qty: r.qty }));
    return { rows, problems };
}
let alertBusy = false;
async function alertTick(now = new Date()) {
    if (alertBusy)
        return;
    alertBusy = true;
    try {
        const cfg = await getAlertCfg();
        const local = (0, alert_1.localParts)(now, config_1.lineConfig.tzOffsetMinutes);
        if (!(0, alert_1.isDue)(cfg, local))
            return;
        const date = (0, alert_1.previousDay)(local.date);
        const { rows, problems } = await alertSummary(cfg, date);
        if (!rows.length)
            return; // no production of that day yet: look again at the next tick
        const text = (0, alert_1.buildRftMessage)(date, rows, problems, config_1.lineConfig.appUrl ? `${config_1.lineConfig.appUrl}/rft` : null);
        // claim the day first: a failed save must never turn into a message every 5 minutes; a failed send gives the day back
        await saveSetting(ALERT_KEY, { ...cfg, lastSent: local.date }, null);
        if (text) {
            try {
                await (0, line_1.pushText)(cfg.targetId, text);
            }
            catch (e) {
                await saveSetting(ALERT_KEY, cfg, null).catch(() => undefined);
                throw e;
            }
        }
    }
    catch (e) {
        logger_1.logger.error(`RFT LINE alert failed: ${e.message}`);
    }
    finally {
        alertBusy = false;
    }
}
function startRftAlertWorker() {
    if (!(0, config_1.lineEnabled)())
        return;
    const timer = setInterval(() => void alertTick(), 5 * 60_000);
    timer.unref?.();
    logger_1.logger.info('RFT LINE alert on (checked every 5 min)');
    return () => clearInterval(timer);
}
router.get('/rft/alert', reportPage, (0, auth_1.requireRole)('admin'), (0, http_1.ah)(async (_req, res) => {
    const targets = await (0, db_1.q)(`SELECT TOP 100 target_id, kind, label, last_seen FROM LineTargets ORDER BY last_seen DESC`).catch(() => []);
    (0, http_1.ok)(res, { cfg: await getAlertCfg(), lineEnabled: (0, config_1.lineEnabled)(), targets: targets.map((r) => ({ id: r.target_id, kind: r.kind, label: r.label })) });
}));
router.put('/rft/alert', reportPage, (0, auth_1.requireRole)('admin'), (0, http_1.ah)(async (req, res) => {
    const b = (0, http_1.parse)(zod_1.z.object({ enabled: zod_1.z.boolean(), targetId: zod_1.z.string().max(80), hour: zod_1.z.number().int().min(0).max(23), thresholdPct: zod_1.z.number().min(0).max(1).nullable() }), req.body);
    const old = await getAlertCfg();
    const cfg = { ...b, targetId: b.targetId.trim(), lastSent: old.lastSent };
    await saveSetting(ALERT_KEY, cfg, req.user.id);
    (0, http_1.ok)(res, cfg);
}));
/** sends the message about yesterday now (also when everything is above its limit, so the group sees that it works) */
router.post('/rft/alert/test', reportPage, (0, auth_1.requireRole)('admin'), (0, http_1.ah)(async (_req, res) => {
    if (!(0, config_1.lineEnabled)())
        throw (0, http_1.badRequest)('ยังไม่ได้ตั้ง LINE_CHANNEL_ACCESS_TOKEN ในเครื่องเซิร์ฟเวอร์');
    const cfg = await getAlertCfg();
    if (!cfg.targetId)
        throw (0, http_1.badRequest)('ยังไม่ได้ใส่ LINE ID ปลายทาง');
    const date = (0, alert_1.previousDay)((0, alert_1.localParts)(new Date(), config_1.lineConfig.tzOffsetMinutes).date);
    const { rows, problems } = await alertSummary(cfg, date);
    const text = (0, alert_1.buildRftMessage)(date, rows, problems, config_1.lineConfig.appUrl ? `${config_1.lineConfig.appUrl}/rft` : null)
        ?? `✅ ทดสอบ %RFT · ${date}: ${rows.length ? 'ทุกกลุ่มไม่ต่ำกว่าเป้า' : 'ยังไม่มียอดผลิตของวันนี้'}`;
    await (0, line_1.pushText)(cfg.targetId, text);
    (0, http_1.ok)(res, { sent: true, date });
}));
exports.default = router;
//# sourceMappingURL=routes.js.map