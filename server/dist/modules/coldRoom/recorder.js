"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.matchRooms = matchRooms;
exports.readRoom = readRoom;
exports.sampleAll = sampleAll;
exports.recordRounds = recordRounds;
exports.settle = settle;
exports.startColdRoom = startColdRoom;
const db_1 = require("../../config/db");
const env_1 = require("../../config/env");
const cellValue_1 = require("../../shared/cellValue");
const logger_1 = require("../../shared/logger");
const cellWriter_1 = require("../../services/cellWriter");
const hooks_1 = require("../../services/hooks");
const rowCreate_1 = require("../../services/rowCreate");
const socket_1 = require("../../socket");
const model_1 = require("../xweb/model");
const rooms_1 = require("../xweb/rooms");
const session_1 = require("../xweb/session");
const plan_1 = require("./plan");
const store_1 = require("./store");
const TZ = env_1.env.tzOffsetMinutes;
/** rounds missed while the server was off are still filled in (from samples, else "no reading") this far back */
const BACK_MS = 7 * 24 * 60 * plan_1.MIN;
const round1 = (n) => (n === null ? null : Math.round(n * 10) / 10);
/** the controller's own "defrost is running" point, when it has one */
function defrostOf(c, d) {
    let seen = null;
    for (const p of d.points.values()) {
        if (!p.visible || p.isAlarm || (p.kind !== 'status' && p.kind !== 'output') || !/defrost|ละลาย/i.test(p.label) || /next|last|end|enable|sched|lock|disable/i.test(p.label))
            continue;
        const r = (0, model_1.read)(c.live, d, p);
        if (r.on !== null)
            seen = seen || r.on;
    }
    return seen;
}
/** which device each room is (names from the XWEB, rooms confirmed on the 3D layout) */
async function matchRooms(c, rooms) {
    const saved = await (0, rooms_1.savedRooms)(), devs = [...c.setup.values()].filter((d) => d.enabled > 0).map((d) => ({ id: d.id, name: d.name, layoutRoom: (0, rooms_1.roomOf)(d, saved) }));
    return new Map(rooms.map((r) => [r.key, (0, plan_1.matchDevice)(r, devs)]));
}
/** what the XWEB says now; null = no answer worth keeping (still waiting for its first values) */
function readRoom(c, deviceId) {
    const d = c.setup.get(deviceId);
    if (!d || (0, model_1.stateOf)(c.live, d, []) === 'waiting')
        return null;
    const val = (id) => { const p = id === null ? undefined : d.points.get(id); return p ? round1((0, model_1.read)(c.live, d, p).value) : null; };
    return { v: val(d.probeId), sp: val(d.setpointId), defrost: defrostOf(c, d) };
}
async function sampleAll(c, s, now) {
    if (!c.connected || !c.live.acq || !c.setup.size)
        return 0;
    const t = Math.floor(now / plan_1.MIN) * plan_1.MIN, match = await matchRooms(c, s.rooms);
    let n = 0;
    for (const r of s.rooms) {
        const id = match.get(r.key).deviceId, x = id === null ? null : readRoom(c, id);
        if (x) {
            await (0, store_1.addSample)(r.key, { t, ...x });
            n++;
        }
    }
    return n;
}
const judgeAt = (samples, readAt, target, s, now) => {
    const i = samples.findIndex((x) => x.t === readAt);
    return i < 0 || samples[i].v === null || !(0, plan_1.tooWarm)(samples[i].v, target) ? null : (0, plan_1.judge)(samples, i, target, s.maxDefrostMin, now);
};
const windowOf = (roomKey, at, s) => (0, store_1.samplesOf)(roomKey, at - 4 * s.maxDefrostMin * plan_1.MIN - plan_1.GAP_MS, at + 2 * s.maxDefrostMin * plan_1.MIN + plan_1.GAP_MS);
async function writeRecord(by, file, room, s, slot, reading, now) {
    let verdict = 'nodata', final = true;
    if (reading) {
        if (room.target === null)
            verdict = 'notarget';
        else if (!(0, plan_1.tooWarm)(reading.v, room.target))
            verdict = 'pass';
        else {
            const j = judgeAt(await windowOf(room.key, reading.t, s), reading.t, room.target, s, now);
            verdict = j?.verdict ?? 'watch';
            final = j?.final ?? false;
        }
    }
    const at = reading?.t ?? slot, day = (0, plan_1.isDay)(at, TZ, s), t = (0, plan_1.textsFor)(verdict, room.name, s), c = file.cols;
    const made = await (0, db_1.withTx)(async (tx) => {
        const row = await (0, rowCreate_1.createRowTx)(tx, { id: by }, { file_id: file.fileId }, file.sheetId, {
            [c.at]: new Date(at).toISOString(), [c.probe]: reading?.v ?? null, [c.setpoint]: reading?.sp ?? null, [c.target]: room.target,
            [c.result]: t.result, [c.cause]: t.cause, [c.checked]: day ? s.checkedDay : s.checkedNight, [c.dept]: s.department, [c.verified]: day ? s.verifiedDay : s.verifiedNight, [c.remark]: t.remark,
        }, 'create');
        await (0, db_1.q)(`INSERT INTO ColdRoomRecords (slot_at, room_key, room_name, sheet_id, row_id, read_at, temp, setpoint, target, verdict, is_final, written)
             VALUES (@sl, @k, @n, @s, @r, @at, @v, @sp, @t, @vd, @f, @w)`, { sl: db_1.T.dt(new Date(slot)), k: room.key, n: room.name, s: db_1.T.uuid(file.sheetId), r: db_1.T.uuid(row.rowId), at: db_1.T.dt(reading ? new Date(reading.t) : null), v: db_1.T.float(reading?.v), sp: db_1.T.float(reading?.sp), t: db_1.T.float(room.target), vd: verdict, f: db_1.T.bit(final), w: db_1.T.text(JSON.stringify(t)) }, tx);
        return row;
    });
    (0, socket_1.emitToSheet)(file.sheetId, 'rows:changed', { sheetId: file.sheetId, action: 'create', rowId: made.rowId, by: 'XWEB' });
}
/** Writes the rounds that are not in the report yet. Each room and round once (primary key of ColdRoomRecords). */
async function recordRounds(s, now) {
    const by = await (0, store_1.owner)();
    if (!by)
        return 0;
    const todo = [];
    for (const [i, room] of s.rooms.entries()) {
        const first = await (0, store_1.firstSample)(room.key);
        if (first === null)
            continue; // the room has never been read: nothing to report (the page says why)
        const from = (0, plan_1.slotOf)(Math.max(now - BACK_MS, first), TZ);
        const have = new Set((await (0, db_1.q)(`SELECT slot_at FROM ColdRoomRecords WHERE room_key = @k AND slot_at >= @f`, { k: room.key, f: db_1.T.dt(new Date(from)) })).map((r) => +new Date(r.slot_at)));
        for (let slot = from; slot <= now; slot += plan_1.SLOT_MS) {
            if (have.has(slot) || slot + plan_1.GRACE_MS < first)
                continue; // rounds before the first reading do not belong to the report
            const reading = (await (0, store_1.samplesOf)(room.key, slot, slot + plan_1.GRACE_MS)).find((x) => x.v !== null) ?? null;
            if (!reading && now <= slot + plan_1.GRACE_MS + plan_1.MIN)
                continue; // the XWEB may still answer
            todo.push({ slot, room, i, reading });
        }
    }
    todo.sort((a, b) => a.slot - b.slot || a.i - b.i);
    for (const x of todo)
        await writeRecord(by, await (0, store_1.ensureMonth)((0, plan_1.localMonth)(x.reading?.t ?? x.slot, TZ), by), x.room, s, x.slot, x.reading, now);
    if (todo.length)
        logger_1.logger.info(`F3QCRM02: บันทึก ${todo.length} แถว`);
    return todo.length;
}
/** Readings over the target that were not decided yet: look at the graph again. A cell someone has changed stays as it is. */
async function settle(s, now) {
    const by = await (0, store_1.owner)();
    if (!by)
        return 0;
    let n = 0;
    for (const r of await (0, db_1.q)(`SELECT slot_at, room_key, room_name, sheet_id, row_id, read_at, target, verdict, written FROM ColdRoomRecords WHERE is_final = 0 ORDER BY slot_at`)) {
        const at = +new Date(r.read_at), j = judgeAt(await windowOf(r.room_key, at, s), at, r.target, s, now);
        if (!j || (j.verdict === r.verdict && !j.final))
            continue;
        const next = (0, plan_1.textsFor)(j.verdict, r.room_name, s), old = JSON.parse(r.written), key = { sl: db_1.T.dt(new Date(r.slot_at)), k: r.room_key };
        const changed = await (0, db_1.withTx)(async (tx) => {
            const live = await (0, db_1.q1)(`SELECT 1 AS x FROM Rows WHERE row_id = @r AND is_deleted = 0`, { r: db_1.T.uuid(r.row_id) }, tx);
            const cols = live ? (await (0, cellWriter_1.loadColumns)(r.sheet_id, tx)).map(cellValue_1.toColumnDef) : [], cells = await fileCols(r.sheet_id);
            let any = false;
            for (const f of ['result', 'cause', 'remark']) {
                const col = cols.find((c) => c.column_id.toLowerCase() === cells?.[f]);
                if (!col || next[f] === old[f])
                    continue;
                const cur = await (0, db_1.q1)(`SELECT value_text FROM Cells WHERE row_id = @r AND column_id = @c`, { r: db_1.T.uuid(r.row_id), c: db_1.T.uuid(col.column_id) }, tx);
                if ((cur?.value_text ?? null) !== old[f])
                    continue; // changed by a person
                any = (await (0, cellWriter_1.writeCell)(tx, { sheetId: r.sheet_id, rowId: r.row_id, col, value: next[f], userId: by, source: 'edit' })).changed || any;
            }
            if (any)
                await (0, hooks_1.runAfterCellsWritten)({ tx, user: { id: by }, sheetId: r.sheet_id, rowIds: [r.row_id], source: 'edit' });
            await (0, db_1.q)(`UPDATE ColdRoomRecords SET verdict = @v, is_final = @f, written = @w WHERE slot_at = @sl AND room_key = @k`, { ...key, v: j.verdict, f: db_1.T.bit(j.final), w: db_1.T.text(JSON.stringify(next)) }, tx);
            return any;
        });
        if (changed)
            (0, socket_1.emitToSheet)(r.sheet_id, 'rows:changed', { sheetId: r.sheet_id, action: 'update', rowId: r.row_id, by: 'XWEB' });
        n++;
    }
    return n;
}
async function fileCols(sheetId) {
    return Object.values(await (0, store_1.monthFiles)()).find((m) => m.sheetId === String(sheetId).toLowerCase())?.cols;
}
/** Runs on one server (leaderTask): reads the XWEB every 5 minutes, writes the rounds, settles what is open. Only reads from the XWEB. */
function startColdRoom() {
    let busy = false, lastSample = 0, lastPurge = 0, lastError = '';
    const tick = async () => {
        if (busy)
            return;
        busy = true;
        try {
            const now = Date.now(), s = await (0, store_1.getSettings)();
            if (s.enabled && (0, session_1.xwebConfigured)()) {
                const c = (0, session_1.session)(), piece = Math.floor(now / plan_1.SAMPLE_MS);
                if (piece !== lastSample && (await sampleAll(c, s, now)) > 0)
                    lastSample = piece;
                await recordRounds(s, now);
            }
            await settle(s, now);
            if (now - lastPurge > 24 * 60 * plan_1.MIN) {
                lastPurge = now;
                await (0, store_1.purgeSamples)();
            }
            lastError = '';
        }
        catch (e) {
            const m = e.message;
            if (m !== lastError)
                logger_1.logger.warn(`F3QCRM02: ${m}`); // once, not every 20 seconds
            lastError = m;
        }
        finally {
            busy = false;
        }
    };
    // the folder and this month's file are there from the first start, before the first round
    void (0, store_1.owner)().then((by) => (by ? (0, store_1.ensureMonth)((0, plan_1.localMonth)(Date.now(), TZ), by) : null)).catch((e) => logger_1.logger.warn(`F3QCRM02: ${e.message}`)).finally(() => void tick());
    const t = setInterval(() => void tick(), 20_000);
    return () => clearInterval(t);
}
//# sourceMappingURL=recorder.js.map