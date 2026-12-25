import { PointerEvent as RPointerEvent, ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Minus, Pause, Play, Plus, Rotate3d } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { fmtNumber } from '@/lib/format';
import type { ColumnFilter, Widget } from '@/types';
import { onDark, useDash, withSlicers } from '../dashContext';
import { useWidgetData } from '../useWidgetData';
import { FishView } from './icons';
import { BONE_PARTS, partCounts, partNo, VER, type PartCount } from './parts';

type Part = (typeof BONE_PARTS)[number];
type Scene = Awaited<ReturnType<typeof import('./model')['createBoneScene']>>;
const VIEW_BUTTONS = [['side', 'ด้านข้าง'], ['top', 'ด้านบน'], ['front', 'ด้านหน้า'], ['tilt', 'เฉียง']] as const;

/** remembered while the page is open: a graphics card that gave no WebGL once is not asked again. localStorage bone3d = 'cpu' forces it (support) */
const noGpu = { on: (() => { try { return localStorage.getItem('bone3d') === 'cpu'; } catch { return false; } })() };

/** thin measuring lines around the skeleton (part of the anatomy picture): a faint wide stroke under a fine one looks like a glow and is cheap to draw */
function drawArcs(x: CanvasRenderingContext2D, s: Scene, alpha: number) {
  const path = (p: [number, number][]) => { x.moveTo(...p[0]); for (let i = 1; i < p.length - 1; i++) x.quadraticCurveTo(...p[i], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2); x.lineTo(...p[p.length - 1]); };
  const line = (ps: [number, number][][], a: number) => { x.beginPath(); ps.forEach(path); x.strokeStyle = '#6fd8ea'; x.lineWidth = 3.5; x.globalAlpha = a * .13; x.stroke(); x.strokeStyle = '#cdeef3'; x.lineWidth = .9; x.globalAlpha = a; x.stroke(); };
  const dot = (p: [number, number], r: number, a: number) => { const g = x.createRadialGradient(...p, 0, ...p, r); g.addColorStop(0, '#eaffff'); g.addColorStop(.22, 'rgba(150,235,245,.75)'); g.addColorStop(1, 'rgba(90,200,225,0)'); x.globalAlpha = a; x.fillStyle = g; x.beginPath(); x.arc(...p, r, 0, 7); x.fill(); };
  line(s.strings(), alpha * .34);
  const { k, list } = s.arcs(); if (k < .02) return;
  for (const a of list) { line([a.line, a.cross], alpha * k * .78); line(a.marks, alpha * k * .6); dot(a.at, 9, alpha * k * .9); dot(a.cross[0], 6, alpha * k * .7); }
}

/**
 * Widget "โมเดลก้างปลา 3D": the skeleton swims, each bone part has the colour of its card, and tapping a bone or a card opens the counts of
 * that part. Data = one series per bone column, x = กะ (parts.ts); the dashboard's slicers apply as to any chart.
 */
