// node --test scripts/sea.test.mjs   (Node 22.18+ runs the .ts file as it is)
// The sea of the dashboard background (src/components/dashboard/sea/ocean.ts): the waves, and the picture as the processor paints it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSeaPainter, createWaves, SUN, SUN_Y } from '../src/components/dashboard/sea/ocean.ts';

const W = 640, H = 360, view = (more = {}) => ({ w: W, h: H, x: 0, y: 0, s: W, t: 14.5, ...more });
const paint = (p, v) => { const out = new Uint32Array(v.w * v.h); p.paint(v, out); return out; };
const light = (c) => (c & 255) * .3 + (c >> 8 & 255) * .59 + (c >> 16 & 255) * .11;
/** mean of f over a part of the picture (px) */
const mean = (f, x0, x1, y0, y1) => { let v = 0, n = 0; for (let y = Math.round(y0); y < y1; y++) for (let x = Math.round(x0); x < x1; x++, n++) v += f(y * W + x); return v / n; };
const change = (a, b, y0 = 0, y1 = H) => mean((i) => Math.abs(light(a[i]) - light(b[i])), 0, W, y0, y1);

test('the waves are as steep as they are set, and roll on without a jump', () => {
  const w = createWaves(), slope = (s) => { let v = 0; for (const x of s) v += x * x; return v / (s.length / 2); };
  for (const [i, b] of w.bands.entries()) {
    let sum = 0; for (let t = 0; t < 40; t += 4) { w.step(t); assert.ok(b.s.every(Number.isFinite)); sum += slope(b.s) / 10; }
    assert.ok(sum > b.mss * .6 && sum < b.mss * 1.9, `tile ${i}: ${sum} / ${b.mss}`);
    const at = (t) => { w.step(t); return b.s.slice(); }, a = at(3600), next = at(3600 + 1 / 30), later = at(3606), off = (x) => slope(x.map((v, k) => v - a[k])) / slope(a);
    assert.ok(off(next) > 0 && off(next) < [.02, .06, .25][i], `tile ${i}, next picture: ${off(next)}`); assert.ok(off(later) > .5, `tile ${i}, six seconds later: ${off(later)}`);
  }
});

test('the sun stands in the surface, turquoise water lies under it, the deep is dark', () => {
  const out = paint(createSeaPainter(), view()), x = SUN * W, y = SUN_Y * W, l = (i) => light(out[i]);
  assert.ok(out.every((c) => c >>> 24 === 255));
  const sun = mean(l, x - 12, x + 12, y - 8, y + 8), under = mean(l, x - 60, x + 60, H * .55, H * .65), aside = mean(l, 0, 60, H * .55, H * .65), bottom = mean(l, 0, W, H * .94, H);
  assert.ok(sun > 130 && sun > under * 1.4, `sun ${sun}`); assert.ok(under > 55 && under < 150, `under the sun ${under}`); assert.ok(aside < under * .7, `at the side ${aside}`); assert.ok(bottom < 30, `deep ${bottom}`);
  const [r, g, b] = [0, 8, 16].map((k) => mean((i) => out[i] >> k & 255, x - 60, x + 60, H * .55, H * .65)); assert.ok(b > g && g > r * 1.5, `${r} ${g} ${b}`);
  let sky = 0, mirror = 0; for (let i = 0; i < W * H * .3; i++) { const v = l(i); if (v > 150) sky++; else if (v < 90) mirror++; } assert.ok(sky > W * H * .02 && mirror > W * H * .1, `sky ${sky}, mirror ${mirror}`); // seen through in some places, a mirror in the others
});

test('the steepest waves have the colour of water too: no red dots on the surface', () => {
  const p = createSeaPainter(); let red = 0; for (let t = 0; t < 4; t += .1) red += paint(p, view({ t })).subarray(0, W * H / 2).filter((c) => (c & 255) > (c >> 8 & 255) + 25).length; assert.equal(red, 0);
});

test('water and light move: a little from picture to picture, much in a few seconds', () => {
  const p = createSeaPainter(); for (let t = 13.5; t < 14; t += .1) paint(p, view({ t })); const a = paint(p, view({ t: 14 })), b = paint(p, view({ t: 14.033 })); let c = b; for (let t = 14.5; t <= 18; t += .5) c = paint(p, view({ t }));
  const near = change(a, b), far = change(a, c, 0, H * .4), shafts = change(a, c, H * .5, H * .85);
  assert.ok(near > .05 && near < 4, `next picture ${near}`); assert.ok(far > 12, `surface after 4 s ${far}`); assert.ok(shafts > 1.5, `shafts after 4 s ${shafts}`);
});

test('scrolled, the same sea is seen (the page moves a picture along until the next one is ready)', () => {
  const D = 40, a = paint(createSeaPainter(), view()), b = paint(createSeaPainter(), view({ y: -D })); let v = 0; for (let i = 0; i < W * (H - D); i++) v += Math.abs(light(b[i]) - light(a[i + D * W])); v /= W * (H - D); assert.ok(v < 1, `${v}`);
});

test('a phone sees a part of the frame, and past the frame it stays dark', () => {
  const w = 196, h = 424, s = h * .96 / .5625, p = createSeaPainter(), one = paint(p, { w, h, x: -(s - w) * .53, y: 12, s, t: 20 }), low = paint(p, { w, h, x: -(s - w) * .53, y: -s * .75, s, t: 20 });
  assert.ok(one.every((c) => c >>> 24 === 255) && low.every((c) => c >>> 24 === 255)); assert.ok(Math.max(...one.subarray(0, w * 60)) > 0 && Math.max(...[...one.subarray(0, w * 60)].map(light)) > 220); assert.ok(Math.max(...[...low].map(light)) < 40);
});
