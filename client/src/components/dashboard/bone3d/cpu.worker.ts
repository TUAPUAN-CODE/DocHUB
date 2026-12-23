import { createCpuPainter, type Draw, type Points, type Shot } from './cpu';

/** draws one band of the skeleton away from the page (see cpu.ts). First message = the files, then one message per picture; the buffers go back and forth */
type Start = { points: Points; idx: Uint16Array; draw: Draw; tex: ArrayBuffer; tw: number; th: number };
type Job = { shot: Shot; out: ArrayBuffer; ids: ArrayBuffer };
const me = self as unknown as { onmessage: (e: MessageEvent<Start | Job>) => void; postMessage(m: unknown, t?: Transferable[]): void };
let painter: ReturnType<typeof createCpuPainter> | null = null;
me.onmessage = ({ data }) => {
  if ('points' in data) { painter = createCpuPainter(data.points, data.idx, data.draw, new Uint32Array(data.tex), data.tw, data.th); me.postMessage({ ready: true }); return; }
  const t = performance.now(), { shot, out, ids } = data; painter!.paint(shot, new Uint32Array(out), new Uint8Array(ids)); me.postMessage({ out, ids, ms: performance.now() - t }, [out, ids]);
};
