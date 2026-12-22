"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.summarize = summarize;
exports.writeSummary = writeSummary;
exports.readSummary = readSummary;
const db_1 = require("../../config/db");
const logger_1 = require("../../shared/logger");
const report_1 = require("./report");
function summarize(inp, lines) {
    const e = (0, report_1.enrich)(inp, lines);
    const acc = new Map();
    const add = (kind, day, plant, pkg, line, shift, qty) => {
        if (!day || qty === null || !Number.isFinite(qty))
            return;
        const k = [kind, day, plant, pkg, line, shift].join('|');
        const r = acc.get(k) ?? { kind, day, plant, pkg, line, shift, qty: 0, n: 0 };
        r.qty += qty;
        r.n++;
        acc.set(k, r);
    };
    for (const r of e.sapProd)
        add('sap', r.date, r.plant, r.pkg, r.line ?? null, r.shift ?? null, r.qty);
    for (const r of e.dailyProd)
        add('f3', r.date, r.plant, r.pkg, r.line ?? null, r.shift ?? null, r.qty);
    for (const r of e.pd)
        if (r.nrft === 'Y')
            add('pd', r.prodDate, r.plant, r.pkg, r.line, r.prodShift, r.nrftQty);
    for (const r of e.label)
        if (r.nrft === 'Y')
            add('label', r.reportDate, r.plant, r.pkg, r.line, r.reportShift, r.rework);
    for (const r of e.load)
        if (r.nrft === 'Y')
            add('load', r.reportDate, r.plant, r.pkg, r.line, r.reportShift, r.rework);
    return [...acc.values()].sort((a, b) => a.day.localeCompare(b.day) || a.kind.localeCompare(b.kind));
}
let ready = false;
async function ensureTable() {
    if (ready)
        return;
    await (0, db_1.q)(`IF OBJECT_ID(N'dbo.RftDaySummary') IS NULL
           BEGIN
             CREATE TABLE dbo.RftDaySummary (
               year INT NOT NULL, kind NVARCHAR(8) NOT NULL, day DATE NOT NULL, plant NVARCHAR(8) NULL, pkg NVARCHAR(12) NULL,
               line NVARCHAR(80) NULL, shift NVARCHAR(8) NULL, qty FLOAT NOT NULL, n INT NOT NULL, refreshed_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME());
             CREATE CLUSTERED INDEX IX_RftDaySummary ON dbo.RftDaySummary (year, kind, day);
           END`);
    ready = true;
}
/** replaces the rows of `year` (this table only — it is a rebuildable cache) */
async function writeSummary(year, inp, lines) {
    await ensureTable();
    const rows = summarize(inp, lines).filter((r) => r.day.startsWith(`${year}-`));
    await (0, db_1.q)(`DELETE FROM dbo.RftDaySummary WHERE year = @y`, { y: db_1.T.int(year) });
    for (let i = 0; i < rows.length; i += 2000) {
        await (0, db_1.q)(`INSERT INTO dbo.RftDaySummary (year, kind, day, plant, pkg, line, shift, qty, n)
             SELECT @y, j.kind, j.day, j.plant, j.pkg, j.line, j.shift, j.qty, j.n
               FROM OPENJSON(@j) WITH (kind NVARCHAR(8) '$.kind', day DATE '$.day', plant NVARCHAR(8) '$.plant', pkg NVARCHAR(12) '$.pkg',
                                       line NVARCHAR(80) '$.line', shift NVARCHAR(8) '$.shift', qty FLOAT '$.qty', n INT '$.n') j`, { y: db_1.T.int(year), j: db_1.T.text(JSON.stringify(rows.slice(i, i + 2000))) });
    }
    logger_1.logger.info(`RFT ${year}: เขียนตารางสรุปรายวัน ${rows.length} แถว`);
    return rows.length;
}
async function readSummary(year, kinds) {
    await ensureTable();
    const rows = await (0, db_1.q)(`SELECT kind, CONVERT(char(10), day, 23) AS day, plant, pkg, line, shift, qty, n FROM dbo.RftDaySummary WITH (NOLOCK) WHERE year = @y ORDER BY day, kind`, { y: db_1.T.int(year) });
    return rows.filter((r) => !kinds || kinds.includes(r.kind)).map((r) => ({ ...r, qty: Number(r.qty), n: Number(r.n) }));
}
//# sourceMappingURL=summary.js.map