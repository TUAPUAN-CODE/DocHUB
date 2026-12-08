import sql from 'mssql';
import { env } from '../../config/env';
import { logger } from '../../shared/logger';

/**
 * Netweight that QC weighed on the packing lines — read only, from the scale database (ITC.SCC.IVDB.WGTCHR).
 *   reading  : TunaPackingNWs.ActualQty (Quantity is always 0; IsDeleted = 1 rows are cancelled readings and are left out)
 *   work order: TunaPackingNWs.WOId → TunaPackingWOes.Id → TunaWOes (Id = TunaPackingWOes.WOId) → TunaCodes (ProductCode) → TunaCustomers
 *   line     : TunaPackingWOes.LineId → TunaBUPackingLines.[LineNo]
 */
let pool: Promise<sql.ConnectionPool> | null = null;
export const enabled = () => !!(env.wc.server && env.wc.database && env.wc.user);

function getPool(): Promise<sql.ConnectionPool> {
  if (pool) return pool;
  const p = new sql.ConnectionPool({
    server: env.wc.server, port: env.wc.port, database: env.wc.database, user: env.wc.user, password: env.wc.password,
    options: { encrypt: false, trustServerCertificate: true, enableArithAbort: true, readOnlyIntent: true },
    pool: { min: 0, max: 4, idleTimeoutMillis: 30_000 }, requestTimeout: 60_000, connectionTimeout: 15_000,
  });
  p.on('error', (e) => { logger.warn(`netweight pool error: ${e.message}`); pool = null; void p.close().catch(() => undefined); });
  const c: Promise<sql.ConnectionPool> = p.connect().catch((e) => { if (pool === c) pool = null; throw e; });
  pool = c;
  return c;
}

export interface Filter { from: string; to: string; line?: string; customer?: string; code?: string }
export interface Reading { id: number; at: string; line: string | null; customer: string | null; code: string | null; description: string | null; workOrder: string | null; netWeight: number; target: number | null; round: number }
export interface Summary { day: string; line: string | null; customer: string | null; code: string | null; n: number; avg: number | null; min: number | null; max: number | null; target: number | null }

const FROM = `FROM TunaPackingNWs nw
  JOIN TunaPackingWOes w ON w.Id = nw.WOId
  LEFT JOIN TunaBUPackingLines l ON l.Id = w.LineId
  LEFT JOIN TunaWOes x ON x.Id = w.WOId
  LEFT JOIN TunaCodes c ON c.Id = x.CodeId
  LEFT JOIN TunaCustomers cu ON cu.Id = c.CustomerId`;

function where(f: Filter, r: sql.Request) {
  r.input('from', sql.DateTime, new Date(`${f.from}T00:00:00`)).input('to', sql.DateTime, new Date(`${f.to}T00:00:00`));
  const w = ['nw.IsDeleted = 0', 'nw.CreateDate >= @from', 'nw.CreateDate < DATEADD(DAY, 1, @to)'];
  if (f.line) { r.input('line', sql.NVarChar(100), f.line); w.push('l.[LineNo] = @line'); }
  if (f.customer) { r.input('customer', sql.NVarChar(200), f.customer); w.push('cu.Customer = @customer'); }
  if (f.code) { r.input('code', sql.NVarChar(100), `%${f.code}%`); w.push('c.ProductCode LIKE @code'); }
  return 'WHERE ' + w.join(' AND ');
}
const iso = (d: Date | null) => (d ? d.toISOString().replace('Z', '') : '');   // the driver reads DATETIME as UTC, so this is the local time stored in the database

export async function readings(f: Filter, limit: number, offset: number): Promise<{ rows: Reading[]; total: number }> {
  const p = await getPool();
  const r = p.request();
  const w = where(f, r);
  r.input('limit', sql.Int, limit).input('offset', sql.Int, offset);
  const rc = p.request(); const wc = where(f, rc);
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

export async function summary(f: Filter): Promise<Summary[]> {
  const p = await getPool();
  const r = p.request();
  const w = where(f, r);
  const res = await r.query(`SELECT CONVERT(varchar(10), nw.CreateDate, 23) AS day, l.[LineNo] AS line, cu.Customer AS customer, c.ProductCode AS code,
      COUNT_BIG(*) AS n, AVG(nw.ActualQty) AS avg, MIN(nw.ActualQty) AS min, MAX(nw.ActualQty) AS max, MAX(COALESCE(w.TargetNW, c.TargetNW)) AS target
    ${FROM} ${w} GROUP BY CONVERT(varchar(10), nw.CreateDate, 23), l.[LineNo], cu.Customer, c.ProductCode ORDER BY 1, 2, 4`);
  const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  return res.recordset.map((x) => ({ day: x.day, line: x.line, customer: x.customer, code: x.code, n: Number(x.n), avg: num(x.avg), min: num(x.min), max: num(x.max), target: num(x.target) }));
}

export async function options(): Promise<{ lines: string[]; customers: string[] }> {
  const p = await getPool();
  const [l, c] = await Promise.all([
    p.request().query('SELECT DISTINCT [LineNo] AS v FROM TunaBUPackingLines WHERE [LineNo] IS NOT NULL ORDER BY 1'),
    p.request().query('SELECT DISTINCT Customer AS v FROM TunaCustomers WHERE Customer IS NOT NULL ORDER BY 1'),
  ]);
  return { lines: l.recordset.map((x) => String(x.v)), customers: c.recordset.map((x) => String(x.v)) };
}

/**
 * Defect rate (LNW / OVF) of one packing line for the customers whose name starts with a prefix (Cup 3 · Mars as asked):
 *   LNW (Low Net Weight) = a reading below the label weight of its work order (TunaPackingWOes.LabelNW)
 *   OVF (over fill)      = a reading above the max net weight (MaxNW; when a work order has none, its upper control limit uclNW)
 *   PD Quantity          = TunaWOes.Quantity of the work orders, counted once on the day of the work order's first reading
 *   Total defect = LNW + OVF · %LNW = LNW / PD · %OVF = OVF / PD · %Defect = Total / PD
 */
export interface DefectDay { day: string; pd: number; lnw: number; ovf: number; readings: number }
export async function defectByDay(from: string, to: string, line: string, customerPrefix: string): Promise<DefectDay[]> {
  const p = await getPool();
  const r = p.request()
    .input('from', sql.DateTime, new Date(`${from}T00:00:00`)).input('to', sql.DateTime, new Date(`${to}T00:00:00`))
    .input('line', sql.NVarChar(100), line).input('cust', sql.NVarChar(200), `${customerPrefix.replace(/[%_[]/g, '')}%`);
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
