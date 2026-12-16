import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRftMessage, DEFAULT_ALERT, isDue, localParts, previousDay } from './alert';

test('local date / hour and the day before', () => {
  assert.deepEqual(localParts(new Date('2026-12-16T01:30:00Z'), 420), { date: '2026-12-16', hour: 8 });
  assert.deepEqual(localParts(new Date('2026-12-15T20:00:00Z'), 420), { date: '2026-12-16', hour: 3 });
  assert.equal(previousDay('2026-12-01'), '2026-11-30');
  assert.equal(previousDay('2027-01-01'), '2026-12-31');
});

test('sent once a day, from the chosen hour, only when switched on with a target', () => {
  const on = { ...DEFAULT_ALERT, enabled: true, targetId: 'C123', hour: 8 };
  assert.equal(isDue(DEFAULT_ALERT, { date: '2026-12-16', hour: 9 }), false);
  assert.equal(isDue(on, { date: '2026-12-16', hour: 7 }), false);
  assert.equal(isDue(on, { date: '2026-12-16', hour: 8 }), true);
  assert.equal(isDue({ ...on, lastSent: '2026-12-16' }, { date: '2026-12-16', hour: 12 }), false);
  assert.equal(isDue({ ...on, lastSent: '2026-12-15' }, { date: '2026-12-16', hour: 12 }), true);
  assert.equal(isDue({ ...on, targetId: '' }, { date: '2026-12-16', hour: 12 }), false);
});

test('message only lists scopes under their limit', () => {
  const rows = [
    { label: 'ITC-SK', rft: 0.9712, limit: 0.97, production: 1000, nrft: 29 },
    { label: 'Spout', rft: 0.95, limit: 0.97, production: 200, nrft: 10 },
  ];
  const text = buildRftMessage('2026-12-15', rows, [{ problem: 'ซีลไม่สนิท', qty: 7 }], 'http://x/rft')!;
  assert.match(text, /Spout: 95\.00%/);
  assert.doesNotMatch(text, /ITC-SK/);
  assert.match(text, /1\. ซีลไม่สนิท — 7/);
  assert.match(text, /15\/12\/2026/);
  assert.equal(buildRftMessage('2026-12-15', [rows[0]], [], null), null);
});
