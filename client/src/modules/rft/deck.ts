import type { ExportData, Point, ScopeTable, ShiftNumbers } from './api';

/**
 * The monthly RFT deck (like "RFT_November_2026.pptx"): a cover, the %RFT trend of ITC-SK and of every container type, the Warehouse trend,
 * the Summary RFT tables (total / PF1 / PF2 by shift) and the Warehouse tables. Plain data here; modules/rft/exportPptx.ts and exportPdf.ts draw it.
 */
export interface CoverSlide { kind: 'cover'; lines: string[] }
export interface ClosingSlide { kind: 'closing'; lines: string[] }
/** the figures shown above a trend: latest %RFT, the Baseline and the gap to it (in %) */
export interface TrendKpi { label: string; value: number | null; target: number | null }
export interface TrendSlide { kind: 'trend'; title: string; subtitle?: string; period?: string; legend: string; targetLegend: string; labels: string[]; values: (number | null)[]; target: number | null; kpi?: TrendKpi }
export interface DeckTable { title: string; head: string[]; rows: string[][]; total?: string[] }
/** `side`: the tables stand next to each other on one page (when each fits the page height) */
export interface TablesSlide { kind: 'tables'; title: string; subtitle?: string; period?: string; side?: boolean; tables: DeckTable[] }
export type Slide = CoverSlide | ClosingSlide | TrendSlide | TablesSlide;
/** footer / theme texts shared by both files */
export const deckTitle = (slides: Slide[]) => { const c = slides.find((x): x is CoverSlide => x.kind === 'cover'); return c ? `RFT ITC-SK · ${c.lines[2] ?? ''}` : 'RFT ITC-SK'; };

export const MONTH_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MONTH_EN_FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export interface DeckInput {
  year: number; month: number;
  monthly: Record<string, Point[]>;
  target: number;
  tables: ExportData;
}

const pct = (v: number | null | undefined, d = 2) => (v === null || v === undefined || !Number.isFinite(v) ? '–' : `${(v * 100).toFixed(d)}%`);
const int = (v: number | null | undefined) => (v === null || v === undefined || !Number.isFinite(v) || v === 0 ? '' : Math.round(v).toLocaleString('en-US'));
const nrft = (v: number | null) => (v === null ? null : 1 - v);
const shiftName = (s: string) => s || '-';

/** one value per month up to `month`; a month without production stays empty */
export function trendValues(points: Point[] | undefined, year: number, month: number, field: 'rftPct' | 'rftWhPct' = 'rftPct'): (number | null)[] {
  const byMonth = new Map((points ?? []).map((p) => [Number(p.bucket.slice(5, 7)), p]));
  return Array.from({ length: month }, (_, i) => {
    const p = byMonth.get(i + 1);
    const v = p && p.production > 0 ? p[field] : null;
    return v === null || v === undefined ? null : +(v * 100).toFixed(2);
  });
}

const summaryHead = (withPlant: boolean) => ['Month', ...(withPlant ? ['Plant'] : []), 'Shift', '%NRFT (PD) (ITC-SK)', '%RFT (PD)', '%NRFT (PD+WH)', '%RFT (PD+WH)', 'S-NRFT PD', 'S-NRFT Labelling', 'S-Total NRFT', 'S-PD Quantity'];
function summaryTable(title: string, t: ScopeTable, month: string, plant: string | null): DeckTable {
  const cells = (x: Omit<ShiftNumbers, 'shift'>) => [pct(x.production > 0 ? x.nrftPd / x.production : null), pct(x.rftPdPct), pct(nrft(x.rftPct)), pct(x.rftPct), int(x.nrftPd), int(x.nrftLabel), int(x.nrftTotal), int(x.production)];
  return {
    title, head: summaryHead(!!plant),
    rows: t.rows.map((r) => [month, ...(plant ? [plant] : []), shiftName(r.shift), ...cells(r)]),
    total: ['Total', ...(plant ? [''] : []), '', ...cells(t.total)],
  };
}

