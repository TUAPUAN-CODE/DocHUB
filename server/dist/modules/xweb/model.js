"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Live = exports.P_MAINTENANCE = exports.P_ON = exports.P_NOLINK = void 0;
exports.decode = decode;
exports.parseSetup = parseSetup;
exports.parseFrame = parseFrame;
exports.read = read;
exports.activeAlarms = activeAlarms;
exports.stateOf = stateOf;
/** points every device has besides its own */
exports.P_NOLINK = 100000; // 1 = the XWEB cannot reach the controller
exports.P_ON = 100002; // 1 = on, 0 = switched off
exports.P_MAINTENANCE = 100003; // 0 = no, 1 = service, 2 = cleaning
const has = (v) => v !== null && v !== undefined && v !== 'null' && v !== 'undefined';
const obj = (v) => (v && typeof v === 'object' ? v : {});
/** texts arrive percent-encoded; old ones are not valid UTF-8 */
function decode(v) {
    if (!has(v))
        return '';
    const s = String(v);
    try {
        return decodeURIComponent(s);
    }
    catch {
        return s.replace(/%([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
    }
}
function kindOf(v) {
    switch (Number(v.vgrp)) {
        case 0: return has(v.cwi) ? 'setpoint' : 'analog'; // cwi = the point can be written: a set point
        case 2: return 'alarm';
        case 3: return 'input';
        case 4: return 'output';
        default: return 'status';
    }
}
/** The probe / set point the XWEB page itself puts first for a device (XWEB.getTaggedPoints), by the maker's tags */
function mainPoints(points) {
    const tag = (p, g, t) => !!p.tags[g]?.includes(t);
    let probeId = null, setpointId = null, a = 10, s = 10;
    for (const p of points.values()) {
        if (!p.visible || (p.id >= 20000 && p.id <= 20099))
            continue;
        if (p.kind === 'analog') {
            const r = tag(p, 'haccp', 'probe') ? 1 : tag(p, 'analog', 'ProbeR') ? 2 : tag(p, 'analog', 'Probe1') ? 3 : 4;
            if (r === 1 || r < a) {
                probeId = p.id;
                a = r;
            }
        }
        else if (p.kind === 'setpoint') {
            const r = tag(p, 'haccp', 'setp') ? 1 : tag(p, 'analog', 'SetPointR') ? 2 : tag(p, 'analog', 'SetPoint') ? 3 : 4;
            if (r === 1 || r < s) {
                setpointId = p.id;
                s = r;
            }
        }
    }
    return { probeId, setpointId };
}
function parseSetup(raw) {
    const r = obj(raw), out = new Map();
    const alarmPoints = obj(obj(r.alarmCategories).devices);
    for (const [k, box] of Object.entries(obj(r.devices))) {
        const id = Number(k), dev = obj(obj(box).dev), gen = obj(dev.gen), lng = obj(obj(obj(box).lng).vrs);
        if (!Number.isInteger(id))
            continue;
        const points = new Map();
        for (const [pk, pv] of Object.entries(obj(dev.vrs))) {
            const v = obj(pv), l = obj(lng[pk]), pid = Number(pk);
            if (!Number.isInteger(pid))
                continue;
            const tags = {};
            for (const [g, list] of Object.entries(obj(v.t)))
                if (Array.isArray(list))
                    tags[g] = list.map(String);
            const kind = kindOf(v);
            points.set(pid, {
                id: pid, kind, tags, unit: decode(v.vudm).trim(), visible: Number(v.vfr) > 0,
                label: decode(l.uvun).trim() || decode(l.vun).trim() || decode(v.vn).trim() || `Point ${pid}`, // the user's own label wins
                onOff: !!tags.common?.includes('onoff'),
                isAlarm: kind === 'alarm' || has(obj(alarmPoints[k])[pk]),
            });
        }
        out.set(id, { id, addr: decode(gen.addr), name: decode(gen.name) || `Device ${id}`, desc: decode(gen.desc) || null, group: '', enabled: Number(gen.en ?? 0),
            points, ...mainPoints(points) });
    }
    for (const c of Object.values(obj(obj(r.setup).ctgs)))
        for (const id of Array.isArray(obj(c).devs) ? obj(c).devs : []) {
            const d = out.get(Number(id));
            if (d && !d.group)
                d.group = decode(obj(c).term);
        }
    return out;
}
/** One frame can hold several JSON objects, or stray bytes: same repair as the XWEB page */
function parseFrame(text) {
    try {
        const v = JSON.parse(text);
        return v && typeof v === 'object' ? [v] : [];
    }
    catch { /* repair below */ }
    const out = [];
    for (const part of text.replace(/[^\x20-\x7E]+/g, '').replace(/\}\s*\{/g, '}\u0000{').split('\u0000')) {
        try {
            const v = JSON.parse(part);
            if (v && typeof v === 'object')
                out.push(v);
        }
        catch { /* lost */ }
    }
    return out;
}
/** The latest value of every point, kept in memory only */
class Live {
    constructor() {
        this.acq = false;
        /** the XWEB's own clock, ms */
        this.at = null;
        this.v = new Map();
        this.raw = (d, p) => this.v.get(d)?.get(p) ?? null;
        this.int = (d, p) => { const n = parseInt(this.raw(d, p) ?? '', 10); return Number.isNaN(n) ? null : n; };
        this.heard = (d) => this.v.has(d);
    }
    apply(m) {
        if (has(m.acq)) {
            const on = Number(m.acq) === 1;
            if (!on && this.acq)
                this.v.clear();
            this.acq = on;
        }
        if (has(m.g) && Number.isFinite(Number(m.g)))
            this.at = Number(m.g) * 1000;
        for (const list of [m.values, m.alrms])
            for (const x of Array.isArray(list) ? list : []) {
                const d = Number(x?.n), p = Number(x?.p);
                if (!Number.isInteger(d) || !Number.isInteger(p))
                    continue;
                if (!this.v.has(d))
                    this.v.set(d, new Map());
                this.v.get(d).set(p, has(x.v) ? String(x.v) : '0');
            }
    }
}
exports.Live = Live;
const NONE = { value: null, on: null, text: '-' };
/** The text the XWEB page would show for a point: "-" whenever the value cannot be trusted (no link, off, maintenance, "!") */
function read(live, d, p) {
    if (d.enabled <= 0 || !live.acq || (live.int(d.id, exports.P_MAINTENANCE) ?? 0) !== 0)
        return NONE;
    if (p.id !== exports.P_NOLINK && live.int(d.id, exports.P_NOLINK) === 1)
        return NONE;
    const off = live.int(d.id, exports.P_ON) === 0;
    if (p.onOff)
        return live.int(d.id, exports.P_ON) === null ? NONE : { value: null, on: !off, text: off ? 'OFF' : 'ON' };
    if (d.enabled === 1 && off)
        return NONE;
    const raw = live.raw(d.id, p.id);
    if (raw === null || raw === '!' || raw === '')
        return NONE;
    if (p.kind !== 'analog' && p.kind !== 'setpoint') {
        const n = parseInt(raw, 10);
        return Number.isNaN(n) ? NONE : { value: null, on: n !== 0, text: n !== 0 ? 'ON' : 'OFF' };
    }
    const n = Number(raw);
    if (!Number.isFinite(n))
        return { value: null, on: null, text: raw };
    const shown = p.unit === '°F' ? String(parseInt(raw, 10)) : raw; // the value already has its decimals: never rescale it
    return { value: n, on: null, text: p.unit ? `${shown} ${p.unit}` : shown };
}
function activeAlarms(live, d) {
    if (!live.acq)
        return [];
    return [...d.points.values()].filter((p) => p.isAlarm && live.int(d.id, p.id) === 1);
}
function stateOf(live, d, alarms) {
    if (d.enabled <= 0)
        return 'disabled';
    if (!live.acq || !live.heard(d.id))
        return 'waiting';
    if ((live.int(d.id, exports.P_MAINTENANCE) ?? 0) !== 0)
        return 'maintenance';
    if (live.int(d.id, exports.P_NOLINK) === 1)
        return 'nolink';
    if (alarms.length)
        return 'alarm';
    return live.int(d.id, exports.P_ON) === 0 ? 'off' : 'ok';
}
//# sourceMappingURL=model.js.map