export function BoneFishBody({ w, refreshKey, editing }: { w: Widget; refreshKey: number; editing?: boolean }) {
  const ctx = useDash();
  const ds = withSlicers(ctx, w.id, w.dataSource);
  const { data, error } = useWidgetData('table', ds, refreshKey);
  const counts = useMemo(() => partCounts(data), [data]);
  const [hot, setHot] = useState<number | null>(null);
  const [open, setOpen] = useState<Part | null>(null);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [spin, setSpin] = useState(false);
  const [cpu, setCpu] = useState(() => noGpu.on); // no WebGL in this browser (or only emulated): the same fish drawn by the processor
  const [play, setPlay] = useState(() => !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const box = useRef<HTMLDivElement>(null), bar = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), lines = useRef<HTMLCanvasElement>(null);
  const cards = useRef(new Map<number, HTMLButtonElement>());
  const scene = useRef<Scene | null>(null);
  const live = useRef({ hot, play, open: 0 });
  live.current = { hot: open?.n ?? hot, play, open: open?.n ?? 0 };
  // the window of a part stands on the other side than its card, so the card, its line and the enlarged bone stay in view; a card in the middle leaves it where it is
  const [side, setSide] = useState<{ left: boolean; gap: number }>({ left: false, gap: 24 });
  useEffect(() => {
    const el = box.current; if (!open || !el) return;
    setSpin(false);
    const row = BONE_PARTS.filter((p) => p.top === open.top).findIndex((p) => p.n === open.n), r = el.getBoundingClientRect(), z = Number(getComputedStyle(document.documentElement).getPropertyValue('--ui-zoom')) || 1;
    setSide((s) => { const left = row > 2 || (row === 2 && s.left); return { left, gap: Math.max(12, (left ? r.left : window.innerWidth - r.right) / z + 8) }; });
    el.scrollIntoView({ block: window.innerWidth < 640 ? 'start' : 'nearest', behavior: 'smooth' });
  }, [open]);
  const useCpu = () => { noGpu.on = true; setReady(false); setSpin(false); setCpu(true); };

  useEffect(() => {
    let dead = false, raf = 0, last = 0, t = 1.2, visible = true, slow = 0, cap = 2.6, first = true;
    let L: { W: number; H: number; top: number; h: number; scale: number; cards: Map<number, [number, number]> } | null = null;
    const root = box.current!, cv = canvas.current!, ln = lines.current!;
    const layout = () => {
      const v = bar.current; if (v) { const step = (v.firstElementChild as HTMLElement).offsetHeight + 5; v.style.setProperty('--rows', String([8, 4, 2].find((n) => n * step - 5 <= v.clientHeight) ?? 1)); }
      const s = scene.current; if (!s || !root.clientWidth) return;
      const W = root.clientWidth, H = root.clientHeight, r = root.getBoundingClientRect(), scale = r.width / W || 1; // the dashboard canvas is zoomed with CSS
      const c = cv.getBoundingClientRect(), seen = Math.max(.75, (window.devicePixelRatio || 1) * scale), dpr = Math.min(2, cap, seen), fine = Math.min(cap, seen * 1.5); // the bones are drawn finer than the screen and shrunk: sharp lines, no jagged edges
      L = { W, H, top: (c.top - r.top) / scale, h: c.height / scale, scale, cards: new Map() };
      for (const p of BONE_PARTS) { const b = cards.current.get(p.n)?.getBoundingClientRect(); if (b) L.cards.set(p.n, [(b.left - r.left + b.width / 2) / scale, ((p.top ? b.bottom : b.top) - r.top) / scale]); }
      s.setSize(W, L.h, cpu ? dpr : fine);
      ln.width = Math.round(W * dpr); ln.height = Math.round(H * dpr);
    };
    // the part whose window is open is held in the middle of the piece of the canvas that nothing covers (cards, window, edge of the page)
    let aimed = 0;
    const aim = (now: number) => {
      const s = scene.current, n = live.current.open; if (!s || now - aimed < 120) return; aimed = now;
      if (!n) { s.focus(0); return; }
      const c = cv.getBoundingClientRect(), rows = [...root.querySelectorAll('.bone-row')].map((x) => x.getBoundingClientRect()), d = document.querySelector('.bone-dialog')?.getBoundingClientRect();
      let l = Math.max(c.left, 0), r = Math.min(c.right, window.innerWidth), a = Math.max(c.top, rows[0].bottom, 0), b = Math.min(c.bottom, rows[1].top, window.innerHeight);
      if (d) { if (d.width > c.width * .7) b = Math.min(b, d.top); else if (d.left + d.right > c.left + c.right) r = Math.min(r, d.left); else l = Math.max(l, d.right); }
      if (r - l < 80 || b - a < 80) { l = c.left; r = c.right; a = c.top; b = c.bottom; }
      s.focus(n, { x: (l - c.left) / c.width, y: (a - c.top) / c.height, w: (r - l) / c.width, h: (b - a) / c.height });
    };
    const draw = () => {
      if (!L || !scene.current) return;
      const x = ln.getContext('2d')!, k = ln.width / L.W, on = live.current.hot, close = scene.current.close(), calm = .3 + .7 * scene.current.facing(); // turned round, the lines cross: they step back, the rings stay
      x.setTransform(k, 0, 0, k, 0, 0); x.clearRect(0, 0, L.W, L.H);
      x.save(); x.beginPath(); x.rect(0, L.top, L.W, L.h); x.clip(); x.translate(0, L.top); drawArcs(x, scene.current, (on ? .4 : 1) * (1 - .8 * close)); x.restore();
      for (const p of BONE_PARTS) {
        const c = L.cards.get(p.n); if (!c) continue;
        const [ux, uy] = scene.current.spot(p.n), sx = Math.max(0, Math.min(L.W, ux)), sy = L.top + Math.max(0, Math.min(L.h, uy)), out = sx !== ux || sy !== L.top + uy; // enlarged: the bone can be outside the window, then only the dot at the card stays
        const own = on === p.n, y0 = c[1] + (p.top ? 9 : -9); // a glowing dot at the card, a ring on the bone
        x.globalAlpha = !on || own ? 1 : .22 * (1 - .7 * close); x.strokeStyle = x.fillStyle = p.color; x.shadowColor = p.color; x.shadowBlur = cpu ? 0 : 6;
        const ga = x.globalAlpha, la = own ? ga : ga * calm, wide = own ? 3 : 1.4;
        if (!out) {
          x.beginPath(); x.moveTo(c[0], y0); x.bezierCurveTo(c[0], y0 + (sy - y0) * .5, sx, sy - (sy - y0) * .42, sx, sy);
          if (cpu) { x.globalAlpha = la * .16; x.lineWidth = wide + 5; x.stroke(); } // a blurred shadow is slow without a graphics card: a faint wide line instead
          x.globalAlpha = la; x.lineWidth = wide; x.stroke();
        } x.globalAlpha = ga;
        x.beginPath(); x.arc(c[0], y0, 4, 0, 7); x.fill(); x.shadowBlur = 0; if (out) continue;
        x.fillStyle = '#04182a'; x.lineWidth = 2; x.beginPath(); x.arc(sx, sy, own ? 7.5 : 5.5, 0, 7); x.fill(); x.stroke(); x.fillStyle = p.color; x.beginPath(); x.arc(sx, sy, own ? 4 : 2.6, 0, 7); x.fill();
      }
    };
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!visible || !scene.current) { last = now; return; }
      const raw = (now - last) / 1000, dt = Math.min(.05, raw); last = now;
      if (live.current.play) t += dt;
      // the zoom of the dashboard changed (full screen, + / −): sharpness follows
      if (L && Math.abs(root.getBoundingClientRect().width / L.W - L.scale) > .01) layout();
      if (raw < 1 && !cpu) { slow = slow * .97 + raw * .03; if (slow > .040 && cap > 1) { cap = cap > 2 ? 1.6 : 1; slow = 0; layout(); } } // weak machine: fewer pixels
      aim(now);
      scene.current.render(t, dt, live.current.hot, !live.current.play, shown);
    };
    const shown = () => { draw(); if (first) { first = false; setReady(true); } }; // the still picture goes when the first picture of the model is there
    const io = new IntersectionObserver((e) => { visible = e[0].isIntersecting; }, { rootMargin: '80px' });
    const ro = new ResizeObserver(layout); // the cards too: they change width when the counts arrive or the cat takes the corner, and the lines start at them
    void import('./model').then(({ createBoneScene }) => (dead ? null : createBoneScene(cv, Object.fromEntries(BONE_PARTS.map((p) => [p.n, p.color])), cpu, () => { if (!dead) { console.warn('3D fish: the graphics card stopped, drawn by the processor from now on'); useCpu(); } }))).then((s) => {
      if (!s) return; if (dead) { s.dispose(); return; }
      scene.current = s; layout(); io.observe(root); ro.observe(root); ro.observe(cv); if (bar.current) ro.observe(bar.current); cards.current.forEach((c) => ro.observe(c));
      last = performance.now(); raf = requestAnimationFrame(frame);
    }).catch((e) => { if (dead) return; if (cpu) { console.error('3D fish not loaded:', e); setFailed(true); } else { console.info('3D fish: no WebGL in this browser, drawn by the processor'); useCpu(); } });
    return () => { dead = true; cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); scene.current?.dispose(); scene.current = null; };
  }, [cpu]);

  // drag = turn (a finger moving up / down still scrolls the page: touch-action pan-y), tap = open the part
  const press = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const over = useRef(0);
  const at = (e: RPointerEvent) => { const r = canvas.current!.getBoundingClientRect(), k = canvas.current!.clientWidth / r.width; return [(e.clientX - r.left) * k, (e.clientY - r.top) * k] as const; };
  const down = (e: RPointerEvent) => { if (editing) return; press.current = { x: e.clientX, y: e.clientY, moved: false }; (e.target as HTMLElement).setPointerCapture?.(e.pointerId); };
  const move = (e: RPointerEvent) => {
    if (editing || !scene.current) return;
    const p = press.current;
    if (p) {
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      if (!p.moved && Math.hypot(dx, dy) < 6) return;
      p.moved = true; p.x = e.clientX; p.y = e.clientY; scene.current.drag(dx, e.pointerType === 'touch' ? 0 : dy);
    } else if (e.pointerType !== 'touch' && performance.now() - over.current > 50) { over.current = performance.now(); const n = scene.current.hit(...at(e)); setHot(n); canvas.current!.style.cursor = n ? 'pointer' : ''; }
  };
  const up = (e: RPointerEvent) => {
    const p = press.current; press.current = null;
    if (!p || p.moved || !scene.current) return;
    const n = scene.current.hit(...at(e)); if (n) setOpen(BONE_PARTS.find((x) => x.n === n) ?? null);
  };

  // config.zeroColor as on a number card: 0 found = this colour, nothing recorded = grey, found = config.color. Without it the numbers have the colour of the part
  const tone = (v: number) => (!data || !w.config?.zeroColor ? undefined : { color: v ? onDark(w.config.color || '#DC2626') : data.totalRows > 0 ? onDark(w.config.zeroColor) : '#a9bdc7' });
  const card = (p: Part) => {
    const c = counts[p.n];
    return (
      <button key={p.n} type="button" ref={(el) => { if (el) cards.current.set(p.n, el); else cards.current.delete(p.n); }} data-part={p.n} className="bone-card" style={{ ['--c' as string]: p.color }} data-on={(open?.n ?? hot) === p.n || undefined} data-sizes={!!c?.sizes.length || undefined}
        onClick={() => !editing && setOpen(p)} onPointerEnter={(e) => e.pointerType !== 'touch' && setHot(p.n)} onPointerLeave={() => setHot(null)}>
        <span className="nm"><span>No.{p.n}<em> {p.name}</em></span></span>
        <b style={tone(c?.total ?? 0)}>{data ? fmtNumber(c?.total ?? 0, 0) : '…'}</b>
        <img src={`/bone3d/cut${p.n}.webp`} alt="" draggable={false} />
        {!!c?.sizes.length && <span className="sz">{c.sizes.map((s) => <span key={s.label}><i>{s.label.replace(/\s*cm$/i, '')}<em> cm</em></i><strong style={tone(s.value)}>{fmtNumber(s.value, 0)}</strong></span>)}</span>}
      </button>
    );
  };
  // the name of a button shows beside it when it is pointed at (index.css)
  const btn = (key: string, label: string, icon: ReactNode, on: () => void, pressed?: boolean) => <button key={key} type="button" aria-label={label} aria-pressed={pressed} onClick={on}>{icon}</button>;
  return (
    <div ref={box} className="bone-fish" data-bone3d>
      <div className="bone-row">{BONE_PARTS.filter((p) => p.top).map(card)}</div>
      <div className="bone-stage">
        {/* the same view as a still picture while the model loads */}
        {!ready && <img src={`/bone3d/tuna-still.webp${VER}`} alt="โครงกระดูกปลา" draggable={false} />}
        {!failed && <canvas key={cpu ? 'cpu' : 'gpu'} ref={canvas} className="bone-canvas" aria-label="โครงกระดูกปลา 3 มิติ ลากเพื่อหมุน แตะก้างเพื่อดูจำนวน" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { press.current = null; }} onPointerLeave={() => { if (!press.current) setHot(null); }} />}
      </div>
      {error && <p className="bone-wait">{error}</p>}
      <div className="bone-row">{BONE_PARTS.filter((p) => !p.top).map(card)}</div>
      {!failed && (
        <div ref={bar} className="bone-view" role="toolbar" aria-label="มุมมองปลา">
          {VIEW_BUTTONS.map(([k, l]) => btn(k, l, <FishView of={k} />, () => { setSpin(false); scene.current?.view(k); }))}
          {btn('spin', spin ? 'หยุดหมุน' : 'หมุนรอบตัว', <Rotate3d />, () => { scene.current?.setSpin(!spin); setSpin(!spin); }, spin)}
          {btn('swim', play ? 'หยุดว่าย' : 'ว่ายต่อ', play ? <Pause /> : <Play />, () => setPlay(!play))}
          {btn('out', 'ซูมออก', <Minus />, () => scene.current?.zoomBy(1 / 1.25))}
          {btn('in', 'ซูมเข้า', <Plus />, () => scene.current?.zoomBy(1.25))}
        </div>
      )}
      <canvas ref={lines} className="bone-lines" aria-hidden />
      <PartDialog w={w} part={open} count={open ? counts[open.n] : undefined} all={Object.values(counts).reduce((t, c) => t + c.total, 0)} carts={data?.totalRows ?? 0} refreshKey={refreshKey} side={side} onPart={setOpen} onClose={() => setOpen(null)} />
    </div>
  );
}

