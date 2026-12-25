/** Reads layout.bin (made by scripts/layout3d/pack2.py): "LAY1", header length, JSON header, then the arrays named in header.views. */
export interface MeshInfo { n: number; t: number; lo: number[]; s: number[]; small?: number; name?: string; c?: number; size?: number }
export interface LayoutHeader {
  v: number; mats: { n: string; c: number[]; r: number; m: number; e: number }[]; static: MeshInfo[]; groups: MeshInfo[];
  routes: [number, number[][]][]; vat: { frames: number; verts: number; clips: [string, number, number][] };
  movers: number; people: number; lmap: [number, number, number]; rz: number; rooms: [string, number, number, number, number][]; views: Record<string, [number, string, number]>;
}
const TYPES = { u1: Uint8Array, i1: Int8Array, u2: Uint16Array, i2: Int16Array, i4: Int32Array, f4: Float32Array } as const;

export function openLayout(buf: ArrayBuffer) {
  if (new TextDecoder().decode(new Uint8Array(buf, 0, 4)) !== 'LAY1') throw new Error('layout.bin: unknown format');
  const hl = new Uint32Array(buf, 4, 1)[0], h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hl))) as LayoutHeader, base = 8 + hl;
  const arr = <T>(name: string): T => { const [o, t, n] = h.views[name]; return new TYPES[t as keyof typeof TYPES](buf, base + o, n) as unknown as T; };
  /** positions: differences between neighbours (zigzag, low bytes then high bytes); indices: distance to the highest vertex so far */
  const mesh = (name: string, m: MeshInfo) => {
    const n = m.n, p = arr<Uint8Array>(`${name}.p`), a = arr<Uint8Array>(`${name}.a`), i = arr<Uint8Array>(`${name}.i`);
    const pos = new Uint16Array(n * 4), at = new Uint8Array(n * 4), idx = n < 65536 ? new Uint16Array(m.t) : new Uint32Array(m.t);
    for (let c = 0; c < 3; c++) { let v = 0; for (let k = 0, o = c * n; k < n; k++, o++) { const z = p[o] | (p[o + 3 * n] << 8); v = (v + ((z >>> 1) ^ -(z & 1))) & 65535; pos[k * 4 + c] = v; } }
    for (let c = 0; c < 4; c++) for (let k = 0, o = c * n; k < n; k++) at[k * 4 + c] = a[o + k];
    let top = 0; for (let k = 0; k < m.t; k++) { const v = top - (i[k] | (i[k + m.t] << 8)); idx[k] = v; if (v === top) top++; }
    return { pos, at, idx };
  };
  return { h, arr, mesh };
}
export type Layout = ReturnType<typeof openLayout>;
