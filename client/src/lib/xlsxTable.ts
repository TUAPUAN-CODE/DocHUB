/** Downloads any table of a page as a real .xlsx file (what is on screen: its sort and filter). exceljs is loaded on demand. */
export type XlsxFmt = 'text' | 'int' | 'pct' | 'date';
export interface XlsxCol { header: string; fmt?: XlsxFmt; width?: number }
export type XlsxCell = string | number | null | undefined;

export async function downloadTableXlsx(filename: string, sheetName: string, cols: XlsxCol[], rows: XlsxCell[][], note?: string) {
  const { Workbook } = await import('exceljs');
  const wb = new Workbook();
  const ws = wb.addWorksheet(sheetName.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Sheet1');
  let top = 1;
  if (note) { ws.getCell(1, 1).value = note; ws.getCell(1, 1).font = { italic: true, color: { argb: 'FF64748B' } }; top = 3; }
  const head = ws.getRow(top);
  cols.forEach((c, i) => { head.getCell(i + 1).value = c.header; });
  head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F7A8C' } };
  head.alignment = { vertical: 'middle', wrapText: true };
  for (const r of rows) ws.addRow(cols.map((c, i) => {
    const v = r[i];
    if (v === null || v === undefined || v === '') return null;
    if (c.fmt === 'date' && typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) return new Date(`${v.slice(0, 10)}T00:00:00Z`);
    return v;
  }));
  cols.forEach((c, i) => {
    const col = ws.getColumn(i + 1);
    col.width = c.width ?? Math.max(10, Math.min(48, c.header.length + 4));
    if (c.fmt === 'pct') col.numFmt = '0.00%';
    else if (c.fmt === 'int') col.numFmt = '#,##0';
    else if (c.fmt === 'date') col.numFmt = 'yyyy-mm-dd';
  });
  ws.views = [{ state: 'frozen', ySplit: top }];
  ws.autoFilter = { from: { row: top, column: 1 }, to: { row: top, column: cols.length } };
  const buf = await wb.xlsx.writeBuffer();
  saveBlob(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

export function saveBlob(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
