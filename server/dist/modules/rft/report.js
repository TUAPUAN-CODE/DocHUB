"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.UNCOUNTED_LIMIT = exports.SCOPES = exports.PLANT_LIST = exports.PKGS = void 0;
exports.enrich = enrich;
exports.buildReport = buildReport;
const daily_1 = require("./daily");
const metrics_1 = require("./metrics");
exports.PKGS = ['Can', 'Cup', 'Pouch', 'Spout', 'Sachet'];
exports.PLANT_LIST = ['PF1', 'PF2'];
const plantOfText = (v) => (v === 'PF1' || v === 'PF2' ? v : null);
function enrich(inp, lines) {
    const fix = (r) => {
        const lr = r.line ? lines.resolve(r.line, ['Pouch']) : null;
        return { ...r, pkg: lr?.pkg ?? r.pkg, plant: plantOfText(r.plant) ?? plantOfText(lr?.plant ?? null) };
    };
    const pd = inp.pd.map(fix);
    const label = inp.label.map(fix);
    const load = inp.load.map(fix);
    const sapProd = inp.sap.filter((r) => r.postingDate && r.quantity !== null)
        .map((r) => ({ date: r.postingDate, plant: plantOfText(r.plant), pkg: r.pkg, qty: r.quantity }));
    const dailyProd = inp.daily.filter((r) => r.date && r.received !== null).map((r) => {
        const lr = lines.resolve(r.lineRaw, (0, daily_1.sheetLineHint)(r.sheet));
        return { date: r.date, plant: plantOfText(lr.plant), pkg: lr.pkg, qty: r.received };
    });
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
exports.UNCOUNTED_LIMIT = 150;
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
    const rep = { source: o.source, year: o.year, month: o.month, day: o.month ? o.day ?? null : null, targets: inp.targets, scopes: exports.SCOPES, monthly: {}, daily: {}, kpi: {}, problemsPd: {}, problemsWh: {}, problemsLabel: {}, nrftByShift: {}, uncounted: { pd: 0, label: 0, load: 0, production: 0 }, uncountedItems: [], productionRows: prod.length };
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
    rep.uncountedItems = uncountedItems(inp, e, lines, o.source);
    return rep;
}
/** the rows that only count in the overall numbers: IR rows one by one, production grouped by material (SAP) or line text (daily file) */
function uncountedItems(inp, e, lines, source) {
    const out = [];
    const noKey = (r) => !r.plant || !r.pkg;
    const ir = (rows) => rows.filter(noKey).map((r) => ({ source: 'IR PD', ref: r.irNo ?? '', date: r.prodDate, line: r.line, plant: r.plant, pkg: r.pkg, qty: r.nrft === 'Y' ? r.nrftQty ?? 0 : 0, count: 1, missing: missingOf(r) }));
    const wh = (rows, src) => rows.filter(noKey).map((r) => ({ source: src, ref: r.irNo ?? '', date: r.reportDate, line: r.line, plant: r.plant, pkg: r.pkg, qty: r.nrft === 'Y' ? r.rework ?? 0 : 0, count: 1, missing: missingOf(r) }));
    out.push(...ir(e.pd), ...wh(e.label, 'IR ปิดฉลาก'), ...wh(e.load, 'IR Load'));
    const groups = new Map();
    const add = (ref, line, plant, pkg, qty) => {
        const k = `${ref}|${plant ?? ''}|${pkg ?? ''}`;
        const g = groups.get(k) ?? { source: 'ยอดผลิต', ref, date: null, line, plant, pkg, qty: 0, count: 0, missing: missingOf({ plant, pkg }) };
        g.qty += qty;
        g.count++;
        groups.set(k, g);
    };
    if (source === 'sap')
        for (const r of inp.sap) {
            if (!r.postingDate || r.quantity === null)
                continue;
            const plant = plantOfText(r.plant);
            if (!plant || !r.pkg)
                add(r.material ?? r.batch ?? '(ไม่มีรหัส)', r.line, plant, r.pkg, r.quantity);
        }
    else
        for (const r of inp.daily) {
            if (!r.date || r.received === null)
                continue;
            const lr = lines.resolve(r.lineRaw, (0, daily_1.sheetLineHint)(r.sheet));
            if (!plantOfText(lr.plant) || !lr.pkg)
                add(r.lineRaw || '(ไม่ระบุไลน์)', r.lineRaw, plantOfText(lr.plant), lr.pkg, r.received);
        }
    out.push(...groups.values());
    return out.sort((a, b) => Math.abs(b.qty) - Math.abs(a.qty) || b.count - a.count).slice(0, exports.UNCOUNTED_LIMIT);
}
//# sourceMappingURL=report.js.map