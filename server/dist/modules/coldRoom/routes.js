"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MAX_DAYS = void 0;
const express_1 = require("express");
const zod_1 = require("zod");
const db_1 = require("../../config/db");
const env_1 = require("../../config/env");
const auth_1 = require("../../middleware/auth");
const audit_1 = require("../../shared/audit");
const http_1 = require("../../shared/http");
const service_1 = require("../pageAccess/service");
const session_1 = require("../xweb/session");
const plan_1 = require("./plan");
const recorder_1 = require("./recorder");
const store_1 = require("./store");
const router = (0, express_1.Router)();
router.use('/cold-room', (0, service_1.requirePage)('coldRoom'));
const TZ = env_1.env.tzOffsetMinutes, DAY = 24 * 60 * plan_1.MIN;
exports.MAX_DAYS = 62;
const date = zod_1.z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'วันที่ต้องเป็นรูปแบบ yyyy-MM-dd');
/** the graph of every room, the times it was over its target, and the rounds of the report */
router.get('/cold-room/overview', (0, http_1.ah)(async (req, res) => {
    const { from, to } = (0, http_1.parse)(zod_1.z.object({ from: date, to: date }), req.query);
    const a = Date.parse(from) - TZ * plan_1.MIN, b = Date.parse(to) - TZ * plan_1.MIN + DAY - 1000, now = Date.now();
    if (!(b > a))
        throw (0, http_1.badRequest)('วันที่สิ้นสุดต้องไม่ก่อนวันที่เริ่ม');
    if (b - a > exports.MAX_DAYS * DAY)
        throw (0, http_1.badRequest)(`เลือกได้ไม่เกิน ${exports.MAX_DAYS} วันต่อครั้ง`);
    const s = await (0, store_1.getSettings)();
    let status = { configured: (0, session_1.xwebConfigured)(), connected: false, error: null };
    const live = new Map();
    if (status.configured) {
        const c = (0, session_1.session)();
        status = { configured: true, connected: c.connected, error: c.error };
        if (c.setup.size)
            for (const [key, m] of await (0, recorder_1.matchRooms)(c, s.rooms)) {
                const x = m.deviceId !== null && c.connected ? (0, recorder_1.readRoom)(c, m.deviceId) : null;
                live.set(key, { device: m.deviceId === null ? null : c.setup.get(m.deviceId)?.name ?? null, problem: m.problem, temp: x?.v ?? null, setpoint: x?.sp ?? null });
            }
    }
    const pad = 4 * s.maxDefrostMin * plan_1.MIN; // the graph before and after decides what the edges were
    const rooms = [];
    for (const r of s.rooms) {
        const all = await (0, store_1.samplesOf)(r.key, a - pad, Math.min(now, b + pad)), inside = all.filter((x) => x.t >= a && x.t <= b);
        rooms.push({
            key: r.key, name: r.name, target: r.target, live: live.get(r.key) ?? null,
            points: (0, plan_1.thin)((0, plan_1.withHoles)(inside), 700).map((x) => [x.t, x.v, x.sp ?? null]),
            episodes: r.target === null ? [] : (0, plan_1.episodes)(all, r.target, s.maxDefrostMin, now).filter((e) => e.to >= a && e.from <= b),
        });
    }
    const records = (await (0, db_1.q)(`SELECT slot_at, room_key, room_name, read_at, temp, setpoint, target, verdict FROM ColdRoomRecords WHERE slot_at >= @a AND slot_at <= @b ORDER BY slot_at`, { a: db_1.T.dt(new Date(a)), b: db_1.T.dt(new Date(b)) }))
        .map((r) => ({ slot: +new Date(r.slot_at), key: r.room_key, name: r.room_name, readAt: r.read_at ? +new Date(r.read_at) : null, temp: r.temp, setpoint: r.setpoint, target: r.target, verdict: r.verdict }));
    const files = Object.entries(await (0, store_1.monthFiles)()).filter(([m]) => m >= from.slice(0, 7) && m <= to.slice(0, 7)).sort().map(([month, f]) => ({ month, fileId: f.fileId, sheetId: f.sheetId, atColumnId: f.cols.at }));
    (0, http_1.ok)(res, { now, from: a, to: b, tzMinutes: TZ, enabled: s.enabled, status, everyHours: plan_1.SLOT_HOURS, nextRound: (0, plan_1.slotOf)(now, TZ) + plan_1.SLOT_MS, maxDefrostMin: s.maxDefrostMin, canEdit: ['admin', 'root'].includes(req.user.role), rooms, records, files });
}));
const adminOnly = (0, auth_1.requireRole)('admin');
router.get('/cold-room/settings', adminOnly, (0, http_1.ah)(async (_req, res) => {
    const settings = await (0, store_1.getSettings)();
    let devices = [], match = {}, error = null;
    if ((0, session_1.xwebConfigured)()) {
        const c = (0, session_1.session)();
        error = c.error;
        devices = [...c.setup.values()].filter((d) => d.enabled > 0).map((d) => ({ id: d.id, addr: d.addr, name: d.name })).sort((x, y) => x.name.localeCompare(y.name, 'th', { numeric: true }));
        if (devices.length)
            match = Object.fromEntries(await (0, recorder_1.matchRooms)(c, settings.rooms));
    }
    else
        error = 'ยังไม่ได้ตั้งค่า XWEB ใน .env ของ server';
    (0, http_1.ok)(res, { settings, devices, match, error });
}));
const hm = zod_1.z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'เวลาต้องเป็นรูปแบบ HH:mm'), short = zod_1.z.string().trim().max(100);
const body = zod_1.z.object({
    enabled: zod_1.z.boolean(),
    rooms: zod_1.z.array(zod_1.z.object({
        key: zod_1.z.string().regex(/^[a-z0-9-]{1,40}$/), name: zod_1.z.string().trim().min(1, 'กรุณาใส่ชื่อห้อง').max(60), kind: zod_1.z.enum(['chill', 'ante', 'other']),
        target: zod_1.z.number().min(-60).max(60).nullable(), deviceId: zod_1.z.number().int().nullable(), deviceName: zod_1.z.string().max(200).nullable(),
    })).max(40),
    maxDefrostMin: zod_1.z.number().int().min(15, 'อย่างน้อย 15 นาที').max(360, 'ไม่เกิน 360 นาที'),
    dayStart: hm, nightStart: hm, checkedDay: short, checkedNight: short, verifiedDay: short, verifiedNight: short, department: short,
    causeReal: zod_1.z.string().trim().max(300), causeDefrost: zod_1.z.string().trim().max(300),
});
router.put('/cold-room/settings', adminOnly, (0, http_1.ah)(async (req, res) => {
    const next = (0, http_1.parse)(body, req.body);
    if (new Set(next.rooms.map((r) => r.key)).size !== next.rooms.length || new Set(next.rooms.map((r) => r.name.toLowerCase())).size !== next.rooms.length)
        throw (0, http_1.badRequest)('ชื่อห้องซ้ำกัน');
    const before = await (0, store_1.getSettings)();
    await (0, store_1.saveSettings)(next, req.user.id);
    await (0, audit_1.audit)({ userId: req.user.id, action: 'cold_room_settings', entityType: 'system', entityId: 'cold-room', oldValue: before, newValue: next }, req);
    (0, http_1.ok)(res, next);
}));
exports.default = router;
//# sourceMappingURL=routes.js.map