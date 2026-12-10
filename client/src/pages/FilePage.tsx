import { useEffect, useMemo, useRef, useState, lazy, Suspense } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ChevronLeft, ChevronRight, ChevronsUp, Columns3, Copy, SlidersHorizontal, Download, Expand, History, Lock, MoreHorizontal, Pencil, Pin, PinOff, Plus, Redo2, RotateCcw, Search, Share2, Shrink, Trash2, Undo2, Upload, ZoomIn, ZoomOut,
  ScanLine, Merge, Boxes, Cpu, Tag, ListChecks, CornerLeftUp, FileSpreadsheet, ClipboardPaste,
} from 'lucide-react';
import { apiError } from '@/api/client';
import { linesApi } from '@/modules/scan/api';
import { filesApi, pdfApi, requestsApi, rowsApi } from '@/api/endpoints';
import { defaultTemplate, PdfTemplate } from '@/lib/pdf/types';
import type { ExportValues } from '@/lib/pdf/build';
import { needsExportDialog, signersList } from '@/lib/pdf/exportValues';
import { ExportDialog } from '@/components/pdf/ExportDialog';
import { archiveApi } from '@/modules/exportArchive/api';
import { PlanImportDialog } from '@/modules/inkcode/PlanImportDialog';
import { FlowsDialog } from '@/modules/approvals/FlowsDialog';
import { SignatureDialog } from '@/modules/approvals/SignatureDialog';
import { ArchiveDialog } from '@/modules/exportArchive/ArchiveDialog';
import { ArchiveOption, ArchiveOptionValue } from '@/modules/exportArchive/ArchiveOption';
import { ColumnManagerModal } from '@/components/builder/ColumnManagerModal';
import { DuplicateDialog, MetaModal, NoAccessView, ShareDialog } from '@/components/files/Dialogs';
import { FileGlyph } from '@/components/files/icons';
import { ColumnFilterMenu, FilterBar } from '@/components/sheet/ColumnFilterMenu';
import { SheetTabs } from '@/components/sheet/SheetTabs';
import { CellHistoryModal, RollbackModal, RowFormModal, RowHistoryModal, SheetTrashModal } from '@/components/sheet/SheetModals';
import { FilterBarSettings } from '@/components/sheet/FilterBarSettings';
import { ScanMixSettings } from '@/modules/scan/ScanMixSettings';
import { ScanDialog } from '@/modules/scan/ScanDialog';
import { MixDialog } from '@/modules/mix/MixDialog';
import { LinesDialog } from '@/modules/lines/LinesDialog';
import { LinkHeaderDialog } from '@/modules/lines/LinkHeaderDialog';
import { DeviceBindingsDialog } from '@/modules/devices/DeviceBindingsDialog';
import { UnionBanner } from '@/components/sheet/UnionBanner';
import { ImportModal } from '@/components/sheet/ImportModal';
import { PasteRowsModal } from '@/components/sheet/PasteRowsModal';
import { RowViewModal } from '@/components/sheet/RowViewModal';
import { SpreadsheetGrid } from '@/components/sheet/SpreadsheetGrid';
import { pendingTotal, revisionsApi, RevList } from '@/modules/revisions/api';
import { RevisionsDialog } from '@/modules/revisions/RevisionsDialog';
import { DocTypeBadge, docTypeOf, FileDocTypeModal } from '@/modules/revisions/docTypes';
import { docTypesApi } from '@/modules/revisions/api';
import { useSheetView } from '@/components/sheet/useSheetView';
import { Button, IconButton } from '@/components/ui/Button';
import { Select, TextInput } from '@/components/ui/Inputs';
import { AvatarStack, EmptyState, Pager, PermBadge, Skeleton, StarButton } from '@/components/ui/misc';
import { MenuList, Popover } from '@/components/ui/Popover';
import { isTyping, useDebounce, useLoad } from '@/hooks';
import { cn } from '@/lib/cn';
import { downloadCsv, downloadXlsx } from '@/lib/csv';
import { displayValue, fmtDateTime, levelToPerm } from '@/lib/format';
import { loadCols } from '@/lib/dashCols';
import { useAuth } from '@/store/auth';
import { useData } from '@/store/data';
import { confirmDialog, toast, useUi } from '@/store/ui';
import { isDelaySheet, toDelayLines } from '@/modules/delayReport/lines';
const DelayExportDialog = lazy(() => import('@/modules/delayReport/DelayExportDialog').then((m) => ({ default: m.DelayExportDialog })));
import { CellValue, Column, LV, Row, isAdminRole, isBasicRole } from '@/types';
import { isReadOnlyCol } from '@/lib/columnTypes';

const TOOLS_KEY = 'ds.sheetTools';
/** Tools (header, toolbar, filter bar) shown? The viewer's last choice on this device; a phone starts with the data only. */
function initialTools() {
  try {
    const v = localStorage.getItem(TOOLS_KEY);
    if (v === 'on' || v === 'off') return v === 'on';
  } catch { /* storage blocked: use the default */ }
  return !window.matchMedia?.('(max-width: 767px), (max-height: 500px)').matches;
}
/** A label that phones drop to keep the toolbar on one line (the button keeps it as its name / tooltip) */
const Lbl = ({ children }: { children: string }) => <span className="hidden sm:inline">{children}</span>;

