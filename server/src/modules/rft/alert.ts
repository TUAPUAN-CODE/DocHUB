/**
 * Daily LINE message about yesterday's %RFT: sent once a day (from the chosen hour) when a scope (ITC-SK, PF1, PF2, a container type)
 * is under its threshold. Pure logic only — the settings, the data and the sending are in routes.ts.
 */
export interface RftAlertCfg {
  enabled: boolean;
  /** LINE userId / groupId / roomId (the ids that talked to the bot are listed in LineTargets) */ targetId: string;
  /** hour of the day (local time) from which yesterday's message may be sent */ hour: number;
  /** fraction (0.97 = 97 %); null = each scope's own target */ thresholdPct: number | null;
  /** last day (YYYY-MM-DD, local) a message was handled — one per day */ lastSent: string | null;
}
export const DEFAULT_ALERT: RftAlertCfg = { enabled: false, targetId: '', hour: 8, thresholdPct: null, lastSent: null };

export interface AlertRow { label: string; rft: number; limit: number; production: number; nrft: number }

const pad = (n: number) => String(n).padStart(2, '0');
/** local date + hour for a timezone offset in minutes */
export function localParts(now: Date, offsetMin: number): { date: string; hour: number } {
  const t = new Date(now.getTime() + offsetMin * 60000);
  return { date: `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`, hour: t.getUTCHours() };
}
export function previousDay(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}
export const isDue = (cfg: RftAlertCfg, local: { date: string; hour: number }) => cfg.enabled && !!cfg.targetId && local.hour >= cfg.hour && cfg.lastSent !== local.date;

const fmt = (v: number, d = 2) => (v * 100).toFixed(d) + '%';
const thDate = (iso: string) => { const [y, m, d] = iso.split('-'); return `${+d}/${+m}/${+y}`; };

/** null when nothing is under its limit */
export function buildRftMessage(date: string, rows: AlertRow[], problems: { problem: string; qty: number }[], link: string | null): string | null {
  const bad = rows.filter((r) => r.rft < r.limit);
  if (!bad.length) return null;
  const lines = [`⚠️ %RFT ต่ำกว่าเป้า · ${thDate(date)}`];
  for (const r of bad) lines.push(`• ${r.label}: ${fmt(r.rft)} (เป้า ${fmt(r.limit, 1)} · NRFT ${Math.round(r.nrft).toLocaleString('en-US')} / ผลิต ${Math.round(r.production).toLocaleString('en-US')})`);
  if (problems.length) {
    lines.push('', 'ปัญหา NRFT สูงสุด');
    problems.slice(0, 3).forEach((p, i) => lines.push(`${i + 1}. ${p.problem} — ${Math.round(p.qty).toLocaleString('en-US')}`));
  }
  if (link) lines.push('', link);
  const text = lines.join('\n');
  return text.length > 4800 ? `${text.slice(0, 4750)}\n… (ตัดข้อความ ดูต่อในระบบ)` : text;
}
