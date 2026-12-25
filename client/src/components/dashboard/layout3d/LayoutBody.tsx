import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CloudFog, Home, Maximize, Minus, Minimize, Pause, Play, Plus, Rotate3d, Search, Settings2, Snowflake, Tag, Thermometer, X } from 'lucide-react';
import { http } from '@/api/client';
import { cn } from '@/lib/cn';
import { type Rooms, xwebApi } from '@/modules/xweb/api';
import { usePoll } from '@/modules/xweb/shared';
import { useAuth } from '@/store/auth';
import { isAdminRole } from '@/types';
import type { LayoutScene, Room, View } from './model';
import { isFresh, MatchDialog, RoomDevices, toneOf, ValueLine, valuesByRoom } from './RoomValues';

/** raise by one after changing any file in server/assets/layout3d (browsers keep the old ones otherwise) */
const FILES_VERSION = 1;
const calm = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const phone = () => !!window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth < 700;
/** a new label stays hidden until it has its place (not a style prop: React would set it again at every new value) */
const hide = (n: HTMLElement | null) => { if (n && !n.style.transform) n.style.visibility = 'hidden'; };
const area = (r: Room) => (r[3] - r[1]) * (r[4] - r[2]);
const ease = (t: number) => (t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** files are kept while the page is open: going back to the dashboard does not download again */
const files = new Map<string, Promise<any>>();
function file(name: string, kind: 'arraybuffer' | 'blob', onProgress?: (k: number) => void) {
  let p = files.get(name);
  if (!p) { p = http.get(`/layout3d/${name}`, { params: { v: FILES_VERSION }, responseType: kind, timeout: 0, onDownloadProgress: (e) => onProgress?.(e.progress ?? 0) }).then((r) => r.data); p.catch(() => files.delete(name)); files.set(name, p); }
  return p;
}
const bitmap = (name: string, k?: (n: number) => void) => file(name, 'blob', k).then((b: Blob) => createImageBitmap(b));

/** Widget "ผังโรงงาน 3D": the whole factory in 3D with people, belts, steam, fans and lorries moving. docs/layout.md */
export function LayoutBody({ editing }: { editing?: boolean }) {
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), tags = useRef<HTMLDivElement>(null);
  const scene = useRef<LayoutScene | null>(null), act = useRef<{ fly: (v: View, ms?: number) => void; draw: () => void } | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [part, setPart] = useState(0);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState('');
  const [still, setStill] = useState('');
  const [play, setPlay] = useState(() => !calm());
  const [spin, setSpin] = useState(() => !calm());
  const [names, setNames] = useState(true);
  const [steam, setSteam] = useState(true);
  const [full, setFull] = useState(false);
  const [list, setList] = useState(false);
  const [find, setFind] = useState('');
  const [sel, setSel] = useState<number | null>(null);
  // live values of the cold rooms from the XWEB (only for people who may see XWEB Monitor; the others see the model as before)
  const [temps, setTemps] = useState(true);
  const [match, setMatch] = useState(false);
  const xweb = usePoll<Rooms>(xwebApi.rooms, 0), fresh = isFresh(xweb.data, xweb.error), admin = isAdminRole(useAuth((s) => s.user?.role));
  const values = useMemo(() => valuesByRoom(xweb.data, fresh), [xweb.data, fresh]);
  const roomNames = useMemo(() => rooms.map((r) => r[0]), [rooms]);
  /** labels are placed in this order, a later one gives way: rooms in alarm, rooms with a value, then large rooms */
  const order = useMemo(() => { const k = (i: number) => { const v = temps ? values.get(rooms[i][0]) : undefined; return !v ? 2 : v.state === 'alarm' || v.state === 'nolink' ? 0 : 1; }; return rooms.map((_, i) => i).sort((a, b) => k(a) - k(b) || area(rooms[b]) - area(rooms[a])); }, [rooms, values, temps]);
  const withValue = useMemo(() => new Set(temps ? rooms.flatMap((r, i) => (values.has(r[0]) ? [i] : [])) : []), [rooms, values, temps]);
  const live = useRef({ play, spin, names, editing, sel, order, withValue }); live.current = { play, spin, names, editing, sel, order, withValue };

  useEffect(() => { let url = '', dead = false; file('still.webp', 'blob').then((b: Blob) => { if (!dead) setStill(url = URL.createObjectURL(b)); }).catch(() => undefined); return () => { dead = true; if (url) URL.revokeObjectURL(url); }; }, []);

  useEffect(() => {
    let dead = false, raf = 0, last = 0, t = 4, seen = true, dirty = true, cap = 2, slow = 0, fast = 0, W = 0, H = 0, lost = false;
    let trip: { a: View; b: View; t: number; ms: number } | null = null, list: Room[] = [];
    const root = box.current!, cv = canvas.current!, low = phone(), clean: (() => void)[] = [];
    const scale = () => root.getBoundingClientRect().width / (root.clientWidth || 1) || 1; // the dashboard canvas is zoomed with CSS
    const size = () => { const s = scene.current; if (!s || !root.clientWidth) return; W = root.clientWidth; H = root.clientHeight; s.setSize(W, H, Math.min(cap, Math.max(.6, (window.devicePixelRatio || 1) * scale()))); dirty = true; };
    const place = () => { // room names: in the given order, a name that would cover another one is left out
      const s = scene.current!, el = tags.current; if (!el) return; const used: number[][] = [], { names: on, withValue: val } = live.current;
      for (const i of live.current.order) {
        const n = el.children[i] as HTMLElement | undefined; if (!n) continue; const r = list[i], p = on || val.has(i) ? s.project((r[1] + r[3]) / 2, (r[2] + r[4]) / 2, 3.4) : null; let show = !!p && p[0] > 0 && p[0] < W && p[1] > 12 && p[1] < H - 4;
        if (p && show) { const w = (n.offsetWidth || 90) / 2 + 3, hh = (n.offsetHeight || 20) / 2 + 5, b = [p[0] - w, p[1] - hh, p[0] + w, p[1] + hh]; if (live.current.sel !== i && (b[0] < 0 || b[2] > W || used.some((u) => b[0] < u[2] && b[2] > u[0] && b[1] < u[3] && b[3] > u[1]))) show = false; else { used.push(b); n.style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px) translate(-50%,-50%)`; } }
        n.style.visibility = show ? 'visible' : 'hidden';
      }
    };
    const frame = (now: number) => {
      raf = 0; const s = scene.current; if (dead || !s || lost || !seen || document.hidden) return;
      const dt = Math.min(.1, (now - (last || now)) / 1000), l = live.current; last = now;
      if (l.play) { t += dt; dirty = true; }
      if (trip) { trip.t += dt * 1000; const k = ease(Math.min(1, trip.t / trip.ms)), { a, b } = trip; for (const q of ['x', 'y', 'z', 'az', 'el'] as const) s.view[q] = a[q] + (b[q] - a[q]) * k; s.view.d = Math.exp(Math.log(a.d) + (Math.log(b.d) - Math.log(a.d)) * k); if (trip.t >= trip.ms) trip = null; dirty = true; }
      else if (l.spin && !held.size) { s.view.az += dt * .035; dirty = true; }
      if (dirty) {
        dirty = false; s.move(t); s.render(); place();
        if (dt > 0) { if (dt > .045) slow++; else if (dt < .02) fast++; if (slow + fast > 50) { const c = slow > 30 ? Math.max(.7, cap * .8) : cap; slow = fast = 0; if (c !== cap) { cap = c; size(); } } } // a weak graphics card gets fewer pixels, not fewer pictures per second
      }
      raf = requestAnimationFrame(frame);
    };
    const wake = () => { if (!raf && !dead) { last = 0; raf = requestAnimationFrame(frame); } };
    const redraw = () => { dirty = true; wake(); };
    const fly = (b: View, ms = 1100) => { const s = scene.current; if (!s) return; const a = { ...s.view }; b = { ...b, az: a.az + ((b.az - a.az + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI }; trip = { a, b, t: 0, ms: calm() ? 1 : ms }; wake(); };
    act.current = { fly, draw: redraw };

    // ---- one finger / left button turns, two fingers / right button (or Shift) moves, wheel / pinch zooms at the pointer
    const held = new Map<number, [number, number]>(); let moved = 0, downAt = 0, lastTap = 0;
    const at = (e: { clientX: number; clientY: number }): [number, number] => { const r = cv.getBoundingClientRect(), k = cv.clientWidth / r.width || 1; return [(e.clientX - r.left) * k, (e.clientY - r.top) * k]; };
    const zoomAt = (p: [number, number], k: number) => { const s = scene.current!, g = s.ground(...p); s.view.d *= k; if (g) { const h = s.ground(...p); if (h) { s.view.x += g[0] - h[0]; s.view.y += g[1] - h[1]; } } dirty = true; };
    const shift = (a: [number, number], b: [number, number]) => { const s = scene.current!, g = s.ground(...a), h = s.ground(...b); if (g && h) { const lim = s.view.d * .5; s.view.x += Math.max(-lim, Math.min(lim, g[0] - h[0])); s.view.y += Math.max(-lim, Math.min(lim, g[1] - h[1])); } dirty = true; };
    const stop = () => { trip = null; if (live.current.spin) setSpin(false); };
    const down = (e: PointerEvent) => { if (live.current.editing || !scene.current) return; e.stopPropagation(); cv.setPointerCapture(e.pointerId); if (!held.size) { moved = 0; downAt = e.timeStamp; } held.set(e.pointerId, at(e)); wake(); };
    const drag = (e: PointerEvent) => {
      const a = held.get(e.pointerId), s = scene.current; if (!a || !s) return; const b = at(e), dx = b[0] - a[0], dy = b[1] - a[1]; moved += Math.abs(dx) + Math.abs(dy); if (moved > 5) stop();
      if (held.size === 1) { held.set(e.pointerId, b); if (moved <= 5) return; if (e.buttons & 6 || e.shiftKey) shift(a, b); else { s.view.az += dx * .005; s.view.el += dy * .004; dirty = true; } }
      else { const o = [...held].find(([i]) => i !== e.pointerId)![1], m0: [number, number] = [(a[0] + o[0]) / 2, (a[1] + o[1]) / 2], m1: [number, number] = [(b[0] + o[0]) / 2, (b[1] + o[1]) / 2], l0 = Math.hypot(a[0] - o[0], a[1] - o[1]), l1 = Math.hypot(b[0] - o[0], b[1] - o[1]); held.set(e.pointerId, b); shift(m0, m1); zoomAt(m1, l0 / Math.max(10, l1)); }
    };
    const up = (e: PointerEvent) => {
      const had = held.delete(e.pointerId), s = scene.current; if (!had || !s || e.type !== 'pointerup' || held.size || moved > 6 || e.timeStamp - downAt > 450) return;
      const g = s.ground(...at(e)), i = g ? list.findIndex((r) => g[0] > r[1] && g[0] < r[3] && g[1] > r[2] && g[1] < r[4]) : -1, twice = e.timeStamp - lastTap < 380; lastTap = e.timeStamp; stop(); setSel(i < 0 ? null : i); if (i >= 0 && twice) fly(s.frame(list[i])); redraw();
    };
    const wheel = (e: WheelEvent) => { if (live.current.editing || !scene.current) return; e.preventDefault(); e.stopPropagation(); stop(); zoomAt(at(e), Math.exp(Math.max(-60, Math.min(60, e.deltaMode ? e.deltaY * 30 : e.deltaY)) * .0022)); wake(); };
    const menu = (e: Event) => { if (!live.current.editing) e.preventDefault(); };
    const on = (el: any, n: string, f: any, o?: any) => { el.addEventListener(n, f, o); clean.push(() => el.removeEventListener(n, f, o)); };
    on(cv, 'pointerdown', down); on(cv, 'pointermove', drag); on(cv, 'pointerup', up); on(cv, 'pointercancel', up); on(cv, 'wheel', wheel, { passive: false }); on(cv, 'contextmenu', menu); on(document, 'visibilitychange', wake);
    on(cv, 'webglcontextlost', (e: Event) => { e.preventDefault(); lost = true; setReady(false); setFailed('การ์ดจอหยุดทำงานชั่วคราว — เปิดหน้านี้ใหม่เพื่อดูแบบ 3 มิติ'); });
    on(document, 'fullscreenchange', () => { setFull(document.fullscreenElement === root); setTimeout(size, 60); });
    const ro = new ResizeObserver(() => { size(); wake(); }); ro.observe(root); const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; wake(); }); io.observe(root); clean.push(() => { ro.disconnect(); io.disconnect(); });

    (async () => {
      try {
        const k = [0, 0], tell = (i: number) => (n: number) => { k[i] = n; if (!dead) setPart(k[0] * .5 + k[1] * .5); };
        const [m, model, floor, signs, steamPic] = await Promise.all([import('./model'), file('layout.bin', 'arraybuffer', tell(0)), bitmap(low ? 'floor-m.webp' : 'floor.webp', tell(1)), bitmap('signs.webp'), bitmap('steam.webp')]);
        if (dead) return;
        const s = scene.current = m.createLayoutScene(cv, { model, floor, signs, steam: steamPic }, low); if (localStorage.getItem('layout3d') === 'debug') (window as any).__layout = s; // for support and the picture script
        list = s.rooms as Room[]; setRooms(list); size();
        const h = s.home(); Object.assign(s.view, { ...h, d: h.d * 1.25, el: h.el + .25 }); s.move(t); s.render(); setReady(true); fly(h, 1800);
      } catch (e: any) { console.error('layout3d:', e); if (!dead) setFailed(e?.response ? 'โหลดโมเดลไม่สำเร็จ — ตรวจการเชื่อมต่อแล้วเปิดหน้านี้ใหม่' : 'เครื่องนี้แสดงภาพ 3 มิติไม่ได้ (ต้องมี WebGL2) — แสดงภาพนิ่งแทน'); }
    })();
    return () => { dead = true; cancelAnimationFrame(raf); clean.forEach((f) => f()); scene.current?.dispose(); scene.current = null; act.current = null; };
  }, []);

  useEffect(() => { const s = scene.current; if (!s) return; s.highlight(sel === null ? null : rooms[sel]); s.setSteam(steam); act.current?.draw(); }, [sel, steam, names, play, spin, rooms, order, withValue]);

  const go = (i: number) => { const s = scene.current; if (!s) return; setSpin(false); setSel(i); setList(false); act.current?.fly(s.frame(rooms[i])); };
  /** a view that holds all of these rooms */
  const goAll = (rs: Room[]) => { const s = scene.current; if (!s || !rs.length) return; const m = (k: number, f: (...n: number[]) => number) => f(...rs.map((x) => x[k] as number)); setSpin(false); setSel(null); act.current?.fly(s.frame(['', m(1, Math.min), m(2, Math.min), m(3, Math.max), m(4, Math.max)], .95, 0)); };
  const measured = rooms.filter((x) => values.has(x[0])), bad = measured.filter((x) => ['alarm', 'nolink'].includes(values.get(x[0])!.state));
  const zoom = (k: number) => { const s = scene.current; if (!s) return; setSpin(false); act.current?.fly({ ...s.view, d: s.view.d * k }, 280); };
  const home = () => { const s = scene.current; if (!s) return; setSel(null); act.current?.fly(s.home()); };
  const screen = async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); else await box.current?.requestFullscreen(); } catch { /* not offered on this phone */ } };
  const btn = (label: string, icon: JSX.Element, onClick: () => void, on?: boolean) => (
    <button type="button" title={label} aria-label={label} aria-pressed={on} onClick={onClick} className={cn('grid h-10 w-10 place-items-center rounded-xl border border-white/15 text-white backdrop-blur transition-colors [&_svg]:h-[18px] [&_svg]:w-[18px]', on ? 'bg-sky-600/80 hover:bg-sky-600' : 'bg-slate-900/70 hover:bg-slate-700/80')}>{icon}</button>
  );
  const q = find.trim().toLowerCase(), shown = rooms.map((r, i) => [r, i] as const).filter(([r]) => !q || r[0].toLowerCase().includes(q));
  const r = sel === null ? null : rooms[sel], rv = r ? values.get(r[0]) : undefined;
  const notice = values.size > 0 && !fresh ? `ไม่ได้รับค่าใหม่จาก XWEB${xweb.data?.error ? ` — ${xweb.data.error}` : ''}` : admin && xweb.status === 400 ? xweb.error : xweb.data?.canEdit && !values.size ? xweb.data.error ?? 'ยังไม่ได้จับคู่อุปกรณ์ XWEB กับห้อง — กดปุ่มตั้งค่าทางขวา' : null;
  return (
    <div ref={box} className="relative h-full w-full select-none overflow-hidden bg-[#0d131b] text-white" style={{ borderRadius: full ? 0 : 'var(--widget-radius)' }} onMouseDown={(e) => !editing && e.stopPropagation()}>
      {!ready && still && <img src={still} alt="ผังโรงงาน 3 มิติ" className={cn('absolute inset-0 h-full w-full object-contain', !failed && 'opacity-60')} />}
      <canvas ref={canvas} className={cn('absolute inset-0 h-full w-full cursor-grab touch-none transition-opacity duration-500 active:cursor-grabbing', ready ? 'opacity-100' : 'pointer-events-none opacity-0', editing && 'pointer-events-none')} />
      <div ref={tags} className={cn('pointer-events-none absolute inset-0 overflow-hidden', !ready && 'hidden')}>
        {rooms.map((x, i) => { const v = temps ? values.get(x[0]) : undefined; return <span key={i} ref={hide} className={cn('absolute left-0 top-0 whitespace-nowrap rounded-md px-1.5 py-0.5 text-center text-[11px] font-semibold leading-4 text-white shadow', v ? toneOf(v.state) : i === sel ? 'bg-sky-600' : 'bg-slate-900/75', i === sel && 'z-10 ring-2 ring-sky-400')}>{(names || !v) && x[0]}{v && <ValueLine v={v} />}</span>; })}
      </div>
      {!ready && !failed && <div className="absolute inset-x-0 bottom-6 mx-auto w-56 rounded-xl bg-slate-900/80 px-4 py-3 text-center text-xs"><p>กำลังโหลดผังโรงงาน 3 มิติ {Math.round(part * 100)}%</p><div className="mt-2 h-1.5 overflow-hidden rounded bg-white/15"><div className="h-full bg-sky-400 transition-[width]" style={{ width: `${part * 100}%` }} /></div></div>}
      {failed && !ready && <p className="absolute inset-x-3 bottom-4 mx-auto max-w-md rounded-xl bg-slate-900/85 px-4 py-2 text-center text-xs">{failed}</p>}
      {ready && !editing && <>
        <div className="absolute right-2 top-2 flex flex-col gap-1.5">
          {btn(play ? 'หยุดภาพเคลื่อนไหว' : 'เล่นภาพเคลื่อนไหว', play ? <Pause /> : <Play />, () => setPlay(!play))}
          {btn('หมุนรอบโรงงาน', <Rotate3d />, () => setSpin(!spin), spin)}
          {btn('ชื่อห้อง', <Tag />, () => setNames(!names), names)}
          {values.size > 0 && btn('ค่าจาก XWEB', <Thermometer />, () => setTemps(!temps), temps)}
          {measured.length > 0 && btn('ดูห้องเย็นทั้งหมด', <Snowflake />, () => goAll(measured))}
          {xweb.data?.canEdit && btn('จับคู่อุปกรณ์ XWEB กับห้อง', <Settings2 />, () => { if (document.fullscreenElement) void document.exitFullscreen(); setMatch(true); })}
          {btn('ไอน้ำ', <CloudFog />, () => setSteam(!steam), steam)}
          {btn('ขยาย', <Plus />, () => zoom(.62))}
          {btn('ย่อ', <Minus />, () => zoom(1.6))}
          {btn('ดูทั้งโรงงาน', <Home />, home)}
          {!!document.fullscreenEnabled && btn(full ? 'ออกจากเต็มจอ' : 'เต็มจอ', full ? <Minimize /> : <Maximize />, () => void screen())}
        </div>
        <div className="absolute left-2 top-2 w-60 max-w-[calc(100%-4.5rem)]">
          {!list ? <button type="button" onClick={() => setList(true)} className="flex h-10 items-center gap-2 rounded-xl border border-white/15 bg-slate-900/70 px-3 text-sm backdrop-blur hover:bg-slate-700/80"><Search className="h-4 w-4" />ไปที่ห้อง</button> : (
            <div className="overflow-hidden rounded-xl border border-white/15 bg-slate-900/90 backdrop-blur">
              <div className="flex items-center gap-1 border-b border-white/10 pl-3"><input autoFocus value={find} onChange={(e) => setFind(e.target.value)} placeholder="ค้นหาห้อง" className="h-11 min-w-0 flex-1 bg-transparent text-base text-white outline-none placeholder:text-white/50" /><button type="button" aria-label="ปิดรายชื่อห้อง" onClick={() => { setList(false); setFind(''); }} className="grid h-11 w-11 place-items-center"><X className="h-4 w-4" /></button></div>
              <ul className="max-h-64 overflow-y-auto overscroll-contain py-1" onWheel={(e) => e.stopPropagation()}>{shown.map(([x, i]) => <li key={i}><button type="button" onClick={() => go(i)} className={cn('block w-full px-3 py-2 text-left text-sm hover:bg-white/10', i === sel && 'bg-sky-600/60')}>{x[0]}{values.has(x[0]) && <span className="float-right pl-2 font-semibold">{values.get(x[0])!.text}</span>}</button></li>)}{!shown.length && <li className="px-3 py-2 text-sm text-white/60">ไม่พบห้องนี้</li>}</ul>
            </div>)}
        </div>
        {bad.length > 0 && !list && <button type="button" onClick={() => (bad.length === 1 ? go(rooms.indexOf(bad[0])) : goAll(bad))} className="absolute left-2 top-14 flex max-w-[min(20rem,calc(100%-4.5rem))] items-start gap-2 rounded-xl bg-red-600 px-3 py-2 text-left text-xs font-medium hover:bg-red-700"><AlertTriangle className="h-4 w-4 shrink-0" /><span className="min-w-0">ผิดปกติ {bad.length} ห้อง: {bad.map((x) => x[0]).join(', ')}</span></button>}
        {notice && !r && <p role="status" className="absolute bottom-2 left-2 max-w-[calc(100%-1rem)] rounded-xl bg-slate-900/85 px-3 py-2 text-xs">{notice}</p>}
        {r && <div className={cn('absolute bottom-2 left-2 max-w-[calc(100%-1rem)] rounded-xl border border-white/15 bg-slate-900/90 py-2 pl-3 pr-1 backdrop-blur', rv && 'w-80')}>
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{r[0]}</p><p className="text-xs text-white/70">ประมาณ {(r[3] - r[1]).toFixed(1)} × {(r[4] - r[2]).toFixed(1)} ม. ในแบบจำลอง</p></div>
            <button type="button" onClick={() => go(sel!)} className="h-9 shrink-0 rounded-lg bg-sky-600 px-3 text-xs font-medium hover:bg-sky-500">ดูใกล้ ๆ</button>
            <button type="button" aria-label="ปิด" onClick={() => setSel(null)} className="grid h-9 w-9 shrink-0 place-items-center"><X className="h-4 w-4" /></button>
          </div>
          {rv && <div className="mt-1 border-t border-white/10 pr-2"><RoomDevices key={r[0]} v={rv} fresh={fresh} /></div>}
        </div>}
      </>}
      {match && <MatchDialog rooms={roomNames} onClose={() => setMatch(false)} onSaved={xweb.reload} />}
    </div>
  );
}
