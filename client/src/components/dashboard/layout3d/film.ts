import { createEye } from './camera';
import type { Room, View } from './model';
import { type Clip, CLIPS, COLD, type Player, tourStops, tourView } from './tour';

/** Whether the browser draws with a graphics card (a slow imitation does not count). localStorage layout3d = 'film' / 'gpu' forces one (support) */
let card: boolean | null = null;
export function hasCard(): boolean {
  let forced: string | null = null; try { forced = localStorage.getItem('layout3d'); } catch { /* not allowed: nothing is forced */ }
  if (forced === 'film') return false; if (forced === 'gpu') return true;
  if (card === null) { const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true }); card = !!gl; gl?.getExtension('WEBGL_lose_context')?.loseContext(); }
  return card;
}

/** film.json, written with the clips by scripts/layout3d/film.cjs: the window the camera was set up for, and the rooms */
export interface FilmInfo { w: number; h: number; rooms: Room[] }

/**
 * The opening flight for browsers that give no WebGL2 (graphics acceleration off, remote desktop): videos of the same model along the same camera path, with a sharper picture
 * at each of the three places. It answers to the same calls as the real scene, so names, values and the choice of a room work; only the camera is not free.
 * `stage` holds the videos under the canvas; the canvas only marks the chosen room.
 */
