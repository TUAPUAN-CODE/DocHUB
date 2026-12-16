import type { DailyRow } from './daily';
import { sheetLineHint } from './daily';
import { LineRegistry } from './lines';
import { computeRft, ProdRow, rftSeries, Slice } from './metrics';
import type { IrLineRow, IrWhRow, SapRow } from './parse';

/**
 * Everything the %RFT report pages need, from the rows entered in DocHUB. Container type (Can / Cup / Pouch / Spout / Sachet) and plant
 * come from the LINE column first (the factory's rule); the product code / plant column are only the fallback.
 */
export type ProdSource = 'sap' | 'daily';
export const PKGS = ['Can', 'Cup', 'Pouch', 'Spout', 'Sachet'] as const;
export const PLANT_LIST = ['PF1', 'PF2'] as const;

export interface Inputs { pd: IrLineRow[]; label: IrWhRow[]; load: IrWhRow[]; sap: SapRow[]; daily: DailyRow[]; targets: Record<number, number> }

const plantOfText = (v: string | null): string | null => (v === 'PF1' || v === 'PF2' ? v : null);

export function enrich(inp: Inputs, lines: LineRegistry) {
  const fix = <T extends { line: string | null; plant: string | null; pkg: string | null }>(r: T): T => {
    const lr = r.line ? lines.resolve(r.line, ['Pouch']) : null;
    return { ...r, pkg: lr?.pkg ?? r.pkg, plant: plantOfText(r.plant) ?? plantOfText(lr?.plant ?? null) };
  };
  const pd = inp.pd.map(fix);
  const label = inp.label.map(fix);
  const load = inp.load.map(fix);
  const sapProd: ProdRow[] = inp.sap.filter((r) => r.postingDate && r.quantity !== null)
    .map((r) => ({ date: r.postingDate!, plant: plantOfText(r.plant), pkg: r.pkg, qty: r.quantity! }));
  const dailyProd: ProdRow[] = inp.daily.filter((r) => r.date && r.received !== null).map((r) => {
    const lr = lines.resolve(r.lineRaw, sheetLineHint(r.sheet));
    return { date: r.date!, plant: plantOfText(lr.plant), pkg: lr.pkg, qty: r.received! };
  });
  return { pd, label, load, sapProd, dailyProd };
}

export interface Point { bucket: string; production: number; nrftPd: number; nrftLabel: number; nrftTotal: number; nrftWh: number; rftPct: number | null; rftPdPct: number | null; rftWhPct: number | null; nrftPct: number | null }
export interface Scope { key: string; label: string; plant?: string; pkg?: string }
export const SCOPES: Scope[] = [
  { key: 'all', label: 'ITC-SK ทั้งหมด' },
  ...PLANT_LIST.map((p) => ({ key: p, label: p, plant: p })),
  ...PKGS.map((k) => ({ key: k, label: k, pkg: k })),
  ...PLANT_LIST.flatMap((p) => PKGS.map((k) => ({ key: `${p}|${k}`, label: `${p} · ${k}`, plant: p, pkg: k }))),
];

export interface Pareto { problem: string; qty: number; count: number }
const pareto = (rows: { problem: string | null; qty: number | null }[]): Pareto[] => {
  const m = new Map<string, Pareto>();
  for (const r of rows) {
    const k = (r.problem ?? '(ไม่ระบุ)').trim() || '(ไม่ระบุ)';
    const p = m.get(k) ?? { problem: k, qty: 0, count: 0 };
    p.qty += r.qty ?? 0; p.count++; m.set(k, p);
  }
  return [...m.values()].sort((a, b) => b.qty - a.qty || b.count - a.count).slice(0, 10);
};

/** NRFT (PD + ปิดฉลาก) of a period split by shift: which shift causes the most */
export interface ShiftNrft { shift: 'DS' | 'NS' | 'ไม่ระบุ'; nrftPd: number; nrftLabel: number; nrftTotal: number }
/** a row (or a group of SAP rows) that is only in the overall numbers because its plant / container type is not known */
export interface UncountedItem { source: 'ยอดผลิต' | 'IR PD' | 'IR ปิดฉลาก' | 'IR Load'; ref: string; date: string | null; line: string | null; plant: string | null; pkg: string | null; qty: number; count: number; missing: string }
export const UNCOUNTED_LIMIT = 150;
const shiftOf = (s: string | null): ShiftNrft['shift'] => (s === 'DS' || s === 'NS' ? s : 'ไม่ระบุ');
const missingOf = (r: { plant: string | null; pkg: string | null }) => (!r.plant && !r.pkg ? 'โรง + ชนิด' : !r.plant ? 'โรง' : 'ชนิด');

