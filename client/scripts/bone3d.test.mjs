// node --test scripts/bone3d.test.mjs   (Node 22.18+ runs the .ts file as it is)
// The skeleton drawn without WebGL (src/components/dashboard/bone3d/cpu.ts) with the real files of public/bone3d and a white picture.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCpuPainter, A0, D } from '../src/components/dashboard/bone3d/cpu.ts';
import { partSize } from '../src/components/dashboard/bone3d/parts.ts';

const at = (p) => new URL(p, import.meta.url);
const open = (f) => { const b = readFileSync(at(`../public/bone3d/${f}`)), a = b.buffer.slice(b.byteOffset, b.byteOffset + b.length), len = new DataView(a).getUint32(0, true); return { a, o: 4 + len, head: JSON.parse(new TextDecoder().decode(new Uint8Array(a, 4, len))) }; };
const { a, o, head } = open('tuna.bin'), lite = open('tuna-lite.bin'), n = head.n, idx = new Uint16Array(lite.a, lite.o);
const points = { n, pivot: head.pivot, farShift: head.farShift, pos: new Int16Array(a, o, n * 4), nrm: new Int8Array(a, o + n * 8, n * 4), uv: new Uint16Array(a, o + n * 12, n * 2) };
const painter = () => createCpuPainter(points, idx, lite.head.draw, new Uint32Array(256 * 128).fill(0xffffffff), 256, 128);

const W = 610, H = 300, s = Math.sin(A0), c = Math.cos(A0), still = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const shot = (more = {}) => ({ w: W * 2, h: H * 2, from: 0, to: H * 2, t: 2, amp: 1, turn: 0, near: 0, cam: [D * s, 0, D * c], view: [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, -D], fx: 100 * D, fy: 100 * D, sun: [0, 1], fins: [still, still, still, still], hot: -1, hotK: 0, hotC: [1, 1, 1], edge: 0, ...more });
const paint = (p, sh) => { const r = (sh.to - sh.from) / 2, out = new Uint32Array(W * r), ids = new Uint8Array((W >> 1) * (r >> 1)); p.paint(sh, out, ids); return { out, ids }; };

test('the reduced triangles only use points of the model', () => { assert.ok(idx.every((i) => i < n)); assert.equal(Object.values(lite.head.draw).reduce((t, [, k]) => t + k, 0), idx.length); });

test('the whole fish is on the picture and every counted part can be found', () => {
  const { out, ids } = paint(painter(), shot()); let solid = 0, edge = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (out[y * W + x] >>> 24) { solid++; if (x < 2 || y < 2 || x > W - 3 || y > H - 3) edge++; }
  assert.ok(solid > W * H * .12 && solid < W * H * .5, `${solid} px`); assert.equal(edge, 0);
  for (let part = 1; part <= 10; part++) assert.ok(ids.includes(part + 1), `No.${part}`);
});

test('bands put together are the same picture as one piece, also when the bands move', () => {
  const one = paint(painter(), shot()), [p, q] = [painter(), painter()];
  for (const cut of [300, 220, 412]) {
    const u = paint(p, shot({ to: cut })), v = paint(q, shot({ from: cut }));
    assert.deepEqual([...u.out, ...v.out], [...one.out]); assert.deepEqual([...u.ids, ...v.ids], [...one.ids]);
  }
});

test('the same painter gives the same picture again (nothing is left from the picture before)', () => {
  const p = painter(), first = paint(p, shot()); paint(p, shot({ t: 9, hot: 4, hotK: 1 })); assert.deepEqual([...paint(p, shot()).out], [...first.out]);
});

test('the size of a part is read from the column name, decimals too', () => {
  assert.deepEqual(['No.2 ก้างข้างลำตัว 1-2 cm', 'No.3 ก้างท้อง >2 cm', 'No.2 ก้างข้างลำตัว <1.25 cm', 'No.3 ก้างท้อง >1.25 cm', 'No.4 ก้างลูกครีบ'].map(partSize), ['1-2 cm', '>2 cm', '<1.25 cm', '>1.25 cm', '']);
});
