// Small changes to the finished model without Blender (node only). Each command writes server/assets/layout3d/layout.bin.gz again.
//   node edit.mjs info                               rooms, colours (materials) and movable things (groups)
//   node edit.mjs group retort                       where every copy of a group stands (part of the name is enough)
//   node edit.mjs color floor-paint "#2B5C94" [0.5]  colour of a material [roughness 0..1]
//   node edit.mjs room "NOMA" "NOMA 2"               name of a room
//   node edit.mjs move store4 12 1.5 0 0             copy 12 of a group by dx dy dz metres
//   node edit.mjs hide store4 12                     take copy 12 away
// A change made here is lost at the next build.sh pack: make it in scene/*.py too when it must stay.
import fs from 'node:fs'; import zlib from 'node:zlib'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
export function open(raw) {
  const n = raw.readUInt32LE(4); if (raw.toString('latin1', 0, 4) !== 'LAY1') throw new Error('not a layout.bin');
  const h = JSON.parse(raw.toString('utf8', 8, 8 + n)), body = Buffer.from(raw.subarray(8 + n));
  const T = { f4: Float32Array, i4: Int32Array };
  return { h, body, view: (k) => { const [o, t, c] = h.views[k]; return new T[t](body.buffer, body.byteOffset + o, c); } };
}
export function save({ h, body }) { let j = Buffer.from(JSON.stringify(h)); j = Buffer.concat([j, Buffer.alloc((4 - (j.length + 8) % 4) % 4, 32)]); const a = Buffer.alloc(8); a.write('LAY1', 'latin1'); a.writeUInt32LE(j.length, 4); return Buffer.concat([a, j, body]); }
const lin = (c) => (c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4), srgb = (c) => (c <= .0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - .055);
const hex = (c) => '#' + c.map((x) => Math.round(srgb(x) * 255).toString(16).padStart(2, '0')).join('');
const one = (list, name, key) => { const i = list.findIndex((x) => x[key] === name); if (i < 0) throw new Error(`not found: ${name} (see: node edit.mjs info)`); return i; };
export function run(m, [cmd, ...a]) {
  const { h } = m, copy = () => { const g = one(h.groups, a[0], 'name'), i = Number(a[1]); if (!(i >= 0 && i < h.groups[g].c)) throw new Error(`${a[0]} has copies 0..${h.groups[g].c - 1}`); return [m.view(`g${g}.m`), i * 12]; };
  if (cmd === 'info') { console.log('ROOMS (x0 y0 x1 y1, metres)'); h.rooms.forEach((r) => console.log(' ', r[0], r.slice(1).join(' '))); console.log('MATERIALS'); console.log(' ', h.mats.map((x) => `${x.n} ${hex(x.c)}`).join(' · ')); console.log('GROUPS (copies)'); console.log(' ', h.groups.map((g) => `${g.name} ×${g.c}`).join(' · ')); return false; }
  if (cmd === 'group') { h.groups.forEach((g, k) => { if (!g.name.includes(a[0])) return; const v = m.view(`g${k}.m`); console.log(g.name); for (let i = 0; i < g.c; i++) console.log(`  ${i}: x ${v[i * 12 + 3].toFixed(2)} y ${v[i * 12 + 7].toFixed(2)} z ${v[i * 12 + 11].toFixed(2)}`); }); return false; }
  if (cmd === 'color') { const x = h.mats[one(h.mats, a[0], 'n')]; if (!/^#[0-9a-f]{6}$/i.test(a[1] ?? '')) throw new Error('colour as #rrggbb'); x.c = [1, 3, 5].map((k) => +lin(parseInt(a[1].slice(k, k + 2), 16) / 255).toFixed(4)); if (a[2] !== undefined) x.r = Number(a[2]); return true; }
  if (cmd === 'room') { if (!a[1]) throw new Error('new name?'); h.rooms[one(h.rooms, a[0], 0)][0] = a[1]; return true; }
  if (cmd === 'move') { const [v, o] = copy(), d = a.slice(2, 5).map(Number); if (d.length < 3 || d.some(Number.isNaN)) throw new Error('dx dy dz in metres'); d.forEach((x, k) => { v[o + 3 + k * 4] += x; }); return true; }
  if (cmd === 'hide') { const [v, o] = copy(); for (const k of [0, 1, 2, 4, 5, 6, 8, 9, 10]) v[o + k] = 0; v[o + 11] = -50; return true; }
  throw new Error('commands: info | group | color | room | move | hide  (see the top of this file)');
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const f = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../server/assets/layout3d/layout.bin.gz');
  try { const m = open(zlib.gunzipSync(fs.readFileSync(f))); if (run(m, process.argv.slice(2))) { fs.writeFileSync(f, zlib.gzipSync(save(m), { level: 9 })); console.log('saved — raise FILES_VERSION in LayoutBody.tsx and build the client'); } } catch (e) { console.error(e.message); process.exitCode = 1; }
}
