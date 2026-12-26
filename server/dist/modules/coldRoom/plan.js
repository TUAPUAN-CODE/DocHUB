"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.tooWarm = exports.localMonth = exports.localHm = exports.slotOf = exports.DEFAULTS = exports.GRACE_MS = exports.GAP_MS = exports.SLOT_MS = exports.SLOT_HOURS = exports.SAMPLE_MS = exports.MIN = void 0;
exports.isDay = isDay;
exports.judge = judge;
exports.episodes = episodes;
exports.withHoles = withHoles;
exports.thin = thin;
exports.textsFor = textsFor;
exports.nameHas = nameHas;
exports.matchDevice = matchDevice;
/**
 * F3QCRM02 cold room temperature report: the rules, without network or database.
 *   round     every 4 hours: 00 04 08 12 16 20 Thai time
 *   judge()   a reading over the target: a defrost (the temperature goes up and comes down again) or really too warm (stays over for long)?
 */
exports.MIN = 60_000;
exports.SAMPLE_MS = 5 * exports.MIN;
exports.SLOT_HOURS = 4;
exports.SLOT_MS = exports.SLOT_HOURS * 60 * exports.MIN;
/** a hole in the samples longer than this cuts the graph */
exports.GAP_MS = 20 * exports.MIN;
/** a round takes the first reading within this time; after it the round is written as "no reading" */
exports.GRACE_MS = 30 * exports.MIN;
const room = (key, name, kind, target) => ({ key, name, kind, target, deviceId: null, deviceName: null });
exports.DEFAULTS = {
    enabled: true,
    rooms: [
        room('chill2', 'Chill2', 'chill', 4), room('chill3', 'Chill3', 'chill', 4), room('chill4', 'Chill4', 'chill', 4), room('chill5', 'Chill5', 'chill', 4), room('chill6', 'Chill6', 'chill', 4),
        room('ante1b', 'Ante 1B', 'ante', 10), room('csr3', 'CSR3', 'other', 10),
    ],
    maxDefrostMin: 90,
    dayStart: '06:00', nightStart: '18:00',
    checkedDay: 'วริศรา', checkedNight: 'วริศรา', verifiedDay: 'Peerapat', verifiedNight: 'Thanat',
    department: 'QC',
    causeReal: 'Load วัตถุดิบเยอะเกินความสามารถคอยล์แอร์รองรับ', causeDefrost: 'Defrost',
};
/** The start of the round a moment belongs to (local = Thai time) */
const slotOf = (t, tzMin) => Math.floor((t + tzMin * exports.MIN) / exports.SLOT_MS) * exports.SLOT_MS - tzMin * exports.MIN;
exports.slotOf = slotOf;
const localHm = (t, tzMin) => new Date(t + tzMin * exports.MIN).toISOString().slice(11, 16);
exports.localHm = localHm;
const localMonth = (t, tzMin) => new Date(t + tzMin * exports.MIN).toISOString().slice(0, 7);
exports.localMonth = localMonth;
function isDay(t, tzMin, s) {
    const hm = (0, exports.localHm)(t, tzMin), a = s.dayStart, b = s.nightStart;
    return a <= b ? hm >= a && hm < b : hm >= a || hm < b;
}
/** The target of the form is "< 4", "< 10": a reading of exactly the target does not pass */
const tooWarm = (temp, target) => temp >= target;
exports.tooWarm = tooWarm;
/** the longest stretch over the target around samples[i] (which must be over it) */
function runAround(s, i, target) {
    const over = (k) => s[k].v !== null && (0, exports.tooWarm)(s[k].v, target);
    let a = i, b = i;
    while (a > 0 && over(a - 1) && s[a].t - s[a - 1].t <= exports.GAP_MS)
        a--;
    while (b < s.length - 1 && over(b + 1) && s[b + 1].t - s[b].t <= exports.GAP_MS)
        b++;
    const next = s[b + 1], ended = !!next && next.v !== null && next.t - s[b].t <= exports.GAP_MS;
    return { a, b, ended };
}
/**
 * Is the reading at samples[i] (over the target) a defrost or a real problem? `samples` in order of time, up to now.
 *   over for longer than maxDefrostMin, or over for most of the last hours (hovering around the target) → real
 *   the controller says it defrosts · it came back under the target · it clearly rose and is falling → defrost
 *   still rising or flat, but not for long yet → watch (asked again with the next samples) · the readings stopped → unknown
 */
