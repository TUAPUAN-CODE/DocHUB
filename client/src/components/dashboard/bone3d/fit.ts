import type { Widget } from '@/types';

/** canvas units: the least height at which the bones can still be read · the room under the filters and totals from which all of it shares one screen · free water above and below */
const LEAST = 420, WITH_TOP = 470, GAP = 6;
/** the height from which the fish cannot get any larger, because it is as wide as the window: in full screen it gets the whole window unless there is more room than this */
const LARGEST = 660;

/**
 * Viewing a dashboard with the 3D fish: the fish and its ten cards are read together, so they get no more height than the window shows (`seen` = height of
 * the window in canvas units, at the zoom that fits the width). What is under them moves up by the same amount (`cut`). In edit mode the made size is shown.
 * With another widget beside the fish the layout stays as it was made. `full` = full screen: there the fish is as large as it can be.
 */
export function fitFish(ws: Widget[], seen: number, full = false): { widgets: Widget[]; cut: number } {
  const fish = ws.find((w) => w.type === 'bone3d' && !w.style?.hidden), end = fish ? fish.y + fish.h : 0;
  if (!fish || !seen || ws.some((w) => w !== fish && !w.style?.hidden && w.y < end && w.y + w.h > fish.y)) return { widgets: ws, cut: 0 };
  const under = seen - fish.y - GAP, h = Math.min(fish.h, Math.max(LEAST, Math.round(under >= (full ? LARGEST : WITH_TOP) ? under : seen - 2 * GAP))), cut = fish.h - h;
  return { widgets: cut ? ws.map((w) => (w === fish ? { ...w, h } : w.y >= end ? { ...w, y: w.y - cut } : w)) : ws, cut };
}

/** the scroll position (px) that shows the fish with all its cards: the top of the page where the filters and totals fit in with them. null = no fish */
export function fishAt(fish: Widget | undefined, zoom: number, height: number): number | null {
  if (!fish) return null;
  return (fish.y + fish.h) * zoom <= height ? 0 : Math.max(0, Math.round(fish.y * zoom - (height - fish.h * zoom) / 2));
}

/**
 * Where a scroll stops close to that position, coming nearer, this gives it (px), so the page goes the last bit by itself; null = leave the page where it is:
 * far away, already there, on the way out, or the whole fish can be seen anyway.
 */
export function settle(from: number, now: number, fish: Widget | undefined, zoom: number, height: number): number | null {
  const to = fishAt(fish, zoom, height);
  if (!fish || to === null || height - fish.h * zoom > 4 * GAP * zoom) return null;
  const was = from - to, is = now - to;
  return Math.abs(is) > 1.5 && Math.abs(is) <= 64 && (was * is < 0 || Math.abs(is) < Math.abs(was)) ? to : null;
}
