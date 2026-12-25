/**
 * What the XWEB EVO (Dixell / Copeland supervisor) sends, and how its own web page turns it into something readable.
 * Taken from the page's code (XWEB EVO 5.3.0: js/xweb.js, js/streammanager.js). Pure functions: no network here.
 *
 *   getsetup.lua   device id → name, group, points (point id → label, unit, kind)
 *   live stream    { g: time, acq, first, values: [{ n: device id, p: point id, v: value }], alrms: [same] }
 */
export type PointKind = 'analog' | 'setpoint' | 'status' | 'alarm' | 'input' | 'output';
export type DeviceState = 'alarm' | 'nolink' | 'maintenance' | 'off' | 'ok' | 'disabled' | 'waiting';

/** points every device has besides its own */
export const P_NOLINK = 100000;        // 1 = the XWEB cannot reach the controller
export const P_ON = 100002;            // 1 = on, 0 = switched off
export const P_MAINTENANCE = 100003;   // 0 = no, 1 = service, 2 = cleaning

export interface Point { id: number; label: string; unit: string; kind: PointKind; visible: boolean; onOff: boolean; tags: Record<string, string[]>; isAlarm: boolean }
export interface Device { id: number; addr: string; name: string; desc: string | null; group: string; enabled: number; points: Map<number, Point>; probeId: number | null; setpointId: number | null }
export type Setup = Map<number, Device>;

const has = (v: unknown) => v !== null && v !== undefined && v !== 'null' && v !== 'undefined';
const obj = (v: unknown): Record<string, any> => (v && typeof v === 'object' ? (v as Record<string, any>) : {});
/** texts arrive percent-encoded; old ones are not valid UTF-8 */
export function decode(v: unknown): string {
  if (!has(v)) return '';
  const s = String(v);
  try { return decodeURIComponent(s); } catch { return s.replace(/%([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))); }
}

function kindOf(v: Record<string, any>): PointKind {
  switch (Number(v.vgrp)) {
    case 0: return has(v.cwi) ? 'setpoint' : 'analog';     // cwi = the point can be written: a set point
    case 2: return 'alarm';
    case 3: return 'input';
    case 4: return 'output';
    default: return 'status';
  }
}

/** The probe / set point the XWEB page itself puts first for a device (XWEB.getTaggedPoints), by the maker's tags */
function mainPoints(points: Map<number, Point>): { probeId: number | null; setpointId: number | null } {
  const tag = (p: Point, g: string, t: string) => !!p.tags[g]?.includes(t);
  let probeId: number | null = null, setpointId: number | null = null, a = 10, s = 10;
  for (const p of points.values()) {
    if (!p.visible || (p.id >= 20000 && p.id <= 20099)) continue;
    if (p.kind === 'analog') {
      const r = tag(p, 'haccp', 'probe') ? 1 : tag(p, 'analog', 'ProbeR') ? 2 : tag(p, 'analog', 'Probe1') ? 3 : 4;
      if (r === 1 || r < a) { probeId = p.id; a = r; }
    } else if (p.kind === 'setpoint') {
      const r = tag(p, 'haccp', 'setp') ? 1 : tag(p, 'analog', 'SetPointR') ? 2 : tag(p, 'analog', 'SetPoint') ? 3 : 4;
      if (r === 1 || r < s) { setpointId = p.id; s = r; }
    }
  }
  return { probeId, setpointId };
}

export function parseSetup(raw: unknown): Setup {
  const r = obj(raw), out: Setup = new Map();
  const alarmPoints = obj(obj(r.alarmCategories).devices);
  for (const [k, box] of Object.entries(obj(r.devices))) {
    const id = Number(k), dev = obj(obj(box).dev), gen = obj(dev.gen), lng = obj(obj(obj(box).lng).vrs);
    if (!Number.isInteger(id)) continue;
    const points = new Map<number, Point>();
    for (const [pk, pv] of Object.entries(obj(dev.vrs))) {
      const v = obj(pv), l = obj(lng[pk]), pid = Number(pk);
      if (!Number.isInteger(pid)) continue;
      const tags: Record<string, string[]> = {};
      for (const [g, list] of Object.entries(obj(v.t))) if (Array.isArray(list)) tags[g] = list.map(String);
      const kind = kindOf(v);
      points.set(pid, {
        id: pid, kind, tags, unit: decode(v.vudm).trim(), visible: Number(v.vfr) > 0,
        label: decode(l.uvun).trim() || decode(l.vun).trim() || decode(v.vn).trim() || `Point ${pid}`,   // the user's own label wins
        onOff: !!tags.common?.includes('onoff'),
        isAlarm: kind === 'alarm' || has(obj(alarmPoints[k])[pk]),
      });
    }
    out.set(id, { id, addr: decode(gen.addr), name: decode(gen.name) || `Device ${id}`, desc: decode(gen.desc) || null, group: '', enabled: Number(gen.en ?? 0),
      points, ...mainPoints(points) });
  }
  for (const c of Object.values(obj(obj(r.setup).ctgs))) for (const id of Array.isArray(obj(c).devs) ? obj(c).devs : []) {
    const d = out.get(Number(id));
    if (d && !d.group) d.group = decode(obj(c).term);
  }
  return out;
}

