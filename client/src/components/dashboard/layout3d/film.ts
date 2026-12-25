import { createEye } from './camera';
import type { Room, View } from './model';
import { COLD, tourStops, tourView } from './tour';

/** Whether the browser draws with a graphics card (a slow imitation does not count). localStorage layout3d = 'film' / 'gpu' forces one (support) */
let card: boolean | null = null;
export function hasCard(): boolean {
  let forced: string | null = null; try { forced = localStorage.getItem('layout3d'); } catch { /* not allowed: nothing is forced */ }
  if (forced === 'film') return false; if (forced === 'gpu') return true;
  if (card === null) { const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true }); card = !!gl; gl?.getExtension('WEBGL_lose_context')?.loseContext(); }
  return card;
}

interface Head { w: number; h: number; /** pictures from space to the first place, and from one place to the next */ n0: number; n: number; rooms: Room[]; big: [number, number][]; small: [number, number][] }
export function openFilm(b: ArrayBuffer): { h: Head; at: number } {
  const v = new DataView(b), t = new TextDecoder(); if (t.decode(new Uint8Array(b, 0, 4)) !== 'FLM1') throw new Error('film.bin');
  const n = v.getUint32(4, true); return { h: JSON.parse(t.decode(new Uint8Array(b, 8, n))), at: 8 + n };
}

/**
 * The opening flight for browsers that give no WebGL2 (graphics acceleration off, remote desktop): pictures of the same model along the same camera path
 * (scripts/layout3d/film.cjs). It answers to the same calls as the real scene, so names, values and the choice of a room work; only the camera is not free.
 */
export function createFilmScene(canvas: HTMLCanvasElement, data: ArrayBuffer, onPicture: () => void) {
  const { h, at } = openFilm(data), x = canvas.getContext('2d')!, view: View = { x: 0, y: 0, z: 0, az: 0, el: 1, d: 100 }, eye = createEye(view); eye.size(h.w, h.h);
  const stops = tourStops(eye.frame, h.rooms.filter((r) => COLD.test(r[0]))), have = new Map<number, ImageBitmap>(), busy = new Set<number>();
  const last = h.n0 + 2 * h.n, index = (v: number) => (v < 0 ? (1 + v) * h.n0 : h.n0 + v * h.n);
  let p = -1, before = -1, W = 1, H = 1, dpr = 1, k = 1, ox = 0, oy = 0, hot: Room | null = null, over = false;
  /** pictures 0..n0 + 2n = the way, −1..−3 = the three places in full size; about 25 are kept unpacked */
  const want = (i: number) => {
    if (have.has(i) || busy.has(i) || busy.size > 5) return; const [o, n] = i < 0 ? h.big[-1 - i] : h.small[i]; busy.add(i);
    createImageBitmap(new Blob([new Uint8Array(data, at + o, n)], { type: 'image/webp' })).then((b) => { if (over) { b.close(); return; } have.set(i, b); if (have.size > 28) { const f = index(p), far = [...have.keys()].filter((q) => q >= 0).sort((a, c) => Math.abs(c - f) - Math.abs(a - f))[0]; have.get(far)?.close(); have.delete(far); } onPicture(); }).catch(() => undefined).finally(() => busy.delete(i));
  };
  const film = (v: number) => { before = p; p = v; Object.assign(view, tourView(p, stops)); eye.aim(); };
  film(-1); const edge = Object.assign(document.createElement('canvas'), { width: 14, height: 22 }).getContext('2d')!;
  return {
    view, rooms: h.rooms, film, frame: eye.frame,
    render() {
      const f = Math.round(index(p)), still = Number.isInteger(p) && p >= 0 ? -1 - p : 0, dir = p >= before ? 1 : -1;
      if (still) want(still); for (let q = 0; q < 6; q++) { const i = f + q * dir; if (i >= 0 && i <= last) want(i); } if (still) { want(Math.min(last, f + 1)); want(Math.max(0, f - 1)); }
      let pic = still ? have.get(still) : undefined; for (let q = 0; !pic && q <= last; q++) pic = have.get(f - q * dir) ?? have.get(f + q * dir); if (!pic) pic = [...have.values()][0];
      x.setTransform(dpr, 0, 0, dpr, 0, 0); x.fillStyle = '#5d6b45'; x.fillRect(0, 0, W, H); if (!pic) return; x.imageSmoothingQuality = 'high';
      if (oy > 1 || ox > 1) { const w = pic.height * W / H; edge.drawImage(pic, (pic.width - w) / 2, 0, w, pic.height, 0, 0, 14, 22); x.drawImage(edge.canvas, 0, 0, W, H); x.fillStyle = 'rgba(15,23,42,.35)'; x.fillRect(0, 0, W, H); } // a tall screen: the same picture out of focus behind it
      x.drawImage(pic, ox, oy, h.w * k, h.h * k);
      if (hot) { const c4 = ([[1, 2], [3, 2], [3, 4], [1, 4]] as const).map(([a, b]) => this.project(hot![a], hot![b], .1)); if (c4.every(Boolean)) { x.beginPath(); c4.forEach((q) => x.lineTo(q![0], q![1])); x.closePath(); x.fillStyle = 'rgba(56,189,248,.22)'; x.fill(); x.lineWidth = 2; x.strokeStyle = '#38bdf8'; x.stroke(); } }
    },
    /** fills the window; on a tall phone screen a part of the width is given up, not more */
    setSize(w: number, hh: number, r: number) { W = Math.max(1, w); H = Math.max(1, hh); dpr = r; canvas.width = Math.round(W * r); canvas.height = Math.round(H * r); const a = W / h.w, b = H / h.h; k = Math.min(Math.max(a, b), Math.min(a, b) * 1.35); ox = (W - h.w * k) / 2; oy = (H - h.h * k) / 2; },
    project(a: number, b: number, c: number): [number, number] | null { const q = eye.project(a, b, c); return q && q[0] > 0 && q[0] < h.w && q[1] > 0 && q[1] < h.h ? [q[0] * k + ox, q[1] * k + oy] : null; }, // null outside the picture: no name on the empty edge
    ground: (a: number, b: number) => eye.ground((a - ox) / k, (b - oy) / k),
    highlight(r: Room | null) { hot = r; },
    home: (): View => stops[1], move(_t: number) { /* nothing walks in a picture */ }, setSteam(_on: boolean) { /* it is in the pictures */ }, setClouds(_k: number, _through?: number, _light?: number) { /* so are the clouds */ },
    dispose() { over = true; have.forEach((b) => b.close()); have.clear(); },
  };
}
