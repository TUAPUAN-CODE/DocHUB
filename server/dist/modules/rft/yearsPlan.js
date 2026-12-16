"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.pad = exports.MONTHS = void 0;
exports.kindsOf = kindsOf;
exports.retitle = retitle;
/** pure helpers of years.ts (kept apart so the tests need no database) */
exports.MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
const pad = (n) => String(n).padStart(2, '0');
exports.pad = pad;
/** the kinds of monthly file of one year folder: kind = name with "<year>-<MM>" replaced by {ym} */
function kindsOf(year, months) {
    const out = new Map();
    for (const m of months) {
        const ym = `${year}-${(0, exports.pad)(m.mm)}`;
        for (const f of m.files) {
            if (!f.name.includes(ym))
                continue;
            const kind = f.name.replace(ym, '{ym}');
            if (!out.has(kind))
                out.set(kind, { fileId: f.id, mm: m.mm });
        }
    }
    return out;
}
/** the description of the copy speaks of its own month: "… มกราคม 2026" / "2026-01" → "… มีนาคม 2027" / "2027-03" */
function retitle(text, from, to) {
    if (!text)
        return text;
    return text
        .split(`${from.y}-${(0, exports.pad)(from.mm)}`).join(`${to.y}-${(0, exports.pad)(to.mm)}`)
        .split(`${exports.MONTHS[from.mm - 1]} ${from.y}`).join(`${exports.MONTHS[to.mm - 1]} ${to.y}`)
        .split(String(from.y)).join(String(to.y));
}
//# sourceMappingURL=yearsPlan.js.map