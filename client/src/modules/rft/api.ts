import { get, post } from '@/api/client';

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
}
export interface RftSources { year: number; lines: { startup: number; delayhub: 'off' | 'ok' | 'error'; delayhubCount: number; delayhubError?: string; sheet: 'missing' | 'ok'; sheetCount: number }; counts: Record<string, { files: number; rows: number }> }
export const reportApi = {
  report: (year: number, month: number | null, source: ProdSource) => get<RftReport>('/rft/report', { year, ...(month ? { month } : {}), source }),
  sources: (year: number) => get<RftSources>('/rft/sources', { year }),
};
