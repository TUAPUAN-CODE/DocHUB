"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.UNMAPPED_CAP = exports.SCOPES = exports.PLANT_LIST = exports.PKGS = void 0;
exports.enrich = enrich;
exports.buildReport = buildReport;
exports.unmappedRows = unmappedRows;
const daily_1 = require("./daily");
const lineReport_1 = require("./lineReport");
const metrics_1 = require("./metrics");
exports.PKGS = ['Can', 'Cup', 'Pouch'];
exports.PLANT_LIST = ['PF1', 'PF2'];
const plantOfText = (v) => (v === 'PF1' || v === 'PF2' ? v : null);
function enrich(inp, lines) {
    const fix = (r) => {
        const lr = r.line ? lines.resolve(r.line, ['Pouch']) : null;
        return { ...r, pkg: lr?.pkg ?? r.pkg, plant: plantOfText(r.plant) ?? plantOfText(lr?.plant ?? null) };
    };
    const pd = inp.pd.map(fix);
    // the WH logs write the line as a short code next to the container type ("7" + CUP = Cup7, "A(10)" = Cup10, "B" + CAN = Can B): read it like the per-line report does
    const fixWh = (r) => {
        const n = (0, lineReport_1.whLineOf)(lines, r);
        const lr = n !== lineReport_1.NO_LINE ? lines.resolve(n) : null;
        return { ...r, pkg: lr?.pkg ?? r.pkg, plant: plantOfText(r.plant) ?? plantOfText(lr?.plant ?? null) };
    };
    const label = inp.label.map(fixWh);
    const load = inp.load.map(fixWh);
    const sapProd = inp.sap.filter((r) => r.postingDate && r.quantity !== null)
        .map((r) => ({ date: r.postingDate, plant: plantOfText(r.plant), pkg: r.pkg, qty: r.quantity }));
    // the daily folder F3QCPF02 is the main source; a date that has no row there still comes from the older daily files (never both: no double count)
    const f3Prod = (inp.f3 ?? []).filter((r) => r.date).map((r) => {
        const lr = r.line ? lines.resolve(r.line, ['Pouch']) : null;
        return { date: r.date, plant: r.plant ?? plantOfText(lr?.plant ?? null), pkg: r.pkg ?? lr?.pkg ?? null, qty: r.qty, shift: r.shift, line: lr?.line?.name ?? (r.line || null) };
    });
    const f3Dates = new Set(f3Prod.map((r) => r.date));
    const legacyProd = inp.daily.filter((r) => r.date && r.received !== null && !f3Dates.has(r.date)).map((r) => {
        const lr = lines.resolve(r.lineRaw, (0, daily_1.sheetLineHint)(r.sheet));
        return { date: r.date, plant: plantOfText(lr.plant), pkg: lr.pkg, qty: r.received, shift: r.shift, line: lr.line?.name ?? null };
    });
    const dailyProd = [...f3Prod, ...legacyProd];
    return { pd, label, load, sapProd, dailyProd };
}
exports.SCOPES = [
    { key: 'all', label: 'ITC-SK ทั้งหมด' },
    ...exports.PLANT_LIST.map((p) => ({ key: p, label: p, plant: p })),
    ...exports.PKGS.map((k) => ({ key: k, label: k, pkg: k })),
    ...exports.PLANT_LIST.flatMap((p) => exports.PKGS.map((k) => ({ key: `${p}|${k}`, label: `${p} · ${k}`, plant: p, pkg: k }))),
];
const pareto = (rows) => {
    const m = new Map();
    for (const r of rows) {
        const k = (r.problem ?? '(ไม่ระบุ)').trim() || '(ไม่ระบุ)';
        const p = m.get(k) ?? { problem: k, qty: 0, count: 0 };
        p.qty += r.qty ?? 0;
        p.count++;
        m.set(k, p);
    }
    return [...m.values()].sort((a, b) => b.qty - a.qty || b.count - a.count).slice(0, 10);
};
const shiftOf = (s) => (s === 'DS' || s === 'NS' ? s : 'ไม่ระบุ');
const missingOf = (r) => (!r.plant && !r.pkg ? 'โรง + ชนิด' : !r.plant ? 'โรง' : 'ชนิด');
function buildReport(inp, lines, o) {
    const e = enrich(inp, lines);
    const prod = o.source === 'daily' ? e.dailyProd : e.sapProd;
    const yFrom = `${o.year}-01-01`, yTo = `${o.year}-12-31`;
    const mm = o.month ? String(o.month).padStart(2, '0') : '';
    const per = o.month && o.day ? { from: `${o.year}-${mm}-${String(o.day).padStart(2, '0')}`, to: `${o.year}-${mm}-${String(o.day).padStart(2, '0')}` }
        : o.month ? { from: `${o.year}-${mm}-01`, to: `${o.year}-${mm}-31` } : { from: yFrom, to: yTo };
    // the daily series always covers the whole month; a chosen day only narrows the numbers of the period (KPI, problems, shifts)
    const monthRange = o.month ? { from: `${o.year}-${mm}-01`, to: `${o.year}-${mm}-31` } : per;
    const rep = { source: o.source, year: o.year, month: o.month, day: o.month ? o.day ?? null : null, targets: inp.targets, scopes: exports.SCOPES, monthly: {}, daily: {}, kpi: {}, problemsPd: {}, problemsWh: {}, problemsLabel: {}, nrftByShift: {}, uncounted: { pd: 0, label: 0, load: 0, production: 0 }, productionRows: prod.length };
    const slim = (p) => ({ bucket: p.bucket, production: p.production, nrftPd: p.nrftPd, nrftLabel: p.nrftLabel, nrftTotal: p.nrftTotal, nrftWh: p.nrftWh, rftPct: p.rftPct, rftPdPct: p.rftPdPct, rftWhPct: p.rftWhPct, nrftPct: p.nrftPct });
    for (const sc of exports.SCOPES) {
        const slice = { plant: sc.plant, pkg: sc.pkg };
        rep.monthly[sc.key] = (0, metrics_1.rftSeries)(prod, e.pd, e.label, e.load, 'month', { ...slice, from: yFrom, to: yTo }).map(slim);
        if (o.month)
            rep.daily[sc.key] = (0, metrics_1.rftSeries)(prod, e.pd, e.label, e.load, 'day', { ...slice, ...monthRange }).map(slim);
        rep.kpi[sc.key] = (0, metrics_1.computeRft)(prod, e.pd, e.label, e.load, { ...slice, ...per });
        const inPer = (d) => !!d && d >= per.from && d <= per.to;
        const mine = (r) => (!sc.plant || r.plant === sc.plant) && (!sc.pkg || r.pkg === sc.pkg);
        rep.problemsPd[sc.key] = pareto(e.pd.filter((r) => r.nrft === 'Y' && inPer(r.prodDate) && mine(r)).map((r) => ({ problem: r.problem, qty: r.nrftQty })));
        rep.problemsWh[sc.key] = pareto(e.load.filter((r) => r.nrft === 'Y' && inPer(r.reportDate) && mine(r)).map((r) => ({ problem: r.problem, qty: r.rework })));
        rep.problemsLabel[sc.key] = pareto(e.label.filter((r) => r.nrft === 'Y' && inPer(r.reportDate) && mine(r)).map((r) => ({ problem: r.problem, qty: r.rework })));
        const by = new Map(['DS', 'NS', 'ไม่ระบุ'].map((k) => [k, { shift: k, nrftPd: 0, nrftLabel: 0, nrftTotal: 0 }]));
        for (const r of e.pd)
            if (r.nrft === 'Y' && inPer(r.prodDate) && mine(r)) {
                const x = by.get(shiftOf(r.prodShift));
                x.nrftPd += r.nrftQty ?? 0;
                x.nrftTotal += r.nrftQty ?? 0;
            }
        for (const r of e.label)
            if (r.nrft === 'Y' && inPer(r.reportDate) && mine(r)) {
                const x = by.get(shiftOf(r.reportShift));
                x.nrftLabel += r.rework ?? 0;
                x.nrftTotal += r.rework ?? 0;
            }
        rep.nrftByShift[sc.key] = [...by.values()];
    }
    const noKey = (r) => !r.plant || !r.pkg;
    rep.uncounted = { pd: e.pd.filter(noKey).length, label: e.label.filter(noKey).length, load: e.load.filter(noKey).length, production: prod.filter(noKey).length };
    return rep;
}
exports.UNMAPPED_CAP = 20000;
const D = (h) => ({ h, date: true });
const N = (h) => ({ h, num: true });
const C = (h) => ({ h });
/** every row (not grouped) that has no plant or container type, with all columns of the row + what is missing + the line the system understood */
function unmappedRows(inp, lines, source) {
    const e = enrich(inp, lines);
    const noKey = (r) => !r.plant || !r.pkg;
    const mk = (key, title, columns, all) => ({ key, title, columns, rows: all.slice(0, exports.UNMAPPED_CAP), total: all.length });
    const tail = ['ขาด', 'ไลน์ที่ระบบเข้าใจ'];
    const out = [];
    const ir = e.pd.filter(noKey);
    out.push(mk('pd', 'IR PD (QC Line)', [C('NRFT?'), C('หมายเลข IR'), C('รหัสเอกสาร'), C('ตลาด'), C('โรง'), D('วันผลิต'), C('กะผลิต'), D('วันรายงาน'), C('กะรายงาน'), C('จุดตรวจสอบ'), C('โค๊ตผลิตภัณฑ์'), C('Shot Code'), N('จำนวน กันของ'), N('จำนวน (NRFT)'), C('ไลน์'), C('PKG'), C('ปัญหา'), C('รายละเอียดของปัญหา'), C('สาเหตุของปัญหา'), C('Status'), ...tail.map(C)], ir.map((r) => [r.nrft, r.irNo, r.docCode, r.market, r.plant, r.prodDate, r.prodShift, r.reportDate, r.reportShift, r.checkpoint, r.productCode, r.shotCode, r.holdQty, r.nrftQty, r.line, r.pkg, r.problem, r.detail, r.cause, r.status, missingOf(r), (0, lineReport_1.lineName)(lines, r.line, ['Pouch']) === lineReport_1.NO_LINE ? null : (0, lineReport_1.lineName)(lines, r.line, ['Pouch'])])));
    const whCols = [C('NRFT?'), C('หมายเลข IR#'), C('โรงผลิต'), D('วันที่ออกรายงาน'), C('กะที่ออกรายงาน'), C('PACKING LINE'), C('ORDER'), C('Batch code'), D('วันผลิต'), C('กะที่ผลิต'), C('ชนิดบรรจุภัณฑ์'), C('PKG'), C('โค๊ตผลิตภัณฑ์'), C('ไลน์ผลิต'), C('ลูกค้า'), C('BRAND'), C('ปัญหา'), C('รายละเอียด'), N('จำนวน Rework'), C('สถานะ/การตัดสินใจ'), ...tail.map(C)];
    const whRow = (r) => { const n = (0, lineReport_1.whLineOf)(lines, r); return [r.nrft, r.irNo, r.plant, r.reportDate, r.reportShift, r.packingLine, r.order, r.batch, r.prodDate, r.prodShift, r.pkgText, r.pkg, r.productCode, r.line, r.customer, r.brand, r.problem, r.detail, r.rework, r.disposition, missingOf(r), n === lineReport_1.NO_LINE ? null : n]; };
    out.push(mk('label', 'IR ปิดฉลาก', whCols, e.label.filter(noKey).map(whRow)));
    out.push(mk('load', 'IR Load', whCols, e.load.filter(noKey).map(whRow)));
    if (source === 'sap') {
        const rows = inp.sap.filter((r) => r.postingDate && r.quantity !== null && (!plantOfText(r.plant) || !r.pkg));
        out.push(mk('sap', 'ยอดผลิต (SAP)', [D('Posting Date'), D('Entry Date'), N('Movement type'), C('Material Document'), C('Order'), C('Material'), C('Material description'), C('Batch'), N('Quantity'), C('Unit'), C('Storage location'), C('digit 6 (Line)'), C('Shift'), C('PKG'), C('Plant'), ...tail.slice(0, 1).map(C)], rows.map((r) => [r.postingDate, r.entryDate, r.movementType, r.materialDoc, r.order, r.material, r.description, r.batch, r.quantity, r.unit, r.storageLocation, r.line, r.shift, r.pkg, r.plant, missingOf({ plant: plantOfText(r.plant), pkg: r.pkg })])));
    }
    else {
        const rows = inp.daily.filter((r) => r.date && r.received !== null).map((r) => ({ r, lr: lines.resolve(r.lineRaw, (0, daily_1.sheetLineHint)(r.sheet)) })).filter(({ lr }) => !plantOfText(lr.plant) || !lr.pkg);
        out.push(mk('daily', 'ยอดผลิต (ไฟล์รายวัน)', [D('วันที่'), C('กะ'), C('ชีต'), C('ไลน์'), C('โค้ด'), C('รายละเอียด'), C('Production Order'), N('รับเข้าสโตร์'), N('ที่ส่งเข้าโกดัง'), C('ขาด'), C('ไลน์ที่ระบบเข้าใจ')], rows.map(({ r, lr }) => [r.date, r.shift, r.sheet, r.lineRaw, r.code, r.description, r.order, r.received, r.toWarehouse, missingOf({ plant: plantOfText(lr.plant), pkg: lr.pkg }), lr.line?.name ?? null])));
    }
    return out;
}
//# sourceMappingURL=report.js.map