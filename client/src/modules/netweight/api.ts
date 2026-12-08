import { get } from '@/api/client';

export interface Reading { id: number; at: string; line: string | null; customer: string | null; code: string | null; description: string | null; workOrder: string | null; netWeight: number; target: number | null; round: number }
export interface Summary { day: string; line: string | null; customer: string | null; code: string | null; n: number; avg: number | null; min: number | null; max: number | null; target: number | null }
export interface Filter { from: string; to: string; line?: string; customer?: string; code?: string }
const clean = (f: Filter) => Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined && v !== ''));

export const netweightApi = {
  options: () => get<{ lines: string[]; customers: string[] }>('/netweight/options'),
  summary: (f: Filter) => get<{ rows: Summary[] }>('/netweight/summary', clean(f)),
  readings: (f: Filter, limit: number, offset: number) => get<{ rows: Reading[]; total: number }>('/netweight/readings', { ...clean(f), limit, offset }),
};
