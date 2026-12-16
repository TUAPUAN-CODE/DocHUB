import { ReactNode, useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { apiError } from '@/api/client';
import { cn } from '@/lib/cn';
import { reportApi, SummaryRow, SummaryTable, SummaryTables, SummaryTotal } from './api';
import { exportXlsx, XlsxButton } from './RftParts';
import { Card, MONTHS, num, pct, View, yearsOf } from './ui';
import { HlTable } from './HlTable';

/**
 * The tables of the monthly Power BI deck, live: Summary RFT ITC-SK (Total / PF1 / PF2 — month × shift) and the Warehouse tables
 * (month × shift, month × shift × PKG). One request per year; "All years" puts the years together.
 */
const rate = (n: number, p: number) => (p > 0 ? n / p : null);
const sumTotal = (xs: SummaryTotal[]): SummaryTotal => {
  const production = xs.reduce((a, x) => a + x.production, 0), nrftPd = xs.reduce((a, x) => a + x.nrftPd, 0), nrftLabel = xs.reduce((a, x) => a + x.nrftLabel, 0), nrftWh = xs.reduce((a, x) => a + x.nrftWh, 0);
  const r = (n: number) => { const v = rate(n, production); return v === null ? null : 1 - v; };
  return { production, nrftPd, nrftLabel, nrftTotal: nrftPd + nrftLabel, nrftWh, rftPct: r(nrftPd + nrftLabel), rftPdPct: r(nrftPd), rftWhPct: r(nrftWh) };
};
const mergeTable = (xs: SummaryTable[]): SummaryTable => ({ rows: xs.flatMap((x) => x.rows), total: sumTotal(xs.map((x) => x.total)) });
const merge = (xs: SummaryTables[]): SummaryTables => ({
  year: xs[xs.length - 1].year, month: xs[0].month, day: xs[0].day,
  total: mergeTable(xs.map((x) => x.total)), PF1: mergeTable(xs.map((x) => x.PF1)), PF2: mergeTable(xs.map((x) => x.PF2)),
  warehouse: { byShift: mergeTable(xs.map((x) => x.warehouse.byShift)), byShiftPkg: mergeTable(xs.map((x) => x.warehouse.byShiftPkg)) },
});

export function useSummaryTables(view: View, year: number, month: number | null, day: number | null) {
  const [data, setData] = useState<SummaryTables | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setData(null); setErr(null);
    const ask = view === 'y'
      ? Promise.all(yearsOf(year).map((y) => (y === year ? reportApi.summaryTables(y) : reportApi.summaryTables(y).catch(() => null)))).then((xs) => merge(xs.filter((x): x is SummaryTables => !!x)))
      : reportApi.summaryTables(year, view === 'd' ? month : null, view === 'd' ? day : null);
    ask.then((r) => live && setData(r)).catch((e) => live && setErr(apiError(e).message));
    return () => { live = false; };
  }, [view, year, month, day]);
  return { data, err };
}

const monthLabel = (m: string, withYear: boolean, day: number | null) => `${day ? `${day} ` : ''}${MONTHS[+m.slice(5) - 1]}${withYear ? ` ${m.slice(0, 4)}` : ''}`;
const shiftLabel = (s: string) => s || '–';

interface Col { head: string; right?: boolean; cell: (r: SummaryRow) => ReactNode; total: (t: SummaryTotal) => ReactNode; x: (r: SummaryRow) => string | number | null; xt: (t: SummaryTotal) => string | number | null; fmt?: 'pct' | 'int' }
const P = (v: number | null | undefined) => pct(v);
const nrftRate = (v: number | null) => (v === null ? null : 1 - v);

