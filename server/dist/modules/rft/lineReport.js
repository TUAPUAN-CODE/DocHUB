"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sumNumbers = exports.NO_LINE = void 0;
exports.lineName = lineName;
exports.whLineName = whLineName;
exports.whLineOf = whLineOf;
exports.lineEvents = lineEvents;
exports.buildLineReport = buildLineReport;
exports.detailRows = detailRows;
exports.pareto = pareto;
exports.groupNumbers = groupNumbers;
const batchCode_1 = require("./batchCode");
/**
 * %RFT per production line (the Power BI report has it by plant / container type only, because SAP has no line name):
 *   production of a line = SAP goods receipts whose batch code (digit 6–7, column "digit 6 (Line)") + plant + PKG is mapped to the line in
 *   the sheet "SAP Line" of "RFT ตั้งค่า"; NRFT PD = IR QC Line (column ไลน์), NRFT ปิดฉลาก / Load = column ไลน์ผลิต of the WH logs.
 *   %RFT = 1 − (NRFT PD + NRFT ปิดฉลาก) / production (same as the plant / PKG pages).
 * Dates: IR Line by วันผลิต, ปิดฉลาก / Load by วันที่ออกรายงาน, SAP by Posting Date. Shift: กะผลิต / กะที่ออกรายงาน / SAP Shift.
 */
exports.NO_LINE = '(ไม่ระบุไลน์)';
const key = (s) => String(s ?? '').trim().toUpperCase();
const cut = (d, by) => (by === 'year' ? d.slice(0, 4) : by === 'month' ? d.slice(0, 7) : d.slice(0, 10));
const numbers = (production, nrftPd, nrftLabel, nrftWh) => {
    const pct = (n) => (production > 0 ? 1 - n / production : null);
    return { production, nrftPd, nrftLabel, nrftTotal: nrftPd + nrftLabel, nrftWh, rftPct: pct(nrftPd + nrftLabel), rftPdPct: pct(nrftPd), rftWhPct: pct(nrftWh) };
};
const PKG_OF_TEXT = (t) => {
    const s = (t ?? '').toUpperCase();
    return /SACHET/.test(s) ? ['Pouch'] : /SPOUT/.test(s) ? ['Pouch'] : /CAN/.test(s) ? ['Can'] : /CUP/.test(s) ? ['Cup'] : ['Auto', 'Pouch'];
};
/**
 * registered name of a line text (Cup 1 → Cup1, Sachet → Pouch Sachet). Text that is not a registered line ("A", "1,7,9", "หลายไลน์", 4320 …)
 * is NOT a line of the factory: it counts under NO_LINE, so the line lists / filters hold only the registered lines (the raw text stays in
 * the unmapped-rows table of the report page, where it can be corrected at the source).
 */
function lineName(lines, raw, hint) {
    if (!raw || !String(raw).trim())
        return exports.NO_LINE;
    return lines.resolve(raw, hint).line?.name ?? exports.NO_LINE;
}
/**
 * The WH logs write the line as a short code next to the container type: Cup "9", "A(10)", "(B)11" → Cup9 / Cup10 / Cup11;
 * Can "T" → Can T; Pouch "D" → Auto D. Anything else goes through the registry like the IR line names.
 */
