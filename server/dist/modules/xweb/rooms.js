"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.placed = exports.roomOf = void 0;
exports.savedRooms = savedRooms;
exports.saveRooms = saveRooms;
const db_1 = require("../../config/db");
const cluster_1 = require("../../services/cluster");
const KEY = 'xwebRooms', CACHE_MS = 30_000;
let cache = null;
(0, cluster_1.onBroadcast)('xwebRooms', () => { cache = null; });
async function savedRooms() {
    if (cache && Date.now() - cache.at < CACHE_MS)
        return cache.v;
    const r = await (0, db_1.q)(`SELECT setting_value FROM SystemSettings WHERE setting_key = @k`, { k: KEY });
    let v = {};
    try {
        const j = JSON.parse(r[0]?.setting_value ?? '{}');
        if (j && typeof j === 'object')
            v = j;
    }
    catch { /* bad value → none */ }
    cache = { at: Date.now(), v };
    return v;
}
async function saveRooms(v, by) {
    await (0, db_1.q)(`MERGE SystemSettings AS t USING (SELECT @k AS setting_key) AS s ON t.setting_key = s.setting_key
           WHEN MATCHED THEN UPDATE SET setting_value = @v, updated_by = @by, updated_at = SYSUTCDATETIME()
           WHEN NOT MATCHED THEN INSERT (setting_key, setting_value, updated_by) VALUES (@k, @v, @by);`, { k: KEY, v: JSON.stringify(v), by: db_1.T.uuid(by) });
    cache = null;
    (0, cluster_1.broadcast)('xwebRooms');
}
/** The room of a device; null when none, or when the XWEB now uses the id for a device of another name (a wrong temperature on a room is worse than none) */
const roomOf = (d, saved) => (saved[d.id]?.name === d.name ? saved[d.id].room : null);
exports.roomOf = roomOf;
const placed = (setup, saved) => [...setup.values()].flatMap((d) => { const room = d.enabled > 0 ? (0, exports.roomOf)(d, saved) : null; return room ? [{ d, room }] : []; });
exports.placed = placed;
//# sourceMappingURL=rooms.js.map