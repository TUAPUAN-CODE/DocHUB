import { q, T, withTx } from '../../config/db';
import { logger } from '../../shared/logger';
import type { LineRegistry } from './lines';
import type { ProdRow } from './metrics';
import { enrich, Inputs } from './report';

/**
 * Daily summary of the RFT numbers (owner's request 2026-12-22): one row per day × kind × plant × PKG × line × shift, written from the rows that the report
 * already read, so a page that only needs totals can read a few thousand rows of RftDaySummary instead of the 240,000+ rows of the sheets.
 * It is a cache that is rebuilt from the sheets (never edited by hand, never the source of truth): the year is replaced as a whole.
 *   kind: sap · f3 (production) · pd · label · load (NRFT)
 */
export type SummaryKind = 'sap' | 'f3' | 'pd' | 'label' | 'load';
export interface SummaryRow { kind: SummaryKind; day: string; plant: string | null; pkg: string | null; line: string | null; shift: string | null; qty: number; n: number }

export function summarize(inp: Inputs, lines: LineRegistry): SummaryRow[] {
  const e = enrich(inp, lines);
  const acc = new Map<string, SummaryRow>();
  const add = (kind: SummaryKind, day: string | null, plant: string | null, pkg: string | null, line: string | null, shift: string | null, qty: number | null) => {
    if (!day || qty === null || !Number.isFinite(qty)) return;
    const k = [kind, day, plant, pkg, line, shift].join('|');
    const r = acc.get(k) ?? { kind, day, plant, pkg, line, shift, qty: 0, n: 0 };
    r.qty += qty; r.n++; acc.set(k, r);
  };
  for (const r of e.sapProd) add('sap', r.date, r.plant, r.pkg, r.line ?? null, r.shift ?? null, r.qty);
  for (const r of e.dailyProd) add('f3', r.date, r.plant, r.pkg, r.line ?? null, r.shift ?? null, r.qty);
  for (const r of e.pd) if (r.nrft === 'Y') add('pd', r.prodDate, r.plant, r.pkg, r.line, r.prodShift, r.nrftQty);
  for (const r of e.label) if (r.nrft === 'Y') add('label', r.reportDate, r.plant, r.pkg, r.line, r.reportShift, r.rework);
  for (const r of e.load) if (r.nrft === 'Y') add('load', r.reportDate, r.plant, r.pkg, r.line, r.reportShift, r.rework);
  return [...acc.values()].sort((a, b) => a.day.localeCompare(b.day) || a.kind.localeCompare(b.kind));
}

let ready = false;
async function ensureTable() {
  if (ready) return;
  await q(`IF OBJECT_ID(N'dbo.RftDaySummary') IS NULL
           BEGIN
             CREATE TABLE dbo.RftDaySummary (
               year INT NOT NULL, kind NVARCHAR(8) NOT NULL, day DATE NOT NULL, plant NVARCHAR(8) NULL, pkg NVARCHAR(12) NULL,
               line NVARCHAR(80) NULL, shift NVARCHAR(8) NULL, qty FLOAT NOT NULL, n INT NOT NULL, refreshed_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME());
             CREATE CLUSTERED INDEX IX_RftDaySummary ON dbo.RftDaySummary (year, kind, day);
           END`);
  ready = true;
}

async function ensureMeta() {
  await ensureTable();
  await q(`IF OBJECT_ID(N'dbo.RftDaySummaryMeta') IS NULL CREATE TABLE dbo.RftDaySummaryMeta (year INT NOT NULL PRIMARY KEY, sig NVARCHAR(400) NOT NULL, refreshed_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME())`);
}

/** replaces the rows of `year` (these two tables only — a rebuildable cache), in one transaction so a reader never sees half a year. `sig` = fingerprint of the sheets it was made from */
export async function writeSummary(year: number, sig: string | null, inp: Inputs, lines: LineRegistry): Promise<number> {
  await ensureMeta();
  const rows = summarize(inp, lines).filter((r) => r.day.startsWith(`${year}-`));
  await withTx(async (tx) => {
    await q(`DELETE FROM dbo.RftDaySummary WHERE year = @y`, { y: T.int(year) }, tx);
    for (let i = 0; i < rows.length; i += 2000) {
      await q(`INSERT INTO dbo.RftDaySummary (year, kind, day, plant, pkg, line, shift, qty, n)
               SELECT @y, j.kind, j.day, j.plant, j.pkg, j.line, j.shift, j.qty, j.n
                 FROM OPENJSON(@j) WITH (kind NVARCHAR(8) '$.kind', day DATE '$.day', plant NVARCHAR(8) '$.plant', pkg NVARCHAR(12) '$.pkg',
                                         line NVARCHAR(80) '$.line', shift NVARCHAR(8) '$.shift', qty FLOAT '$.qty', n INT '$.n') j`,
        { y: T.int(year), j: T.text(JSON.stringify(rows.slice(i, i + 2000))) }, tx);
    }
    await q(`DELETE FROM dbo.RftDaySummaryMeta WHERE year = @y`, { y: T.int(year) }, tx);
    if (sig) await q(`INSERT INTO dbo.RftDaySummaryMeta (year, sig) VALUES (@y, @s)`, { y: T.int(year), s: T.text(sig) }, tx);
  });
  logger.info(`RFT ${year}: เขียนตารางสรุปรายวัน ${rows.length} แถว`);
  return rows.length;
}

/** true when the summary of `year` was made from sheets that look exactly like the ones now (same fingerprint) */
export async function summaryMatches(year: number, sig: string): Promise<boolean> {
  await ensureMeta();
  const r = await q(`SELECT sig FROM dbo.RftDaySummaryMeta WITH (NOLOCK) WHERE year = @y`, { y: T.int(year) });
  return r.length > 0 && r[0].sig === sig;
}

export async function readSummary(year: number, kinds?: SummaryKind[]): Promise<SummaryRow[]> {
  await ensureMeta();
  const rows = await q(`SELECT kind, CONVERT(char(10), day, 23) AS day, plant, pkg, line, shift, qty, n FROM dbo.RftDaySummary WITH (NOLOCK) WHERE year = @y ORDER BY day, kind`, { y: T.int(year) });
  return (rows as SummaryRow[]).filter((r) => !kinds || kinds.includes(r.kind)).map((r) => ({ ...r, qty: Number(r.qty), n: Number(r.n) }));
}

/** production of a year as the report wants it (date / plant / PKG / qty), straight from the summary */
export async function readProd(year: number): Promise<{ sap: ProdRow[]; f3: ProdRow[] }> {
  const rows = await readSummary(year, ['sap', 'f3']);
  const mk = (kind: SummaryKind): ProdRow[] => rows.filter((r) => r.kind === kind).map((r) => ({ date: r.day, plant: r.plant, pkg: r.pkg, qty: r.qty, shift: r.shift, line: r.line, n: r.n }));
  return { sap: mk('sap'), f3: mk('f3') };
}
