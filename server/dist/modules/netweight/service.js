"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CHUNK_DAYS = exports.enabled = void 0;
exports.readings = readings;
exports.summary = summary;
exports.options = options;
exports.defectByDay = defectByDay;
exports.splitPeriod = splitPeriod;
exports.mergeDefectGroups = mergeDefectGroups;
exports.defectByDayLong = defectByDayLong;
const mssql_1 = __importDefault(require("mssql"));
const env_1 = require("../../config/env");
const logger_1 = require("../../shared/logger");
/**
 * Netweight that QC weighed on the packing lines — read only, from the scale database (ITC.SCC.IVDB.WGTCHR).
 *   reading  : TunaPackingNWs.ActualQty (Quantity is always 0; IsDeleted = 1 rows are cancelled readings and are left out)
 *   work order: TunaPackingNWs.WOId → TunaPackingWOes.Id → TunaWOes (Id = TunaPackingWOes.WOId) → TunaCodes (ProductCode) → TunaCustomers
 *   line     : TunaPackingWOes.LineId → TunaBUPackingLines.[LineNo]
 */
let pool = null;
const enabled = () => !!(env_1.env.wc.server && env_1.env.wc.database && env_1.env.wc.user);
exports.enabled = enabled;
function getPool() {
    if (pool)
        return pool;
    const p = new mssql_1.default.ConnectionPool({
        server: env_1.env.wc.server, port: env_1.env.wc.port, database: env_1.env.wc.database, user: env_1.env.wc.user, password: env_1.env.wc.password,
        options: { encrypt: false, trustServerCertificate: true, enableArithAbort: true, readOnlyIntent: true },
        pool: { min: 0, max: 4, idleTimeoutMillis: 30_000 }, requestTimeout: 60_000, connectionTimeout: 15_000,
    });
    p.on('error', (e) => { logger_1.logger.warn(`netweight pool error: ${e.message}`); pool = null; void p.close().catch(() => undefined); });
    const c = p.connect().catch((e) => { if (pool === c)
        pool = null; throw e; });
    pool = c;
    return c;
}
const FROM = `FROM TunaPackingNWs nw
  JOIN TunaPackingWOes w ON w.Id = nw.WOId
  LEFT JOIN TunaBUPackingLines l ON l.Id = w.LineId
  LEFT JOIN TunaWOes x ON x.Id = w.WOId
  LEFT JOIN TunaCodes c ON c.Id = x.CodeId
  LEFT JOIN TunaCustomers cu ON cu.Id = c.CustomerId`;
