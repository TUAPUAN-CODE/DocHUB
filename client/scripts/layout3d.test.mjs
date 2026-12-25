import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { open, run, save } from '../../scripts/layout3d/edit.mjs';

const dir = new URL('../../server/assets/layout3d/', import.meta.url), raw = zlib.gunzipSync(fs.readFileSync(new URL('layout.bin.gz', dir)));
test('the factory model file is whole', () => {
  const { h, body } = open(raw), size = { u1: 1, i1: 1, u2: 2, i2: 2, i4: 4, f4: 4 };
  assert.ok(h.rooms.length >= 45); assert.equal(new Set(h.rooms.map((r) => r[0])).size, h.rooms.length, 'room names are unique');
  for (const [n, a, b, c, d] of h.rooms) assert.ok(n && c > a && d > b, n);
  for (const [k, [o, t, n]] of Object.entries(h.views)) assert.ok(o % size[t] === 0 && o + n * size[t] <= body.length, k);
  h.groups.forEach((g, i) => assert.equal(h.views[`g${i}.m`][2], g.c * 12, g.name));
  assert.equal(h.views.ppl[2], h.people * 8); assert.equal(h.views['vat.p'][2], h.vat.frames * h.vat.verts * 3);
  for (const f of ['floor.webp', 'floor-m.webp', 'signs.webp', 'steam.webp', 'still.webp']) assert.equal(fs.readFileSync(new URL(f, dir)).toString('latin1', 8, 12), 'WEBP', f);
});
test('edit.mjs changes only what it is asked to', () => {
  const m = open(raw), g = m.h.groups[0], x = m.view('g0.m')[3], room = m.h.rooms[0][0];
  run(m, ['move', g.name, '0', '1.5', '0', '0']); run(m, ['room', room, 'ห้องทดสอบ']); run(m, ['color', m.h.mats[0].n, '#ffffff']);
  const n = open(save(m)); assert.equal(n.view('g0.m')[3], Math.fround(x + 1.5)); assert.equal(n.h.rooms[0][0], 'ห้องทดสอบ'); assert.deepEqual(n.h.mats[0].c, [1, 1, 1]); assert.equal(n.body.length, m.body.length);
  assert.throws(() => run(n, ['move', g.name, '99999', '0', '0', '0'])); assert.throws(() => run(n, ['room', 'ไม่มีห้องนี้', 'x']));
});
test('the film for browsers without WebGL2 is whole and has the rooms of the model', () => {
  const b = fs.readFileSync(new URL('film.bin', dir)), n = b.readUInt32LE(4), h = JSON.parse(b.toString('utf8', 8, 8 + n)); assert.equal(b.toString('latin1', 0, 4), 'FLM1');
  assert.deepEqual(h.rooms, open(raw).h.rooms, 'run client/scripts/layout3d/film.cjs again after a change of the model'); assert.equal(h.small.length, h.n0 + 2 * h.n + 1); assert.equal(h.big.length, 3);
  for (const [o, l] of [...h.big, ...h.small]) { assert.equal(b.toString('latin1', 8 + n + o + 8, 8 + n + o + 12), 'WEBP'); assert.ok(8 + n + o + l <= b.length); }
});
