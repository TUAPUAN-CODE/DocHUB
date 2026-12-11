import type { ColumnFilter, Widget } from '@/types';

/** today's date in Thailand (yyyy-mm-dd), whatever time zone this computer is set to */
export const todayTh = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());

/** yyyy-mm-dd `n` days before the given yyyy-mm-dd (calendar arithmetic, no time zone involved) */
export function daysBefore(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

/**
 * What a dashboard starts with: every date filter (slicer in "date" mode) set to today, so opening the dashboard reads only today's rows
 * instead of the whole history. A slicer opts out with `config.defaultToday = false` (property panel: "เปิดมาแล้วตั้งเป็นวันนี้").
 * `config.defaultPeriod = 'month'` starts with the 1st of this month to today instead (charts with one point per day),
 * `'7d'` with the last 7 days (today and the 6 days before it), `'yesterday'` with yesterday only.
 */
export function todaySlicers(widgets: Widget[], today = todayTh()): Record<string, ColumnFilter | null> {
  const out: Record<string, ColumnFilter | null> = {};
  for (const w of widgets) {
    if (w.type !== 'slicer' || w.style?.hidden || w.config?.mode !== 'date' || w.config?.defaultToday === false || !w.dataSource?.xColumnId) continue;
    const p = w.config?.defaultPeriod;
    const yesterday = p === 'yesterday';
    const from = p === 'month' ? `${today.slice(0, 8)}01` : p === '7d' ? daysBefore(today, 6) : yesterday ? daysBefore(today, 1) : today;
    const to = yesterday ? from : today;
    out[w.id] = { columnId: w.dataSource.xColumnId, op: 'between', value: from, value2: to } as ColumnFilter;
  }
  return out;
}
