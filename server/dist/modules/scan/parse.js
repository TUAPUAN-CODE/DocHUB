"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.splitScan = exports.firstEmptyStamp = exports.timeOfDateTime = exports.EXTERNAL_FIELDS = void 0;
exports.matchScore = matchScore;
exports.detectProfile = detectProfile;
exports.parseScan = parseScan;
exports.mergeFill = mergeFill;
exports.nowValues = nowValues;
/**
 * Fill columns from another SYSTEM by a number in the scanned text: DelayHUB's slip QR ("14L… | MAT | MAT | 826982 | 180 | kg | PFCM") carries the
 * mapping_id (piece 4); DelayHUB answers (GET /api/export/mapping/:id) with its code / mat / mat 2X / batch / batch 2X. Needs DELAYHUB_URL + DELAYHUB_EXPORT_KEY.
 */
exports.EXTERNAL_FIELDS = ['code', 'doc_no', 'rmit_time', 'mat', 'mat_name', 'mat_2x', 'batch', 'batch_2x'];
/** `rmit_time` = the time of day of the slip's "วันที่/เวลา ที่เตรียมเสร็จ" ("2026-12-02 13:08" → "13:08"), from DelayHUB's `rmit_date` */
const timeOfDateTime = (v) => /(?:^|[ T])([01]\d|2[0-3]):([0-5]\d)/.exec(String(v ?? ''))?.slice(1, 3).join(':') ?? null;
exports.timeOfDateTime = timeOfDateTime;
/** index of the first empty stamp column, or -1 when all are filled */
const firstEmptyStamp = (filled) => filled.findIndex((f) => !f);
exports.firstEmptyStamp = firstEmptyStamp;
const splitScan = (text, delimiter) => {
    const d = delimiter === '\\t' ? '\t' : delimiter;
    const t = text.replace(/[\r\n]+$/g, '');
    return (d ? t.split(d) : [t]).map((s) => s.trim());
};
exports.splitScan = splitScan;
/** How well a profile fits the text: -1 = does not fit; otherwise the number of criteria it satisfied (0 = no criteria, last resort) */
function matchScore(text, p) {
    const m = p.match ?? {};
    const parts = (0, exports.splitScan)(text, p.delimiter);
    let score = 0;
    if (m.prefix) {
        if (!text.trim().toLowerCase().startsWith(m.prefix.toLowerCase()))
            return -1;
        score++;
    }
    if (m.fieldCount) {
        if (parts.length !== m.fieldCount)
            return -1;
        score++;
    }
    if (m.regex) {
        try {
            if (m.regex.length > 300 || !new RegExp(m.regex, 'i').test(text))
                return -1;
        }
        catch {
            return -1;
        }
        score++;
    }
    const need = Math.max(0, ...p.fields.map((f) => f.index));
    if (parts.length < need)
        return -1; // a piece the profile needs is missing
    return score;
}
function detectProfile(text, profiles) {
    let best = null;
    let bestScore = -1;
    for (const p of profiles) {
        const s = matchScore(text, p);
        if (s > bestScore) {
            best = p;
            bestScore = s;
        }
    }
    return best;
}
/** DelayHUB prints "-" in the slip QR for a value it does not have: that is no value */
const isBlankPiece = (v) => v === undefined || v === '' || v === '-';
/** column id → text of the piece (empty pieces and the "-" placeholder are skipped) */
function parseScan(text, p) {
    const pieces = (0, exports.splitScan)(text, p.delimiter);
    const values = {};
    for (const f of p.fields) {
        const v = pieces[f.index - 1];
        if (!isBlankPiece(v))
            values[f.columnId] = v;
    }
    return { pieces, values };
}
/** Values copied from the row found in the other sheet; what the scan itself carried wins when it is not empty */
function mergeFill(scanned, fill, ref) {
    const out = { ...scanned };
    for (const f of fill) {
        const v = ref[f.fromColumnId];
        const have = out[f.toColumnId];
        if (v !== null && v !== undefined && (have === undefined || have === null || have === ''))
            out[f.toColumnId] = v;
    }
    return out;
}
const pad2 = (n) => String(n).padStart(2, '0');
const hhmmToMinutes = (t) => { const [h, m] = t.split(':').map(Number); return (h || 0) * 60 + (m || 0); };
/** The moment as (date, minutes since midnight) in the app's time zone */
function localParts(at, tzOffsetMinutes) {
    const d = new Date(at.getTime() + tzOffsetMinutes * 60_000);
    return { date: new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())), minutes: d.getUTCHours() * 60 + d.getUTCMinutes() };
}
/** column id → text for the date / time / shift of the moment `at` (nothing for a part the profile does not ask for) */
function nowValues(cfg, at, tzOffsetMinutes) {
    const { date, minutes } = localParts(at, tzOffsetMinutes);
    const out = {};
    let day = date;
    if (cfg.shift) {
        const from = hhmmToMinutes(cfg.shift.dayFrom);
        const to = hhmmToMinutes(cfg.shift.nightFrom);
        const isDay = from <= to ? minutes >= from && minutes < to : minutes >= from || minutes < to;
        out[cfg.shift.columnId] = isDay ? cfg.shift.dayValue : cfg.shift.nightValue;
        if (!isDay && cfg.nightKeepsStartDate && minutes < from)
            day = new Date(date.getTime() - 86_400_000);
    }
    if (cfg.dateColumnId)
        out[cfg.dateColumnId] = `${day.getUTCFullYear()}-${pad2(day.getUTCMonth() + 1)}-${pad2(day.getUTCDate())}`;
    if (cfg.timeColumnId)
        out[cfg.timeColumnId] = `${pad2(Math.floor(minutes / 60))}${cfg.timeFormat === 'HH:mm' ? ':' : '.'}${pad2(minutes % 60)}`;
    return out;
}
//# sourceMappingURL=parse.js.map