export function createFilmScene(canvas: HTMLCanvasElement, stage: HTMLElement, info: FilmInfo, redraw: () => void) {
  const x = canvas.getContext('2d')!, view: View = { x: 0, y: 0, z: 0, az: 0, el: 1, d: 100 }, eye = createEye(view); eye.size(info.w, info.h);
  const stops = tourStops(eye.frame, info.rooms.filter((r) => COLD.test(r[0]))), urls: string[] = [];
  let W = 1, H = 1, dpr = 1, k = 1, ox = 0, oy = 0, hot: Room | null = null, now: Clip | null = null, ticks = 0, front: HTMLElement | null = null;
  const place = (e: HTMLElement) => Object.assign(e.style, { left: `${ox}px`, top: `${oy}px`, width: `${info.w * k}px`, height: `${info.h * k}px` });
  const add = <T extends HTMLElement>(e: T, z: number) => { Object.assign(e.style, { position: 'absolute', maxWidth: 'none', objectFit: 'fill', zIndex: String(z), opacity: '0' }); place(e); stage.appendChild(e); return e; };
  /** on a tall screen: the same picture out of focus behind it */
  const back = Object.assign(document.createElement('canvas'), { width: 14, height: 22 }), edge = back.getContext('2d')!; Object.assign(back.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', filter: 'brightness(.7)' }); stage.appendChild(back);
  const blur = (e: HTMLVideoElement | HTMLImageElement, w: number, h: number) => { if (!w || (ox <= 1 && oy <= 1)) return; const q = Math.min(w, h * W / H); try { edge.drawImage(e, (w - q) / 2, 0, q, h, 0, 0, 14, 22); } catch { /* no picture yet */ } };
  const clips = new Map<Clip, HTMLVideoElement>(), broken = new Set<Clip>(), stills: (HTMLImageElement | undefined)[] = [];
  /** e is shown over the one before, which goes only when e has its picture */
  const show = (e: HTMLElement) => { if (front === e) return; const old = front; front = e; e.style.zIndex = '3'; e.style.opacity = '1'; if (old) { old.style.zIndex = '2'; window.setTimeout(() => { if (front !== old) { old.style.opacity = '0'; old.style.zIndex = '1'; if (old instanceof HTMLVideoElement) { old.pause(); old.currentTime = 0; } } }, 420); } };
  const player: Player = {
    ready: (c) => !broken.has(c) && (clips.get(c)?.readyState ?? 0) >= 2,
    play(c, at) {
      const v = clips.get(c)!; now = c; if (Math.abs(v.currentTime - at) > .02) v.currentTime = at; v.playbackRate = 1;
      const go = () => { if (now === c) { v.style.transition = 'none'; show(v); } }; if ('requestVideoFrameCallback' in v) (v as any).requestVideoFrameCallback(go); else (v as HTMLVideoElement).addEventListener('timeupdate', go, { once: true });
      v.play().catch((e) => { if (e?.name !== 'AbortError') broken.add(c); });
    },
    time() { const v = now && clips.get(now); return !now || !v || v.ended || broken.has(now) ? (now ? CLIPS[now][2] : 0) : v.currentTime; },
    rate(r) { const v = now && clips.get(now); if (v && v.playbackRate !== r) v.playbackRate = r; },
    rest(p) { now = null; const s = stills[p]; if (s) { s.style.transition = 'opacity .35s'; show(s); blur(s, s.naturalWidth, s.naturalHeight); } },
  };
  const film = (p: number) => { Object.assign(view, tourView(p, stops)); eye.aim(); };
  film(-1);
  const url = (b: Blob) => { const u = URL.createObjectURL(b); urls.push(u); return u; };
  return {
    view, rooms: info.rooms, film, frame: eye.frame, player,
    /** done when the first picture is there (or when this browser cannot play it) */
    addClip(c: Clip, b: Blob) { const v = add(document.createElement('video'), 1); Object.assign(v, { muted: true, playsInline: true, preload: 'auto', disablePictureInPicture: true }); clips.set(c, v); return new Promise<void>((ok) => { v.addEventListener('loadeddata', () => { ok(); redraw(); }, { once: true }); v.addEventListener('error', () => { broken.add(c); ok(); redraw(); }); v.src = url(b.type.startsWith('video/') ? b : new Blob([b], { type: 'video/mp4' })); }); },
    addStill(i: number, b: Blob) { const s = add(new Image(), 1); s.alt = ''; stills[i] = s; s.src = url(b); return s.decode().catch(() => undefined).then(redraw); },
    render() {
      const v = now && clips.get(now); if (v && ticks++ % 8 === 0) blur(v, v.videoWidth, v.videoHeight);
      x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H); if (!hot) return;
      const c4 = ([[1, 2], [3, 2], [3, 4], [1, 4]] as const).map(([a, b]) => this.project(hot![a], hot![b], .1)); if (c4.every(Boolean)) { x.beginPath(); c4.forEach((q) => x.lineTo(q![0], q![1])); x.closePath(); x.fillStyle = 'rgba(56,189,248,.22)'; x.fill(); x.lineWidth = 2; x.strokeStyle = '#38bdf8'; x.stroke(); }
    },
    /** fills the window; on a tall phone screen a part of the width is given up, not more */
    setSize(w: number, hh: number, r: number) { W = Math.max(1, w); H = Math.max(1, hh); dpr = r; canvas.width = Math.round(W * r); canvas.height = Math.round(H * r); const a = W / info.w, b = H / info.h; k = Math.min(Math.max(a, b), Math.min(a, b) * 1.35); ox = (W - info.w * k) / 2; oy = (H - info.h * k) / 2; clips.forEach(place); stills.forEach((s) => s && place(s)); if (front instanceof HTMLImageElement) blur(front, front.naturalWidth, front.naturalHeight); },
    project(a: number, b: number, c: number): [number, number] | null { const q = eye.project(a, b, c); return q && q[0] > 0 && q[0] < info.w && q[1] > 0 && q[1] < info.h ? [q[0] * k + ox, q[1] * k + oy] : null; }, // null outside the picture: no name on the empty edge
    ground: (a: number, b: number) => eye.ground((a - ox) / k, (b - oy) / k),
    highlight(r: Room | null) { hot = r; },
    home: (): View => stops[1], move(_t: number) { /* nothing walks in a video that stands still */ }, setSteam(_on: boolean) { /* it is in the pictures */ }, setClouds(_k: number, _through?: number, _light?: number) { /* so are the clouds */ },
    dispose() { now = null; clips.forEach((v) => { v.pause(); v.removeAttribute('src'); v.load(); }); stage.replaceChildren(); urls.forEach((u) => URL.revokeObjectURL(u)); },
  };
}
