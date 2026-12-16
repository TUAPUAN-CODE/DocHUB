"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isDue = exports.DEFAULT_ALERT = void 0;
exports.localParts = localParts;
exports.previousDay = previousDay;
exports.buildRftMessage = buildRftMessage;
exports.DEFAULT_ALERT = { enabled: false, targetId: '', hour: 8, thresholdPct: null, lastSent: null };
const pad = (n) => String(n).padStart(2, '0');
/** local date + hour for a timezone offset in minutes */
function localParts(now, offsetMin) {
    const t = new Date(now.getTime() + offsetMin * 60000);
    return { date: `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`, hour: t.getUTCHours() };
}
function previousDay(date) {
    const d = new Date(`${date}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 1);
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}
const isDue = (cfg, local) => cfg.enabled && !!cfg.targetId && local.hour >= cfg.hour && cfg.lastSent !== local.date;
exports.isDue = isDue;
const fmt = (v, d = 2) => (v * 100).toFixed(d) + '%';
const thDate = (iso) => { const [y, m, d] = iso.split('-'); return `${+d}/${+m}/${+y}`; };
/** null when nothing is under its limit */
function buildRftMessage(date, rows, problems, link) {
    const bad = rows.filter((r) => r.rft < r.limit);
    if (!bad.length)
        return null;
    const lines = [`⚠️ %RFT ต่ำกว่าเป้า · ${thDate(date)}`];
    for (const r of bad)
        lines.push(`• ${r.label}: ${fmt(r.rft)} (เป้า ${fmt(r.limit, 1)} · NRFT ${Math.round(r.nrft).toLocaleString('en-US')} / ผลิต ${Math.round(r.production).toLocaleString('en-US')})`);
    if (problems.length) {
        lines.push('', 'ปัญหา NRFT สูงสุด');
        problems.slice(0, 3).forEach((p, i) => lines.push(`${i + 1}. ${p.problem} — ${Math.round(p.qty).toLocaleString('en-US')}`));
    }
    if (link)
        lines.push('', link);
    const text = lines.join('\n');
    return text.length > 4800 ? `${text.slice(0, 4750)}\n… (ตัดข้อความ ดูต่อในระบบ)` : text;
}
//# sourceMappingURL=alert.js.map