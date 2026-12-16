import { axisRange, deckTitle, DeckTable, paginate, Slide, TrendSlide } from './deck';

/**
 * PowerPoint (16:9) of the monthly deck. Theme: quiet and premium — white pages, hairlines, deep navy type with one orange accent.
 * The trends are real PowerPoint charts (editable) and the tables are real tables. An illustration (e.g. a 3D character the user
 * picked in the export dialog) goes on the cover / closing page; without one the cover uses a clean geometric composition.
 */
export const THEME = { navy: '0B1F44', slate: '5B6B8A', blue: '1F4FD8', paper: 'F7F9FC', hair: 'E3E8F0', orange: 'F28C28', orangeSoft: 'FFF6EB', ink: '1E293B', muted: '8A97AD', white: 'FFFFFF' } as const;
export interface DeckOptions { art?: string | null; artWide?: string | null; credit?: string; author?: string }
const SERIF = 'Georgia', SANS = 'Tahoma';
const T = THEME;

export async function buildPptx(input: Slide[], opt: DeckOptions = {}): Promise<ArrayBuffer> {
  const PptxGenJS = (await import('pptxgenjs')).default;
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';                       // 13.33 × 7.5 in
  pptx.author = opt.author ?? 'DocHUB';
  pptx.title = 'RFT ITC-SK';
  pptx.defineSlideMaster({ title: 'RFT', background: { color: T.white } });
  const footer = deckTitle(input);
  const slides = paginate(input);

  /** navy panel on the right with a soft orange sun, thin rings and (when given) the illustration standing on it */
  const panel = (slide: any, big: boolean) => {
    const cx = 10.7, cy = big ? 3.7 : 3.7;
    slide.addShape(pptx.ShapeType.rect, { x: 8.1, y: 0, w: 5.23, h: 7.5, fill: { color: T.navy }, line: { color: T.navy } });
    for (const [d, tr] of [[5.15, 88], [4.55, 80]] as const) slide.addShape(pptx.ShapeType.ellipse, { x: cx - d / 2, y: cy - d / 2, w: d, h: d, fill: { type: 'none' }, line: { color: T.white, width: 0.75, transparency: tr } });
    slide.addShape(pptx.ShapeType.ellipse, { x: cx - 1.95, y: cy - 1.95, w: 3.9, h: 3.9, fill: { color: T.orange }, line: { color: T.orange } });
    slide.addShape(pptx.ShapeType.ellipse, { x: cx - 1.4, y: cy - 1.5, w: 1.6, h: 1.6, fill: { color: T.white, transparency: 88 }, line: { color: T.white, transparency: 100 } });
    if (opt.art) {
      slide.addImage({ data: opt.art, x: cx - 2.4, y: cy - 2.1, w: 4.8, h: 4.2, sizing: { type: 'contain', w: 4.8, h: 4.2 } });
      if (opt.credit) slide.addText(opt.credit, { x: 8.3, y: 7.1, w: 4.8, h: 0.25, fontSize: 8, color: T.muted, align: 'right', fontFace: SANS });
    }
  };

  slides.forEach((sl, n) => {
    const slide = pptx.addSlide({ masterName: 'RFT' });
    if (sl.kind === 'cover') {
      panel(slide, true);
      slide.addShape(pptx.ShapeType.rect, { x: 0.9, y: 1.55, w: 0.55, h: 0.05, fill: { color: T.orange }, line: { color: T.orange } });
      slide.addText('MONTHLY QUALITY REPORT', { x: 0.88, y: 1.75, w: 6.5, h: 0.35, fontSize: 11, bold: true, color: T.slate, charSpacing: 5, fontFace: SANS });
      slide.addText(sl.lines[0] ?? '', { x: 0.88, y: 2.35, w: 7, h: 0.6, fontSize: 22, color: T.slate, fontFace: SERIF, italic: true });
      slide.addText(sl.lines[1] ?? '', { x: 0.82, y: 2.9, w: 7.2, h: 1.7, fontSize: 92, bold: true, color: T.navy, fontFace: SERIF, valign: 'middle' });
      slide.addShape(pptx.ShapeType.line, { x: 0.9, y: 4.85, w: 6.3, h: 0, line: { color: T.hair, width: 1 } });
      slide.addText(sl.lines[2] ?? '', { x: 0.88, y: 5.05, w: 6.5, h: 0.6, fontSize: 26, color: T.orange, fontFace: SERIF });
      return;
    }
    if (sl.kind === 'closing') {
      if (!opt.artWide) panel(slide, true);
      slide.addShape(pptx.ShapeType.rect, { x: 0.9, y: opt.artWide ? 1.0 : 2.6, w: 0.55, h: 0.05, fill: { color: T.orange }, line: { color: T.orange } });
      slide.addText(sl.lines[0] ?? '', { x: 0.82, y: opt.artWide ? 1.2 : 2.85, w: 7.2, h: 1.2, fontSize: 54, bold: true, color: T.navy, fontFace: SERIF, valign: 'middle' });
      slide.addText(sl.lines[1] ?? '', { x: 0.88, y: opt.artWide ? 2.45 : 4.1, w: 6.8, h: 0.5, fontSize: 16, color: T.slate, fontFace: SANS });
      if (opt.artWide) {
        slide.addImage({ data: opt.artWide, x: 0.5, y: 3.45, w: 12.33, h: 3.27, sizing: { type: 'contain', w: 12.33, h: 3.27 } });
        slide.addShape(pptx.ShapeType.line, { x: 0.5, y: 6.78, w: 12.33, h: 0, line: { color: T.orange, width: 1.5 } });
        if (opt.credit) slide.addText(opt.credit, { x: 0.5, y: 7.1, w: 12.33, h: 0.25, fontSize: 8, color: T.muted, align: 'right', fontFace: SANS });
      }
      return;
    }
    const sub = sl.subtitle ?? (sl.kind === 'tables' ? 'TABLES' : '');
    if (sl.period) slide.addText(sl.period, { x: 8.3, y: 0.78, w: 4.53, h: 0.4, fontSize: 15, color: T.slate, align: 'right', fontFace: SERIF, italic: true });
    slide.addText(sub.toUpperCase(), { x: 0.5, y: 0.32, w: 9.6, h: 0.3, fontSize: 10.5, bold: true, color: T.orange, charSpacing: 4, fontFace: SANS });
    slide.addText(sl.title, { x: 0.5, y: 0.6, w: 8, h: 0.7, fontSize: 28, color: T.navy, fontFace: SERIF, valign: 'middle' });
    slide.addText('RFT · ITC-SK', { x: 10.3, y: 0.3, w: 2.53, h: 0.3, fontSize: 10, color: T.muted, align: 'right', charSpacing: 3, fontFace: SANS });
    slide.addShape(pptx.ShapeType.line, { x: 0.5, y: 1.42, w: 12.33, h: 0, line: { color: T.navy, width: 1.25 } });
    slide.addShape(pptx.ShapeType.line, { x: 0.5, y: 7.05, w: 12.33, h: 0, line: { color: T.hair, width: 0.75 } });
    slide.addText(footer, { x: 0.5, y: 7.1, w: 8, h: 0.28, fontSize: 9, color: T.muted, fontFace: SANS });
    slide.addText(String(n).padStart(2, '0'), { x: 11.5, y: 7.1, w: 1.33, h: 0.28, fontSize: 9, color: T.muted, align: 'right', fontFace: SANS });
    if (sl.kind === 'trend') trend(pptx, slide, sl);
    else if (sl.side && sl.tables.length === 2) sl.tables.forEach((t, i) => table(pptx, slide, t, 1.65, { x: 0.5 + i * 6.35, w: 5.98 }));
    else { let y = 1.65; for (const t of sl.tables) y = table(pptx, slide, t, y); }
  });
  return (await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer;
}

const fmtPct = (v: number | null) => (v === null ? '–' : `${v.toFixed(2)}%`);

/** a figure without a box: small caps label, a big number, a thin rule on its left */
function stat(pptx: any, slide: any, x: number, label: string, value: string, color: string) {
  slide.addShape(pptx.ShapeType.line, { x, y: 1.68, w: 0, h: 0.8, line: { color: T.hair, width: 1 } });
  slide.addText(label.toUpperCase(), { x: x + 0.2, y: 1.66, w: 3.4, h: 0.3, fontSize: 9.5, bold: true, color: T.muted, charSpacing: 3, fontFace: SANS });
  slide.addText(value, { x: x + 0.2, y: 1.95, w: 3.4, h: 0.6, fontSize: 30, color, fontFace: SERIF, valign: 'middle' });
}

function trend(pptx: any, slide: any, s: TrendSlide) {
  const k = s.kpi;
  if (k) {
    const gap = k.value !== null && k.target !== null ? k.value - k.target * 100 : null;
    stat(pptx, slide, 0.5, `%RFT ${k.label}`, fmtPct(k.value), T.navy);
    stat(pptx, slide, 4.3, 'Baseline', k.target === null ? '–' : fmtPct(k.target * 100), T.orange);
    stat(pptx, slide, 8.1, 'vs Baseline', gap === null ? '–' : `${gap >= 0 ? '+' : ''}${gap.toFixed(2)}%`, gap === null || gap >= 0 ? '15803D' : 'B91C1C');
  }
  const box = { x: 0.5, y: 2.7, w: 12.33, h: 3.55 };
  const { min, max } = axisRange(s.values, s.target);
  if (!s.values.some((v) => v !== null)) { slide.addText('ยังไม่มีข้อมูลในช่วงนี้', { ...box, align: 'center', valign: 'middle', fontSize: 18, color: T.muted, fontFace: SANS }); return; }
  const common = { ...box, catAxisLabelFontFace: SANS, catAxisLabelFontSize: 12, catAxisLabelColor: T.slate, valAxisLabelFontSize: 11, valAxisLabelColor: T.muted, valAxisLabelFontFace: SANS, valAxisMinVal: min, valAxisMaxVal: max, valAxisLabelFormatCode: '0"%"', valGridLine: { color: T.hair, style: 'solid', size: 0.5 }, catGridLine: { style: 'none' }, catAxisLineShow: true, valAxisLineShow: false, showLegend: true, legendPos: 'b', legendFontSize: 11, legendFontFace: SANS, legendColor: T.slate };
  const series = [{ name: s.legend, labels: s.labels, values: s.values.map((v) => v ?? (null as unknown as number)) }];
  const target = s.target === null ? null : { name: `${s.targetLegend} ${(s.target * 100).toFixed(1)}%`, labels: s.labels, values: s.labels.map(() => +(s.target! * 100).toFixed(2)) };
  const dl = { showValue: false };
  // the % of each period as a row of numbers under the chart (nothing is written on the line)
  const cellO = (o: Record<string, unknown> = {}) => ({ fontFace: SANS, fontSize: 10, align: 'center', valign: 'middle', color: T.navy, border: [{ type: 'none' }, { type: 'none' }, { type: 'none' }, { type: 'none' }], ...o });
  slide.addTable([
    s.labels.map((l) => ({ text: l, options: cellO({ bold: true, color: T.slate, fontSize: 9.5, border: [{ type: 'solid', color: T.hair, pt: 0.75 }, { type: 'none' }, { type: 'none' }, { type: 'none' }] }) })),
    s.values.map((v) => ({ text: v === null ? '–' : `${v.toFixed(2)}%`, options: cellO({ bold: true }) })),
  ], { x: 0.5, y: 6.3, w: 12.33, rowH: 0.3, colW: Array(s.labels.length).fill(12.33 / s.labels.length) });
  const line = { chartColors: [T.navy], lineSize: 2.5, lineDataSymbol: 'circle', lineDataSymbolSize: 8 };
  if (target) {
    slide.addChart([
      { type: pptx.charts.LINE, data: series, options: { ...line, ...dl } },
      { type: pptx.charts.LINE, data: [target], options: { chartColors: [T.orange], lineSize: 1.75, lineDash: 'dash', lineDataSymbol: 'none', showValue: false } },
    ], common);
  } else slide.addChart(pptx.charts.LINE, series, { ...common, ...line, ...dl });
}

function table(pptx: any, slide: any, t: DeckTable, y: number, pos: { x: number; w: number } = { x: 0.5, w: 12.33 }): number {
  const rowH = 0.27;
  const fs = pos.w < 8 ? 9 : 10;
  slide.addShape(pptx.ShapeType.rect, { x: pos.x, y: y + 0.06, w: 0.06, h: 0.2, fill: { color: T.orange }, line: { color: T.orange } });
  slide.addText(t.title, { x: pos.x + 0.18, y, w: pos.w - 0.2, h: 0.32, bold: true, fontSize: 12.5, color: T.navy, fontFace: SANS, valign: 'middle' });
  const none = { type: 'none' as const };
  const bottom = { type: 'solid' as const, color: T.hair, pt: 0.5 };
  const cell = (text: string, o: Record<string, unknown> = {}) => ({ text, options: { fontFace: SANS, fontSize: fs, align: 'right', valign: 'middle', color: T.ink, border: [none, none, bottom, none], ...o } });
  const textCols = t.head.includes('Plant') || t.head.includes('PKG') ? 3 : 2;
  const head = t.head.map((h, i) => cell(h, { bold: true, color: T.white, fill: { color: T.navy }, align: i < textCols ? 'center' : 'right', fontSize: fs - 1, border: [none, none, none, none] }));
  const body = t.rows.map((r, ri) => r.map((v, i) => cell(v, { align: i < textCols ? 'center' : 'right', fill: { color: ri % 2 === 1 ? T.paper : T.white } })));
  const rows = [head, ...body];
  if (t.total) rows.push(t.total.map((v, i) => cell(v, { bold: true, color: T.navy, align: i < textCols ? 'left' : 'right', fill: { color: T.orangeSoft }, border: [{ type: 'solid', color: T.orange, pt: 1.5 }, none, none, none] })));
  slide.addTable(rows, { x: pos.x, y: y + 0.36, w: pos.w, rowH, autoPage: false });
  return y + 0.36 + rowH * rows.length + 0.2;
}
