import { useEffect, useMemo, useState } from 'react';
import { rowsApi } from '@/api/endpoints';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { loadCols } from '@/lib/dashCols';
import { displayValue } from '@/lib/format';
import type { Column, ColumnFilter, DataSource, Row } from '@/types';

/**
 * What a KPI card is made of: tapping the card (view mode) lists the rows behind its number, with the dashboard's filters and slicers.
 * config.drill = { columnIds: string[] (shown, in this order), sortColumnId?, sortDir?, filters?: ColumnFilter[] (rows listed only),
 *                  highlightColumnId? (value in bold in the card colour), description? }
 */
export interface DrillConfig {
  columnIds?: string[]; sortColumnId?: string | null; sortDir?: 'asc' | 'desc'; filters?: ColumnFilter[]; highlightColumnId?: string | null; description?: string;
}
export const drillEnabled = (d: DrillConfig | undefined) => Array.isArray(d?.columnIds) && d!.columnIds!.length > 0;

const PAGE = 100;

export function DrillDialog({ open, onClose, title, ds, drill, color }: {
  open: boolean; onClose: () => void; title: string; ds: DataSource | null; drill: DrillConfig; color?: string;
}) {
  const [cols, setCols] = useState<Column[]>([]);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [total, setTotal] = useState(0);
  const [limit, setLimit] = useState(PAGE);
  const [error, setError] = useState('');
  const sheetId = ds?.sheetId;
  const filters = useMemo(() => [...(ds?.filters ?? []), ...(drill.filters ?? [])], [ds?.filters, drill.filters]);
  const key = JSON.stringify(filters);

  useEffect(() => { if (open) setLimit(PAGE); }, [open, key]);
  useEffect(() => {
    if (!open || !sheetId) return;
    let live = true;
    void loadCols(sheetId).then((c) => live && setCols(c));
    return () => { live = false; };
  }, [open, sheetId]);
  useEffect(() => {
    if (!open || !sheetId) return;
    let live = true;
    setError('');
    rowsApi.query(sheetId, {
      page: 1, pageSize: limit, filters,
      sorts: drill.sortColumnId ? [{ columnId: drill.sortColumnId, dir: drill.sortDir === 'asc' ? 'asc' : 'desc' }] : [],
    })
      .then((r) => { if (live) { setRows(r.rows); setTotal(r.total); } })
      .catch((e) => live && setError(e?.response?.data?.error?.message ?? 'โหลดข้อมูลไม่สำเร็จ'));
    return () => { live = false; };
  }, [open, sheetId, key, limit, drill.sortColumnId, drill.sortDir]); // eslint-disable-line react-hooks/exhaustive-deps

  const byId = new Map(cols.map((c) => [c.id, c]));
  const shown = (drill.columnIds ?? []).map((id) => byId.get(id)).filter((c): c is Column => !!c);
  const num = (c: Column) => c.dataType === 'int' || c.dataType === 'float';

  return (
    <Modal open={open} onClose={onClose} size="xl" title={title} description={drill.description}
      footer={<Button variant="ghost" onClick={onClose}>ปิด</Button>}>
      {error ? <p className="py-8 text-center text-sm text-danger">{error}</p>
        : !rows || !shown.length ? <div className="skeleton h-40 w-full" />
        : !rows.length ? <p className="py-8 text-center text-sm text-muted">ไม่มีรายการ</p>
        : (
          <div className="space-y-2">
            <p className="text-xs text-muted">{total.toLocaleString()} รายการ{rows.length < total ? ` · แสดง ${rows.length.toLocaleString()} รายการแรก` : ''}</p>
            <div className="max-h-[60vh] overflow-auto rounded-xl border border-line">
              <table className="w-full text-[13px]">
                <thead className="sticky top-0 z-[1] bg-surface"><tr className="text-left text-xs text-muted">
                  {shown.map((c) => <th key={c.id} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-medium ${num(c) ? 'text-right' : ''}`}>{c.name}</th>)}
                </tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="border-b border-line/60 last:border-0">
                      {shown.map((c) => {
                        const hi = c.id === drill.highlightColumnId;
                        return (
                          <td key={c.id} className={`px-2.5 py-1.5 ${num(c) ? 'whitespace-nowrap text-right tabular-nums' : ''} ${hi ? 'font-semibold' : ''}`} style={hi ? { color: color || undefined } : undefined}>
                            {displayValue(c, r.values[c.id] ?? null)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {rows.length < total && <div className="text-center"><Button size="sm" variant="ghost" onClick={() => setLimit((l) => l + PAGE)}>แสดงเพิ่ม</Button></div>}
          </div>
        )}
    </Modal>
  );
}