const Bars = ({ title, rows, color }: { title: string; rows: { label: string; value: number }[]; color: string }) => {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div>
      <p className="mb-1 text-sm font-semibold">{title}</p>
      {rows.map((r) => (
        <div key={r.label} className="grid grid-cols-[64px_1fr_56px] items-center gap-2 text-sm">
          <span>{r.label}</span>
          <span className="h-3 rounded-[3px] shadow-[inset_0_0_0_1px_#0002]" style={{ width: `${(r.value / max) * 100}%`, minWidth: 2, background: color }} />
          <span className="text-right tabular-nums">{fmtNumber(r.value, 0)}</span>
        </div>
      ))}
    </div>
  );
};

/** the small window of one part: count, sizes, shifts and the trend over the period chosen on the dashboard */
function PartDialog({ w, part: given, count, all, carts, refreshKey, side, onPart, onClose }: { w: Widget; part: Part | null; count?: PartCount; all: number; carts: number; refreshKey: number; side: { left: boolean; gap: number }; onPart: (p: Part) => void; onClose: () => void }) {
  const ctx = useDash();
  // the part stays on screen while the window fades out
  const kept = useRef<{ part: Part; count?: PartCount } | null>(null);
  if (given) kept.current = { part: given, count };
  const part = kept.current?.part, c = kept.current?.count;
  const ds = withSlicers(ctx, w.id, w.dataSource);
  const slicer = ctx.widgets.find((x) => x.type === 'slicer' && x.config?.mode === 'date' && x.dataSource?.sheetId === ds?.sheetId);
  const dateCol: string | null = w.config.dateColumnId ?? slicer?.dataSource?.xColumnId ?? null;
  const range = (slicer ? ctx.slicers[slicer.id] : null) as (ColumnFilter & { value?: string; value2?: string }) | null;
  const days = range?.value && range?.value2 ? (Date.parse(range.value2) - Date.parse(range.value)) / 86400000 + 1 : Infinity;
  const byDay = days <= 62;
  const series = (w.dataSource?.series ?? []).filter((s) => partNo(s.label) === part?.n);
  const trend = useWidgetData('table', given && ds && dateCol && series.length && days > 1
    ? { ...ds, xColumnId: dateCol, xBucket: byDay ? 'day' : 'month', sort: 'x_asc', limit: 120, groupByColumnId: null, series } : null, refreshKey).data;
  const points = trend?.categories.map((k, i) => ({ k, v: trend.series.reduce((t, s) => t + (s.values[i] ?? 0), 0) })) ?? [];
  const max = Math.max(1, ...points.map((p) => p.v));
  if (!part) return null;
  return (
    <Modal open={!!given} onClose={onClose} size="sm" floating className="bone-dialog overflow-hidden" bodyClassName="!p-0" style={{ ['--gap' as string]: `${side.gap}px`, ['--l' as string]: side.left ? 'var(--gap)' : 'auto', ['--r' as string]: side.left ? 'auto' : 'var(--gap)' }}>
      <div className="bone-top flex items-center gap-3 p-3.5 text-[#06202f]" style={{ background: part.color }}>
        {/* the whole photo, never cropped or blown up: the photos are small (about 160 px of real detail) */}
        <img src={`/bone3d/cut${part.n}.webp`} alt="" className="h-[72px] w-[104px] shrink-0 rounded-lg bg-[#0b2230] object-contain p-1.5" />
        <div>
          <h2 className="text-[17px] font-semibold leading-tight">No.{part.n} {part.name}</h2>
          <p><b className="text-[34px] font-semibold leading-tight tabular-nums">{fmtNumber(c?.total ?? 0, 0)}</b> ชิ้น</p>
        </div>
        <div className="ml-auto flex self-start">{([[-1, 'ส่วนก่อนหน้า', ChevronLeft], [1, 'ส่วนถัดไป', ChevronRight]] as const).map(([d, l, I]) => (
          <button key={d} type="button" aria-label={l} title={l} onClick={() => onPart(BONE_PARTS.find((x) => x.n === (part.n + d + 9) % 10 + 1)!)} className="grid h-10 w-8 place-items-center rounded-lg hover:bg-black/10"><I className="h-6 w-6" /></button>
        ))}</div>
      </div>
      <div className="grid gap-3 p-4 text-[#0b2a3d]">
        <p className="text-[15px]">จากที่สุ่ม <b>{fmtNumber(carts, 0)}</b> คัน คิดเป็น <b>{all ? fmtNumber(((c?.total ?? 0) / all) * 100, 1) : '0'}%</b> ของก้างที่พบทั้งหมด</p>
        {!!c?.sizes.length && <Bars title="แยกขนาด" rows={c.sizes} color={part.color} />}
        {!!c?.shifts.length && <Bars title="แยกกะ" rows={c.shifts} color={part.color} />}
        {points.length > 1 && (
          <div>
            <p className="mb-1 text-sm font-semibold">{byDay ? 'รายวัน' : 'รายเดือน'} (สูงสุด {fmtNumber(max, 0)} ชิ้น)</p>
            <div className="flex h-[58px] items-end gap-[3px]">{points.map((p) => <span key={p.k} title={`${p.k}: ${fmtNumber(p.v, 0)} ชิ้น`} className="flex-1 rounded-t-[2px] shadow-[inset_0_0_0_1px_#0002]" style={{ height: `${(p.v / max) * 100}%`, minHeight: 2, background: part.color }} />)}</div>
            <div className="flex justify-between text-[13px] text-[#43606f]"><span>{points[0].k}</span><span>{points[points.length - 1].k}</span></div>
          </div>
        )}
        <button type="button" onClick={onClose} className="bone-shut h-11 rounded-[10px] bg-[#04304f] font-medium text-white">ปิด</button>
      </div>
    </Modal>
  );
}