function where(f, r) {
    r.input('from', mssql_1.default.DateTime, new Date(`${f.from}T00:00:00`)).input('to', mssql_1.default.DateTime, new Date(`${f.to}T00:00:00`));
    const w = ['nw.IsDeleted = 0', 'nw.CreateDate >= @from', 'nw.CreateDate < DATEADD(DAY, 1, @to)'];
    if (f.line) {
        r.input('line', mssql_1.default.NVarChar(100), f.line);
        w.push('l.[LineNo] = @line');
    }
    if (f.customer) {
        r.input('customer', mssql_1.default.NVarChar(200), f.customer);
        w.push('cu.Customer = @customer');
    }
    if (f.code) {
        r.input('code', mssql_1.default.NVarChar(100), `%${f.code}%`);
        w.push('c.ProductCode LIKE @code');
    }
    return 'WHERE ' + w.join(' AND ');
}
const iso = (d) => (d ? d.toISOString().replace('Z', '') : ''); // the driver reads DATETIME as UTC, so this is the local time stored in the database
async function readings(f, limit, offset) {
    const p = await getPool();
    const r = p.request();
    const w = where(f, r);
    r.input('limit', mssql_1.default.Int, limit).input('offset', mssql_1.default.Int, offset);
    const rc = p.request();
    const wc = where(f, rc);
    const [cnt, rows] = await Promise.all([
        rc.query(`SELECT COUNT_BIG(*) AS n ${FROM} ${wc}`),
        r.query(`SELECT nw.Id AS id, nw.CreateDate AS at, l.[LineNo] AS line, cu.Customer AS customer, c.ProductCode AS code, c.Description AS description,
                    w.WONo AS workOrder, nw.ActualQty AS netWeight, COALESCE(w.TargetNW, c.TargetNW) AS target, nw.[Round] AS round
             ${FROM} ${w} ORDER BY nw.CreateDate, nw.Id OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY`),
    ]);
    return {
        total: Number(cnt.recordset[0].n),
        rows: rows.recordset.map((x) => ({ id: Number(x.id), at: iso(x.at), line: x.line, customer: x.customer, code: x.code, description: x.description, workOrder: x.workOrder, netWeight: Number(x.netWeight), target: x.target === null ? null : Number(x.target), round: Number(x.round) })),
    };
}
async function summary(f) {
    const p = await getPool();
    const r = p.request();
    const w = where(f, r);
    const res = await r.query(`SELECT CONVERT(varchar(10), nw.CreateDate, 23) AS day, l.[LineNo] AS line, cu.Customer AS customer, c.ProductCode AS code,
      COUNT_BIG(*) AS n, AVG(nw.ActualQty) AS avg, MIN(nw.ActualQty) AS min, MAX(nw.ActualQty) AS max, MAX(COALESCE(w.TargetNW, c.TargetNW)) AS target
    ${FROM} ${w} GROUP BY CONVERT(varchar(10), nw.CreateDate, 23), l.[LineNo], cu.Customer, c.ProductCode ORDER BY 1, 2, 4`);
    const num = (v) => (v === null || v === undefined ? null : Number(v));
    return res.recordset.map((x) => ({ day: x.day, line: x.line, customer: x.customer, code: x.code, n: Number(x.n), avg: num(x.avg), min: num(x.min), max: num(x.max), target: num(x.target) }));
}
async function options() {
    const p = await getPool();
    const [l, c] = await Promise.all([
        p.request().query('SELECT DISTINCT [LineNo] AS v FROM TunaBUPackingLines WHERE [LineNo] IS NOT NULL ORDER BY 1'),
        p.request().query('SELECT DISTINCT Customer AS v FROM TunaCustomers WHERE Customer IS NOT NULL ORDER BY 1'),
    ]);
    return { lines: l.recordset.map((x) => String(x.v)), customers: c.recordset.map((x) => String(x.v)) };
}
async function defectByDay(from, to, line, customerPrefix) {
    const p = await getPool();
    const r = p.request()
        .input('from', mssql_1.default.DateTime, new Date(`${from}T00:00:00`)).input('to', mssql_1.default.DateTime, new Date(`${to}T00:00:00`))
        .input('line', mssql_1.default.NVarChar(100), line).input('cust', mssql_1.default.NVarChar(200), `${customerPrefix.replace(/[%_[]/g, '')}%`);
    const res = await r.query(`
    WITH base AS (
      SELECT nw.WOId AS pwo, nw.ActualQty AS q, CAST(nw.CreateDate AS date) AS d, w.WOId AS xwo,
             NULLIF(w.LabelNW, 0) AS lbl, COALESCE(NULLIF(w.MaxNW, 0), NULLIF(w.uclNW, 0)) AS mx
      FROM TunaPackingNWs nw
      JOIN TunaPackingWOes w ON w.Id = nw.WOId
      JOIN TunaBUPackingLines l ON l.Id = w.LineId AND l.[LineNo] = @line
      JOIN TunaWOes x ON x.Id = w.WOId
      JOIN TunaCodes c ON c.Id = x.CodeId
      JOIN TunaCustomers cu ON cu.Id = c.CustomerId AND cu.Customer LIKE @cust
      WHERE nw.IsDeleted = 0 AND nw.CreateDate >= @from AND nw.CreateDate < DATEADD(DAY, 1, @to)
    ),
    daily AS (
      SELECT d, COUNT_BIG(*) AS readings, SUM(CASE WHEN lbl IS NOT NULL AND q < lbl THEN 1 ELSE 0 END) AS lnw,
             SUM(CASE WHEN mx IS NOT NULL AND q > mx THEN 1 ELSE 0 END) AS ovf
      FROM base GROUP BY d
    ),
    firstday AS (SELECT pwo, xwo, MIN(d) AS d FROM base GROUP BY pwo, xwo),
    pd AS (SELECT f.d, SUM(x.Quantity) AS pd FROM firstday f JOIN TunaWOes x ON x.Id = f.xwo GROUP BY f.d)
    SELECT CONVERT(varchar(10), daily.d, 23) AS day, COALESCE(pd.pd, 0) AS pd, daily.lnw, daily.ovf, daily.readings
    FROM daily LEFT JOIN pd ON pd.d = daily.d ORDER BY daily.d`);
    return res.recordset.map((x) => ({ day: x.day, pd: Number(x.pd), lnw: Number(x.lnw), ovf: Number(x.ovf), readings: Number(x.readings) }));
}
/**
 * defectByDay over a long period (up to a year): the scale database is read in pieces of CHUNK_DAYS (one 60 s query per piece used to cap the
 * dashboard at 122 days), two pieces at a time. Each piece returns per (day, packing WO, WO) its readings / LNW / OVF and the WO quantity, so the
 * PD Quantity can still be counted once, on the first day the WO was weighed within the whole period (as defectByDay does), even when a WO runs
 * across two pieces. Pieces that end before yesterday no longer change: they are kept in memory for PAST_TTL_MS.
 */
