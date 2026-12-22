import type { IrLineRow, IrWhRow, SapRow } from './parse';

/**
 * %RFT as in the Power BI report:
 *   NRFT (ITC-SK) = NRFT PD (IR QC Line, จำนวน NRFT) + NRFT ปิดฉลาก (IR QC ปิดฉลาก, จำนวน Rework)
 *   %NRFT = NRFT / ยอดผลิต · %RFT = 1 − %NRFT · %RFT WH = 1 − (Rework Load / ยอดผลิต)
 * Dates: IR Line by วันผลิต, ปิดฉลาก / Load by วันที่ออกรายงาน, ยอดผลิต by Posting Date (SAP) or by the daily sheet.
 */
export interface ProdRow { date: string; plant: string | null; pkg: string | null; qty: number; shift?: string | null; line?: string | null; /** source rows behind this row (summary rows stand for many) */ n?: number }
export interface Slice { plant?: string | null; pkg?: string | null; from?: string; to?: string }
export interface Rft {
  production: number; nrftPd: number; nrftLabel: number; nrftTotal: number; nrftWh: number;
  nrftPct: number | null; rftPct: number | null; rftPdPct: number | null; rftWhPct: number | null;
}

const within = (d: string | null, s: Slice) => !!d && (!s.from || d >= s.from) && (!s.to || d <= s.to);
const matches = (r: { plant: string | null; pkg: string | null }, s: Slice) => (!s.plant || r.plant === s.plant) && (!s.pkg || r.pkg === s.pkg);
const sum = (xs: (number | null | undefined)[]) => xs.reduce<number>((a, b) => a + (b ?? 0), 0);

/** SAP goods receipts (101) and reversals (102 — quantity is signed in the export, so a plain sum is right) */
export const sapToProd = (rows: SapRow[]): ProdRow[] =>
  rows.filter((r) => r.postingDate && r.quantity !== null).map((r) => ({ date: r.postingDate!, plant: r.plant, pkg: r.pkg, qty: r.quantity! }));

export function computeRft(prod: ProdRow[], pd: IrLineRow[], label: IrWhRow[], load: IrWhRow[], s: Slice = {}): Rft {
  const production = sum(prod.filter((r) => within(r.date, s) && matches(r, s)).map((r) => r.qty));
  const nrftPd = sum(pd.filter((r) => r.nrft === 'Y' && within(r.prodDate, s) && matches(r, s)).map((r) => r.nrftQty));
  const nrftLabel = sum(label.filter((r) => r.nrft === 'Y' && within(r.reportDate, s) && matches(r, s)).map((r) => r.rework));
  const nrftWh = sum(load.filter((r) => r.nrft === 'Y' && within(r.reportDate, s) && matches(r, s)).map((r) => r.rework));
  const nrftTotal = nrftPd + nrftLabel;
  const pct = (n: number) => (production > 0 ? n / production : null);
  const inv = (n: number | null) => (n === null ? null : 1 - n);
  return {
    production, nrftPd, nrftLabel, nrftTotal, nrftWh,
    nrftPct: pct(nrftTotal), rftPct: inv(pct(nrftTotal)), rftPdPct: inv(pct(nrftPd)), rftWhPct: inv(pct(nrftWh)),
  };
}

/** One RFT per bucket (month 'YYYY-MM' or day 'YYYY-MM-DD'), oldest first */
export function rftSeries(prod: ProdRow[], pd: IrLineRow[], label: IrWhRow[], load: IrWhRow[], by: 'month' | 'day', s: Slice = {}) {
  const cut = (d: string) => (by === 'month' ? d.slice(0, 7) : d);
  const keys = new Set<string>();
  for (const r of prod) if (within(r.date, s)) keys.add(cut(r.date));
  for (const r of pd) if (within(r.prodDate, s) && r.prodDate) keys.add(cut(r.prodDate));
  for (const r of [...label, ...load]) if (within(r.reportDate, s) && r.reportDate) keys.add(cut(r.reportDate));
  return [...keys].sort().map((k) => {
    const from = by === 'month' ? `${k}-01` : k;
    const to = by === 'month' ? `${k}-31` : k;
    return { bucket: k, ...computeRft(prod, pd, label, load, { ...s, from: [from, s.from ?? ''].sort()[1], to: [to, s.to ?? '9999'].sort()[0] }) };
  });
}
