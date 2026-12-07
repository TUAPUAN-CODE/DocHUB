"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SCOPES = exports.PLANT_LIST = exports.PKGS = void 0;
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
function buildReport(inp, lines, o) {
    const e = enrich(inp, lines);
    const prod = o.source === 'daily' ? e.dailyProd : e.sapProd;
    const yFrom = `${o.year}-01-01`, yTo = `${o.year}-12-31`;
    const per = o.month ? { from: `${o.year}-${String(o.month).padStart(2, '0')}-01`, to: `${o.year}-${String(o.month).padStart(2, '0')}-31` } : { from: yFrom, to: yTo };
    const rep = { source: o.source, year: o.year, month: o.month, targets: inp.targets, scopes: exports.SCOPES, monthly: {}, daily: {}, kpi: {}, problemsPd: {}, problemsWh: {}, uncounted: { pd: 0, label: 0, load: 0, production: 0 }, productionRows: prod.length };
    const slim = (p) => ({ bucket: p.bucket, production: p.production, nrftPd: p.nrftPd, nrftLabel: p.nrftLabel, nrftTotal: p.nrftTotal, nrftWh: p.nrftWh, rftPct: p.rftPct, rftWhPct: p.rftWhPct, nrftPct: p.nrftPct });
    for (const sc of exports.SCOPES) {
        const slice = { plant: sc.plant, pkg: sc.pkg };
        rep.monthly[sc.key] = (0, metrics_1.rftSeries)(prod, e.pd, e.label, e.load, 'month', { ...slice, from: yFrom, to: yTo }).map(slim);
        if (o.month)
            rep.daily[sc.key] = (0, metrics_1.rftSeries)(prod, e.pd, e.label, e.load, 'day', { ...slice, ...per }).map(slim);
        rep.kpi[sc.key] = (0, metrics_1.computeRft)(prod, e.pd, e.label, e.load, { ...slice, ...per });
        const inPer = (d) => !!d && d >= per.from && d <= per.to;
        const mine = (r) => (!sc.plant || r.plant === sc.plant) && (!sc.pkg || r.pkg === sc.pkg);
        rep.problemsPd[sc.key] = pareto(e.pd.filter((r) => r.nrft === 'Y' && inPer(r.prodDate) && mine(r)).map((r) => ({ problem: r.problem, qty: r.nrftQty })));
        rep.problemsWh[sc.key] = pareto(e.load.filter((r) => r.nrft === 'Y' && inPer(r.reportDate) && mine(r)).map((r) => ({ problem: r.problem, qty: r.rework })));
    }
    const noKey = (r) => !r.plant || !r.pkg;
    rep.uncounted = { pd: e.pd.filter(noKey).length, label: e.label.filter(noKey).length, load: e.load.filter(noKey).length, production: prod.filter(noKey).length };
    return rep;
}
//# sourceMappingURL=report.js.map