import { q, q1, T, withTx } from '../../config/db';
import { env } from '../../config/env';
import { toColumnDef } from '../../shared/cellValue';
import { logger } from '../../shared/logger';
import { loadColumns, writeCell } from '../../services/cellWriter';
import { runAfterCellsWritten } from '../../services/hooks';
import { createRowTx } from '../../services/rowCreate';
import { emitToSheet } from '../../socket';
import type { XwebClient } from '../xweb/client';
import { Device, read, stateOf } from '../xweb/model';
import { roomOf, savedRooms } from '../xweb/rooms';
import { session, xwebConfigured } from '../xweb/session';
import { GAP_MS, GRACE_MS, isDay, judge, localMonth, matchDevice, Match, MIN, RecordVerdict, Room, SAMPLE_MS, Settings, SLOT_MS, slotOf, textsFor, Texts, tooWarm } from './plan';
import { addSample, ensureMonth, firstSample, getSettings, MonthFile, monthFiles, owner, purgeSamples, SampleRow, samplesOf } from './store';

const TZ = env.tzOffsetMinutes;
/** rounds missed while the server was off are still filled in (from samples, else "no reading") this far back */
const BACK_MS = 7 * 24 * 60 * MIN;
const round1 = (n: number | null) => (n === null ? null : Math.round(n * 10) / 10);

/** the controller's own "defrost is running" point, when it has one */
function defrostOf(c: XwebClient, d: Device): boolean | null {
  let seen: boolean | null = null;
  for (const p of d.points.values()) {
    if (!p.visible || p.isAlarm || (p.kind !== 'status' && p.kind !== 'output') || !/defrost|ละลาย/i.test(p.label) || /next|last|end|enable|sched|lock|disable/i.test(p.label)) continue;
    const r = read(c.live, d, p);
    if (r.on !== null) seen = seen || r.on;
  }
  return seen;
}

/** which device each room is (names from the XWEB, rooms confirmed on the 3D layout) */
export async function matchRooms(c: XwebClient, rooms: Room[]): Promise<Map<string, Match>> {
  const saved = await savedRooms(), devs = [...c.setup.values()].filter((d) => d.enabled > 0).map((d) => ({ id: d.id, name: d.name, layoutRoom: roomOf(d, saved) }));
  return new Map(rooms.map((r) => [r.key, matchDevice(r, devs)]));
}

/** what the XWEB says now; null = no answer worth keeping (still waiting for its first values) */
export function readRoom(c: XwebClient, deviceId: number): Omit<SampleRow, 't'> | null {
  const d = c.setup.get(deviceId);
  if (!d || stateOf(c.live, d, []) === 'waiting') return null;
  const val = (id: number | null) => { const p = id === null ? undefined : d.points.get(id); return p ? round1(read(c.live, d, p).value) : null; };
  return { v: val(d.probeId), sp: val(d.setpointId), defrost: defrostOf(c, d) };
}

export async function sampleAll(c: XwebClient, s: Settings, now: number): Promise<number> {
  if (!c.connected || !c.live.acq || !c.setup.size) return 0;
  const t = Math.floor(now / MIN) * MIN, match = await matchRooms(c, s.rooms);
  let n = 0;
  for (const r of s.rooms) {
    const id = match.get(r.key)!.deviceId, x = id === null ? null : readRoom(c, id);
    if (x) { await addSample(r.key, { t, ...x }); n++; }
  }
  return n;
}

const judgeAt = (samples: SampleRow[], readAt: number, target: number, s: Settings, now: number) => {
  const i = samples.findIndex((x) => x.t === readAt);
  return i < 0 || samples[i].v === null || !tooWarm(samples[i].v!, target) ? null : judge(samples, i, target, s.maxDefrostMin, now);
};
const windowOf = (roomKey: string, at: number, s: Settings) => samplesOf(roomKey, at - 4 * s.maxDefrostMin * MIN - GAP_MS, at + 2 * s.maxDefrostMin * MIN + GAP_MS);

