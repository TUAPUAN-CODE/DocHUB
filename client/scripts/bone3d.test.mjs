// node --test scripts/bone3d.test.mjs   (Node 22.18+ runs the .ts file as it is)
// The skeleton drawn without WebGL (src/components/dashboard/bone3d/cpu.ts) with the real files of public/bone3d and a plain picture (white, or the grey of bone in shade).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCpuPainter, A0, D } from '../src/components/dashboard/bone3d/cpu.ts';
import { glowTable } from '../src/components/dashboard/bone3d/glow.ts';
import { partSize } from '../src/components/dashboard/bone3d/parts.ts';
import { fishAt, fitFish, settle } from '../src/components/dashboard/bone3d/fit.ts';

const at = (p) => new URL(p, import.meta.url);
const open = (f) => { const b = readFileSync(at(`../public/bone3d/${f}`)), a = b.buffer.slice(b.byteOffset, b.byteOffset + b.length), len = new DataView(a).getUint32(0, true); return { a, o: 4 + len, head: JSON.parse(new TextDecoder().decode(new Uint8Array(a, 4, len))) }; };
const { a, o, head } = open('tuna.bin'), lite = open('tuna-lite.bin'), n = head.n, idx = new Uint16Array(lite.a, lite.o);
const pos = new Int16Array(a, o, n * 4), nrm = new Int8Array(a, o + n * 8, n * 4), points = { n, pivot: head.pivot, farShift: head.farShift, pos, nrm, uv: new Uint16Array(a, o + n * 12, n * 2), glow: glowTable(n, pos, nrm, idx, lite.head.draw) };
const painter = (colour = 0xffffffff, draw = lite.head.draw) => createCpuPainter(points, idx, draw, new Uint32Array(256 * 128).fill(colour), 256, 128), SHADE = 0xff6e6e6e;

const RED = [2, .5, .375]; // as bright as white: x .35 + .45 + .2 = 1
const W = 610, H = 300, s = Math.sin(A0), c = Math.cos(A0), still = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const shot = (more = {}) => ({ w: W * 2, h: H * 2, from: 0, to: H * 2, t: 2, amp: 1, turn: 0, near: 0, cam: [D * s, 0, D * c], view: [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, -D], fx: 100 * D, fy: 100 * D, sun: [0, 1], fins: [still, still, still, still], heat: Array(11).fill(0), tint: Array.from({ length: 11 }, () => RED), hotK: 0, edge: 0, ...more });
const paint = (p, sh) => { const r = (sh.to - sh.from) / 2, out = new Uint32Array(W * r), ids = new Uint8Array((W >> 1) * (r >> 1)); p.paint(sh, out, ids); return { out, ids }; };

test('the reduced triangles only use points of the model', () => { assert.ok(idx.every((i) => i < n)); assert.equal(Object.values(lite.head.draw).reduce((t, [, k]) => t + k, 0), idx.length); });

test('the whole fish is on the picture and every counted part can be found', () => {
  const { out, ids } = paint(painter(), shot()); let solid = 0, edge = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (out[y * W + x] >>> 24) { solid++; if (x < 2 || y < 2 || x > W - 3 || y > H - 3) edge++; }
  assert.ok(solid > W * H * .12 && solid < W * H * .5, `${solid} px`); assert.equal(edge, 0);
  for (let part = 1; part <= 10; part++) assert.ok(ids.includes(part + 1), `No.${part}`);
});

test('there is only water between the spines at the red light and under the second dorsal fin (dark patches and a clear sheet of the first model, asked to go 2026-12)', () => {
  const rest = shot({ amp: 0 }), white = createCpuPainter(points, new Uint16Array(a, o + n * 16, head.i), head.draw, new Uint32Array(256 * 128).fill(0xffffffff), 256, 128), px = (u, v) => Math.round((v - 390) / 2 + H / 2) * W + Math.round((u - 685) / 2 + W / 2);
  for (const [name, p] of [['all triangles', white], ['the reduced ones', painter()]]) {
    const { out } = paint(p, rest);
    for (const [u, v] of [[913, 352], [938, 350], [960, 354], [979, 359], [911, 399], [937, 403], [958, 401], [752, 288], [772, 303], [775, 278]]) assert.equal(out[px(u, v)] >>> 24, 0, `${name}: something at ${u}, ${v} of the picture`);
    assert.equal(out[px(960, 382)] >>> 24, 255, `${name}: the back bone itself`);
  }
});

test('bands put together are the same picture as one piece, also when the bands move', () => {
  const one = paint(painter(), shot()), [p, q] = [painter(), painter()];
  for (const cut of [300, 220, 412]) {
    const u = paint(p, shot({ to: cut })), v = paint(q, shot({ from: cut }));
    assert.deepEqual([...u.out, ...v.out], [...one.out]); assert.deepEqual([...u.ids, ...v.ids], [...one.ids]);
  }
});