export default function FilePage() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const [sp, setSp] = useSearchParams();
  const role = useAuth((s) => s.user?.role);
  const file = useLoad(() => filesApi.get(id), [id]);
  const sheets = file.data?.sheets ?? [];
  const sheetId = sheets.find((s) => s.id === sp.get('sheet'))?.id ?? sheets[0]?.id ?? null;
  const view = useSheetView(sheetId);
  const level = file.data?.level ?? 0;
  const union = view.detail?.union ?? null;
  const canWrite = level >= LV.write && !union;
  // the InkCode worksheet (daily production plan import is offered on it)
  const isInkWorksheet = ['วันที่ผลิต', 'ไลน์', 'รหัสเอกสาร', 'Market'].every((n) => view.columns.some((c) => c.name === n)); // a union sheet mirrors other sheets: edit them at the source
  const canManage = level >= LV.manage;

  const [search, setSearch] = useState('');
  const dsearch = useDebounce(search, 350);
  const [filterFor, setFilterFor] = useState<{ colId: string; el: HTMLElement } | null>(null);
  const [rowForm, setRowForm] = useState<{ row: Row | null } | null>(null);
  const [cellHist, setCellHist] = useState<{ row: Row; col: Column } | null>(null);
  const [rowHist, setRowHist] = useState<Row | null>(null);
  const [selRows, setSelRows] = useState<string[]>([]);
  const [rowView, setRowView] = useState<Row | null>(null);
  const [linesRow, setLinesRow] = useState<Row | null>(null);
  const linesCfg = view.detail?.settings?.lines;
  const openLines = (r: Row) => { setRowView(null); setLinesRow(r); setModal('lines'); };
  /*
   * The link between a header sheet and its line sheet, shown in a column next to the row number:
   * header sheet → "N รายการ" (opens the lines) · line sheet → the header it belongs to (opens that row).
   */
  const [lineCounts, setLineCounts] = useState<Record<string, number>>({});
  const [headerSheet, setHeaderSheet] = useState<{ sheetId: string; sheetName: string } | null>(null);
  const [parents, setParents] = useState<Record<string, { rowId: string; label: string }>>({});
  /** a line sheet row with no header yet: pick its document */
  const [linkFor, setLinkFor] = useState<Row | null>(null);
  /*
   * Typing a line straight into the line sheet (blank row *): pick its document first; the line is saved into that document and gets
   * its date / shift / machine … (columns of the same name). The document stays picked for the next lines.
   */
  const [draftHeader, setDraftHeader] = useState<{ row: Row; label: string; cols: Column[] } | null>(null);
  const [pickHeader, setPickHeader] = useState(false);
  const [draftSaved, setDraftSaved] = useState(0);
  useEffect(() => { setDraftHeader(null); }, [sheetId]);
  const draftPrefill = useMemo(() => {
    if (!draftHeader) return null;
    const byName = new Map(draftHeader.cols.map((c) => [c.name.trim().toLowerCase(), c]));
    const values: Record<string, CellValue> = {};
    for (const c of view.allColumns) { // also the columns the sheet hides (date / shift / machine come from the document)
      const h = byName.get(c.name.trim().toLowerCase());
      if (h && h.dataType === c.dataType && !isReadOnlyCol(c)) values[c.id] = (draftHeader.row.values[h.id] ?? null) as CellValue;
    }
    return { key: `${draftHeader.row.id}:${draftSaved}`, values };
  }, [draftHeader, draftSaved, view.allColumns]);
  const [formAfterPick, setFormAfterPick] = useState(false);
  /** a one-row sheet that already has its row: no more rows can be added */
  const singleFull = !!view.detail?.settings?.singleRow && view.total >= 1;
  // a header sheet with ONE row (one file = one document): no need to pick it every time — the lines go to that row
  useEffect(() => {
    if (!headerSheet) return;
    let live = true;
    void (async () => {
      const r = await rowsApi.query(headerSheet.sheetId, { page: 1, pageSize: 2, sorts: [], filters: [] });
      if (!live || r.total !== 1 || !r.rows[0]) return;
      const cols = (await loadCols(headerSheet.sheetId)).filter((x) => !x.isDeleted);
      const first = cols[0];
      if (live) setDraftHeader((cur) => cur ?? { row: r.rows[0], label: first ? displayValue(first, r.rows[0].values[first.id] ?? null) || `แถว ${r.rows[0].order}` : `แถว ${r.rows[0].order}`, cols });
    })().catch(() => undefined);
    return () => { live = false; };
  }, [headerSheet?.sheetId, sheetId]); // eslint-disable-line react-hooks/exhaustive-deps
  const addLine = async (values: Record<string, CellValue>) => {
    if (!headerSheet || !draftHeader || !sheetId) return null;
    const r = await view.addRow(values);
    if (r) {
      await linesApi.add(headerSheet.sheetId, draftHeader.row.id, { lineRowId: r.id });
      setDraftSaved((n) => n + 1);
      linesApi.parents(sheetId, headerSheet.sheetId, [...view.rows.map((x) => x.id), r.id]).then((p) => setParents((cur) => ({ ...cur, ...p }))).catch(() => undefined);
    }
    return r;
  };
  const lineSheetName = linesCfg ? sheets.find((x) => x.id.toLowerCase() === String(linesCfg.lineSheetId).toLowerCase())?.name ?? 'รายการ' : null;
  useEffect(() => { setHeaderSheet(null); if (sheetId && !linesCfg) linesApi.headerSheet(sheetId).then(setHeaderSheet).catch(() => undefined); }, [sheetId, !!linesCfg]); // eslint-disable-line react-hooks/exhaustive-deps
  const rowKey = view.rows.map((r) => r.id).join();
  const loadLinks = () => {
    if (!sheetId || !view.rows.length) return;
    const ids = view.rows.map((r) => r.id);
    if (linesCfg) linesApi.counts(sheetId, ids).then(setLineCounts).catch(() => undefined);
    else if (headerSheet) linesApi.parents(sheetId, headerSheet.sheetId, ids).then(setParents).catch(() => undefined);
  };
  useEffect(loadLinks, [rowKey, headerSheet, !!linesCfg]); // eslint-disable-line react-hooks/exhaustive-deps
  const rowLink = linesCfg ? {
    label: lineSheetName ?? 'รายการ',
    render: (r: Row) => {
      const n = lineCounts[r.id.toLowerCase()] ?? 0;
      return <button onClick={() => openLines(r)} title={`เปิดรายการในแถว (${lineSheetName})`} className={cn('inline-flex max-w-full items-center gap-1 rounded-md px-1.5 py-0.5 text-[0.95em] font-medium hover:bg-primary/10', n ? 'text-primary' : 'text-muted')}>
        <ListChecks className="h-[1.05em] w-[1.05em] shrink-0" />{n ? `${n} รายการ` : 'เพิ่มรายการ'}</button>;
    },
  } : headerSheet ? {
    label: headerSheet.sheetName,
    render: (r: Row) => {
      const p = parents[r.id.toLowerCase()];
      return p ? <button onClick={() => setSp({ sheet: headerSheet.sheetId, row: p.rowId })} title={`เปิดหัวเอกสารของรายการนี้ (${headerSheet.sheetName})`} className="inline-flex max-w-full items-center gap-1 rounded-md px-1.5 py-0.5 text-[0.95em] font-medium text-primary hover:bg-primary/10">
        <CornerLeftUp className="h-[1.05em] w-[1.05em] shrink-0" /><span className="truncate">{p.label}</span></button>
        : canWrite ? <button onClick={() => setLinkFor(r)} title="รายการนี้ยังไม่ได้อยู่ในใบไหน — กดเพื่อเลือกใบ" className="inline-flex max-w-full items-center gap-1 rounded-md px-1.5 py-0.5 text-[0.95em] font-medium text-warning hover:bg-warning/10">
          <CornerLeftUp className="h-[1.05em] w-[1.05em] shrink-0" /><span className="truncate">ผูกกับใบ…</span></button>
        : <span className="px-1.5 text-[0.95em] text-muted">—</span>;
    },
  } : undefined;
  const linesHeader = (linesRow ? view.rows.find((r) => r.id === linesRow.id) ?? linesRow : null) ?? view.rows.find((r) => r.id === selRows[0]) ?? null;
  // ?row=<id> (a Search result): open that row once the sheet is there
  const linkRow = sp.get('row');
  useEffect(() => {
    if (!linkRow || !sheetId) return;
    let live = true;
    rowsApi.query(sheetId, { page: 1, pageSize: 1, sorts: [], filters: [], rowIds: [linkRow] })
      .then((r) => { if (live && r.rows[0]) setRowView(r.rows[0]); })
      .catch(() => undefined)
      .finally(() => { if (live) { const n = new URLSearchParams(sp); n.delete('row'); setSp(n, { replace: true }); } });
    return () => { live = false; };
  }, [linkRow, sheetId]); // eslint-disable-line react-hooks/exhaustive-deps
  const [modal, setModal] = useState<'columns' | 'trash' | 'rollback' | 'import' | 'filterbar' | 'share' | 'rename' | 'dup' | 'scanmix' | 'scan' | 'mix' | 'lines' | 'devices' | 'revisions' | 'paste' | null>(null);
  const [more, setMore] = useState(false);
  const [freeze, setFreeze] = useState(false);
  const [full, setFull] = useState(false);
  const moreBtn = useRef<HTMLButtonElement>(null);
  const exportBtn = useRef<HTMLButtonElement>(null);
  const [exportMenu, setExportMenu] = useState(false);
  const freezeBtn = useRef<HTMLButtonElement>(null);
  const workspace = useRef<HTMLDivElement>(null);
  const [tools, setTools] = useState(initialTools);
  const toggleTools = () => setTools((v) => {
    try { localStorage.setItem(TOOLS_KEY, v ? 'off' : 'on'); } catch { /* not saved: still toggles */ }
    return !v;
  });
  // Rev of the sheet ("ออก Rev"): latest number + rows edited since, refreshed shortly after the rows change
  const [revs, setRevs] = useState<RevList | null>(null);
  const loadRevs = () => { if (sheetId) revisionsApi.list(sheetId).then(setRevs).catch(() => setRevs(null)); };
  useEffect(() => { setRevs(null); }, [sheetId]);
  useEffect(() => {
    if (!sheetId) return;
    const t = setTimeout(loadRevs, 1200);
    return () => clearTimeout(t);
  }, [sheetId, view.rows]); // eslint-disable-line react-hooks/exhaustive-deps
  const latestRev = revs?.revisions[0] ?? null;
  // rows / changes waiting for a Rev: data (Master Data, ทั่วไป) + format changes (columns, options, form layout, PDF)
  const revPending = pendingTotal(revs?.pending ?? null) + (revs?.pendingFormat ?? 0);
  const isForm = revs?.docType === 'record';
  const [docTypeOpen, setDocTypeOpen] = useState(false);
  /** แบบฟอร์มบันทึก: the form Rev in force when the row was entered */
  const formRevOf = (r: Row) => {
    if (!isForm || !revs?.revisions.length) return null;
    const t = new Date(r.createdAt).getTime();
    const rev = revs.revisions.find((x) => new Date(x.createdAt).getTime() <= t);
    return rev ? `Rev.${rev.revNo}` : `ก่อน Rev.${revs.revisions[revs.revisions.length - 1].revNo}`;
  };
  // tools hidden → the app's top bar steps aside too; put it back when leaving the page
  useEffect(() => {
    useUi.getState().setFocusMode(!tools);
    return () => useUi.getState().setFocusMode(false);
  }, [tools]);

  useEffect(() => { setSearch(''); }, [sheetId]);
  useEffect(() => { if (view.query.search !== dsearch) view.setQuery({ search: dsearch }); }, [dsearch]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const on = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || isTyping(e)) return;
      if (e.key === '=' || e.key === '+') { e.preventDefault(); zoom(0.1); }
      else if (e.key === '-') { e.preventDefault(); zoom(-0.1); }
      else if (e.key === '0') { e.preventDefault(); view.setPrefs({ zoom: 1 }); }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  });

  const zoom = (d: number) => view.setPrefs((p) => ({ zoom: Math.round(Math.min(2, Math.max(0.5, p.zoom + d)) * 10) / 10 }));
  const toggleFull = async () => {
    try { if (document.fullscreenElement) await document.exitFullscreen(); else await workspace.current?.requestFullscreen(); } catch { toast.info('เบราว์เซอร์ไม่รองรับโหมดเต็มจอ'); }
  };
  const exportRows = async (format: 'csv' | 'xlsx') => {
    if (!sheetId || !view.detail) return;
    try {
      const all: Row[] = [];
      for (let p = 1; p <= 200; p++) {
        const r = await rowsApi.query(sheetId, { page: p, pageSize: 1000, sorts: view.query.sorts, filters: view.query.filters, search: view.query.search || undefined });
        all.push(...r.rows);
        if (all.length >= r.total) break;
      }
      const name = `${file.data?.file.name ?? 'export'} - ${view.detail.sheet.name}`;
      if (format === 'xlsx') await downloadXlsx(name, view.detail.sheet.name, view.columns, all);
      else downloadCsv(name, view.columns, all);
      toast.success(`ส่งออก ${all.length.toLocaleString()} แถวแล้ว`);
    } catch (e) { toast.error(e); }
  };
  const exportCsv = () => exportRows('csv');
  /** "รายงาน Delay F3PFPF67" (from DelayHUB): PDF F3PFPF67 / Excel F3PFPV04 like DelayHUB's Done page, of the rows shown (or the selected ones) */
  const [delayKind, setDelayKind] = useState<'pdf' | 'excel' | null>(null);
  const delaySheet = isDelaySheet(view.columns);
  const loadDelayLines = async () => {
    if (!sheetId) return [];
    const all: Row[] = [];
    for (let p = 1; p <= 100; p++) {
      const r = await rowsApi.query(sheetId, { page: p, pageSize: 1000, sorts: view.query.sorts, filters: view.query.filters, search: view.query.search || undefined });
      all.push(...r.rows);
      if (all.length >= r.total) break;
    }
    const picked = selRows.length ? all.filter((r) => selRows.includes(r.id)) : all;
    return toDelayLines(picked, view.columns);
  };
  const [pdfTpls, setPdfTpls] = useState<PdfTemplate[] | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  useEffect(() => { if (exportMenu && !pdfTpls) pdfApi.get(id).then((r) => setPdfTpls(r.templates as PdfTemplate[])).catch(() => setPdfTpls([])); }, [exportMenu]); // eslint-disable-line react-hooks/exhaustive-deps
  /** PDF layouts as they were at earlier form Revs: print an old record the way it looked then */
  const [oldTpls, setOldTpls] = useState<{ revNo: number; sheetName: string; template: PdfTemplate }[]>([]);
  useEffect(() => {
    if (exportMenu && file.data?.file.docType) docTypesApi.pdfRevisions(id).then((r) => setOldTpls(r.filter((x) => x.template) as typeof oldTpls)).catch(() => setOldTpls([]));
  }, [exportMenu]); // eslint-disable-line react-hooks/exhaustive-deps
  const [exportDlg, setExportDlg] = useState<PdfTemplate | null>(null);
  const [archiveOpt, setArchiveOpt] = useState<ArchiveOptionValue>({ enabled: false, note: '' });
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [flowsOpen, setFlowsOpen] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [sigOpen, setSigOpen] = useState(false);
  /** a layout that asks questions / needs signer names opens the dialog first; the others export straight away */
  const startPdf = (t: PdfTemplate | null) => {
    if (t && needsExportDialog(t)) { setArchiveOpt({ enabled: false, note: '' }); setExportDlg(t); } else void exportPdf(t);
  };
  const exportPdf = async (t: PdfTemplate | null, values?: ExportValues, archive?: ArchiveOptionValue) => {
    if (!sheetId || !view.detail) return;
    setPdfBusy(true);
    const tid = toast.info('กำลังสร้าง PDF…', 'ไฟล์ใหญ่อาจใช้เวลาสักครู่');
    void tid;
    try {
      const { generatePdf } = await import('@/lib/pdf/build');
      const tpl = t ?? defaultTemplate(file.data?.file.name ?? 'export', { id: sheetId, name: view.detail.sheet.name, columns: view.columns });
      const { blob, truncated } = await generatePdf(tpl, {
        fileName: file.data?.file.name ?? '', user: useAuth.getState().user?.displayName ?? '', values,
        current: { sheetId, sheetName: view.detail.sheet.name, filters: view.query.filters, sorts: view.query.sorts, search: view.query.search || undefined, selectedRowIds: selRows },
      });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${file.data?.file.name ?? 'export'} - ${view.detail.sheet.name}${t ? ` - ${t.name}` : ''}.pdf`; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 3000);
      toast.success('สร้าง PDF แล้ว', truncated ? 'ส่งออกเฉพาะ 50,000 แถวแรก' : undefined);
      if (archive?.enabled && t) {
        try {
          await archiveApi.create(id, blob, {
            title: `${file.data?.file.name ?? 'export'} - ${t.name}`, sheetId, templateId: t.id, templateName: t.name,
            filters: { filters: view.query.filters, sorts: view.query.sorts, search: view.query.search || null },
            prompts: values?.prompts, signers: signersList(t, values ?? {}), note: archive.note || null,
          });
          toast.success('บันทึกสำเนาเก็บเข้าระบบแล้ว', 'ดูได้ในเมนู “เอกสารที่ออกแล้ว”');
        } catch (e) { toast.error(apiError(e).message, 'สร้าง PDF แล้ว แต่บันทึกสำเนาเก็บเข้าระบบไม่สำเร็จ'); }
      }
    } catch (e) { toast.error((e as Error).message || 'สร้าง PDF ไม่สำเร็จ'); } finally { setPdfBusy(false); }
  };
  const deleteRows = async (ids: string[]) => {
    if (await confirmDialog({ title: `ลบ ${ids.length} แถว?`, message: 'แถวจะถูกย้ายไปถังขยะของชีตและกู้คืนได้', danger: true, confirmText: 'ลบ' })) await view.deleteRows(ids);
  };

  if (file.error) return <NoAccessView info={file.error} onRetry={() => void file.reload()} />;
  if (!file.data) return <div className="space-y-4 p-6"><Skeleton className="h-10 w-72" /><Skeleton className="h-10 w-full" /><Skeleton className="h-[60vh] w-full rounded-theme" /></div>;
  const f = file.data.file;
  const filterCol = filterFor ? view.allColumns.find((c) => c.id === filterFor.colId) ?? null : null;
  const hidden = view.prefs.hiddenCols.length;
  // sheet setting: only some columns get a filter / sort button (always keep the ones in use)
  const barSel = view.detail?.settings?.filterColumns;
  const barColumns = barSel ? view.columns.filter((c) => barSel.includes(c.id) || view.query.filters.some((f) => f.columnId === c.id) || view.query.sorts.some((s) => s.columnId === c.id)) : view.columns;

  return (
    <div className={cn('flex flex-col px-1.5 pb-1.5 sm:px-6 sm:pb-3', tools ? 'h-[calc(100dvh-3.5rem)] sm:h-[calc(100dvh-4rem)]' : 'h-[100dvh] pt-1.5')}>
      {tools && <div className="flex shrink-0 items-center gap-2 px-1 pb-1.5 pt-1 sm:flex-wrap sm:gap-3 sm:px-0 sm:pb-2">
        <span className="hidden sm:contents"><FileGlyph color={f.color} size={40} /></span>
        <div className="min-w-0 flex-1">
          <nav className="hidden flex-wrap items-center gap-1 text-xs text-muted sm:flex">
            <Link to="/browse" className="hover:text-ink">ไฟล์ทั้งหมด</Link>
            {file.data.breadcrumb.map((c) => <span key={c.id} className="flex items-center gap-1"><ChevronRight className="h-3 w-3" /><Link to={`/folders/${c.id}`} className="hover:text-ink">{c.name}</Link></span>)}
          </nav>
          {/* phones: one line back to the folder the file is in */}
          {(() => {
            const parent = file.data.breadcrumb[file.data.breadcrumb.length - 1];
            return (
              <Link to={parent ? `/folders/${parent.id}` : '/browse'} className="flex min-w-0 items-center gap-0.5 text-xs text-muted sm:hidden">
                <ChevronLeft className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{parent?.name ?? 'ไฟล์ทั้งหมด'}</span>
              </Link>
            );
          })()}
          <div className="flex items-center gap-2">
            <h1 className="truncate text-lg font-semibold tracking-tight sm:text-xl">{f.name}</h1>
            <StarButton active={f.favorite} onToggle={async () => { await useData.getState().toggleFavorite('file', f.id); void file.reload(true); }} />
            <PermBadge perm={levelToPerm(level)} />
            <DocTypeBadge type={f.docType} />
          </div>
        </div>
        {view.presence.length > 1 && <div className="flex items-center gap-2 text-xs text-muted"><AvatarStack users={view.presence} /><span className="hidden sm:inline">กำลังดูอยู่</span></div>}
        {canManage && <Button variant="secondary" className="shrink-0 max-sm:!h-9 max-sm:!px-2.5" aria-label="แชร์" title="แชร์" icon={<Share2 className="h-4 w-4" />} onClick={() => setModal('share')}><Lbl>แชร์</Lbl></Button>}
        <IconButton ref={moreBtn} label="ตัวเลือกไฟล์" onClick={() => setMore(true)}><MoreHorizontal className="h-5 w-5" /></IconButton>
        <Popover open={more} onClose={() => setMore(false)} anchor={moreBtn.current} placement="bottom-end" width={240}>
          <MenuList onClose={() => setMore(false)} items={[
            ...(canManage ? [{ label: 'เปลี่ยนชื่อ / สี', icon: <Pencil />, onClick: () => setModal('rename') }, { label: 'ออกแบบรูปแบบ PDF', icon: <Download />, onClick: () => nav(`/files/${f.id}/pdf`) }] : []),
            ...(!isBasicRole(role) ? [{ label: 'ทำสำเนาไฟล์', icon: <Copy />, onClick: () => setModal('dup') }] : []),
            ...(canManage ? [{ label: 'ประวัติการแก้ไขของไฟล์', icon: <History />, onClick: () => nav(`/audit?fileId=${f.id}`) }] : []),
            ...(canManage && !isBasicRole(role) ? [{ label: `ประเภทเอกสาร: ${docTypeOf(f.docType).short}`, icon: <Tag />, onClick: () => setDocTypeOpen(true) }] : []),
            ...(sheetId ? [{ label: latestRev ? `Rev ของชีตนี้ (ล่าสุด Rev.${latestRev.revNo})` : 'ออก Rev / ประวัติ Rev ของชีตนี้', icon: <Tag />, onClick: () => setModal('revisions') }] : []),
            { label: 'ส่งออก Excel (.xlsx)', icon: <Download />, onClick: () => void exportRows('xlsx') },
            { label: 'ส่งออก CSV', icon: <Download />, onClick: () => void exportCsv() },
            ...(canManage ? [{ divider: true }, { label: 'ลบไฟล์', icon: <Trash2 />, danger: true, onClick: async () => {
              if (!(await confirmDialog({ title: `ลบไฟล์ “${f.name}”?`, message: 'ไฟล์จะถูกย้ายไปถังขยะ', danger: true, confirmText: 'ลบไฟล์' }))) return;
              try { await filesApi.remove(f.id); toast.success('ย้ายไปถังขยะแล้ว'); nav(`/folders/${f.folderId}`); } catch (e) { toast.error(e); }
            } }] : []),
          ]} />
        </Popover>
      </div>}

      <div className="flex items-end gap-1">
        <div className="min-w-0 flex-1">
          <SheetTabs fileId={f.id} sheets={sheets} activeId={sheetId} dashboards={file.data.dashboards} canManage={canManage}
            onSelect={(sid) => setSp({ sheet: sid }, { replace: true })}
            onRevisions={(s) => { if (s.id !== sheetId) setSp({ sheet: s.id }, { replace: true }); setModal('revisions'); }}
            onChanged={async (sid) => { await file.reload(true); if (sid) setSp({ sheet: sid }, { replace: true }); void view.loadDetail(); }} />
        </div>
        {(() => {
          const narrowing = view.query.filters.length + (view.query.search ? 1 : 0); // shown on the button while the filter bar is hidden
          return (
            <button onClick={toggleTools} aria-pressed={!tools} aria-label={tools ? 'ซ่อนเครื่องมือ (ดูข้อมูลเต็มจอ)' : 'แสดงเครื่องมือ'} title={tools ? 'ซ่อนเครื่องมือ (ดูข้อมูลเต็มจอ)' : 'แสดงเครื่องมือ'}
              className={cn('mb-1 inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium transition-colors',
                tools ? 'text-muted hover:bg-surface hover:text-primary' : 'bg-primary text-white shadow-sm shadow-primary/30')}>
              {tools ? <ChevronsUp className="h-4 w-4" /> : <SlidersHorizontal className="h-4 w-4" />}
              <span>{tools ? 'ซ่อนเครื่องมือ' : 'เครื่องมือ'}</span>
              {!tools && narrowing > 0 && <span className="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-white px-1 text-[10px] font-semibold text-primary" title="มีตัวกรอง/คำค้นอยู่">{narrowing}</span>}
            </button>
          );
        })()}
      </div>

      <div ref={workspace} className={cn('ds-card flex min-h-0 flex-1 flex-col overflow-hidden !rounded-tl-none', full && '!rounded-none bg-app p-2')}>
        {!sheetId ? <EmptyState title="ไฟล์นี้ยังไม่มีชีต" /> : (
          <>
            {union && sheetId && <UnionBanner sheetId={sheetId} union={union} canManage={canManage} onSynced={() => { void view.loadDetail(); void view.loadRows(true); void file.reload(true); }} />}
            {tools && <>
            {/* phones: one row that scrolls sideways (labels shortened to icons) instead of three rows over the data */}
            <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-line px-2 py-1.5 sm:flex-wrap sm:gap-2 sm:overflow-visible sm:px-3 sm:py-2 [&>*]:shrink-0">
              <TextInput icon={<Search />} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="ค้นหาในชีต…" className="!h-9 w-40 sm:w-64" />
              {canWrite && !singleFull && <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => { if (headerSheet && !draftHeader) { setFormAfterPick(true); setPickHeader(true); } else setRowForm({ row: null }); }}>เพิ่มแถว</Button>}
              {canWrite && isInkWorksheet && <Button size="sm" variant="secondary" icon={<FileSpreadsheet className="h-4 w-4" />} onClick={() => setPlanOpen(true)}>นำเข้าแผนผลิต (Excel)</Button>}
              {canWrite && selRows.length > 0 && <Button size="sm" variant="secondary" className="!text-danger" icon={<Trash2 className="h-4 w-4" />} onClick={() => void deleteRows(selRows)}>{selRows.length > 1 ? `ลบ ${selRows.length} แถวที่เลือก` : 'ลบแถวที่เลือก'}</Button>}
              {canWrite && !singleFull && <Button size="sm" variant="secondary" icon={<Upload className="h-4 w-4" />} aria-label="นำเข้า" title="นำเข้า" onClick={() => setModal('import')}><Lbl>นำเข้า</Lbl></Button>}
              {canWrite && !union && !!view.detail?.settings?.pasteAddRows && <Button size="sm" variant="secondary" icon={<ClipboardPaste className="h-4 w-4" />} aria-label="วางจาก Excel" title="วางหลายแถวที่ copy จาก Excel" onClick={() => setModal('paste')}><Lbl>วางจาก Excel</Lbl></Button>}
              {canWrite && !!view.detail?.settings?.scanProfiles?.length && <Button size="sm" variant="secondary" icon={<ScanLine className="h-4 w-4" />} onClick={() => setModal('scan')}>สแกน</Button>}
              {canWrite && !!view.detail?.settings?.mix && <Button size="sm" variant="secondary" icon={<Merge className="h-4 w-4" />} onClick={() => setModal('mix')}>ผสม</Button>}
              {!!view.detail?.settings?.lines && selRows.length === 1 && <Button size="sm" variant="secondary" icon={<Boxes className="h-4 w-4" />} onClick={() => { setLinesRow(null); setModal('lines'); }}>รายการในแถว</Button>}
              {canManage && !union && <Button size="sm" variant="secondary" icon={<Columns3 className="h-4 w-4" />} aria-label="คอลัมน์" title="คอลัมน์" onClick={() => setModal('columns')}><Lbl>คอลัมน์</Lbl></Button>}
              {canManage && !union && <Button size="sm" variant="secondary" icon={<Cpu className="h-4 w-4" />} aria-label="อุปกรณ์" title="อุปกรณ์" onClick={() => setModal('devices')}><Lbl>อุปกรณ์</Lbl></Button>}
              {canManage && !union && <Button size="sm" variant="secondary" icon={<ScanLine className="h-4 w-4" />} aria-label="ตั้งค่าสแกน/ผสม" title="ตั้งค่าสแกน/ผสม" onClick={() => setModal('scanmix')}><Lbl>ตั้งค่าสแกน/ผสม</Lbl></Button>}
              {latestRev && (
                <Button size="sm" variant="secondary" icon={<Tag className="h-4 w-4" />} onClick={() => setModal('revisions')}
                  title={revPending ? `${isForm ? 'รูปแบบฟอร์มเปลี่ยน' : 'มีการแก้ไข'} ${revPending} รายการหลัง Rev.${latestRev.revNo} — กดเพื่อออก Rev ใหม่` : `${isForm ? 'แบบฟอร์ม ' : ''}Rev ล่าสุด: Rev.${latestRev.revNo}`}>
                  {isForm ? 'แบบฟอร์ม ' : ''}Rev.{latestRev.revNo}{revPending > 0 && <span className="rounded-full bg-warning px-1.5 text-[11px] font-semibold text-white">+{revPending}</span>}
                </Button>
              )}
              <div className="mx-1 hidden h-6 w-px bg-line sm:block" />
              <IconButton label="ย้อนกลับ (Ctrl+Z)" onClick={() => void view.undo()} disabled={!view.canUndo}><Undo2 className="h-4 w-4" /></IconButton>
              <IconButton label="ทำซ้ำ (Ctrl+Y)" onClick={() => void view.redo()} disabled={!view.canRedo}><Redo2 className="h-4 w-4" /></IconButton>
              <IconButton ref={freezeBtn} label="ตรึงแถว/คอลัมน์" active={!!(view.prefs.frozenCols || view.prefs.frozenRows)} onClick={() => setFreeze(true)}><Pin className="h-4 w-4" /></IconButton>
              <Popover open={freeze} onClose={() => setFreeze(false)} anchor={freezeBtn.current} width={230}>
                <MenuList onClose={() => setFreeze(false)} items={[
                  { label: 'ตรึงคอลัมน์แรก', icon: <Pin />, active: view.prefs.frozenCols === 1, onClick: () => view.setPrefs({ frozenCols: 1 }) },
                  { label: 'ตรึง 2 คอลัมน์แรก', icon: <Pin />, active: view.prefs.frozenCols === 2, onClick: () => view.setPrefs({ frozenCols: 2 }) },
                  { label: 'ตรึงแถวแรก', icon: <Pin />, active: view.prefs.frozenRows === 1, onClick: () => view.setPrefs({ frozenRows: 1 }) },
                  { divider: true },
                  { label: 'เลิกตรึงทั้งหมด', icon: <PinOff />, onClick: () => view.setPrefs({ frozenCols: 0, frozenRows: 0 }) },
                  ...(hidden ? [{ label: `แสดงคอลัมน์ที่ซ่อน (${hidden})`, icon: <Columns3 />, onClick: () => view.setPrefs({ hiddenCols: [] }) }] : []),
                  { label: 'รีเซ็ตความกว้าง/สูง', icon: <RotateCcw />, onClick: () => view.setPrefs({ colWidths: {}, rowHeights: {} }) },
                ]} />
              </Popover>
              <div className="ml-auto flex items-center gap-1">
                {canWrite && <IconButton label="แถวที่ถูกลบ" onClick={() => setModal('trash')}><Trash2 className="h-4 w-4" /></IconButton>}
                {isAdminRole(role) && <IconButton label="ย้อนข้อมูลทั้งชีต" onClick={() => setModal('rollback')}><RotateCcw className="h-4 w-4" /></IconButton>}
                <IconButton ref={exportBtn} label="ส่งออกไฟล์" onClick={() => setExportMenu(true)}><Download className="h-4 w-4" /></IconButton>
                <Popover open={exportMenu} onClose={() => setExportMenu(false)} anchor={exportBtn.current} placement="bottom-end" width={280}>
                  <MenuList onClose={() => setExportMenu(false)} items={[
                    { label: 'Excel (.xlsx)', icon: <Download />, onClick: () => void exportRows('xlsx') },
                    { label: 'CSV (.csv)', icon: <Download />, onClick: () => void exportRows('csv') },
                    ...(delaySheet ? [{ divider: true }, { label: 'PDF — F3PFPF67 รายงาน Delay (แบบ DelayHUB)', icon: <Download />, onClick: () => setDelayKind('pdf') }, { label: 'Excel — F3PFPV04 รายงาน Delay (แบบ DelayHUB)', icon: <Download />, onClick: () => setDelayKind('excel') }] : []),
                    { divider: true },
                    ...(pdfTpls === null ? [{ label: 'กำลังโหลดรูปแบบ PDF…', disabled: true }] : [
                      { label: 'PDF — รายงานมาตรฐาน', icon: <Download />, disabled: pdfBusy, onClick: () => startPdf(null) },
                      ...pdfTpls.map((t) => ({ label: `PDF — ${t.name}${t.mode === 'perRow' ? ' (ฟอร์มต่อแถว)' : ''}`, icon: <Download />, disabled: pdfBusy, onClick: () => startPdf(t) })),
                      ...oldTpls.map((o) => ({ label: `PDF — ${o.template.name} (รูปแบบ Rev.${o.revNo})`, icon: <History />, disabled: pdfBusy, onClick: () => startPdf(o.template) })),
                    ]),
                    { divider: true },
                    { label: 'เอกสารที่ออกแล้ว…', icon: <Download />, onClick: () => setArchiveOpen(true) },
                    { label: 'ลายเซ็นของฉัน…', icon: <Pencil />, onClick: () => setSigOpen(true) },
                    ...(canManage ? [{ label: 'สายอนุมัติเอกสาร…', icon: <Pencil />, onClick: () => setFlowsOpen(true) }] : []),
                    ...(canManage ? [{ label: 'ออกแบบรูปแบบ PDF…', icon: <Pencil />, onClick: () => nav(`/files/${id}/pdf`) }] : []),
                  ]} />
                </Popover>
                <div className="mx-1 h-6 w-px bg-line" />
                <IconButton label="ซูมออก (Ctrl -)" onClick={() => zoom(-0.1)}><ZoomOut className="h-4 w-4" /></IconButton>
                <button onClick={() => view.setPrefs({ zoom: 1 })} className="w-12 rounded-md py-1 text-center text-xs font-medium tabular-nums hover:bg-ink/5" title="รีเซ็ตซูม (Ctrl 0)">{Math.round(view.prefs.zoom * 100)}%</button>
                <IconButton label="ซูมเข้า (Ctrl +)" onClick={() => zoom(0.1)}><ZoomIn className="h-4 w-4" /></IconButton>
                <IconButton label={full ? 'ออกจากเต็มจอ' : 'เต็มจอ'} onClick={() => void toggleFull()}>{full ? <Shrink className="h-4 w-4" /> : <Expand className="h-4 w-4" />}</IconButton>
              </div>
            </div>
            <FilterBar columns={barColumns} allColumns={view.columns} filters={view.query.filters} sorts={view.query.sorts} onConfigure={canManage ? () => setModal('filterbar') : undefined}
              onOpen={(colId, el) => setFilterFor({ colId, el })} onClearFilters={() => view.setQuery({ filters: [] })}
              onRemoveSort={(cid) => view.setQuery({ sorts: view.query.sorts.filter((s) => s.columnId !== cid) })} />
            </>}
            <div className="relative min-h-0 flex-1">
              {(!view.detail || (view.loadingRows && !view.rows.length)) ? (
                <div className="space-y-1.5 p-3">{Array.from({ length: 12 }).map((_, i) => <Skeleton key={i} className="h-8" />)}</div>
              ) : (
                <SpreadsheetGrid view={view} canWrite={canWrite} canManage={canManage && !union} onOpenRow={(row) => setRowForm({ row })} onCellHistory={(row, col) => setCellHist({ row, col })}
                  onRowHistory={setRowHist} onFilterColumn={(colId, el) => setFilterFor({ colId, el })} onColumnSettings={() => setModal('columns')} onDeleteRows={deleteRows} onSelectRows={setSelRows} onViewRow={setRowView} rowLink={rowLink}
                  onAddRow={canWrite && !union && !singleFull ? (headerSheet ? addLine : view.addRow) : undefined}
                  draftNeeds={headerSheet && !draftHeader ? `เลือกใบ (${headerSheet.sheetName}) ที่ช่อง “เลือกใบ…” ของแถว * ก่อน` : null}
                  draftPrefill={headerSheet ? draftPrefill : null}
                  draftLink={headerSheet && canWrite ? (
                    <button onClick={() => setPickHeader(true)} title="รายการที่พิมพ์ในแถว * จะอยู่ในใบนี้" className={cn('inline-flex max-w-full items-center gap-1 rounded-md px-1.5 py-0.5 text-[0.95em] font-medium hover:bg-primary/10', draftHeader ? 'text-primary' : 'text-warning')}>
                      <CornerLeftUp className="h-[1.05em] w-[1.05em] shrink-0" /><span className="truncate">{draftHeader ? draftHeader.label : 'เลือกใบ…'}</span></button>
                  ) : undefined} />
              )}
              {view.loadingRows && view.rows.length > 0 && <div className="absolute inset-x-0 top-0 h-0.5 animate-pulse bg-primary" />}
            </div>
            <div className="flex shrink-0 items-center gap-2 border-t border-line px-2 py-1 sm:flex-wrap sm:gap-3 sm:px-3 sm:py-2">
              <Pager page={view.query.page} pageSize={view.prefs.pageSize} total={view.total} onPage={(p) => view.setQuery({ page: p })} />
              <Select value={view.prefs.pageSize} onChange={(e) => { view.setPrefs({ pageSize: Number(e.target.value) }); view.setQuery({ page: 1 }); }} aria-label="จำนวนแถวต่อหน้า" title="จำนวนแถวต่อหน้า" className="ml-auto w-[7.5rem] shrink-0 sm:w-32 [&>select]:!h-8 [&>select]:text-xs">
                {[50, 100, 200, 500, 1000].map((n) => <option key={n} value={n}>{n} แถว</option>)}
              </Select>
            </div>
          </>
        )}
      </div>

      {view.detail && sheetId && (
        <>
          {file.data && <FileDocTypeModal file={docTypeOpen ? { id: file.data.file.id, name: file.data.file.name, docType: file.data.file.docType } : null}
            onClose={() => setDocTypeOpen(false)} onSaved={() => { void file.reload(true); loadRevs(); }} />}
          <RevisionsDialog open={modal === 'revisions'} onClose={() => { setModal(null); loadRevs(); }} sheetId={sheetId} sheetName={view.detail.sheet.name}
            columns={view.columns} canManage={canManage} onIssued={loadRevs} />
          <ColumnFilterMenu open={!!filterFor} onClose={() => setFilterFor(null)} anchor={filterFor?.el ?? null} sheetId={sheetId} column={filterCol}
            filters={view.query.filters} sorts={view.query.sorts} search={view.query.search}
            onApply={(flt) => filterCol && view.setQuery({ filters: [...view.query.filters.filter((x) => x.columnId !== filterCol.id), ...(flt ? [flt] : [])] })}
            onSort={(sorts) => view.setQuery({ sorts })} />
          <RowFormModal open={!!rowForm} onClose={() => setRowForm(null)} columns={view.allColumns} row={rowForm?.row ?? null} users={view.users} canWrite={canWrite}
            initial={!rowForm?.row && headerSheet && draftHeader ? draftPrefill?.values : undefined} hiddenIds={view.detail.settings?.hiddenColumnIds}
            sheetId={sheetId} settings={view.detail.settings} canManage={canManage && !union} onLayoutSaved={() => void view.loadDetail()}
            onCreate={async (values) => {
              const r = headerSheet && draftHeader ? await addLine(values) : await view.addRow(values);
              if (r && linesCfg?.entry === 'form') openLines(r); // a document: go on with its lines
              else if (r && headerSheet && !draftHeader) setLinkFor(r); // a line typed in the line sheet: which document is it of?
              return r;
            }}
            onSave={(changes) => view.commit(changes.map((c) => ({ ...c, rowId: rowForm!.row!.id })), { partial: true })} />
          {headerSheet && <LinkHeaderDialog line={linkFor} header={headerSheet} onClose={() => setLinkFor(null)} onLinked={loadLinks} />}
          {headerSheet && <LinkHeaderDialog line={null} open={pickHeader} header={headerSheet} onClose={() => { setPickHeader(false); setFormAfterPick(false); }} onLinked={() => undefined}
            onPick={(row, label, cols) => { setDraftHeader({ row, label, cols }); if (formAfterPick) { setFormAfterPick(false); setRowForm({ row: null }); } }} />}
          <RowViewModal row={rowView} rows={view.rows} columns={view.columns} users={view.users} onClose={() => setRowView(null)} onNavigate={setRowView} formRev={formRevOf}
            onEdit={canWrite ? (r) => { setRowView(null); setRowForm({ row: r }); } : undefined}
            onLines={linesCfg ? openLines : undefined} />
          <CellHistoryModal target={cellHist} onClose={() => setCellHist(null)} onChanged={() => void view.loadRows(true)} />
          <RowHistoryModal row={rowHist} columns={view.allColumns} canRollback={canManage} onClose={() => setRowHist(null)} onChanged={() => void view.loadRows(true)} />
          <ColumnManagerModal open={modal === 'columns'} onClose={() => setModal(null)} sheetId={sheetId} fileId={f.id} fileName={f.name} columns={view.detail.columns} deleted={view.detail.deletedColumns}
            onSaved={() => { void view.loadDetail(); void view.loadRows(true); }} />
          <ScanMixSettings open={modal === 'scanmix'} onClose={() => setModal(null)} sheetId={sheetId} columns={view.columns} settings={view.detail.settings} fileId={f.id} fileName={f.name} onSaved={() => void view.loadDetail()} />
          <ScanDialog open={modal === 'scan'} onClose={() => setModal(null)} sheetId={sheetId} profiles={view.detail.settings?.scanProfiles ?? []} onDone={() => void view.loadRows(true)} />
          {view.detail.settings?.mix && <MixDialog open={modal === 'mix'} onClose={() => setModal(null)} sheetId={sheetId} cfg={view.detail.settings.mix} columns={view.columns} selectedRows={view.rows.filter((r) => selRows.includes(r.id))} onDone={() => void view.loadRows(true)} />}
          {view.detail.settings?.lines && <LinesDialog open={modal === 'lines'} onClose={() => { setModal(null); setLinesRow(null); loadLinks(); }} sheetId={sheetId}
            headerRow={linesHeader} headerLabel={linesHeader && view.columns[0] ? displayValue(view.columns[0], linesHeader.values[view.columns[0].id] ?? null) : ''}
            cfg={view.detail.settings.lines} canWrite={canWrite} onDone={() => void view.loadRows(true)} headerColumns={view.columns} />}
          <DeviceBindingsDialog open={modal === 'devices'} onClose={() => setModal(null)} sheetId={sheetId} profiles={view.detail.settings?.scanProfiles ?? []} columns={view.allColumns} />
          <FilterBarSettings open={modal === 'filterbar'} onClose={() => setModal(null)} sheetId={sheetId} columns={view.columns} selected={barSel} onSaved={() => void view.loadDetail()} />
          <PasteRowsModal open={modal === 'paste'} onClose={() => setModal(null)} sheetId={sheetId} columns={view.columns} onDone={() => void view.loadRows(true)} />
          <ImportModal open={modal === 'import'} onClose={() => setModal(null)} sheetId={sheetId} sheetName={view.detail.sheet.name} fileName={f.name} columns={view.detail.columns}
            onDone={() => void view.loadRows(true)} />
          <SheetTrashModal open={modal === 'trash'} onClose={() => setModal(null)} sheetId={sheetId} columns={view.allColumns} onRestored={() => void view.loadRows(true)} />
          {delayKind && (
            <Suspense fallback={null}>
              <DelayExportDialog open kind={delayKind} user={useAuth.getState().user?.displayName ?? ''} loadLines={loadDelayLines} onClose={() => setDelayKind(null)} />
            </Suspense>
          )}
          {exportDlg && (
            <ExportDialog open onClose={() => setExportDlg(null)} template={exportDlg} user={useAuth.getState().user?.displayName ?? ''} memoryKey={`${id}:${exportDlg.id}`} busy={pdfBusy}
              extra={<ArchiveOption value={archiveOpt} onChange={setArchiveOpt} />}
              onConfirm={async (values) => { const t = exportDlg; await exportPdf(t, values, archiveOpt); setExportDlg(null); }} />
          )}
          {sheetId && <PlanImportDialog open={planOpen} onClose={() => setPlanOpen(false)} sheetId={sheetId} onDone={() => { void view.loadRows(true); }} />}
          <FlowsDialog open={flowsOpen} onClose={() => setFlowsOpen(false)} fileId={id} />
          <SignatureDialog open={sigOpen} onClose={() => setSigOpen(false)} />
          <ArchiveDialog open={archiveOpen} onClose={() => setArchiveOpen(false)} fileId={id} />
          <RollbackModal open={modal === 'rollback'} onClose={() => setModal(null)} sheetId={sheetId} sheetName={view.detail.sheet.name} onDone={() => void view.loadRows(true)} />
        </>
      )}
      <ShareDialog open={modal === 'share'} onClose={() => setModal(null)} target={{ type: 'file', id: f.id, name: f.name }} />
      <MetaModal open={modal === 'rename'} onClose={() => setModal(null)} title="แก้ไขไฟล์" initial={{ name: f.name, color: f.color, description: f.description }}
        onSubmit={async (v) => { await filesApi.update(f.id, v); toast.success('บันทึกแล้ว'); void file.reload(true); }} />
      <DuplicateDialog open={modal === 'dup'} onClose={() => setModal(null)} file={{ id: f.id, name: f.name, folderId: f.folderId }} onDone={(nid) => nav(`/files/${nid}`)} />
    </div>
  );
}
