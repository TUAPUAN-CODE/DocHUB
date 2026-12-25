import { ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, CircleSlash, Clock, PowerOff, Unplug, Wrench } from 'lucide-react';
import { apiError } from '@/api/client';
import type { Kind, State } from './api';

const EVERY_MS = 5000;
export const STATE: Record<State, { label: string; icon: ReactNode; tone: string }> = {
  alarm: { label: 'Alarm', icon: <AlertTriangle />, tone: 'text-danger' },
  nolink: { label: 'ขาดการติดต่อ', icon: <Unplug />, tone: 'text-danger' },
  maintenance: { label: 'ซ่อมบำรุง', icon: <Wrench />, tone: 'text-warning' },
  off: { label: 'ปิดเครื่อง', icon: <PowerOff />, tone: 'text-muted' },
  ok: { label: 'ปกติ', icon: <CheckCircle2 />, tone: 'text-success' },
  waiting: { label: 'รอค่า', icon: <Clock />, tone: 'text-muted' },
  disabled: { label: 'ไม่ใช้งาน', icon: <CircleSlash />, tone: 'text-muted' },
};
/** what needs a look comes first */
export const ORDER: State[] = ['alarm', 'nolink', 'maintenance', 'off', 'ok', 'waiting', 'disabled'];
export const KINDS: [Kind, string][] = [['analog', 'ค่าที่วัด'], ['setpoint', 'Set point'], ['alarm', 'Alarm'], ['status', 'สถานะ'], ['input', 'Input'], ['output', 'Output']];
export const clock = (ms: number | null) => (ms === null ? '-' : new Date(ms).toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'medium' }));

/** Asks again every 5 s while the tab is visible; only the latest answer is kept. Stops when the answer is "not for you" or "not set up" (400 / 403). */
export function usePoll<T>(load: () => Promise<T>, key: unknown) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<{ status: number; message: string } | null>(null);
  const [again, setAgain] = useState(0);
  const fn = useRef(load); fn.current = load;
  useEffect(() => { setData(null); setError(null); }, [key]);
  useEffect(() => {
    let stop = false, timer = 0, done = false;
    const run = async () => {
      if (!document.hidden) {
        try { const d = await fn.current(); if (!stop) { setData(d); setError(null); } }
        catch (e) { const { status, message } = apiError(e); if (!stop) setError({ status, message }); done = status === 400 || status === 403; }
      }
      if (!stop && !done) timer = window.setTimeout(run, EVERY_MS);
    };
    void run();
    return () => { stop = true; clearTimeout(timer); };
  }, [key, again]);
  return { data, error: error?.message ?? null, status: error?.status ?? null, reload: useCallback(() => setAgain((n) => n + 1), []) };
}