const heat = (n) => Array.from({ length: 11 }, (_, i) => +(i === n)), bright = (v) => (v & 255) * .35 + (v >> 8 & 255) * .45 + (v >> 16 & 255) * .2, red = (v) => (v & 255) / ((v & 255) + (v >> 8 & 255) + (v >> 16 & 255) + .01);
/** every second px of every second row: its part number + 1 and its px */
const each = (ids, see) => { for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) see(ids[(y >> 1) * (W >> 1) + (x >> 1)], y * W + x); };

test('the part that is pointed at is lit in its colour: full in the shade, nearly white where the bone is bright. The others keep their colour and step back a little', () => {
  const p = painter(SHADE), plain = paint(p, shot()), white = painter();
  for (let n = 1; n <= 10; n++) {
    const { out, ids } = paint(p, shot({ heat: heat(n), hotK: 1 })), own = [0, 0, 0, 0], rest = [0, 0, 0, 0];
    each(ids, (id, i) => { if (id < 2 || id > 15) return; const k = id === n + 1 ? own : rest; k[0] += bright(out[i]); k[1] += bright(plain.out[i]); k[2] += red(out[i]); k[3]++; });
    const [lit, dim] = [own, rest].map((k) => k[0] / k[1]), [colour, bone] = [own, rest].map((k) => k[2] / k[3]);
    assert.ok(lit > 1 && lit > dim * 1.12, `No.${n}: ${lit} / others ${dim}`); assert.ok(dim > .8 && dim < .95, `No.${n}: others ${dim}`); assert.ok(colour > .42 && bone < .37, `No.${n}: colour ${colour}, others ${bone}`);
    let pale = 0, m = 0; const w = paint(white, shot({ heat: heat(n), hotK: 1 })); each(w.ids, (id, i) => { if (id === n + 1 && bright(w.out[i]) > 225) { pale += red(w.out[i]); m++; } }); if (m > 20) assert.ok(pale / m < colour - .04, `No.${n}: bright bone ${pale / m}`);
  }
});

test('the light of a part is softer towards its tips and a little of it falls on the bones beside it, never on far ones', () => {
  const own = Array.from({ length: 11 }, () => [255, 0]), beside = Array.from({ length: 11 }, () => new Set());
  for (let i = 0; i < n; i++) { const [g, k, a, b] = points.glow.subarray(i * 4, i * 4 + 4), part = nrm[i * 4 + 3] & 15; own[part] = [Math.min(own[part][0], g), Math.max(own[part][1], g)]; assert.ok(a <= 62 && b <= a, `${a} ${b}`); if (a) { assert.notEqual(k & 15, part); beside[part].add(k & 15); } if (b) { assert.notEqual(k >> 4, part); beside[part].add(k >> 4); } }
  assert.deepEqual(own[0], [0, 0]); for (let k = 1; k <= 10; k++) assert.ok(own[k][0] >= 107 && own[k][1] === 255, `No.${k}: ${own[k]}`);
  assert.ok(beside[10].has(1) && beside[10].has(3) && beside[1].has(10)); assert.ok(!beside[8].has(7) && !beside[7].has(8) && !beside[9].has(5));
});

test('the breast fin on the side of the viewer covers the light of the ribs behind it, from both sides', () => {
  const p = painter(SHADE), bare = painter(SHADE, { ...lite.head.draw, fin: [0, 0] });
  for (const near of [0, 1]) {
    const k = near ? -1 : 1, look = shot({ near, cam: [D * s, 0, D * c * k], view: [c * k, 0, -s, 0, 0, 1, 0, 0, s, 0, c * k, -D], sun: [0, k], heat: heat(3), hotK: 1 }), free = paint(bare, look), full = paint(p, look); let m = 0, r0 = 0, r1 = 0;
    each(full.ids, (id, i) => { if (id === 1 && free.ids[(i / W >> 1) * (W >> 1) + (i % W >> 1)] === 4) { m++; r0 += red(free.out[i]); r1 += red(full.out[i]); } });
    assert.ok(m > 100, `${m} px of ribs behind the fin`); assert.ok(r0 / m > .43 && r1 / m < .39, `side ${near}: without the fin ${r0 / m}, with it ${r1 / m}`);
  }
});

test('the same painter gives the same picture again (nothing is left from the picture before)', () => {
  const p = painter(), first = paint(p, shot()); paint(p, shot({ t: 9, heat: heat(4), hotK: 1 })); assert.deepEqual([...paint(p, shot()).out], [...first.out]);
});

test('the size of a part is read from the column name, decimals too', () => {
  assert.deepEqual(['No.2 ก้างข้างลำตัว 1-2 cm', 'No.3 ก้างท้อง >2 cm', 'No.2 ก้างข้างลำตัว <1.25 cm', 'No.3 ก้างท้อง >1.25 cm', 'No.4 ก้างลูกครีบ'].map(partSize), ['1-2 cm', '>2 cm', '<1.25 cm', '>1.25 cm', '']);
});

