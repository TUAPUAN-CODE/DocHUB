import { RefObject, useEffect, useRef } from 'react';
import { openSea } from './sea/gpu';
import type { View } from './sea/ocean';

/**
 * Dashboard background "ทะเล" (background.theme = 'sea'): under water, looking up at the surface. No picture and no video: sea/ocean.ts works out the waves and the
 * light that comes through them, and the graphics card (sea/gpu.ts) or, in browsers without WebGL, the processor (sea/ocean.worker.ts) paints it. It moves at half the
 * speed of the page: at the top the surface, further down the dark deep. Reduced motion → painted only while scrolling.
 */
/** the frame of the view (16:9) on the page: it covers the first window; on phones the part under the sun is seen */
const place = (W: number, H: number, scroll: number, head: number) => { const s = Math.max(W, H * .96 / .5625); return { x: s > W ? -(s - W) * .53 : 0, y: head * .45 - scroll * .5, s }; };
const range = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

export function SeaBackdrop({ scroller }: { scroller: RefObject<HTMLElement> }) {
  const card = useRef<HTMLCanvasElement>(null), plain = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = card.current!, pl = plain.current!, still = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let sea: ReturnType<typeof openSea> = null, W = 0, H = 0, raf = 0, last = 0, t = 12, sig = '';
    try { sea = localStorage.getItem('bone3d') === 'cpu' ? null : openSea(cv); } catch (e) { console.error('sea:', e); }

    /* the graphics card: up to 30 pictures per second. cost = what a picture takes of the page (ms), late = how much later than planned they come: then fewer pixels */
    let q = Math.min(1.5, window.devicePixelRatio || 1), cost = 6, late = 0;
    const size = () => { W = cv.clientWidth; H = cv.clientHeight; if (sea) { cv.width = Math.max(1, Math.round(W * q)); cv.height = Math.max(1, Math.round(H * q)); } sig = ''; };
    const paint = (v: View, gap: number, planned: number) => {
      const a = performance.now(); sea!.paint(v); cost = cost * .95 + (performance.now() - a) * .05;
      if (gap < 1000) late = late * .95 + (gap - planned) * .05; if (late > 32 && q > .45) { q = Math.max(.45, q * .72); late = 0; size(); }
    };

    /* the processor: a worker paints, the page only shows. k = its share of the pixels of the screen; ms = what a picture takes: about 40 % of one core */
    let worker: Worker | null = null, busy = false, spare: ArrayBuffer | null = null, k = .75, ms = 20, n = 0, fell = false, shown: number | null = null;
    const hire = () => {
      worker = new Worker(new URL('./sea/ocean.worker.ts', import.meta.url), { type: 'module' });
      worker.onerror = (e) => { console.error('sea:', e.message); worker?.terminate(); busy = true; }; // the calm colours of the page stay
      worker.onmessage = ({ data }: MessageEvent<{ view: View; out: ArrayBuffer; ms: number }>) => {
        const v = data.view; busy = false; spare = data.out; if (pl.width !== v.w || pl.height !== v.h) { pl.width = v.w; pl.height = v.h; }
        pl.getContext('2d', { alpha: false })!.putImageData(new ImageData(new Uint8ClampedArray(data.out, 0, v.w * v.h * 4), v.w, v.h), 0, 0); shown = v.y * H / v.h; pl.style.transform = '';
        if (++n < 6) return; ms = ms * .9 + data.ms * .1; // the first pictures are slower: not counted
        if (n > 20 && ms > 30 && k > .45) { k = Math.max(.45, k * Math.sqrt(24 / ms)); fell = true; n = 0; } else if (n > 40 && ms < 14 && !fell && k < 1) { k = Math.min(1, k * 1.16); n = 0; }
      };
    };
    const ask = (b: ReturnType<typeof place>) => {
      if (!worker) hire(); const w = Math.max(16, Math.round(W * k)), h = Math.max(16, Math.round(H * k)), z = w / W, out = spare && spare.byteLength >= w * h * 4 ? spare : new ArrayBuffer(w * h * 4);
      spare = null; busy = true; worker!.postMessage({ view: { w, h, x: b.x * z, y: b.y * z, s: b.s * z, t }, out }, [out]);
    };

    const lost = (e: Event) => { e.preventDefault(); sea?.lost(); }, back = () => { try { sea?.back(); } catch (e) { console.error('sea:', e); } }; // the graphics driver was reset: the processor paints until it is back
    cv.addEventListener('webglcontextlost', lost); cv.addEventListener('webglcontextrestored', back);
    const ro = new ResizeObserver(size); ro.observe(cv); size();
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const el = scroller.current; if (!el || !W || !H) return;
      const onCard = !!sea?.ok(), b = place(W, H, el.scrollTop, Math.max(0, el.getBoundingClientRect().top - cv.getBoundingClientRect().top)), gap = now - last;
      if (!onCard && shown !== null) pl.style.transform = `translateY(${b.y - shown}px)`; // follows the page between two pictures
      const planned = b.y + b.s * .3 < 0 ? 100 : onCard ? range(cost * 4, 30, 66) : range(ms * 2.4, 45, 90); if (gap < planned || (!onCard && busy)) return;
      const see = `${b.y}|${onCard}|${W}|${H}`; last = now; if (still && see === sig) return; sig = see; if (!still) t += Math.min(.1, gap / 1000);
      cv.style.visibility = onCard ? '' : 'hidden'; pl.style.visibility = onCard ? 'hidden' : '';
      if (onCard) { const z = cv.width / W; paint({ w: cv.width, h: cv.height, x: b.x * z, y: b.y * z, s: b.s * z, t }, gap, planned); } else ask(b);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); worker?.terminate(); cv.removeEventListener('webglcontextlost', lost); cv.removeEventListener('webglcontextrestored', back);
      setTimeout(() => { if (!cv.isConnected) sea?.close(); }); // not when React mounts the same canvas again (dev)
    };
  }, [scroller]);
  return <div className="dash-sea-bg" aria-hidden><canvas ref={card} /><canvas ref={plain} /></div>;
}
