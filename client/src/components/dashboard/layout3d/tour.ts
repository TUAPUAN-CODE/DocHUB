import type { Room, View } from './model';

/**
 * The opening of the 3D layout: scrolling flies the camera through three places.
 *   0 = above the clouds over the neighbourhood, straight down · 1 = the whole factory · 2 = the cold rooms
 * Before it, by itself and only once: −1 = the region from space, down to 0 through Songkhla. `p` goes from −1 to 2. No DOM and no three.js here (tested in scripts/tour.test.mjs).
 */
export const LAST = 2;
/** height of the first picture, metres */
const SPACE = 7.6e6;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** The way of the camera between the places: it does not only come closer, it swings round, dips to a low angle, leans into the turn and rises again */
export function tourView(p: number, stops: readonly [View, View, View]): View {
  if (p < 0) { const a = stops[0], u = 1 + Math.max(-1, p); return { ...a, az: a.az - .2 * (1 - u) * (1 - u), d: Math.exp(mix(Math.log(SPACE), Math.log(a.d), u)) }; }
  p = Math.min(p, LAST);
  const i = p < 1 ? 0 : 1, u = p - i, a = stops[i], b = stops[i + 1], arc = Math.sin(Math.PI * u), k = smooth(0, 1, u), lean = arc * arc;
  const dip = i ? .72 : .42, late = smooth(.12, 1, u);
  return {
    x: mix(a.x, b.x, i ? smooth(0, .85, u) : k), y: mix(a.y, b.y, i ? smooth(0, .85, u) : k), z: mix(a.z, b.z, k),
    az: mix(a.az, b.az, k), el: Math.max(.16, mix(a.el, b.el, k) - dip * lean),
    d: Math.exp(mix(Math.log(a.d), Math.log(b.d), i ? late : k)), roll: (i ? .13 : -.16) * lean,
  };
}
/** the rectangle round some rooms */
export const around = (rs: readonly Room[]): Room => { const m = (k: number, f: (...n: number[]) => number) => f(...rs.map((x) => x[k] as number)); return ['', m(1, Math.min), m(2, Math.min), m(3, Math.max), m(4, Math.max)]; };
/** the cold rooms of the model, for people who do not see the values of the XWEB */
export const COLD = /^(CHILL|ANTE|CSR|ROOM 4C)/i;
/** the three places, for the present shape of the window (frame = the camera's own) */
export function tourStops(frame: (r: Room, el?: number, az?: number) => View, cold: readonly Room[]): [View, View, View] {
  const h = frame(['', -10, -35, 203, 113], .84, -2.25), whole = { ...h, d: h.d * 1.14 };
  return [{ ...frame(['', -420, -330, 640, 400], 1.553, 0), el: 1.553 }, whole, cold.length ? frame(around(cold), .95, 0) : { ...whole, d: h.d * .6, az: 0 }];
}
/** the clouds between the camera and the factory: gone when the whole factory is shown */
export const cloudsAt = (p: number) => 1 - smooth(.62, .97, p);
/** falling through a layer of clouds: twice on the way from space, once on the way to the factory */
export const throughAt = (p: number) => Math.max(smooth(-.74, -.64, p) * (1 - smooth(-.52, -.42, p)), smooth(-.2, -.13, p) * (1 - smooth(-.08, -.01, p)), .95 * smooth(.08, .32, p) * (1 - smooth(.5, .78, p)));
/** sunlight between the clouds: strongest while falling through them, gone where values are read */
export const lightAt = (p: number) => (.52 + .48 * throughAt(p)) * smooth(-1.05, -.8, p) * (1 - .35 * smooth(.6, 1, p)) * (1 - smooth(1.1, 1.6, p));
/** room names would only be a heap of text from above the clouds */
export const namesAt = (p: number) => smooth(.72, .97, p);

/** Turns wheel / finger movement into p: one movement goes to the next place, and it always comes to rest at a place */
export class Tour {
  p: number; to: number; private hurry = false; private v = 0; private base: number; private at = -1e9;
  /** −1 = with the way down from space */
  constructor(p = 0) { this.p = p; this.to = this.base = Math.max(0, p); }
  get resting() { return this.p === this.to && this.to === Math.round(this.to); }
  /** the nearest place */
  get stage() { return Math.max(0, Math.round(this.p)); }
  go(stage: number) { this.hurry = true; this.to = this.base = clamp(Math.round(stage), 0, LAST); }
  /** d > 0 = down, towards the cold rooms; 1 = a whole step. One movement (no pause in it) never skips a place. */
  push(d: number, now: number) {
    if (this.p < 0) { this.hurry = true; this.at = now; return; } // scrolling shortens the way from space
    if (now - this.at > 220 && Math.abs(this.p - Math.round(this.to)) < .5) this.base = Math.round(this.to);
    this.at = now; this.to = clamp(this.to + d, Math.max(0, this.base - 1), Math.min(LAST, this.base + 1));
  }
  /** held = a finger is still on the screen */
  step(dt: number, now: number, held: boolean) {
    if (this.p < 0) { const u = 1 + this.p; this.p = Math.min(0, this.p + dt / (this.hurry ? 1.6 : 8.5) * (.35 + 1.5 * Math.sqrt(Math.max(0, u * (1 - u)) * 4) * .72)); if (this.p > -.0008) this.p = 0; return; }
    if (!held && now - this.at > 130 && this.to !== Math.round(this.to)) { const d = this.to - this.base; this.to = this.base = clamp(Math.abs(d) > .07 ? this.base + Math.sign(d) : this.base, 0, LAST); }
    const time = held ? .22 : 1.05, w = 2 / time, x = w * dt, e = 1 / (1 + x + .48 * x * x + .235 * x * x * x), c = this.p - this.to, t = (this.v + w * c) * dt; // critically damped spring: starts and stops softly
    this.v = (this.v - w * t) * e; this.p = this.to + (c + t) * e;
    if (Math.abs(this.p - this.to) < .002 && Math.abs(this.v) < .01) { this.p = this.to; this.v = 0; }
  }
}

