import { createContext, useContext } from 'react';
import type { ColumnFilter, DataSource, Widget } from '@/types';
import { daysBefore, todayTh } from '@/lib/today';

/** Values chosen in slicer widgets, shared by every widget on the canvas */
export interface DashCtxValue {
  /** the dashboard shown (widgets that store things of their own, e.g. รับทราบ of the records widget) */
  dashboardId?: string;
  slicers: Record<string, ColumnFilter | null>;
  setSlicer: (id: string, f: ColumnFilter | null) => void;
  widgets: Widget[];
  /** the page has the dark sea behind it: light text and lighter chart colours */
  dark?: boolean;
}
export const DashCtx = createContext<DashCtxValue>({ slicers: {}, setSlicer: () => undefined, widgets: [] });
export const useDash = () => useContext(DashCtx);

const YMD = /^\d{4}-\d{2}-\d{2}$/;
/** latest day chosen in the date slicers that target this widget (same sheet): "ถึง" of a range, today for "ตั้งแต่" only; undefined = none chosen */
function slicerEnd(ctx: DashCtxValue, widgetId: string, sheetId: string): string | undefined {
  let end: string | undefined;
  for (const s of ctx.widgets) {
    if (s.type !== 'slicer' || s.id === widgetId || s.style?.hidden || s.config?.mode !== 'date' || s.dataSource?.sheetId !== sheetId) continue;
    const targets: string[] = s.config.targets ?? [];
    if (targets.length && !targets.includes(widgetId)) continue;
    const f = ctx.slicers[s.id];
    if (!f) continue;
    const day = String(f.op === 'between' ? f.value2 : f.op === 'lte' ? f.value : f.op === 'gte' ? todayTh() : '').slice(0, 10);
    if (YMD.test(day) && (!end || day > end)) end = day;
  }
  return end;
}

/** Adds the filters of every active slicer that targets this widget (same sheet) */
export function withSlicers(ctx: DashCtxValue, widgetId: string, ds: DataSource | null): DataSource | null {
  if (!ds) return ds;
  const extra: ColumnFilter[] = [];
  // config.lastDays (+ optional lastDaysEnd = days before today the period ends, default 0): a period of its own, e.g. a trend line of the
  // 7 days up to the last day chosen in the date slicer while the cards show only the day(s) chosen. With no end chosen in a date slicer the
  // period ends lastDaysEnd days before today (the Delay Cold Storage line: yesterday); choosing today moves it to today.
  const self = ctx.widgets.find((x) => x.id === widgetId);
  const lastDays = Number(self?.config?.lastDays) || 0;
  if (lastDays > 0 && ds.xColumnId) {
    const end = slicerEnd(ctx, widgetId, ds.sheetId) ?? daysBefore(todayTh(), Number(self?.config?.lastDaysEnd) || 0);
    extra.push({ columnId: ds.xColumnId, op: 'between', value: daysBefore(end, lastDays - 1), value2: end } as ColumnFilter);
  }
  for (const s of ctx.widgets) {
    if (s.type !== 'slicer' || s.id === widgetId || s.style?.hidden) continue;
    if (lastDays > 0 && s.config?.mode === 'date') continue;
    const f = ctx.slicers[s.id];
    if (!f || s.dataSource?.sheetId !== ds.sheetId) continue;
    const targets: string[] = s.config.targets ?? [];
    if (targets.length && !targets.includes(widgetId)) continue;
    extra.push(f);
  }
  return extra.length ? { ...ds, filters: [...(ds.filters ?? []), ...extra] } : ds;
}

/** a colour that was chosen for a white card, light enough to read on the dark sea (hue kept) */
export function onDark<T extends string | null | undefined>(c: T): T {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c ?? ''); if (!m) return c;
  const x = m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1], [r, g, b] = [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
  const hi = Math.max(r, g, b), lo = Math.min(r, g, b), l = (hi + lo) / 2, d = hi - lo, s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  const h = !d ? 0 : hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4, to = Math.max(l, s < .25 ? .82 : .65);
  const f = (n: number) => { const k = (n + h * 2) % 12; return Math.round(255 * (to - s * Math.min(to, 1 - to) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); };
  return `#${f(0)}${f(8)}${f(4)}` as T;
}
