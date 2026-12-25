// node --test scripts/tour.test.mjs   (Node 22.18+ runs the .ts file as it is)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clipPlace, CLIPS, ClipTour, Tour, tourView } from '../src/components/dashboard/layout3d/tour.ts';

const S = [{ x: 96, y: 33, z: 0, az: -3, el: 1.55, d: 860 }, { x: 96, y: 39, z: 0, az: -1, el: .84, d: 430 }, { x: 14, y: -8, z: 0, az: 0, el: .95, d: 120 }];
const run = (t, now, s, held = false) => { for (let i = 0; i < s * 60; i++) t.step(1 / 60, now += 1000 / 60, held); return now; };
test('the camera stands exactly at each place and never jumps between them', () => {
  for (const i of [0, 1, 2]) for (const k of ['x', 'y', 'az', 'el', 'd']) assert.ok(Math.abs(tourView(i, S)[k] - S[i][k]) < 1e-9, `${i} ${k}`);
  let a = tourView(0, S);
  for (let p = .01; p <= 2; p += .01) { const b = tourView(p, S); assert.ok(Math.abs(b.az - a.az) < .06 && Math.abs(b.el - a.el) < .05 && Math.abs(Math.log(b.d / a.d)) < .06 && b.el > .15, `p ${p}`); a = b; }
});
test('one notch of the wheel goes to the next place and back, a long flick does not skip one', () => {
  const t = new Tour(0); let now = 1000;
  t.push(.2, now); now = run(t, now, 6); assert.equal(t.p, 1); assert.ok(t.resting);
  for (let i = 0; i < 40; i++) { t.push(.1, now += 16); t.step(1 / 60, now, false); } now = run(t, now, 6); assert.equal(t.p, 2);
  t.push(-.2, now); now = run(t, now, 6); assert.equal(t.p, 1);
  for (let i = 0; i < 40; i++) { t.push(-.1, now += 16); t.step(1 / 60, now, false); } now = run(t, now, 6); assert.equal(t.p, 0);
  for (let i = 0; i < 40; i++) { t.push(.1, now += 16); t.step(1 / 60, now, false); } run(t, now, 6); assert.equal(t.p, 1);
});
test('a finger that moves a little goes back, one that holds stays where it is', () => {
  const t = new Tour(1); let now = 1000;
  t.push(.4, now); now = run(t, now, 2, true); assert.ok(Math.abs(t.p - 1.4) < .01); now = run(t, now, 6); assert.equal(t.p, 2);
  t.push(-.04, now); run(t, now, 6); assert.equal(t.p, 2);
});

/** a video that plays exactly */
const deck = () => { const d = { c: null, t: 0, r: 1, log: [], off: new Set(), ready: (c) => !d.off.has(c), play: (c, at) => { d.c = c; d.t = at; d.r = 1; d.log.push(c); }, time: () => Math.min(d.t, CLIPS[d.c][2]), rate: (r) => { d.r = r; }, rest: (p) => { d.at = p; } }; return d; };
const watch = (t, d, s) => { let far = 0, p = t.p; for (let i = 0; i < s * 60; i++) { d.t += d.r / 60; t.step(1 / 60); far = Math.max(far, Math.abs(t.p - p)); p = t.p; } return far; };
test('the clips begin and end at the places, move evenly, and the way back is the same way', () => {
  for (const [c, [a, b, s]] of Object.entries(CLIPS)) { assert.ok(Math.abs(clipPlace(c, 0) - a) < 1e-9 && Math.abs(clipPlace(c, s) - b) < 1e-9, c); let q = a; for (let t = 0; t <= s; t += 1 / 60) { const p = clipPlace(c, t); assert.ok((p - q) * (b - a) >= -1e-12 && Math.abs(p - q) < .014, `${c} ${t}`); q = p; } }
  for (let t = 0; t <= 3; t += .1) assert.ok(Math.abs(clipPlace('b', t) - clipPlace('b-up', 3 - t)) < 1e-9);
});
test('clips: opens from space, one movement is one place, turning round on the way, the buttons', () => {
  const d = deck(), t = new ClipTour(-1, d); watch(t, d, 9.2); assert.equal(t.p, 0); assert.ok(t.resting); assert.equal(d.at, 0); let now = 1000;
  for (let i = 0; i < 40; i++) t.push(.1, now += 16); watch(t, d, 4); assert.equal(t.p, 1);
  t.push(.2, now += 400); watch(t, d, 1.5); t.push(-.2, now += 1500); assert.ok(watch(t, d, 4) < .02, 'no jump'); assert.equal(t.p, 1); assert.deepEqual(d.log, ['in', 'a', 'b', 'b-up']);
  t.go(0); watch(t, d, 4); t.go(2); watch(t, d, 6); assert.equal(t.p, 2); t.push(.2, now += 9000); watch(t, d, 1); assert.equal(t.p, 2);
});
test('clips: without the video, or without movement, it goes straight to the place', () => {
  const d = deck(); d.off.add('a'); const t = new ClipTour(0, d); t.go(1); watch(t, d, 7); assert.equal(t.p, 1); const s = new ClipTour(-1, deck(), true); assert.equal(s.p, 0); s.go(2); s.step(1 / 60); assert.equal(s.p, 2);
});
