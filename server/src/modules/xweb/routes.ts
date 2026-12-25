import { Router } from 'express';
import { z } from 'zod';
import { env } from '../../config/env';
import { requireRole } from '../../middleware/auth';
import { audit } from '../../shared/audit';
import { ah, badRequest, notFound, ok, parse } from '../../shared/http';
import { requirePage } from '../pageAccess/service';
import { XwebClient } from './client';
import { activeAlarms, Device, read, stateOf } from './model';
import { placed, roomOf, savedRooms, saveRooms } from './rooms';

const router = Router();
router.use('/xweb', requirePage('xwebMonitor'));

let client: XwebClient | null = null;
function session() {
  const { url, user, password } = env.xweb;
  if (!url || !user || !password) throw badRequest('ยังไม่ได้ตั้งค่า XWEB (XWEB_URL / XWEB_USER / XWEB_PASSWORD ใน .env ของ server)');
  client ??= new XwebClient({ url, user, password });
  client.look();
  return client;
}

function card(c: XwebClient, d: Device) {
  const alarms = activeAlarms(c.live, d);
  const show = (id: number | null) => { const p = id === null ? undefined : d.points.get(id); return p ? { id: p.id, label: p.label, unit: p.unit, ...read(c.live, d, p) } : null; };
  return { id: d.id, addr: d.addr, name: d.name, group: d.group, state: stateOf(c.live, d, alarms), probe: show(d.probeId), setpoint: show(d.setpointId), alarms: alarms.map((a) => ({ id: a.id, label: a.label })) };
}
const status = (c: XwebClient) => ({ systemName: c.systemName, connected: c.connected, transport: c.transport, acquiring: c.live.acq, at: c.live.at, error: c.error });

/** every device with its main probe, set point and active alarms */
router.get('/xweb/overview', ah(async (_req, res) => {
  const c = session();
  ok(res, { ...status(c), devices: [...c.setup.values()].map((d) => card(c, d)).sort((a, b) => Number(a.addr) - Number(b.addr) || a.id - b.id) });
}));

/** every visible point of one device */
router.get('/xweb/devices/:id', ah(async (req, res) => {
  const c = session(), d = c.setup.get(Number(req.params.id));
  if (!d) throw notFound('ไม่พบอุปกรณ์นี้ใน XWEB');
  ok(res, { ...status(c), device: { ...card(c, d), desc: d.desc, points: [...d.points.values()].filter((p) => p.visible).map((p) => ({ id: p.id, label: p.label, kind: p.kind, unit: p.unit, ...read(c.live, d, p) })) } });
}));

// ---- the 3D layout of the factory (widget layout3d): which device is in which room. Only this list is stored, never a value.
const adminOnly = requireRole('admin');
router.get('/xweb/rooms', ah(async (req, res) => {
  const c = session(), saved = await savedRooms();
  ok(res, { ...status(c), canEdit: ['admin', 'root'].includes(req.user!.role), devices: placed(c.setup, saved).map(({ d, room }) => ({ ...card(c, d), room })) });
}));

router.get('/xweb/rooms/match', adminOnly, ah(async (_req, res) => {
  const c = session(), saved = await savedRooms();
  ok(res, { devices: [...c.setup.values()].filter((d) => d.enabled > 0).map((d) => ({ id: d.id, addr: d.addr, name: d.name, group: d.group, room: saved[d.id]?.room ?? null, renamedFrom: saved[d.id] && !roomOf(d, saved) ? saved[d.id].name : null }))
    .sort((a, b) => Number(a.addr) - Number(b.addr) || a.id - b.id) });
}));

router.put('/xweb/rooms/match', adminOnly, ah(async (req, res) => {
  const { rooms } = parse(z.object({ rooms: z.record(z.string().regex(/^\d{1,9}$/), z.string().trim().min(1).max(100)) }), req.body);
  const c = session(), before = await savedRooms();
  if (!c.setup.size) throw badRequest('ยังไม่ได้รับรายชื่ออุปกรณ์จาก XWEB');
  const next = Object.fromEntries(Object.entries(rooms).map(([id, room]) => {
    const d = c.setup.get(Number(id)); if (!d) throw notFound(`ไม่พบอุปกรณ์ ${id} ใน XWEB`);
    return [id, { room, name: d.name }];
  }));
  await saveRooms(next, req.user!.id);
  await audit({ userId: req.user!.id, action: 'xweb_rooms_update', entityType: 'system', entityId: 'xweb-rooms', oldValue: before, newValue: next }, req);
  ok(res, { saved: Object.keys(next).length });
}));

export default router;
