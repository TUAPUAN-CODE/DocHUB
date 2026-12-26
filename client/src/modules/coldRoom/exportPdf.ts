import { assembleDoc } from '@/lib/pdf/build';
import { collectData } from '@/lib/pdf/data';
import { loadPdfMake } from '@/lib/pdf/fonts';
import type { PdfTemplate } from '@/lib/pdf/types';
import { pdfApi } from '@/api/endpoints';
import { dayTh, MonthFile } from './api';

/**
 * The form F3QCRM02 of the days picked (Thai days: the rounds of 00:00 and 04:00 belong to their own day). The layout is the file's own,
 * so what is changed in the PDF designer is used here as well.
 */
export async function exportForm(f: MonthFile, from: string, to: string, user: string): Promise<Blob | null> {
  const all = (await pdfApi.get(f.fileId)).templates as PdfTemplate[];
  const tpl = all.find((t) => t.id === 'f3qcrm02-excel-a4-portrait') ?? all[0];
  if (!tpl) throw new Error('ไฟล์นี้ไม่มีแบบฟอร์ม PDF');
  const cur = { sheetId: f.sheetId, filters: [], sorts: [{ columnId: f.atColumnId, dir: 'asc' as const }] };
  const tables = await collectData(tpl, cur);
  let n = 0;
  for (const [k, sd] of tables) {
    const rows = sd.rows.filter((r) => { const v = r.values[f.atColumnId]; if (!v) return false; const d = dayTh(Date.parse(String(v))); return d >= from && d <= to; });
    n += rows.length;
    tables.set(k, { ...sd, rows, total: rows.length });
  }
  if (!n) return null;
  const { doc, fonts } = assembleDoc(tpl, { fileName: `F3QCRM02 ${from} - ${to}`, user, current: null }, tables, new Map());
  return (await loadPdfMake(fonts)).createPdf(doc).getBlob();
}