// ---- the same way as recorded clips (film.ts), for browsers without a graphics card
export const FPS = 60;
/** name of the clip: from, to, seconds. The way back is the same clip backwards (a video plays smoothly only forwards, so it is a file of its own). */
export const CLIPS = { in: [-1, 0, 9], a: [0, 1, 2.8], b: [1, 2, 3], 'b-up': [2, 1, 3], 'a-up': [1, 0, 2.8] } as const;
export type Clip = keyof typeof CLIPS;
/** 0..1 → 0..1: gathers speed for the first `a`, slows down over the last `b` */
const glide = (u: number, a: number, b: number) => { const s = (x: number) => x * x * x - x * x * x * x / 2, v = 1 - (a + b) / 2, x = (u - 1 + b) / b; return (u < a ? a * s(u / a) : u < 1 - b ? u - a / 2 : 1 - b - a / 2 + b * (x - s(x))) / v; };
/** the place of the flight at second t of a clip */
export function clipPlace(name: Clip, t: number): number { const [a, b, s] = CLIPS[name], u = clamp(t / s, 0, 1); return a + (b - a) * (name === 'in' ? glide(u, .1, .34) : glide(u, .42, .42)); }

/** what plays the clips (film.ts) */
export interface Player { ready(c: Clip): boolean; play(c: Clip, at: number): void; /** seconds of the clip that plays; its full length at the end */ time(): number; rate(r: number): void; rest(place: number): void }
/** Answers to the same calls as Tour, but the clock is the video: one movement of wheel or finger plays the clip to the next place, a movement back turns round on the way */
export class ClipTour {
  p: number; private want: number; private place: number; private clip: Clip | null = null; private hurry = false; private sum = 0; private done = false; private at = -1e9; private idle = 0; private player: Player; private still: boolean;
  /** still = no movement (the user asked the system for less motion) */
  constructor(p: number, player: Player, still = false) { this.player = player; this.still = still; this.p = this.place = still ? Math.max(0, p) : p; this.want = Math.max(0, p); if (this.place >= 0) player.rest(this.place); }
  get to() { return this.want; }
  get resting() { return !this.clip && this.place === this.want; }
  get stage() { return Math.max(0, Math.round(this.p)); }
  go(stage: number) { this.hurry = true; this.want = clamp(Math.round(stage), 0, LAST); }
  push(d: number, now: number) {
    if (this.p < 0) { this.hurry = true; this.at = now; return; }
    if (now - this.at > 220 || d * this.sum < 0) { this.sum = 0; this.done = false; } this.at = now; this.sum += d;
    if (!this.done && Math.abs(this.sum) > .07) { this.done = true; this.want = clamp((this.clip && Math.sign(CLIPS[this.clip][1] - CLIPS[this.clip][0]) !== Math.sign(d) ? CLIPS[this.clip][1] : this.clip ? CLIPS[this.clip][1] : this.place) + Math.sign(d), 0, LAST); }
  }
  step(dt: number, _now = 0, _held = false) {
    if (this.clip) {
      const [a, b, s] = CLIPS[this.clip], t = this.player.time();
      if (t >= s - .5 / FPS) { this.p = this.place = b; this.clip = null; if (this.want === b) { this.hurry = false; this.player.rest(b); return; } }
      else {
        this.p = clipPlace(this.clip, t); if (a >= 0 && (this.want - this.p) * (b - a) < 0) { const back = Clip2[this.clip]; if (back && this.player.ready(back)) { this.clip = back; this.player.play(back, s - t); } }
        this.player.rate(a < 0 ? (this.hurry ? 3.5 : 1) : Math.abs(this.want - this.p) > 1 ? 1.6 : 1); return;
      }
    }
    if (this.place === this.want && this.place >= 0) return;
    const next: Clip = this.place < 0 ? 'in' : this.want > this.place ? (this.place ? 'b' : 'a') : this.place > 1 ? 'b-up' : 'a-up'; this.idle += dt;
    if (!this.still && this.player.ready(next)) { this.idle = 0; this.clip = next; this.player.play(next, 0); }
    else if (this.still || this.idle > 6) { this.idle = 0; this.p = this.place = this.want; this.player.rest(this.place); } // no clip (still loading, or this browser cannot play it): straight to the place
  }
}
const Clip2: Partial<Record<Clip, Clip>> = { a: 'a-up', 'a-up': 'a', b: 'b-up', 'b-up': 'b' };
