// node --test scripts/roomMatch.test.mjs   (Node 22.18+ runs the .ts file as it is)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { suggestRoom } from '../src/components/dashboard/layout3d/roomMatch.ts';

const rooms = ['CSR.3', 'CHILL 2', 'CHILL 3', 'ANTE 1B', 'ROOM 4C', 'STORE (1)', 'STORE (2)'];
test('rooms are suggested from the name of the device, never a near miss', () => {
  for (const [d, r] of [['Chill 2', 'CHILL 2'], ['CHILLER-03', null], ['Chiller 3 Evap 2', 'CHILL 3'], ['CSR 3', 'CSR.3'], ['ante1b probe', 'ANTE 1B'], ['Chill 21', null], ['Chill 6', null], ['Store', null], ['', null]]) assert.equal(suggestRoom(d, rooms), r, d);
});
