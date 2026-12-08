"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.enabled = void 0;
exports.readings = readings;
exports.summary = summary;
exports.options = options;
exports.defectByDay = defectByDay;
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
//# sourceMappingURL=service.js.map