function PbTable({ title, sub, cols, table, file, maxH, rowKey }: { title: string; sub?: string; cols: Col[]; table: SummaryTable; file: string; maxH?: string; rowKey: (r: SummaryRow) => string }) {
  // alternate the colour by month (a month's shifts share a colour), like the Power BI tables
  let prev = '', band = -1;
  const banded = table.rows.map((r) => { if (r.month !== prev) { prev = r.month; band++; } return { r, band }; });
  return (
    <Card pad={false} title={title} sub={sub}
      right={<XlsxButton onClick={() => exportXlsx(file, title.slice(0, 30), cols.map((c) => ({ header: c.head, fmt: c.fmt })), [...table.rows.map((r) => cols.map((c) => c.x(r))), cols.map((c, i) => (i === 0 ? 'Total' : c.xt(table.total)))])} />}>
      <div className={cn('overflow-auto', maxH)}>
        <HlTable className="w-full text-sm">
          <thead className="sticky top-0 z-10"><tr className="bg-[#1769E0] text-white">{cols.map((c) => <th key={c.head} className={cn('whitespace-nowrap px-3 py-2 font-medium', c.right ? 'text-right' : 'text-left')}>{c.head}</th>)}</tr></thead>
          <tbody>
            {banded.map(({ r, band: b }) => (
              <tr key={rowKey(r)} className={cn('border-b border-sky-100', b % 2 === 0 ? 'bg-sky-50' : 'bg-surface')}>
                {cols.map((c) => <td key={c.head} className={cn('whitespace-nowrap px-3 py-1.5', c.right && 'text-right tabular-nums')}>{c.cell(r)}</td>)}
              </tr>
            ))}
            {!table.rows.length && <tr><td colSpan={cols.length} className="p-4 text-muted">ไม่มีข้อมูลในช่วงนี้</td></tr>}
            <tr className="border-t-2 border-orange-300 bg-orange-50 font-semibold text-orange-900">
              {cols.map((c, i) => <td key={c.head} className={cn('whitespace-nowrap px-3 py-2', c.right && 'text-right tabular-nums')}>{i === 0 ? 'Total' : c.total(table.total)}</td>)}
            </tr>
          </tbody>
        </HlTable>
      </div>
    </Card>
  );
}

const summaryCols = (withYear: boolean, day: number | null, plant?: string): Col[] => [
  { head: 'Month', cell: (r) => monthLabel(r.month, withYear, day), total: () => null, x: (r) => monthLabel(r.month, withYear, day), xt: () => null },
  ...(plant ? [{ head: 'Plant', cell: () => plant, total: () => null, x: () => plant, xt: () => null } as Col] : []),
  { head: 'Shift', cell: (r) => shiftLabel(r.shift), total: () => null, x: (r) => shiftLabel(r.shift), xt: () => null },
  { head: '%NRFT (PD)', right: true, fmt: 'pct', cell: (r) => P(nrftRate(r.rftPdPct)), total: (t) => P(nrftRate(t.rftPdPct)), x: (r) => nrftRate(r.rftPdPct), xt: (t) => nrftRate(t.rftPdPct) },
  { head: '%RFT (PD)', right: true, fmt: 'pct', cell: (r) => P(r.rftPdPct), total: (t) => P(t.rftPdPct), x: (r) => r.rftPdPct, xt: (t) => t.rftPdPct },
  { head: '%NRFT (PD+WH)', right: true, fmt: 'pct', cell: (r) => P(nrftRate(r.rftPct)), total: (t) => P(nrftRate(t.rftPct)), x: (r) => nrftRate(r.rftPct), xt: (t) => nrftRate(t.rftPct) },
  { head: '%RFT (PD+WH)', right: true, fmt: 'pct', cell: (r) => <b>{P(r.rftPct)}</b>, total: (t) => P(t.rftPct), x: (r) => r.rftPct, xt: (t) => t.rftPct },
  { head: 'NRFT PD', right: true, fmt: 'int', cell: (r) => num(r.nrftPd), total: (t) => num(t.nrftPd), x: (r) => r.nrftPd, xt: (t) => t.nrftPd },
  { head: 'NRFT Labelling', right: true, fmt: 'int', cell: (r) => num(r.nrftLabel), total: (t) => num(t.nrftLabel), x: (r) => r.nrftLabel, xt: (t) => t.nrftLabel },
  { head: 'Total NRFT', right: true, fmt: 'int', cell: (r) => num(r.nrftTotal), total: (t) => num(t.nrftTotal), x: (r) => r.nrftTotal, xt: (t) => t.nrftTotal },
  { head: 'PD Quantity', right: true, fmt: 'int', cell: (r) => num(r.production), total: (t) => num(t.production), x: (r) => r.production, xt: (t) => t.production },
];