function whLineName(lines, raw, pkgText, pkg) {
    if (!raw || !String(raw).trim())
        return exports.NO_LINE;
    const s = String(raw).trim().toUpperCase();
    const t = `${pkgText ?? ''} ${pkg ?? ''}`.toUpperCase();
    const reg = (n) => lines.resolve(n).line?.name ?? null;
    const digits = /(\d{1,2})/.exec(s)?.[1];
    const letter = /^\(?([A-Z])\)?/.exec(s.replace(/\s+/g, ''))?.[1];
    if (/SACHET/.test(t)) {
        const n = reg('Pouch Sachet');
        if (n)
            return n;
    }
    if (/CUP/.test(t) && digits) {
        const n = reg(`Cup${+digits}`);
        if (n)
            return n;
    }
    if (/CAN/.test(t) && letter) {
        const n = reg(`Can ${letter}`);
        if (n)
            return n;
    }
    if (/POUCH/.test(t) && !/SACHET|SPOUT/.test(t) && letter && /^[A-F]$/.test(letter) && s.length <= 3) {
        const n = reg(`Auto ${letter}`);
        if (n)
            return n;
    }
    return lineName(lines, raw, pkg ? [pkg] : PKG_OF_TEXT(pkgText));
}
/** line of a WH log row: column ไลน์ผลิต, else the line code of its batch code (SRDCS002) */
function whLineOf(lines, r) {
    const n = whLineName(lines, r.line, r.pkgText, r.pkg);
    if (n !== exports.NO_LINE)
        return n;
    const pkg = r.pkg ?? (/CAN/i.test(r.pkgText ?? '') ? 'Can' : /CUP/i.test(r.pkgText ?? '') ? 'Cup' : /SACHET/i.test(r.pkgText ?? '') ? 'Sachet' : 'Pouch');
    const b = (0, batchCode_1.lineOfBatch)(r.batch, pkg);
    return b ? lineName(lines, b, [pkg]) : exports.NO_LINE;
}
function lineEvents(pd, label, load, sap, map, lines) {
    const m = new Map(map.map((x) => [`${key(x.plant)}|${key(x.pkg)}|${key(x.code)}`, x.line]));
    const unmapped = new Map();
    const prod = [];
    for (const r of sap) {
        if (!r.postingDate || r.quantity === null)
            continue;
        const k = `${key(r.plant)}|${key(r.pkg)}|${key(r.line)}`;
        // the sheet "SAP Line" wins; else the batch code standard SRDCS002 (seamer / sealer → line)
        const ln = m.get(k) || (0, batchCode_1.lineOfBatch)(r.batch, r.pkg) || (0, batchCode_1.lineOfBatch)(r.line, r.pkg);
        if (!ln) {
            const u = unmapped.get(k) ?? { plant: r.plant, pkg: r.pkg, code: String(r.line ?? ''), qty: 0 };
            u.qty += r.quantity;
            unmapped.set(k, u);
        }
        prod.push({ date: r.postingDate, line: ln ? lineName(lines, ln, [r.pkg ?? 'Pouch']) : exports.NO_LINE, plant: r.plant, pkg: r.pkg, shift: r.shift ?? null, qty: r.quantity });
    }
    const ir = (rows) => rows.filter((r) => r.nrft === 'Y' && r.prodDate && r.nrftQty).map((r) => ({
        date: r.prodDate, line: lineName(lines, r.line, [r.pkg ?? 'Pouch']), plant: r.plant, pkg: pkgOf(r.line, r.pkg), shift: r.prodShift, qty: r.nrftQty,
    }));
    const whLine = (r) => whLineOf(lines, r);
    // PKG = the line's (sheet ไลน์ › นับเป็น PKG) like the plant / PKG pages; the product code (digit 12) only when the line is unknown
    const pkgOf = (line, pkg) => (line ? lines.resolve(line, pkg ? [pkg] : ['Pouch']).pkg : null) ?? pkg;
    const wh = (rows) => rows.filter((r) => r.nrft === 'Y' && r.reportDate && r.rework).map((r) => ({
        date: r.reportDate, line: whLine(r), plant: r.plant, pkg: pkgOf(whLine(r) === exports.NO_LINE ? null : whLine(r), r.pkg), shift: r.reportShift, qty: r.rework,
    }));
    return { prod, pd: ir(pd), label: wh(label), load: wh(load), unmapped: [...unmapped.values()].filter((u) => Math.abs(u.qty) >= 1).sort((a, b) => b.qty - a.qty) }; // 101 + 102 that cancel out are not worth a warning
}
const pass = (e, f) => e.date >= f.from && e.date <= f.to && (!f.plant || e.plant === f.plant) && (!f.pkg || e.pkg === f.pkg)
    && (!f.shift || e.shift === f.shift) && (!f.line || e.line === f.line);
