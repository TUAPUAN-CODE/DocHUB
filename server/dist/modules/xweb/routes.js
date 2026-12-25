"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const env_1 = require("../../config/env");
const auth_1 = require("../../middleware/auth");
const audit_1 = require("../../shared/audit");
const http_1 = require("../../shared/http");
const service_1 = require("../pageAccess/service");
const client_1 = require("./client");
const model_1 = require("./model");
const rooms_1 = require("./rooms");
const router = (0, express_1.Router)();
router.use('/xweb', (0, service_1.requirePage)('xwebMonitor'));
let client = null;
function session() {
    const { url, user, password } = env_1.env.xweb;
    if (!url || !user || !password)
        throw (0, http_1.badRequest)('ยังไม่ได้ตั้งค่า XWEB (XWEB_URL / XWEB_USER / XWEB_PASSWORD ใน .env ของ server)');
    client ??= new client_1.XwebClient({ url, user, password });
    client.look();
    return client;
}
function card(c, d) {
    const alarms = (0, model_1.activeAlarms)(c.live, d);
    const show = (id) => { const p = id === null ? undefined : d.points.get(id); return p ? { id: p.id, label: p.label, unit: p.unit, ...(0, model_1.read)(c.live, d, p) } : null; };
    return { id: d.id, addr: d.addr, name: d.name, group: d.group, state: (0, model_1.stateOf)(c.live, d, alarms), probe: show(d.probeId), setpoint: show(d.setpointId), alarms: alarms.map((a) => ({ id: a.id, label: a.label })) };
}
const status = (c) => ({ systemName: c.systemName, connected: c.connected, transport: c.transport, acquiring: c.live.acq, at: c.live.at, error: c.error });
/** every device with its main probe, set point and active alarms */
router.get('/xweb/overview', (0, http_1.ah)(async (_req, res) => {
    const c = session();
    (0, http_1.ok)(res, { ...status(c), devices: [...c.setup.values()].map((d) => card(c, d)).sort((a, b) => Number(a.addr) - Number(b.addr) || a.id - b.id) });
}));
/** every visible point of one device */
router.get('/xweb/devices/:id', (0, http_1.ah)(async (req, res) => {
    const c = session(), d = c.setup.get(Number(req.params.id));
    if (!d)
        throw (0, http_1.notFound)('ไม่พบอุปกรณ์นี้ใน XWEB');
    (0, http_1.ok)(res, { ...status(c), device: { ...card(c, d), desc: d.desc, points: [...d.points.values()].filter((p) => p.visible).map((p) => ({ id: p.id, label: p.label, kind: p.kind, unit: p.unit, ...(0, model_1.read)(c.live, d, p) })) } });
}));
// ---- the 3D layout of the factory (widget layout3d): which device is in which room. Only this list is stored, never a value.
const adminOnly = (0, auth_1.requireRole)('admin');
router.get('/xweb/rooms', (0, http_1.ah)(async (req, res) => {
    const c = session(), saved = await (0, rooms_1.savedRooms)();
    (0, http_1.ok)(res, { ...status(c), canEdit: ['admin', 'root'].includes(req.user.role), devices: (0, rooms_1.placed)(c.setup, saved).map(({ d, room }) => ({ ...card(c, d), room })) });
}));
router.get('/xweb/rooms/match', adminOnly, (0, http_1.ah)(async (_req, res) => {
    const c = session(), saved = await (0, rooms_1.savedRooms)();
    (0, http_1.ok)(res, { devices: [...c.setup.values()].filter((d) => d.enabled > 0).map((d) => ({ id: d.id, addr: d.addr, name: d.name, group: d.group, room: saved[d.id]?.room ?? null, renamedFrom: saved[d.id] && !(0, rooms_1.roomOf)(d, saved) ? saved[d.id].name : null }))
            .sort((a, b) => Number(a.addr) - Number(b.addr) || a.id - b.id) });
}));
router.put('/xweb/rooms/match', adminOnly, (0, http_1.ah)(async (req, res) => {
    const { rooms } = (0, http_1.parse)(zod_1.z.object({ rooms: zod_1.z.record(zod_1.z.string().regex(/^\d{1,9}$/), zod_1.z.string().trim().min(1).max(100)) }), req.body);
    const c = session(), before = await (0, rooms_1.savedRooms)();
    if (!c.setup.size)
        throw (0, http_1.badRequest)('ยังไม่ได้รับรายชื่ออุปกรณ์จาก XWEB');
    const next = Object.fromEntries(Object.entries(rooms).map(([id, room]) => {
        const d = c.setup.get(Number(id));
        if (!d)
            throw (0, http_1.notFound)(`ไม่พบอุปกรณ์ ${id} ใน XWEB`);
        return [id, { room, name: d.name }];
    }));
    await (0, rooms_1.saveRooms)(next, req.user.id);
    await (0, audit_1.audit)({ userId: req.user.id, action: 'xweb_rooms_update', entityType: 'system', entityId: 'xweb-rooms', oldValue: before, newValue: next }, req);
    (0, http_1.ok)(res, { saved: Object.keys(next).length });
}));
exports.default = router;
//# sourceMappingURL=routes.js.map