function judge(samples, i, target, maxDefrostMin, now) {
    const max = maxDefrostMin * exports.MIN, { a, b, ended } = runAround(samples, i, target);
    const from = samples[a].t, to = ended ? samples[b + 1].t : samples[b].t;
    let top = a;
    for (let k = a; k <= b; k++)
        if (samples[k].v > samples[top].v)
            top = k;
    const peak = samples[top].v, out = (verdict, final) => ({ verdict, final, from, to, ended, peak });
    if (to - from > max)
        return out('real', true);
    let n = 0, over = 0, first = to;
    for (let k = b; k >= 0 && samples[k].t >= to - 3 * max; k--)
        if (samples[k].v !== null) {
            n++;
            first = samples[k].t;
            if ((0, exports.tooWarm)(samples[k].v, target))
                over++;
        }
    if (to - first >= 2 * max && over / n >= 0.6)
        return out('real', true);
    if (ended)
        return out('defrost', true);
    const lost = now - samples[b].t > exports.GAP_MS;
    for (let k = b; k >= 0 && samples[k].t >= from - 2 * exports.SAMPLE_MS; k--)
        if (samples[k].defrost)
            return out('defrost', lost);
    const base = a > 0 && samples[a - 1].v !== null && samples[a].t - samples[a - 1].t <= exports.GAP_MS ? samples[a - 1].v : samples[a].v;
    const rise = peak - base, fall = peak - samples[b].v;
    if (rise >= 0.5 && fall >= Math.max(0.5, rise * 0.3))
        return out('defrost', lost);
    return lost ? out('unknown', now - samples[b].t > max) : out('watch', false);
}
/** Every time the room was over its target. Short pauses inside a real problem do not split it. */
function episodes(samples, target, maxDefrostMin, now) {
    const out = [];
    for (let i = 0; i < samples.length; i++) {
        if (samples[i].v === null || !(0, exports.tooWarm)(samples[i].v, target))
            continue;
        const { b } = runAround(samples, i, target), j = judge(samples, i, target, maxDefrostMin, now), last = out[out.length - 1];
        if (last && last.verdict === 'real' && j.verdict === 'real' && j.from - last.to <= 30 * exports.MIN) {
            last.to = j.to;
            last.ended = j.ended;
            last.peak = Math.max(last.peak, j.peak);
        }
        else
            out.push({ from: j.from, to: j.to, ended: j.ended, peak: j.peak, verdict: j.verdict });
        i = b;
    }
    return out;
}
/** Marks each hole in the readings (server off, XWEB not answering) so the graph is not drawn across it */
function withHoles(samples) {
    return samples.flatMap((s, i) => (i && s.t - samples[i - 1].t > exports.GAP_MS ? [{ t: samples[i - 1].t + exports.MIN, v: null }, s] : [s]));
}
/** Fewer points for a long period: the warmest and the coldest reading of each piece stay (a peak is never lost), and so do the holes */
function thin(samples, maxPoints) {
    if (samples.length <= maxPoints)
        return samples;
    const size = Math.ceil(samples.length / (maxPoints / 2)), out = [];
    for (let i = 0; i < samples.length; i += size) {
        const part = samples.slice(i, i + size), num = part.filter((s) => s.v !== null), hole = part.find((s) => s.v === null);
        const keep = num.length ? [num.reduce((m, s) => (s.v > m.v ? s : m)), num.reduce((m, s) => (s.v < m.v ? s : m))] : [];
        if (hole)
            keep.push(hole);
        out.push(...[...new Set(keep)].sort((x, y) => x.t - y.t));
    }
    return out;
}
/** What the row says for a verdict */
function textsFor(verdict, name, s) {
    switch (verdict) {
        case 'pass': return { result: 'Pass', cause: null, remark: name };
        case 'defrost': return { result: 'Pass', cause: s.causeDefrost, remark: `${name} — ช่วง Defrost` };
        case 'real': return { result: 'Not Pass', cause: s.causeReal, remark: name };
        case 'watch': return { result: null, cause: null, remark: `${name} — เกิน Target กำลังดูกราฟ` };
        case 'unknown': return { result: 'Not Pass', cause: null, remark: `${name} — เกิน Target ข้อมูลกราฟไม่พอสรุป` };
        case 'notarget': return { result: null, cause: null, remark: name };
        case 'nodata': return { result: null, cause: null, remark: `${name} — อ่านค่าจาก XWEB ไม่ได้` };
    }
}
const tidy = (s) => s.toLowerCase().replace(/chiller|chilled|chilling/g, 'chill').replace(/[\s._\-/()#:]+/g, '');
/** the name of a room inside the name of a device: "Chill 2" is in "CHILLER-2 F3" but not in "Chill 12" or "Chill 20" */
function nameHas(device, roomName) {
    const d = tidy(device), k = tidy(roomName);
    if (k.length < 3)
        return false;
    for (let i = d.indexOf(k); i >= 0; i = d.indexOf(k, i + 1))
        if (!(/\d$/.test(k) && /\d/.test(d[i + k.length] ?? '')) && !/[a-z]/.test(d[i - 1] ?? ''))
            return true;
    return false;
}
/** Which device is this room? Chosen in the settings, else confirmed on the 3D layout, else the only device with the room's name. Never a guess between two. */
function matchDevice(r, devices) {
    const no = (problem, candidates = []) => ({ deviceId: null, how: null, problem, candidates });
    if (r.deviceId !== null) {
        const d = devices.find((x) => x.id === r.deviceId);
        if (!d)
            return no('ไม่พบอุปกรณ์ที่เลือกไว้ใน XWEB');
        if (r.deviceName && d.name !== r.deviceName)
            return no(`อุปกรณ์ที่เลือกไว้เปลี่ยนชื่อจาก "${r.deviceName}" เป็น "${d.name}" — เลือกยืนยันใหม่`);
        return { deviceId: d.id, how: 'chosen', problem: null, candidates: [] };
    }
    const layout = devices.filter((d) => d.layoutRoom && tidy(d.layoutRoom) === tidy(r.name));
    if (layout.length === 1)
        return { deviceId: layout[0].id, how: 'layout', problem: null, candidates: [] };
    const named = layout.length ? layout : devices.filter((d) => nameHas(d.name, r.name));
    if (named.length === 1)
        return { deviceId: named[0].id, how: 'name', problem: null, candidates: [] };
    return named.length ? no(`มีอุปกรณ์ ${named.length} ตัวที่ชื่อตรงกับห้องนี้ — เลือกว่าจะใช้ตัวไหน`, named.map((d) => d.id)) : no('ไม่พบอุปกรณ์ชื่อนี้ใน XWEB — เลือกอุปกรณ์ของห้องนี้');
}
//# sourceMappingURL=plan.js.map