const box = (id, type, y, h, x = 24, w = 1232, style) => ({ id, type, x, y, w, h, z: 1, style, config: {} }), page = [box('date', 'slicer', 14, 96), box('sum', 'card', 122, 100), box('fish', 'bone3d', 234, 800), box('bars', 'bar', 1046, 380), box('table', 'table', 1438, 500)];
const at_ = (ws, id) => ws.find((w) => w.id === id);

test('viewing: the fish with its ten cards is never higher than the window, what is under it moves up by the same amount', () => {
  for (const seen of [450, 500, 590, 640, 700]) { // the window without the filters: one scroll shows all of the fish
    const { widgets, cut } = fitFish(page, seen), fish = at_(widgets, 'fish'); assert.ok(fish.h <= seen - 12 && fish.h >= 420, `${seen}: ${fish.h}`); assert.equal(cut, 800 - fish.h);
    assert.deepEqual([at_(widgets, 'date').y, at_(widgets, 'sum').y, fish.y, at_(widgets, 'bars').y, at_(widgets, 'table').y], [14, 122, 234, 1046 - cut, 1438 - cut]);
  }
  for (const seen of [715, 760, 900]) { const fish = at_(fitFish(page, seen).widgets, 'fish'); assert.ok(fish.y + fish.h <= seen && fish.h >= 470, `${seen}: filters, totals and fish together`); }
  assert.equal(at_(fitFish(page, 300).widgets, 'fish').h, 420); // a very low window: still readable
  assert.equal(at_(page, 'fish').h, 800); // the saved layout is not touched
});

test('full screen: the fish gets the whole window, unless it is as large as the width allows and filters and totals fit in as well', () => {
  for (const seen of [700, 720, 726, 800, 850]) { const { widgets } = fitFish(page, seen, true), fish = at_(widgets, 'fish'); assert.equal(fish.h, Math.min(800, seen - 12), `${seen}`); const there = at_(fitFish(page, seen).widgets, 'fish').h; assert.ok(seen > 710 ? fish.h > there : fish.h === there, `${seen}: ${fish.h}, on the page ${there}`); }
  for (const seen of [900, 960, 1024]) { const fish = at_(fitFish(page, seen, true).widgets, 'fish'); assert.ok(fish.y + fish.h <= seen && fish.h >= 660, `${seen}: ${fish.h}`); } // 4:3, 5:4: all on one screen and the fish as wide as the window
  assert.deepEqual(fitFish(page, 1100, true), { widgets: page, cut: 0 });
});

test('full screen opens at the fish; at the top of the page where filters and totals share the window with it', () => {
  const zoom = .992, low = at_(fitFish(page, Math.round(720 / zoom), true).widgets, 'fish'), to = fishAt(low, zoom, 720);
  assert.ok(to > 220 && to < 232, `${to}`); assert.ok(low.y * zoom >= to && (low.y + low.h) * zoom <= to + 720); // fish and cards, nothing cut off
  assert.equal(fishAt(at_(fitFish(page, 1032, true).widgets, 'fish'), zoom, 1024), 0); assert.equal(fishAt(undefined, zoom, 720), null);
});

test('the made size stays: window high enough, not measured yet, no fish, a widget beside the fish', () => {
  const beside = [...page, box('note', 'text', 300, 60, 1270, 200)];
  for (const [ws, seen] of [[page, 1100], [page, 0], [page.filter((w) => w.id !== 'fish'), 500], [beside, 500]]) { const r = fitFish(ws, seen); assert.equal(r.widgets, ws); assert.equal(r.cut, 0); }
  assert.ok(fitFish([...page, box('off', 'text', 300, 60, 1270, 200, { hidden: true })], 500).cut > 0); // a hidden one is no neighbour
});

test('a scroll that stops close to the fish goes the last bit, one that leaves it does not', () => {
  const zoom = .9, height = 533, fish = at_(fitFish(page, Math.round(height / zoom)).widgets, 'fish'), to = settle(0, 180, fish, zoom, height);
  assert.ok(to > 195 && to < 210, `${to}`); assert.ok(fish.y * zoom >= to && (fish.y + fish.h) * zoom <= to + height); // all of it is in the window there
  assert.equal(settle(0, 100, fish, zoom, height), null); assert.equal(settle(to, to + 50, fish, zoom, height), null); assert.equal(settle(0, to, fish, zoom, height), null); // far away, leaving, there
  assert.equal(settle(600, to + 40, fish, zoom, height), to); assert.equal(settle(0, to + 40, fish, zoom, height), to); // from below, and past it
  assert.equal(settle(0, 180, { ...fish, h: 300 }, zoom, height), null); assert.equal(settle(0, 180, undefined, zoom, height), null);
});