const state = (data: SummaryTables | null, err: string | null) => err
  ? <div className="flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"><AlertTriangle className="h-4 w-4" />โหลดตารางไม่สำเร็จ: {err}</div>
  : !data ? <div className="rounded-2xl border border-line bg-surface p-6 text-muted">กำลังโหลด…</div> : null;

/** Summary RFT ITC-SK (Total), (PF1), (PF2) — all three at once */
export function SummaryRftTables({ view, year, month, day }: { view: View; year: number; month: number | null; day: number | null }) {
  const { data, err } = useSummaryTables(view, year, month, day);
  const wait = state(data, err);
  if (wait || !data) return wait;
  const wy = view === 'y';
  const d = view === 'd' ? day : null;
  return (
    <div className="space-y-4">
      <PbTable title="Summary RFT ITC-SK (Total)" cols={summaryCols(wy, d)} table={data.total} file="RFT_Summary_Total" rowKey={(r) => r.month + r.shift} />
      <PbTable title="Summary RFT ITC-SK (PF1)" cols={summaryCols(wy, d, 'PF1')} table={data.PF1} file="RFT_Summary_PF1" rowKey={(r) => r.month + r.shift} />
      <PbTable title="Summary RFT ITC-SK (PF2)" cols={summaryCols(wy, d, 'PF2')} table={data.PF2} file="RFT_Summary_PF2" rowKey={(r) => r.month + r.shift} />
    </div>
  );
}

const whCols = (withYear: boolean, day: number | null, pkg: boolean): Col[] => [
  { head: 'Month', cell: (r) => monthLabel(r.month, withYear, day), total: () => null, x: (r) => monthLabel(r.month, withYear, day), xt: () => null },
  { head: 'Shift', cell: (r) => shiftLabel(r.shift), total: () => null, x: (r) => shiftLabel(r.shift), xt: () => null },
  ...(pkg ? [{ head: 'PKG', cell: (r: SummaryRow) => r.pkg || '–', total: () => null, x: (r: SummaryRow) => r.pkg || '–', xt: () => null } as Col] : []),
  { head: '%RFT', right: true, fmt: 'pct', cell: (r) => <b>{P(r.rftWhPct)}</b>, total: (t) => P(t.rftWhPct), x: (r) => r.rftWhPct, xt: (t) => t.rftWhPct },
  { head: '%NRFT', right: true, fmt: 'pct', cell: (r) => P(nrftRate(r.rftWhPct)), total: (t) => P(nrftRate(t.rftWhPct)), x: (r) => nrftRate(r.rftWhPct), xt: (t) => nrftRate(t.rftWhPct) },
  { head: 'Sum NRFT WH', right: true, fmt: 'int', cell: (r) => num(r.nrftWh), total: (t) => num(t.nrftWh), x: (r) => r.nrftWh, xt: (t) => t.nrftWh },
  { head: 'Sum PD Quantity', right: true, fmt: 'int', cell: (r) => num(r.production), total: (t) => num(t.production), x: (r) => r.production, xt: (t) => t.production },
];

/** the Warehouse tables: by shift, and by shift × PKG */
export function WarehouseTables({ view, year, month, day }: { view: View; year: number; month: number | null; day: number | null }) {
  const { data, err } = useSummaryTables(view, year, month, day);
  const wait = state(data, err);
  if (wait || !data) return wait;
  const wy = view === 'y';
  const d = view === 'd' ? day : null;
  return (
    <div className="space-y-4">
      <PbTable title="Warehouse — %RFT WH by shift" cols={whCols(wy, d, false)} table={data.warehouse.byShift} file="RFT_WH_by_shift" rowKey={(r) => r.month + r.shift} />
      <PbTable title="Warehouse — %RFT WH by shift × PKG" sub="แถวที่ไม่รู้ชนิด (PKG = –) นับเฉพาะรวม" cols={whCols(wy, d, true)} table={data.warehouse.byShiftPkg} file="RFT_WH_by_shift_PKG" maxH="max-h-[480px]" rowKey={(r) => r.month + r.shift + (r.pkg ?? '')} />
    </div>
  );
}
