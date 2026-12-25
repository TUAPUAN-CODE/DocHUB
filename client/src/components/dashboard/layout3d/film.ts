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

interface Head { w: number; h: number; n: number; rooms: Room[]; big: [number, number][]; small: [number, number][] }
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
  let p = 0, before = 0, W = 1, H = 1, dpr = 1, k = 1, ox = 0, oy = 0, hot: Room | null = null, over = false;
  /** pictures 0..2n = the way, −1..−3 = the three places in full size; about 25 are kept unpacked */
  const want = (i: number) => {
    if (have.has(i) || busy.has(i) || busy.size > 5) return; const [o, n] = i < 0 ? h.big[-1 - i] : h.small[i]; busy.add(i);
    createImageBitmap(new Blob([new Uint8Array(data, at + o, n)], { type: 'image/webp' })).then((b) => { if (over) { b.close(); return; } have.set(i, b); if (have.size > 28) { const f = p * h.n, far = [...have.keys()].filter((q) => q >= 0).sort((a, c) => Math.abs(c - f) - Math.abs(a - f))[0]; have.get(far)?.close(); have.delete(far); } onPicture(); }).catch(() => undefined).finally(() => busy.delete(i));
  };
  const film = (v: number) => { before = p; p = v; Object.assign(view, tourView(p, stops)); eye.aim(); };
  film(0);
  return {
    view, rooms: h.rooms, film, frame: eye.frame,
    render() {
      const f = Math.round(p * h.n), still = Number.isInteger(p) ? -1 - p : 0, dir = p >= before ? 1 : -1;
      if (still) want(still); for (let q = 0; q < 6; q++) { const i = f + q * dir; if (i >= 0 && i <= 2 * h.n) want(i); } if (still) { want(Math.min(2 * h.n, f + 1)); want(Math.max(0, f - 1)); }
      let pic = still ? have.get(still) : undefined; for (let q = 0; !pic && q <= 2 * h.n; q++) pic = have.get(f - q * dir) ?? have.get(f + q * dir); if (!pic) pic = [...have.values()][0];
      const dark = Math.min(1, Math.max(0, (p - 1.2) / .4)), c = [[58, 13], [126, 19], [206, 27]].map(([a, b]) => Math.round(a + (b - a) * dark));
      x.setTransform(dpr, 0, 0, dpr, 0, 0); x.fillStyle = `rgb(${c.join(',')})`; x.fillRect(0, 0, W, H); if (!pic) return; x.imageSmoothingQuality = 'high'; x.drawImage(pic, ox, oy, h.w * k, h.h * k);
      if (oy > 1) for (const [a, b] of [[oy - 1, oy + 60], [H - oy + 1, H - oy - 60]]) { const g = x.createLinearGradient(0, a, 0, b); g.addColorStop(0, `rgb(${c.join(',')})`); g.addColorStop(1, `rgba(${c.join(',')},0)`); x.fillStyle = g; x.fillRect(0, Math.min(a, b), W, 61); } // soft edges on a tall screen
      if (hot) { const c4 = ([[1, 2], [3, 2], [3, 4], [1, 4]] as const).map(([a, b]) => this.project(hot![a], hot![b], .1)); if (c4.every(Boolean)) { x.beginPath(); c4.forEach((q) => x.lineTo(q![0], q![1])); x.closePath(); x.fillStyle = 'rgba(56,189,248,.22)'; x.fill(); x.lineWidth = 2; x.strokeStyle = '#38bdf8'; x.stroke(); } }
    },
    /** fills the window; on a tall phone screen a part of the width is given up, not more */
    setSize(w: number, hh: number, r: number) { W = Math.max(1, w); H = Math.max(1, hh); dpr = r; canvas.width = Math.round(W * r); canvas.height = Math.round(H * r); const a = W / h.w, b = H / h.h; k = Math.min(Math.max(a, b), Math.min(a, b) * 1.35); ox = (W - h.w * k) / 2; oy = (H - h.h * k) / 2; },
    project(a: number, b: number, c: number): [number, number] | null { const q = eye.project(a, b, c); return q && q[0] > 0 && q[0] < h.w && q[1] > 0 && q[1] < h.h ? [q[0] * k + ox, q[1] * k + oy] : null; }, // null outside the picture: no name on the empty edge
    ground: (a: number, b: number) => eye.ground((a - ox) / k, (b - oy) / k),
    highlight(r: Room | null) { hot = r; },
    home: (): View => stops[1], move(_t: number) { /* nothing walks in a picture */ }, setSteam(_on: boolean) { /* it is in the pictures */ }, setClouds(_k: number) { /* so are the clouds */ },
    dispose() { over = true; have.forEach((b) => b.close()); have.clear(); },
  };
}
