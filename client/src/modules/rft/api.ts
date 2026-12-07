import { get, post } from '@/api/client';

export type Severity = 'error' | 'warn' | 'info';
export type SourceKind = 'ir_line' | 'ir_wh' | 'sap';
export interface Issue { severity: Severity; code: string; message: string; hint?: string; sheet?: string; column?: string; count: number; examples: { row?: number; value?: string }[] }
export interface FileReport {
  file: string; kind: SourceKind; period: { year: number; month: number } | null; plant: 'PF1' | 'PF2' | null; status: 'ok' | 'warn' | 'error';
  sheets: { name: string; used: boolean; rows: number; note?: string }[]; usedSheet: string | null; headerRow: number | null;
  rowsRead: number; rowsKept: number; rowsSkipped: number; columnsFound: string[]; columnsMissing: string[]; issues: Issue[]; checkedAt?: string;
}
export interface CoverageRow { key: string; label: string; months: { status: 'ok' | 'warn' | 'error' | 'missing'; file?: string }[] }
export interface LineRow { id: number; name: string; typeId: number | null; type: string | null; plantId: number | null; plant: string | null }

export const KIND_LABEL: Record<SourceKind, string> = { ir_line: 'IR QC Line (NRFT PF1/PF2)', ir_wh: 'IR ปิดฉลาก / Load (WH)', sap: 'Quantity SAP' };

export const rftApi = {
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
