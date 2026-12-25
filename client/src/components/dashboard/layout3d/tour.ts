import type { Room, View } from './model';

/**
 * The opening of the 3D layout: scrolling flies the camera through three places.
 *   0 = high above the clouds, straight down · 1 = the whole factory · 2 = the cold rooms
 * `p` goes from 0 to 2. No DOM and no three.js here (tested in scripts/tour.test.mjs).
 */
export const LAST = 2;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** The way of the camera between the places: it does not only come closer, it swings round, dips to a low angle, leans into the turn and rises again */
export function tourView(p: number, stops: readonly [View, View, View]): View {
  p = clamp(p, 0, LAST);
  const i = p < 1 ? 0 : 1, u = p - i, a = stops[i], b = stops[i + 1], arc = Math.sin(Math.PI * u), k = smooth(0, 1, u), lean = arc * arc;
  const dip = i ? .72 : .34, late = smooth(.12, 1, u);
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
  const h = frame(['', -10, -35, 203, 113], .84, -.95), whole = { ...h, d: h.d * 1.14 };
  return [{ ...frame(['', -60, -78, 252, 156], 1.553, -3.35), el: 1.553 }, whole, cold.length ? frame(around(cold), .95, 0) : { ...whole, d: h.d * .6, az: 0 }];
}
/** the clouds between the camera and the factory: gone when the whole factory is shown */
export const cloudsAt = (p: number) => 1 - smooth(.5, .95, p);
/** room names would only be a heap of text from above the clouds */
export const namesAt = (p: number) => smooth(.72, .97, p);

/** Turns wheel / finger movement into p: one movement goes to the next place, and it always comes to rest at a place */
export class Tour {
  p: number; to: number; private v = 0; private base: number; private at = -1e9;
  constructor(p = 0) { this.p = this.to = this.base = p; }
  get resting() { return this.p === this.to && this.to === Math.round(this.to); }
  /** the nearest place */
  get stage() { return Math.round(this.p); }
  go(stage: number) { this.to = this.base = clamp(Math.round(stage), 0, LAST); }
  /** d > 0 = down, towards the cold rooms; 1 = a whole step. One movement (no pause in it) never skips a place. */
  push(d: number, now: number) {
    if (now - this.at > 220 && Math.abs(this.p - Math.round(this.to)) < .5) this.base = Math.round(this.to);
    this.at = now; this.to = clamp(this.to + d, Math.max(0, this.base - 1), Math.min(LAST, this.base + 1));
  }
  /** held = a finger is still on the screen */
  step(dt: number, now: number, held: boolean) {
    if (!held && now - this.at > 130 && this.to !== Math.round(this.to)) { const d = this.to - this.base; this.to = this.base = clamp(Math.abs(d) > .07 ? this.base + Math.sign(d) : this.base, 0, LAST); }
    const time = held ? .22 : .85, w = 2 / time, x = w * dt, e = 1 / (1 + x + .48 * x * x + .235 * x * x * x), c = this.p - this.to, t = (this.v + w * c) * dt; // critically damped spring: starts and stops softly
    this.v = (this.v - w * t) * e; this.p = this.to + (c + t) * e;
    if (Math.abs(this.p - this.to) < .0006 && Math.abs(this.v) < .004) { this.p = this.to; this.v = 0; }
  }
}