export function buildDeck(d: DeckInput): Slide[] {
  const full = MONTH_EN_FULL[d.month - 1];
  const mon = MONTH_EN[d.month - 1];
  const labels = MONTH_EN.slice(0, d.month);
  const title = `RFT ITC-SK ${full} ${d.year}`;
  const slides: Slide[] = [{ kind: 'cover', lines: ['Right First Time (RFT)', 'ITC-SK', `${full} ${d.year}`] }];
  const period = `${full} ${d.year}`;
  const ALL = 'ALL LINES · ALL PLANTS (PF1 + PF2)';
  const trend = (t: string, sub: string | undefined, key: string, target: number | null, field: 'rftPct' | 'rftWhPct' = 'rftPct', legend = '%RFT (PD + PD to WH)', targetLegend = 'Baseline'): TrendSlide => ({
    kind: 'trend', title: t, subtitle: sub, period, legend, targetLegend, labels, values: trendValues(d.monthly[key], d.year, d.month, field), target,
    kpi: { label: `${mon} ${d.year}`, value: trendValues(d.monthly[key], d.year, d.month, field)[d.month - 1] ?? null, target },
  });
  // every page says what it shows: the total of all lines of both plants, or one PKG
  slides.push(trend('%RFT · ITC-SK Total', ALL, 'all', d.target));
  for (const k of ['Can', 'Cup', 'Pouch', 'Spout', 'Sachet']) slides.push(trend(`%RFT · ${k}`, `${k.toUpperCase()} PRODUCTS · PF1 + PF2`, k, d.target));
  slides.push(trend('%RFT WH · ITC-SK Total', `WAREHOUSE · ${ALL}`, 'all', d.target, 'rftWhPct', '%RFT WH', 'Baseline'));
  const t = d.tables;
  slides.push({ kind: 'tables', title: 'Summary RFT · PF1 + PF2', subtitle: 'SUMMARY TABLES', period, tables: [summaryTable('Summary RFT ITC-SK (Total)', t.total, mon, null), summaryTable('Summary RFT ITC-SK (PF1)', t.PF1, mon, 'PF1'), summaryTable('Summary RFT ITC-SK (PF2)', t.PF2, mon, 'PF2')] });
  const whCells = (x: { rftWhPct: number | null; nrftWh: number; production: number }) => [pct(x.rftWhPct), pct(nrft(x.rftWhPct)), int(x.nrftWh), int(x.production)];
  const w = t.warehouse;
  slides.push({
    kind: 'tables', title: 'Warehouse tables', subtitle: 'WAREHOUSE · ALL LINES · ALL PLANTS (PF1 + PF2)', period, side: true, tables: [
      { title: 'Warehouse by shift', head: ['Month', 'Shift', '%RFT', '%NRFT', 'Sum NRFT WH', 'Sum PD Quantity'], rows: w.byShift.rows.filter((r) => r.production > 0 || r.nrftWh > 0).map((r) => [mon, shiftName(r.shift), ...whCells(r)]), total: ['Total', '', ...whCells(w.total)] },
      { title: 'Warehouse by shift and PKG', head: ['Month', 'Shift', 'PKG', '%RFT', '%NRFT', 'Sum NRFT WH', 'Sum PD Quantity'], rows: w.byShiftPkg.filter((r) => r.production > 0 || r.nrftWh > 0).map((r) => [mon, shiftName(r.shift), r.pkg || '-', ...whCells(r)]), total: ['Total', '', '', ...whCells(w.total)] },
    ],
  });
  slides.push({ kind: 'closing', lines: ['Thank You', `RFT ITC-SK · ${full} ${d.year}`] });
  return slides;
}

/** value axis of a trend: a little room under the lowest point (or the target) and above the highest, never over 105 % */
export function axisRange(values: (number | null)[], target: number | null): { min: number; max: number } {
  const v = values.filter((x): x is number => x !== null);
  const all = [...v, ...(target !== null ? [target * 100] : [])];
  if (!all.length) return { min: 90, max: 101 };
  return { min: Math.max(0, Math.floor(Math.min(...all) - 2)), max: Math.min(105, Math.ceil(Math.max(...all)) + 1.5) };
}

/**
 * Slides of tables hold `cap` rows (a table costs its rows + title + header + total): small tables share a slide, a long one fills what
 * is left of the slide and continues on the next slides with the same header.
 */
export function paginate(slides: Slide[], cap = 19): Slide[] {
  const out: Slide[] = [];
  for (const sl of slides) {
    if (sl.kind !== 'tables') { out.push(sl); continue; }
    if (sl.side && sl.tables.length === 2 && sl.tables.every((t) => t.rows.length + 3 <= cap)) { out.push(sl); continue; }
    let group: DeckTable[] = [];
    let used = 0;
    const flush = () => { if (group.length) out.push({ ...sl, tables: group }); group = []; used = 0; };
    for (const t of sl.tables) {
      let rows = t.rows;
      const parts: { rows: string[][] }[] = [];
      if (used + rows.length + 3 <= cap) parts.push({ rows });
      else {
        // fill what is left of this slide (at least 3 rows), then full slides
        let room = cap - used - 3;
        if (room < 3) { flush(); room = cap - 3; }
        while (rows.length > room) { parts.push({ rows: rows.slice(0, room) }); rows = rows.slice(room); room = cap - 3; }
        parts.push({ rows });
      }
      parts.forEach((part, i) => {
        const last = i === parts.length - 1;
        if (i > 0) flush();
        group.push({ ...t, title: parts.length > 1 ? `${t.title} (${i + 1}/${parts.length})` : t.title, rows: part.rows, total: last ? t.total : undefined });
        used += part.rows.length + 2 + (last && t.total ? 1 : 0);
      });
    }
    flush();
  }
  return out;
}
