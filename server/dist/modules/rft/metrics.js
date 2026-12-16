"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sapToProd = void 0;
exports.computeRft = computeRft;
exports.rftSeries = rftSeries;
const within = (d, s) => !!d && (!s.from || d >= s.from) && (!s.to || d <= s.to);
const matches = (r, s) => (!s.plant || r.plant === s.plant) && (!s.pkg || r.pkg === s.pkg);
const sum = (xs) => xs.reduce((a, b) => a + (b ?? 0), 0);
/** SAP goods receipts (101) and reversals (102 — quantity is signed in the export, so a plain sum is right) */
const sapToProd = (rows) => rows.filter((r) => r.postingDate && r.quantity !== null).map((r) => ({ date: r.postingDate, plant: r.plant, pkg: r.pkg, qty: r.quantity }));
exports.sapToProd = sapToProd;
function computeRft(prod, pd, label, load, s = {}) {
    const production = sum(prod.filter((r) => within(r.date, s) && matches(r, s)).map((r) => r.qty));
    const nrftPd = sum(pd.filter((r) => r.nrft === 'Y' && within(r.prodDate, s) && matches(r, s)).map((r) => r.nrftQty));
    const nrftLabel = sum(label.filter((r) => r.nrft === 'Y' && within(r.reportDate, s) && matches(r, s)).map((r) => r.rework));
    const nrftWh = sum(load.filter((r) => r.nrft === 'Y' && within(r.reportDate, s) && matches(r, s)).map((r) => r.rework));
    const nrftTotal = nrftPd + nrftLabel;
    const pct = (n) => (production > 0 ? n / production : null);
    const inv = (n) => (n === null ? null : 1 - n);
    return {
        production, nrftPd, nrftLabel, nrftTotal, nrftWh,
        nrftPct: pct(nrftTotal), rftPct: inv(pct(nrftTotal)), rftPdPct: inv(pct(nrftPd)), rftWhPct: inv(pct(nrftWh)),
    };
}
/** One RFT per bucket (month 'YYYY-MM' or day 'YYYY-MM-DD'), oldest first */
function rftSeries(prod, pd, label, load, by, s = {}) {
    const cut = (d) => (by === 'month' ? d.slice(0, 7) : d);
    const keys = new Set();
    for (const r of prod)
        if (within(r.date, s))
            keys.add(cut(r.date));
    for (const r of pd)
        if (within(r.prodDate, s) && r.prodDate)
            keys.add(cut(r.prodDate));
    for (const r of [...label, ...load])
        if (within(r.reportDate, s) && r.reportDate)
            keys.add(cut(r.reportDate));
    return [...keys].sort().map((k) => {
        const from = by === 'month' ? `${k}-01` : k;
        const to = by === 'month' ? `${k}-31` : k;
        return { bucket: k, ...computeRft(prod, pd, label, load, { ...s, from: [from, s.from ?? ''].sort()[1], to: [to, s.to ?? '9999'].sort()[0] }) };
    });
}
//# sourceMappingURL=metrics.js.map