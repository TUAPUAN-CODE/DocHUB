import { Router } from 'express';
import { z } from 'zod';
import { q, T } from '../../config/db';
import { env } from '../../config/env';
import { requireRole } from '../../middleware/auth';
import { audit } from '../../shared/audit';
import { ah, badRequest, ok, parse } from '../../shared/http';
import { requirePage } from '../pageAccess/service';
import { session, xwebConfigured } from '../xweb/session';
import { Episode, episodes, MIN, Settings, SLOT_HOURS, SLOT_MS, slotOf, thin, withHoles } from './plan';
import { matchRooms, readRoom } from './recorder';
import { getSettings, monthFiles, samplesOf, saveSettings } from './store';

const router = Router();
router.use('/cold-room', requirePage('coldRoom'));
const TZ = env.tzOffsetMinutes, DAY = 24 * 60 * MIN;
export const MAX_DAYS = 62;
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'วันที่ต้องเป็นรูปแบบ yyyy-MM-dd');

/** the graph of every room, the times it was over its target, and the rounds of the report */
router.get('/cold-room/overview', ah(async (req, res) => {
  const { from, to } = parse(z.object({ from: date, to: date }), req.query);
  const a = Date.parse(from) - TZ * MIN, b = Date.parse(to) - TZ * MIN + DAY - 1000, now = Date.now();
  if (!(b > a)) throw badRequest('วันที่สิ้นสุดต้องไม่ก่อนวันที่เริ่ม');
  if (b - a > MAX_DAYS * DAY) throw badRequest(`เลือกได้ไม่เกิน ${MAX_DAYS} วันต่อครั้ง`);
  const s = await getSettings();
  let status: { configured: boolean; connected: boolean; error: string | null } = { configured: xwebConfigured(), connected: false, error: null };
  const live = new Map<string, { device: string | null; problem: string | null; temp: number | null; setpoint: number | null }>();
  if (status.configured) {
    const c = session();
    status = { configured: true, connected: c.connected, error: c.error };
    if (c.setup.size) for (const [key, m] of await matchRooms(c, s.rooms)) {
      const x = m.deviceId !== null && c.connected ? readRoom(c, m.deviceId) : null;
      live.set(key, { device: m.deviceId === null ? null : c.setup.get(m.deviceId)?.name ?? null, problem: m.problem, temp: x?.v ?? null, setpoint: x?.sp ?? null });
    }
  }
  const pad = 4 * s.maxDefrostMin * MIN;                              // the graph before and after decides what the edges were
  const rooms: { key: string; name: string; target: number | null; live: unknown; points: [number, number | null, number | null][]; episodes: Episode[] }[] = [];
  for (const r of s.rooms) {
    const all = await samplesOf(r.key, a - pad, Math.min(now, b + pad)), inside = all.filter((x) => x.t >= a && x.t <= b);
    rooms.push({
      key: r.key, name: r.name, target: r.target, live: live.get(r.key) ?? null,
      points: thin(withHoles(inside), 700).map((x) => [x.t, x.v, (x as { sp?: number | null }).sp ?? null]),
      episodes: r.target === null ? [] : episodes(all, r.target, s.maxDefrostMin, now).filter((e) => e.to >= a && e.from <= b),
    });
  }
  const records = (await q(`SELECT slot_at, room_key, room_name, read_at, temp, setpoint, target, verdict FROM ColdRoomRecords WHERE slot_at >= @a AND slot_at <= @b ORDER BY slot_at`, { a: T.dt(new Date(a)), b: T.dt(new Date(b)) }))
    .map((r: any) => ({ slot: +new Date(r.slot_at), key: r.room_key, name: r.room_name, readAt: r.read_at ? +new Date(r.read_at) : null, temp: r.temp, setpoint: r.setpoint, target: r.target, verdict: r.verdict }));
  const files = Object.entries(await monthFiles()).filter(([m]) => m >= from.slice(0, 7) && m <= to.slice(0, 7)).sort().map(([month, f]) => ({ month, fileId: f.fileId, sheetId: f.sheetId, atColumnId: f.cols.at }));
  ok(res, { now, from: a, to: b, tzMinutes: TZ, enabled: s.enabled, status, everyHours: SLOT_HOURS, nextRound: slotOf(now, TZ) + SLOT_MS, maxDefrostMin: s.maxDefrostMin, canEdit: ['admin', 'root'].includes(req.user!.role), rooms, records, files });
}));

const adminOnly = requireRole('admin');
router.get('/cold-room/settings', adminOnly, ah(async (_req, res) => {
  const settings = await getSettings();
  let devices: { id: number; addr: string; name: string }[] = [], match: Record<string, unknown> = {}, error: string | null = null;
  if (xwebConfigured()) {
    const c = session(); error = c.error;
    devices = [...c.setup.values()].filter((d) => d.enabled > 0).map((d) => ({ id: d.id, addr: d.addr, name: d.name })).sort((x, y) => x.name.localeCompare(y.name, 'th', { numeric: true }));
    if (devices.length) match = Object.fromEntries(await matchRooms(c, settings.rooms));
  } else error = 'ยังไม่ได้ตั้งค่า XWEB ใน .env ของ server';
  ok(res, { settings, devices, match, error });
}));

const hm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'เวลาต้องเป็นรูปแบบ HH:mm'), short = z.string().trim().max(100);
const body = z.object({
  enabled: z.boolean(),
  rooms: z.array(z.object({
    key: z.string().regex(/^[a-z0-9-]{1,40}$/), name: z.string().trim().min(1, 'กรุณาใส่ชื่อห้อง').max(60), kind: z.enum(['chill', 'ante', 'other']),
    target: z.number().min(-60).max(60).nullable(), deviceId: z.number().int().nullable(), deviceName: z.string().max(200).nullable(),
  })).max(40),
  maxDefrostMin: z.number().int().min(15, 'อย่างน้อย 15 นาที').max(360, 'ไม่เกิน 360 นาที'),
  dayStart: hm, nightStart: hm, checkedDay: short, checkedNight: short, verifiedDay: short, verifiedNight: short, department: short,
  causeReal: z.string().trim().max(300), causeDefrost: z.string().trim().max(300),
});
router.put('/cold-room/settings', adminOnly, ah(async (req, res) => {
  const next = parse(body, req.body) as Settings;
  if (new Set(next.rooms.map((r) => r.key)).size !== next.rooms.length || new Set(next.rooms.map((r) => r.name.toLowerCase())).size !== next.rooms.length) throw badRequest('ชื่อห้องซ้ำกัน');
  const before = await getSettings();
  await saveSettings(next, req.user!.id);
  await audit({ userId: req.user!.id, action: 'cold_room_settings', entityType: 'system', entityId: 'cold-room', oldValue: before, newValue: next }, req);
  ok(res, next);
}));

export default router;
