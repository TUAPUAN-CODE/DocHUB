import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, episodes, isDay, judge, matchDevice, MIN, nameHas, Room, Sample, slotOf, textsFor, thin } from './plan';

const T0 = Date.UTC(2026, 11, 26, 0, 0);
/** one value every 5 minutes */
const line = (...v: (number | null)[]): Sample[] => v.map((x, i) => ({ t: T0 + i * 5 * MIN, v: x }));
const rep = (v: number, n: number) => Array.from({ length: n }, () => v);
const last = (s: Sample[]) => s[s.length - 1].t;
const J = (s: Sample[], i: number, now = last(s)) => judge(s, i, 4, 90, now);

test('defrost: up and down again', () => {
  const s = line(...rep(3, 6), 4.5, 6, 8, 9, 7, 5, 3.8, 3);
  const j = J(s, 8);
  assert.equal(j.verdict, 'defrost'); assert.equal(j.final, true); assert.equal(j.peak, 9);
  assert.equal(j.to - j.from, 30 * MIN);
});
test('while it is going on: watch when rising, defrost once it falls, watch when flat', () => {
  assert.equal(J(line(3, 3, 5, 7), 3).verdict, 'watch');
  const fall = J(line(3, 3, 5, 8, 9, 6.5), 3);
  assert.equal(fall.verdict, 'defrost'); assert.equal(fall.final, false);
  assert.equal(J(line(3, 3, 5, 5.1, 5, 5.1, 5), 3).verdict, 'watch');
});
test('flat over the target for long = real', () => {
  const s = line(3, 3, ...rep(5.2, 20));
  assert.deepEqual([J(s, 4).verdict, J(s, 4).final], ['real', true]);
});
test('a defrost that never comes back under the target turns into a real problem', () => {
  const s = line(3, 3, 6, 9, 7, ...rep(5.5, 18));
  assert.equal(J(s.slice(0, 6), 3).verdict, 'defrost');
  assert.equal(J(s, 3).verdict, 'real');
});
test('hovering around the target for hours is not a defrost', () => {
  const s = line(...Array.from({ length: 60 }, (_, i) => (i % 5 === 4 ? 3.9 : 4.6)));
  assert.equal(J(s, 50).verdict, 'real');
  assert.equal(episodes(s, 4, 90, last(s)).filter((e) => e.verdict === 'real').length, 1);
});
test('the controller says defrost', () => {
  const s = line(3, 3, 5, 7); s[2].defrost = true;
  assert.equal(J(s, 3).verdict, 'defrost');
});
test('readings stopped: not decided, never guessed', () => {
  const s = line(3, 3, 5, 6);
  assert.deepEqual([J(s, 3, last(s) + 40 * MIN).verdict, J(s, 3, last(s) + 40 * MIN).final], ['unknown', false]);
  assert.equal(J(s, 3, last(s) + 100 * MIN).final, true);
  assert.equal(J(line(3, 5, 6, null, null), 2, T0 + 60 * MIN).verdict === 'defrost', false);
});
test('no value is not "back under the target"', () => {
  const s = line(3, 5, 6, null);
  assert.equal(J(s, 2).ended, false);
});
test('two defrosts of a day are two episodes, a good day none', () => {
  const day = line(...rep(3, 20), 5, 8, 5, ...rep(3, 60), 5, 8, 5, ...rep(3, 20));
  const e = episodes(day, 4, 90, last(day));
  assert.deepEqual(e.map((x) => x.verdict), ['defrost', 'defrost']);
  assert.equal(episodes(line(...rep(3.9, 50)), 4, 90, T0).length, 0);
  assert.equal(J(line(3, 3, ...rep(4, 20)), 4).verdict, 'real');   // the target is "< 4": 4.0 does not pass
});
test('rounds are 00 04 08 12 16 20 Thai time', () => {
  const at = (h: number, m = 0) => Date.UTC(2026, 11, 26, h - 7, m);
  assert.equal(slotOf(at(8, 0), 420), at(8)); assert.equal(slotOf(at(11, 59), 420), at(8)); assert.equal(slotOf(at(0, 1), 420), at(0));
  assert.deepEqual([0, 4, 8, 12, 16, 20].map((h) => isDay(at(h), 420, DEFAULTS)), [false, false, true, true, true, false]);
});
test('thinning keeps the peak and the hole', () => {
  const s = line(...rep(3, 1000)); s[500].v = 12; s[700].v = null;
  const t = thin(s, 200);
  assert.ok(t.length <= 320); assert.ok(t.some((x) => x.v === 12)); assert.ok(t.some((x) => x.v === null));
});
test('targets of the owner: Chill < 4, Ante < 10, CSR3 < 10', () => {
  assert.deepEqual(DEFAULTS.rooms.map((r) => r.target), [4, 4, 4, 4, 4, 10, 10]);
});
test('texts of the form', () => {
  assert.deepEqual(textsFor('defrost', 'Chill2', DEFAULTS), { result: 'Pass', cause: 'Defrost', remark: 'Chill2 — ช่วง Defrost' });
  assert.equal(textsFor('real', 'Chill2', DEFAULTS).result, 'Not Pass');
  assert.equal(textsFor('nodata', 'Chill2', DEFAULTS).result, null);
});
test('device of a room: only when there is one answer', () => {
  const r: Room = { key: 'chill2', name: 'Chill2', kind: 'chill', target: 4, deviceId: null, deviceName: null };
  assert.ok(nameHas('F3 CHILLER-2', 'Chill2')); assert.ok(!nameHas('Chill 20', 'Chill2')); assert.ok(!nameHas('Chill 12', 'Chill2')); assert.ok(nameHas('ANTE 1B', 'Ante 1B'));
  assert.equal(matchDevice(r, [{ id: 1, name: 'Chill 2' }, { id: 2, name: 'Chill 3' }]).deviceId, 1);
  assert.equal(matchDevice(r, [{ id: 1, name: 'Chill 2 A' }, { id: 2, name: 'Chill 2 B' }]).deviceId, null);
  assert.equal(matchDevice(r, [{ id: 1, name: 'Chill 2 A' }, { id: 2, name: 'Chill 2 B', layoutRoom: 'CHILL 2' }]).deviceId, 2);
  assert.equal(matchDevice({ ...r, deviceId: 1, deviceName: 'Chill 2' }, [{ id: 1, name: 'Freezer' }]).deviceId, null);
});