export interface Report {
  source: ProdSource; year: number; month: number | null; day: number | null; targets: Record<number, number>;
  scopes: Scope[];
  /** 12 monthly points of the year per scope (bucket YYYY-MM) */
  monthly: Record<string, Point[]>;
  /** daily points of `month` per scope (only when a month is given) */
  daily: Record<string, Point[]>;
  /** KPI of the period (the month when given, else the year) per scope */
  kpi: Record<string, ReturnType<typeof computeRft>>;
  problemsPd: Record<string, Pareto[]>;
  problemsWh: Record<string, Pareto[]>;
  problemsLabel: Record<string, Pareto[]>;
  /** NRFT of the period (PD + ปิดฉลาก) by shift per scope: DS, NS, ไม่ระบุ */
  nrftByShift: Record<string, ShiftNrft[]>;
  /** rows that could not be counted in the by-plant / by-type views (no plant / container type) */
  uncounted: { pd: number; label: number; load: number; production: number };
  /** the rows behind `uncounted` (largest first, at most UNCOUNTED_LIMIT) so they can be fixed */
  uncountedItems: UncountedItem[];
  productionRows: number;
}

export function buildReport(inp: Inputs, lines: LineRegistry, o: { source: ProdSource; year: number; month: number | null; day?: number | null }): Report {
  const e = enrich(inp, lines);
  const prod = o.source === 'daily' ? e.dailyProd : e.sapProd;
  const yFrom = `${o.year}-01-01`, yTo = `${o.year}-12-31`;
  const mm = o.month ? String(o.month).padStart(2, '0') : '';
  const per = o.month && o.day ? { from: `${o.year}-${mm}-${String(o.day).padStart(2, '0')}`, to: `${o.year}-${mm}-${String(o.day).padStart(2, '0')}` }
    : o.month ? { from: `${o.year}-${mm}-01`, to: `${o.year}-${mm}-31` } : { from: yFrom, to: yTo };
  // the daily series always covers the whole month; a chosen day only narrows the numbers of the period (KPI, problems, shifts)
  const monthRange = o.month ? { from: `${o.year}-${mm}-01`, to: `${o.year}-${mm}-31` } : per;
  const rep: Report = { source: o.source, year: o.year, month: o.month, day: o.month ? o.day ?? null : null, targets: inp.targets, scopes: SCOPES, monthly: {}, daily: {}, kpi: {}, problemsPd: {}, problemsWh: {}, problemsLabel: {}, nrftByShift: {}, uncounted: { pd: 0, label: 0, load: 0, production: 0 }, uncountedItems: [], productionRows: prod.length };
  const slim = (p: ReturnType<typeof rftSeries>[number]): Point => ({ bucket: p.bucket, production: p.production, nrftPd: p.nrftPd, nrftLabel: p.nrftLabel, nrftTotal: p.nrftTotal, nrftWh: p.nrftWh, rftPct: p.rftPct, rftPdPct: p.rftPdPct, rftWhPct: p.rftWhPct, nrftPct: p.nrftPct });
  for (const sc of SCOPES) {
    const slice: Slice = { plant: sc.plant, pkg: sc.pkg };
    rep.monthly[sc.key] = rftSeries(prod, e.pd, e.label, e.load, 'month', { ...slice, from: yFrom, to: yTo }).map(slim);
    if (o.month) rep.daily[sc.key] = rftSeries(prod, e.pd, e.label, e.load, 'day', { ...slice, ...monthRange }).map(slim);
    rep.kpi[sc.key] = computeRft(prod, e.pd, e.label, e.load, { ...slice, ...per });
    const inPer = (d: string | null) => !!d && d >= per.from && d <= per.to;
    const mine = (r: { plant: string | null; pkg: string | null }) => (!sc.plant || r.plant === sc.plant) && (!sc.pkg || r.pkg === sc.pkg);
    rep.problemsPd[sc.key] = pareto(e.pd.filter((r) => r.nrft === 'Y' && inPer(r.prodDate) && mine(r)).map((r) => ({ problem: r.problem, qty: r.nrftQty })));
    rep.problemsWh[sc.key] = pareto(e.load.filter((r) => r.nrft === 'Y' && inPer(r.reportDate) && mine(r)).map((r) => ({ problem: r.problem, qty: r.rework })));
    rep.problemsLabel[sc.key] = pareto(e.label.filter((r) => r.nrft === 'Y' && inPer(r.reportDate) && mine(r)).map((r) => ({ problem: r.problem, qty: r.rework })));
    const by = new Map<ShiftNrft['shift'], ShiftNrft>((['DS', 'NS', 'ไม่ระบุ'] as const).map((k) => [k, { shift: k, nrftPd: 0, nrftLabel: 0, nrftTotal: 0 }]));
    for (const r of e.pd) if (r.nrft === 'Y' && inPer(r.prodDate) && mine(r)) { const x = by.get(shiftOf(r.prodShift))!; x.nrftPd += r.nrftQty ?? 0; x.nrftTotal += r.nrftQty ?? 0; }
    for (const r of e.label) if (r.nrft === 'Y' && inPer(r.reportDate) && mine(r)) { const x = by.get(shiftOf(r.reportShift))!; x.nrftLabel += r.rework ?? 0; x.nrftTotal += r.rework ?? 0; }
    rep.nrftByShift[sc.key] = [...by.values()];
  }
  const noKey = (r: { plant: string | null; pkg: string | null }) => !r.plant || !r.pkg;
  rep.uncounted = { pd: e.pd.filter(noKey).length, label: e.label.filter(noKey).length, load: e.load.filter(noKey).length, production: prod.filter(noKey).length };
  rep.uncountedItems = uncountedItems(inp, e, lines, o.source);
  return rep;
}

