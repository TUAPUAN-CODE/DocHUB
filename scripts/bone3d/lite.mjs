// node scripts/bone3d/lite.mjs   (npm i --no-save meshoptimizer; MESHOPT=<folder with node_modules> when it is installed elsewhere)
// tuna-lite.bin: the same points as tuna.bin with about 35 % of the triangles, for the fish that the processor draws
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { MeshoptSimplifier: S } = createRequire((process.env.MESHOPT ?? process.cwd()) + '/x.js')('meshoptimizer'); await S.ready;
const at = (f) => new URL(`../../client/public/bone3d/${f}`, import.meta.url), b = readFileSync(at('tuna.bin')), a = b.buffer.slice(b.byteOffset, b.byteOffset + b.length), len = new DataView(a).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(a, 4, len))), n = head.n, o = 4 + len;
const P = new Int16Array(a, o, n * 4), N = new Int8Array(a, o + n * 8, n * 4), I = new Uint16Array(a, o + n * 16, head.i), pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3);
for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { pos[i * 3 + k] = P[i * 4 + k] / 3200; nrm[i * 3 + k] = N[i * 4 + k] / 127; }
const draw = {}, out = []; let off = 0;
for (const [k, [from, count]] of Object.entries(head.draw)) {
  const idx = new Uint32Array(I.subarray(from, from + count)), r = count ? S.simplifyWithAttributes(idx, pos, 3, nrm, 3, [.25, .25, .25], null, Math.floor(count * .35 / 3) * 3, .02, ['ErrorAbsolute'])[0] : idx;
  draw[k] = [off, r.length]; off += r.length; out.push(...r);
}
let h = JSON.stringify({ draw }); while ((h.length) % 4) h += ' ';
const w = Buffer.alloc(4 + h.length + out.length * 2); w.writeUInt32LE(h.length, 0); w.write(h, 4); new Uint16Array(w.buffer, w.byteOffset + 4 + h.length, out.length).set(out); writeFileSync(at('tuna-lite.bin'), w);
console.log(head.i / 3, '->', out.length / 3, draw);
