// node --test scripts/tour.test.mjs   (Node 22.18+ runs the .ts file as it is)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Tour, tourView } from '../src/components/dashboard/layout3d/tour.ts';

const S = [{ x: 96, y: 33, z: 0, az: -3, el: 1.55, d: 860 }, { x: 96, y: 39, z: 0, az: -1, el: .84, d: 430 }, { x: 14, y: -8, z: 0, az: 0, el: .95, d: 120 }];
const run = (t, now, s, held = false) => { for (let i = 0; i < s * 60; i++) t.step(1 / 60, now += 1000 / 60, held); return now; };
test('the camera stands exactly at each place and never jumps between them', () => {
  for (const i of [0, 1, 2]) for (const k of ['x', 'y', 'az', 'el', 'd']) assert.ok(Math.abs(tourView(i, S)[k] - S[i][k]) < 1e-9, `${i} ${k}`);
  let a = tourView(0, S);
  for (let p = .01; p <= 2; p += .01) { const b = tourView(p, S); assert.ok(Math.abs(b.az - a.az) < .06 && Math.abs(b.el - a.el) < .05 && Math.abs(Math.log(b.d / a.d)) < .06 && b.el > .15, `p ${p}`); a = b; }
});
test('one notch of the wheel goes to the next place and back, a long flick does not skip one', () => {
  const t = new Tour(0); let now = 1000;
  t.push(.2, now); now = run(t, now, 5); assert.equal(t.p, 1); assert.ok(t.resting);
  for (let i = 0; i < 40; i++) { t.push(.1, now += 16); t.step(1 / 60, now, false); } now = run(t, now, 5); assert.equal(t.p, 2);
  t.push(-.2, now); now = run(t, now, 5); assert.equal(t.p, 1);
  for (let i = 0; i < 40; i++) { t.push(-.1, now += 16); t.step(1 / 60, now, false); } now = run(t, now, 5); assert.equal(t.p, 0);
  for (let i = 0; i < 40; i++) { t.push(.1, now += 16); t.step(1 / 60, now, false); } run(t, now, 5); assert.equal(t.p, 1);
});
test('a finger that moves a little goes back, one that holds stays where it is', () => {
  const t = new Tour(1); let now = 1000;
  t.push(.4, now); now = run(t, now, 2, true); assert.ok(Math.abs(t.p - 1.4) < .01); now = run(t, now, 5); assert.equal(t.p, 2);
  t.push(-.04, now); run(t, now, 5); assert.equal(t.p, 2);
});