/** the rows that only count in the overall numbers: IR rows one by one, production grouped by material (SAP) or line text (daily file) */
function uncountedItems(inp: Inputs, e: ReturnType<typeof enrich>, lines: LineRegistry, source: ProdSource): UncountedItem[] {
  const out: UncountedItem[] = [];
  const noKey = (r: { plant: string | null; pkg: string | null }) => !r.plant || !r.pkg;
  const ir = (rows: IrLineRow[]) => rows.filter(noKey).map((r): UncountedItem => ({ source: 'IR PD', ref: r.irNo ?? '', date: r.prodDate, line: r.line, plant: r.plant, pkg: r.pkg, qty: r.nrft === 'Y' ? r.nrftQty ?? 0 : 0, count: 1, missing: missingOf(r) }));
  const wh = (rows: IrWhRow[], src: UncountedItem['source']) => rows.filter(noKey).map((r): UncountedItem => ({ source: src, ref: r.irNo ?? '', date: r.reportDate, line: r.line, plant: r.plant, pkg: r.pkg, qty: r.nrft === 'Y' ? r.rework ?? 0 : 0, count: 1, missing: missingOf(r) }));
  out.push(...ir(e.pd), ...wh(e.label, 'IR ปิดฉลาก'), ...wh(e.load, 'IR Load'));
  const groups = new Map<string, UncountedItem>();
  const add = (ref: string, line: string | null, plant: string | null, pkg: string | null, qty: number) => {
    const k = `${ref}|${plant ?? ''}|${pkg ?? ''}`;
    const g = groups.get(k) ?? { source: 'ยอดผลิต' as const, ref, date: null, line, plant, pkg, qty: 0, count: 0, missing: missingOf({ plant, pkg }) };
    g.qty += qty; g.count++; groups.set(k, g);
  };
  if (source === 'sap') for (const r of inp.sap) { if (!r.postingDate || r.quantity === null) continue; const plant = plantOfText(r.plant); if (!plant || !r.pkg) add(r.material ?? r.batch ?? '(ไม่มีรหัส)', r.line, plant, r.pkg, r.quantity); }
  else for (const r of inp.daily) { if (!r.date || r.received === null) continue; const lr = lines.resolve(r.lineRaw, sheetLineHint(r.sheet)); if (!plantOfText(lr.plant) || !lr.pkg) add(r.lineRaw || '(ไม่ระบุไลน์)', r.lineRaw, plantOfText(lr.plant), lr.pkg, r.received); }
  out.push(...groups.values());
  return out.sort((a, b) => Math.abs(b.qty) - Math.abs(a.qty) || b.count - a.count).slice(0, UNCOUNTED_LIMIT);
}
