import { q, T } from '../../config/db';
import { broadcast, onBroadcast } from '../../services/cluster';
import type { Device, Setup } from './model';

/** device id → the room of the 3D layout an admin put it in, and the device's name at that time (SystemSettings xwebRooms) */
export type SavedRooms = Record<string, { room: string; name: string }>;
const KEY = 'xwebRooms', CACHE_MS = 30_000;
let cache: { at: number; v: SavedRooms } | null = null;
onBroadcast('xwebRooms', () => { cache = null; });

export async function savedRooms(): Promise<SavedRooms> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.v;
  const r = await q(`SELECT setting_value FROM SystemSettings WHERE setting_key = @k`, { k: KEY });
  let v: SavedRooms = {};
  try { const j = JSON.parse(r[0]?.setting_value ?? '{}'); if (j && typeof j === 'object') v = j; } catch { /* bad value → none */ }
  cache = { at: Date.now(), v };
  return v;
}

export async function saveRooms(v: SavedRooms, by: string) {
  await q(`MERGE SystemSettings AS t USING (SELECT @k AS setting_key) AS s ON t.setting_key = s.setting_key
           WHEN MATCHED THEN UPDATE SET setting_value = @v, updated_by = @by, updated_at = SYSUTCDATETIME()
           WHEN NOT MATCHED THEN INSERT (setting_key, setting_value, updated_by) VALUES (@k, @v, @by);`, { k: KEY, v: JSON.stringify(v), by: T.uuid(by) });
  cache = null;
  broadcast('xwebRooms');
}

/** The room of a device; null when none, or when the XWEB now uses the id for a device of another name (a wrong temperature on a room is worse than none) */
export const roomOf = (d: Device, saved: SavedRooms) => (saved[d.id]?.name === d.name ? saved[d.id].room : null);
export const placed = (setup: Setup, saved: SavedRooms) => [...setup.values()].flatMap((d) => { const room = d.enabled > 0 ? roomOf(d, saved) : null; return room ? [{ d, room }] : []; });