/** One frame can hold several JSON objects, or stray bytes: same repair as the XWEB page */
export function parseFrame(text: string): Record<string, any>[] {
  try { const v = JSON.parse(text); return v && typeof v === 'object' ? [v] : []; } catch { /* repair below */ }
  const out: Record<string, any>[] = [];
  for (const part of text.replace(/[^\x20-\x7E]+/g, '').replace(/\}\s*\{/g, '}\u0000{').split('\u0000')) {
    try { const v = JSON.parse(part); if (v && typeof v === 'object') out.push(v); } catch { /* lost */ }
  }
  return out;
}

/** The latest value of every point, kept in memory only */
export class Live {
  acq = false;
  /** the XWEB's own clock, ms */
  at: number | null = null;
  private v = new Map<number, Map<number, string>>();

  apply(m: Record<string, any>) {
    if (has(m.acq)) { const on = Number(m.acq) === 1; if (!on && this.acq) this.v.clear(); this.acq = on; }
    if (has(m.g) && Number.isFinite(Number(m.g))) this.at = Number(m.g) * 1000;
    for (const list of [m.values, m.alrms]) for (const x of Array.isArray(list) ? list : []) {
      const d = Number(x?.n), p = Number(x?.p);
      if (!Number.isInteger(d) || !Number.isInteger(p)) continue;
      if (!this.v.has(d)) this.v.set(d, new Map());
      this.v.get(d)!.set(p, has(x.v) ? String(x.v) : '0');
    }
  }
  raw = (d: number, p: number): string | null => this.v.get(d)?.get(p) ?? null;
  int = (d: number, p: number): number | null => { const n = parseInt(this.raw(d, p) ?? '', 10); return Number.isNaN(n) ? null : n; };
  heard = (d: number) => this.v.has(d);
}

export interface Reading { value: number | null; on: boolean | null; text: string }
const NONE: Reading = { value: null, on: null, text: '-' };

/** The text the XWEB page would show for a point: "-" whenever the value cannot be trusted (no link, off, maintenance, "!") */
export function read(live: Live, d: Device, p: Point): Reading {
  if (d.enabled <= 0 || !live.acq || (live.int(d.id, P_MAINTENANCE) ?? 0) !== 0) return NONE;
  if (p.id !== P_NOLINK && live.int(d.id, P_NOLINK) === 1) return NONE;
  const off = live.int(d.id, P_ON) === 0;
  if (p.onOff) return live.int(d.id, P_ON) === null ? NONE : { value: null, on: !off, text: off ? 'OFF' : 'ON' };
  if (d.enabled === 1 && off) return NONE;
  const raw = live.raw(d.id, p.id);
  if (raw === null || raw === '!' || raw === '') return NONE;
  if (p.kind !== 'analog' && p.kind !== 'setpoint') { const n = parseInt(raw, 10); return Number.isNaN(n) ? NONE : { value: null, on: n !== 0, text: n !== 0 ? 'ON' : 'OFF' }; }
  const n = Number(raw);
  if (!Number.isFinite(n)) return { value: null, on: null, text: raw };
  const shown = p.unit === '°F' ? String(parseInt(raw, 10)) : raw;      // the value already has its decimals: never rescale it
  return { value: n, on: null, text: p.unit ? `${shown} ${p.unit}` : shown };
}

export function activeAlarms(live: Live, d: Device): Point[] {
  if (!live.acq) return [];
  return [...d.points.values()].filter((p) => p.isAlarm && live.int(d.id, p.id) === 1);
}

export function stateOf(live: Live, d: Device, alarms: Point[]): DeviceState {
  if (d.enabled <= 0) return 'disabled';
  if (!live.acq || !live.heard(d.id)) return 'waiting';
  if ((live.int(d.id, P_MAINTENANCE) ?? 0) !== 0) return 'maintenance';
  if (live.int(d.id, P_NOLINK) === 1) return 'nolink';
  if (alarms.length) return 'alarm';
  return live.int(d.id, P_ON) === 0 ? 'off' : 'ok';
}
