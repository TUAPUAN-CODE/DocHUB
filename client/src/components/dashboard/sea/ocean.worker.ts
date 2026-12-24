import { createSeaPainter, type View } from './ocean';

/** paints the sea away from the page, for browsers without WebGL: one message per picture, the buffer goes back and forth */
const me = self as unknown as { onmessage: (e: MessageEvent<{ view: View; out: ArrayBuffer }>) => void; postMessage(m: unknown, t: Transferable[]): void };
let painter: ReturnType<typeof createSeaPainter> | null = null;
me.onmessage = ({ data: { view, out } }) => { const t = performance.now(); (painter ??= createSeaPainter()).paint(view, new Uint32Array(out, 0, view.w * view.h)); me.postMessage({ view, out, ms: performance.now() - t }, [out]); };