exports.CHUNK_DAYS = 61;
const PAST_TTL_MS = 6 * 60 * 60_000;
const cache = new Map();
async function defectGroups(from, to, line, customerPrefix) {
    const p = await getPool();
    const res = await p.request()
        .input('from', mssql_1.default.DateTime, new Date(`${from}T00:00:00`)).input('to', mssql_1.default.DateTime, new Date(`${to}T00:00:00`))
        .input('line', mssql_1.default.NVarChar(100), line).input('cust', mssql_1.default.NVarChar(200), `${customerPrefix.replace(/[%_[]/g, '')}%`)
        .query(`
    WITH base AS (
      SELECT nw.WOId AS pwo, nw.ActualQty AS q, CAST(nw.CreateDate AS date) AS d, w.WOId AS xwo, x.Quantity AS qty,
             NULLIF(w.LabelNW, 0) AS lbl, COALESCE(NULLIF(w.MaxNW, 0), NULLIF(w.uclNW, 0)) AS mx
      FROM TunaPackingNWs nw
      JOIN TunaPackingWOes w ON w.Id = nw.WOId
      JOIN TunaBUPackingLines l ON l.Id = w.LineId AND l.[LineNo] = @line
      JOIN TunaWOes x ON x.Id = w.WOId
      JOIN TunaCodes c ON c.Id = x.CodeId
      JOIN TunaCustomers cu ON cu.Id = c.CustomerId AND cu.Customer LIKE @cust
      WHERE nw.IsDeleted = 0 AND nw.CreateDate >= @from AND nw.CreateDate < DATEADD(DAY, 1, @to)
    )
    SELECT CONVERT(varchar(10), d, 23) AS d, pwo, xwo, COUNT_BIG(*) AS readings,
           SUM(CASE WHEN lbl IS NOT NULL AND q < lbl THEN 1 ELSE 0 END) AS lnw,
           SUM(CASE WHEN mx IS NOT NULL AND q > mx THEN 1 ELSE 0 END) AS ovf,
           MAX(COALESCE(qty, 0)) AS qty
    FROM base GROUP BY d, pwo, xwo`);
    return res.recordset.map((x) => ({ d: String(x.d), pwo: Number(x.pwo), xwo: Number(x.xwo), readings: Number(x.readings), lnw: Number(x.lnw), ovf: Number(x.ovf), qty: Number(x.qty) }));
}
/** the pieces [from, to] of at most `days` days covering the period */
function splitPeriod(from, to, days = exports.CHUNK_DAYS) {
    const day = 86_400_000, out = [];
    const end = Date.parse(`${to}T00:00:00Z`);
    for (let s = Date.parse(`${from}T00:00:00Z`); s <= end; s += days * day) {
        out.push([new Date(s).toISOString().slice(0, 10), new Date(Math.min(s + (days - 1) * day, end)).toISOString().slice(0, 10)]);
    }
    return out;
}
/** per day: readings / LNW / OVF added up; PD = quantity of each (packing WO, WO) counted on its first day in the period */
function mergeDefectGroups(groups) {
    const days = new Map();
    const first = new Map();
    for (const g of groups) {
        const t = days.get(g.d) ?? { day: g.d, pd: 0, lnw: 0, ovf: 0, readings: 0 };
        t.readings += g.readings;
        t.lnw += g.lnw;
        t.ovf += g.ovf;
        days.set(g.d, t);
        const k = `${g.pwo}:${g.xwo}`, f = first.get(k);
        if (!f || g.d < f.d)
            first.set(k, { d: g.d, qty: g.qty });
    }
    for (const f of first.values())
        days.get(f.d).pd += f.qty;
    return [...days.values()].sort((a, b) => a.day.localeCompare(b.day));
}
async function defectByDayLong(from, to, line, customerPrefix) {
    const pieces = splitPeriod(from, to);
    const yesterday = new Date(Date.now() - 86_400_000 + 7 * 3_600_000).toISOString().slice(0, 10); // Bangkok
    const now = Date.now();
    for (const [k, v] of cache)
        if (now - v.at > PAST_TTL_MS)
            cache.delete(k);
    const read = async ([a, b]) => {
        const key = `${line}|${customerPrefix}|${a}|${b}`;
        const hit = cache.get(key);
        if (hit)
            return hit.rows;
        const rows = await defectGroups(a, b, line, customerPrefix);
        if (b < yesterday)
            cache.set(key, { at: Date.now(), rows });
        return rows;
    };
    const out = [];
    for (let i = 0; i < pieces.length; i += 2)
        out.push(...(await Promise.all(pieces.slice(i, i + 2).map(read))));
    return mergeDefectGroups(out.flat());
}
//# sourceMappingURL=service.js.map