async function writeRecord(by: string, file: MonthFile, room: Room, s: Settings, slot: number, reading: SampleRow | null, now: number) {
  let verdict: RecordVerdict = 'nodata', final = true;
  if (reading) {
    if (room.target === null) verdict = 'notarget';
    else if (!tooWarm(reading.v!, room.target)) verdict = 'pass';
    else { const j = judgeAt(await windowOf(room.key, reading.t, s), reading.t, room.target, s, now); verdict = j?.verdict ?? 'watch'; final = j?.final ?? false; }
  }
  const at = reading?.t ?? slot, day = isDay(at, TZ, s), t = textsFor(verdict, room.name, s), c = file.cols;
  const made = await withTx(async (tx) => {
    const row = await createRowTx(tx, { id: by } as any, { file_id: file.fileId }, file.sheetId, {
      [c.at]: new Date(at).toISOString(), [c.probe]: reading?.v ?? null, [c.setpoint]: reading?.sp ?? null, [c.target]: room.target,
      [c.result]: t.result, [c.cause]: t.cause, [c.checked]: day ? s.checkedDay : s.checkedNight, [c.dept]: s.department, [c.verified]: day ? s.verifiedDay : s.verifiedNight, [c.remark]: t.remark,
    }, 'create');
    await q(`INSERT INTO ColdRoomRecords (slot_at, room_key, room_name, sheet_id, row_id, read_at, temp, setpoint, target, verdict, is_final, written)
             VALUES (@sl, @k, @n, @s, @r, @at, @v, @sp, @t, @vd, @f, @w)`,
      { sl: T.dt(new Date(slot)), k: room.key, n: room.name, s: T.uuid(file.sheetId), r: T.uuid(row.rowId), at: T.dt(reading ? new Date(reading.t) : null), v: T.float(reading?.v), sp: T.float(reading?.sp), t: T.float(room.target), vd: verdict, f: T.bit(final), w: T.text(JSON.stringify(t)) }, tx);
    return row;
  });
  emitToSheet(file.sheetId, 'rows:changed', { sheetId: file.sheetId, action: 'create', rowId: made.rowId, by: 'XWEB' });
}

/** Writes the rounds that are not in the report yet. Each room and round once (primary key of ColdRoomRecords). */
export async function recordRounds(s: Settings, now: number): Promise<number> {
  const by = await owner();
  if (!by) return 0;
  const todo: { slot: number; room: Room; i: number; reading: SampleRow | null }[] = [];
  for (const [i, room] of s.rooms.entries()) {
    const first = await firstSample(room.key);
    if (first === null) continue;                                    // the room has never been read: nothing to report (the page says why)
    const from = slotOf(Math.max(now - BACK_MS, first), TZ);
    const have = new Set((await q(`SELECT slot_at FROM ColdRoomRecords WHERE room_key = @k AND slot_at >= @f`, { k: room.key, f: T.dt(new Date(from)) })).map((r: any) => +new Date(r.slot_at)));
    for (let slot = from; slot <= now; slot += SLOT_MS) {
      if (have.has(slot) || slot + GRACE_MS < first) continue;       // rounds before the first reading do not belong to the report
      const reading = (await samplesOf(room.key, slot, slot + GRACE_MS)).find((x) => x.v !== null) ?? null;
      if (!reading && now <= slot + GRACE_MS + MIN) continue;        // the XWEB may still answer
      todo.push({ slot, room, i, reading });
    }
  }
  todo.sort((a, b) => a.slot - b.slot || a.i - b.i);
  for (const x of todo) await writeRecord(by, await ensureMonth(localMonth(x.reading?.t ?? x.slot, TZ), by), x.room, s, x.slot, x.reading, now);
  if (todo.length) logger.info(`F3QCRM02: บันทึก ${todo.length} แถว`);
  return todo.length;
}

