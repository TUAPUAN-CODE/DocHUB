import { get, post, put } from '@/api/client';

export type Severity = 'error' | 'warn' | 'info';
export type SourceKind = 'ir_line' | 'ir_wh' | 'sap' | 'daily';
export interface Issue { severity: Severity; code: string; message: string; hint?: string; sheet?: string; column?: string; count: number; examples: { row?: number; value?: string }[] }
export interface FileReport {
  file: string; kind: SourceKind; period: { year: number; month: number } | null; plant: 'PF1' | 'PF2' | null; status: 'ok' | 'warn' | 'error';
  sheets: { name: string; used: boolean; rows: number; note?: string }[]; usedSheet: string | null; headerRow: number | null;
  rowsRead: number; rowsKept: number; rowsSkipped: number; columnsFound: string[]; columnsMissing: string[]; issues: Issue[]; checkedAt?: string;
}
export interface CoverageRow { key: string; label: string; months: { status: 'ok' | 'warn' | 'error' | 'missing'; file?: string }[] }
export interface LineRow { id: number; name: string; typeId: number | null; type: string | null; plantId: number | null; plant: string | null }

export const KIND_LABEL: Record<SourceKind, string> = { ir_line: 'IR QC Line (NRFT PF1/PF2)', ir_wh: 'IR ปิดฉลาก / Load (WH)', sap: 'Quantity SAP', daily: 'ยอดผลิตรายวัน (F3PFPF06)' };

export interface PlanItem { file: string; kind: SourceKind; targetFile: string | null; sheetId: string | null; report: FileReport; error?: string; rows: { rowNo: number; values: Record<string, unknown> }[]; duplicates: number; unresolvedLines: string[] }

export const rftApi = {
  importPlan: (files: File[], kind?: SourceKind) => {
    const f = new FormData();
    if (kind) f.append('kind', kind);
    files.forEach((x) => f.append('files', x));
    return post<{ items: PlanItem[] }>('/rft/import-plan', f, { timeout: 300_000 });
  },
  importRows: (sheetId: string, rows: PlanItem['rows']) => post<{ inserted?: number }>(`/sheets/${sheetId}/rows/import`, { rows, skipInvalid: true }, { timeout: 300_000 }),
  check: (files: File[], kind?: SourceKind) => {
    const f = new FormData();
    if (kind) f.append('kind', kind);
    files.forEach((x) => f.append('files', x));      // text fields first: multer reads them before the files
    return post<{ reports: FileReport[] }>('/rft/check', f, { timeout: 300_000 });
  },
  checkData: (year: number) => post<{ year: number; reports: FileReport[] }>('/rft/check-data', { year }, { timeout: 300_000 }),
  checks: (year: number) => get<{ year: number; reports: FileReport[]; coverage: CoverageRow[]; years: number[] }>('/rft/checks', { year }),
  lines: () => get<{ lines: LineRow[] }>('/rft/lines'),
};

export type ProdSource = 'sap' | 'daily';
export interface Point { bucket: string; production: number; nrftPd: number; nrftLabel: number; nrftTotal: number; nrftWh: number; rftPct: number | null; rftWhPct: number | null; nrftPct: number | null }
export interface Kpi { production: number; nrftPd: number; nrftLabel: number; nrftTotal: number; nrftWh: number; nrftPct: number | null; rftPct: number | null; rftPdPct: number | null; rftWhPct: number | null }
export interface Pareto { problem: string; qty: number; count: number }
export interface RftReport {
  source: ProdSource; year: number; month: number | null; targets: Record<string, number>;
  monthly: Record<string, Point[]>; daily: Record<string, Point[]>; kpi: Record<string, Kpi>;
  problemsPd: Record<string, Pareto[]>; problemsWh: Record<string, Pareto[]>;
  uncounted: { pd: number; label: number; load: number; production: number }; productionRows: number;
  /** last month of the year that has production, per source */
  latestMonth?: Record<ProdSource, number | null>;
}
export interface RftSources { year: number; lines: { startup: number; delayhub: 'off' | 'ok' | 'error'; delayhubCount: number; delayhubError?: string; sheet: 'missing' | 'ok'; sheetCount: number }; counts: Record<string, { files: number; rows: number }>; seeding?: { current: string | null; done: number; total: number } | null }
/** the first read of a year goes through ~200k rows on the server: give it more than the usual 60 s */
const SLOW = { timeout: 180_000 };
export const reportApi = {
  report: (year: number, month: number | null, source: ProdSource) => get<RftReport>('/rft/report', { year, ...(month ? { month } : {}), source }, SLOW),
  sources: (year: number) => get<RftSources>('/rft/sources', { year }),
};

export type By = 'day' | 'month' | 'year';
export interface LineNumbers { production: number; nrftPd: number; nrftLabel: number; nrftTotal: number; nrftWh: number; rftPct: number | null; rftPdPct: number | null; rftWhPct: number | null }
export interface LineSeries extends LineNumbers { bucket: string }
export interface LineResult extends LineNumbers { line: string; plant: string | null; pkg: string | null; series: LineSeries[] }
export interface Baselines { default: number | null; lines: Record<string, number> }
export interface LinesReport {
  by: By; from: string; to: string; buckets: string[]; total: LineNumbers & { series: LineSeries[] }; lines: LineResult[];
  unmappedCodes: { plant: string | null; pkg: string | null; code: string; qty: number }[]; targets: Record<string, number>; mapped: number; baselines: Baselines;
}
export interface LineQuery { year: number; from?: string; to?: string; plant?: string; pkg?: string; shift?: string; line?: string; fresh?: boolean }
export type ParetoSource = 'pd' | 'label' | 'load' | 'all';
export type ParetoGroup = 'problem' | 'line' | 'area' | 'shift' | 'pkg' | 'plant';
export interface ParetoRow { key: string; qty: number; count: number; share: number; cum: number }
export interface DetailRow { source: string; date: string; irNo: string | null; line: string; plant: string | null; pkg: string | null; shift: string | null; area: string | null; problem: string; detail: string | null; qty: number }
const clean = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '' && v !== null));
export const lineApi = {
  report: (qy: LineQuery & { by: By }) => get<LinesReport>('/rft/lines-report', clean({ ...qy }), SLOW),
  pareto: (qy: LineQuery & { source: ParetoSource; group: ParetoGroup; key?: string }) => get<{ items: ParetoRow[]; detail: DetailRow[] }>('/rft/pareto', clean({ ...qy }), SLOW),
  saveBaselines: (b: Baselines) => put<Baselines>('/rft/baselines', b),
  batch: (code: string, material?: string) => get<BatchInfo>('/rft/batch', clean({ code, material })),
};
/** a batch code read with the standard SRDCS002 */
export interface BatchInfo {
  batch: string; prodDate: string | null; year: number | null; month: number | null; day: number | null;
  plantCode: string | null; plant: string | null; shiftCode: string | null; shift: string | null; lineCode: string | null; digit6: string | null;
  pkgOfMaterial: string | null; lines: { pkg: string; line: string | null; from: string | null }[];
}