function buildLineReport(ev, f, by) {
    const blank = () => ({ p: 0, pd: 0, lb: 0, wh: 0 });
    const perLine = new Map();
    const total = { acc: blank(), buckets: new Map() };
    const allBuckets = new Set();
    const add = (e, field) => {
        if (!pass(e, f))
            return;
        const b = cut(e.date, by);
        allBuckets.add(b);
        const l = perLine.get(e.line) ?? { acc: blank(), buckets: new Map(), plant: new Map(), pkg: new Map() };
        perLine.set(e.line, l);
        l.acc[field] += e.qty;
        total.acc[field] += e.qty;
        const lb = l.buckets.get(b) ?? blank();
        lb[field] += e.qty;
        l.buckets.set(b, lb);
        const tb = total.buckets.get(b) ?? blank();
        tb[field] += e.qty;
        total.buckets.set(b, tb);
        if (e.plant)
            l.plant.set(e.plant, (l.plant.get(e.plant) ?? 0) + Math.abs(e.qty));
        if (e.pkg)
            l.pkg.set(e.pkg, (l.pkg.get(e.pkg) ?? 0) + Math.abs(e.qty));
    };
    for (const e of ev.prod)
        add(e, 'p');
    for (const e of ev.pd)
        add(e, 'pd');
    for (const e of ev.label)
        add(e, 'lb');
    for (const e of ev.load)
        add(e, 'wh');
    const buckets = [...allBuckets].sort();
    const series = (m) => buckets.map((b) => { const a = m.get(b) ?? blank(); return { bucket: b, ...numbers(a.p, a.pd, a.lb, a.wh) }; });
    const top = (m) => [...m].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    const out = [...perLine].map(([line, l]) => ({ line, plant: top(l.plant), pkg: top(l.pkg), ...numbers(l.acc.p, l.acc.pd, l.acc.lb, l.acc.wh), series: series(l.buckets) }));
    out.sort((a, b) => (a.line === exports.NO_LINE ? 1 : b.line === exports.NO_LINE ? -1 : a.line.localeCompare(b.line, 'th', { numeric: true })));
    return {
        by, from: f.from, to: f.to, buckets,
        total: { ...numbers(total.acc.p, total.acc.pd, total.acc.lb, total.acc.wh), series: series(total.buckets) },
        lines: out,
        unmappedCodes: ev.unmapped.slice(0, 50),
    };
}
function detailRows(pd, label, load, lines, src) {
    const out = [];
    const prob = (p) => (p ?? '').replace(/\s+/g, ' ').trim() || '(ไม่ระบุ)';
    if (src === 'pd' || src === 'all')
        for (const r of pd)
            if (r.nrft === 'Y' && r.prodDate && r.nrftQty)
                out.push({ source: 'PD', date: r.prodDate, irNo: r.irNo, line: lineName(lines, r.line, [r.pkg ?? 'Pouch']), plant: r.plant, pkg: r.pkg, shift: r.prodShift, area: r.checkpoint, problem: prob(r.problem), detail: r.detail, qty: r.nrftQty });
    const wh = (rows, s) => {
        for (const r of rows)
            if (r.nrft === 'Y' && r.reportDate && r.rework)
                out.push({ source: s, date: r.reportDate, irNo: r.irNo, line: whLineOf(lines, r), plant: r.plant, pkg: r.pkg, shift: r.reportShift, area: s, problem: prob(r.problem), detail: r.detail, qty: r.rework });
    };
    if (src === 'label' || src === 'all')
        wh(label, 'ปิดฉลาก');
    if (src === 'load')
        wh(load, 'Load');
    return out;
}
function pareto(rows, f, group) {
    const m = new Map();
    for (const r of rows) {
        if (r.date < f.from || r.date > f.to || (f.plant && r.plant !== f.plant) || (f.pkg && r.pkg !== f.pkg) || (f.shift && r.shift !== f.shift) || (f.line && r.line !== f.line))
            continue;
        const k = (group === 'problem' ? r.problem : group === 'line' ? r.line : group === 'area' ? r.area : group === 'shift' ? r.shift : group === 'pkg' ? r.pkg : r.plant) || '(ไม่ระบุ)';
        const x = m.get(k) ?? { qty: 0, count: 0 };
        x.qty += r.qty;
        x.count++;
        m.set(k, x);
    }
    const list = [...m].map(([key, v]) => ({ key, ...v })).sort((a, b) => b.qty - a.qty || b.count - a.count);
    const sum = list.reduce((a, b) => a + b.qty, 0);
    let run = 0;
    return list.map((x) => { run += x.qty; return { ...x, share: sum ? x.qty / sum : 0, cum: sum ? run / sum : 0 }; });
}
/** NRFT and production of a period grouped by any key of the events (shift, shift + PKG …) — the tables of the monthly slides (Summary RFT, Warehouse) */
function groupNumbers(ev, f, keyOf) {
    const m = new Map();
    const add = (e, field) => {
        if (e.date < f.from || e.date > f.to || (f.plant && e.plant !== f.plant) || (f.pkg && e.pkg !== f.pkg))
            return;
        const k = keyOf(e);
        const a = m.get(k) ?? { p: 0, pd: 0, lb: 0, wh: 0 };
        a[field] += e.qty;
        m.set(k, a);
    };
    for (const e of ev.prod)
        add(e, 'p');
    for (const e of ev.pd)
        add(e, 'pd');
    for (const e of ev.label)
        add(e, 'lb');
    for (const e of ev.load)
        add(e, 'wh');
    return new Map([...m].map(([k, a]) => [k, numbers(a.p, a.pd, a.lb, a.wh)]));
}
const sumNumbers = (xs) => numbers(xs.reduce((a, x) => a + x.production, 0), xs.reduce((a, x) => a + x.nrftPd, 0), xs.reduce((a, x) => a + x.nrftLabel, 0), xs.reduce((a, x) => a + x.nrftWh, 0));
exports.sumNumbers = sumNumbers;
//# sourceMappingURL=lineReport.js.map