/** Readings over the target that were not decided yet: look at the graph again. A cell someone has changed stays as it is. */
export async function settle(s: Settings, now: number): Promise<number> {
  const by = await owner();
  if (!by) return 0;
  let n = 0;
  for (const r of await q(`SELECT slot_at, room_key, room_name, sheet_id, row_id, read_at, target, verdict, written FROM ColdRoomRecords WHERE is_final = 0 ORDER BY slot_at`)) {
    const at = +new Date(r.read_at), j = judgeAt(await windowOf(r.room_key, at, s), at, r.target, s, now);
    if (!j || (j.verdict === r.verdict && !j.final)) continue;
    const next = textsFor(j.verdict, r.room_name, s), old = JSON.parse(r.written) as Texts, key = { sl: T.dt(new Date(r.slot_at)), k: r.room_key };
    const changed = await withTx(async (tx) => {
      const live = await q1(`SELECT 1 AS x FROM Rows WHERE row_id = @r AND is_deleted = 0`, { r: T.uuid(r.row_id) }, tx);
      const cols = live ? (await loadColumns(r.sheet_id, tx)).map(toColumnDef) : [], cells = await fileCols(r.sheet_id);
      let any = false;
      for (const f of ['result', 'cause', 'remark'] as const) {
        const col = cols.find((c) => c.column_id.toLowerCase() === cells?.[f]);
        if (!col || next[f] === old[f]) continue;
        const cur = await q1(`SELECT value_text FROM Cells WHERE row_id = @r AND column_id = @c`, { r: T.uuid(r.row_id), c: T.uuid(col.column_id) }, tx);
        if ((cur?.value_text ?? null) !== old[f]) continue;          // changed by a person
        any = (await writeCell(tx, { sheetId: r.sheet_id, rowId: r.row_id, col, value: next[f], userId: by, source: 'edit' })).changed || any;
      }
      if (any) await runAfterCellsWritten({ tx, user: { id: by } as any, sheetId: r.sheet_id, rowIds: [r.row_id], source: 'edit' });
      await q(`UPDATE ColdRoomRecords SET verdict = @v, is_final = @f, written = @w WHERE slot_at = @sl AND room_key = @k`, { ...key, v: j.verdict, f: T.bit(j.final), w: T.text(JSON.stringify(next)) }, tx);
      return any;
    });
    if (changed) emitToSheet(r.sheet_id, 'rows:changed', { sheetId: r.sheet_id, action: 'update', rowId: r.row_id, by: 'XWEB' });
    n++;
  }
  return n;
}
async function fileCols(sheetId: string) {
  return Object.values(await monthFiles()).find((m) => m.sheetId === String(sheetId).toLowerCase())?.cols;
}

/** Runs on one server (leaderTask): reads the XWEB every 5 minutes, writes the rounds, settles what is open. Only reads from the XWEB. */
export function startColdRoom(): () => void {
  let busy = false, lastSample = 0, lastPurge = 0, lastError = '';
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      const now = Date.now(), s = await getSettings();
      if (s.enabled && xwebConfigured()) {
        const c = session(), piece = Math.floor(now / SAMPLE_MS);
        if (piece !== lastSample && (await sampleAll(c, s, now)) > 0) lastSample = piece;
        await recordRounds(s, now);
      }
      await settle(s, now);
      if (now - lastPurge > 24 * 60 * MIN) { lastPurge = now; await purgeSamples(); }
      lastError = '';
    } catch (e) {
      const m = (e as Error).message;
      if (m !== lastError) logger.warn(`F3QCRM02: ${m}`);            // once, not every 20 seconds
      lastError = m;
    } finally { busy = false; }
  };
  // the folder and this month's file are there from the first start, before the first round
  void owner().then((by) => (by ? ensureMonth(localMonth(Date.now(), TZ), by) : null)).catch((e) => logger.warn(`F3QCRM02: ${(e as Error).message}`)).finally(() => void tick());
  const t = setInterval(() => void tick(), 20_000);
  return () => clearInterval(t);
}
