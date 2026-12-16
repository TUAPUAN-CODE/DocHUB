import { axisRange, deckTitle, DeckTable, paginate, Slide, TrendSlide } from './deck';
import { catAvatar, coverArt, dogAvatar } from './deckArt';

/**
 * PowerPoint (16:9) of the monthly deck. Theme: deep blue + orange on white, original dog / cat illustrations. The trends are real
 * PowerPoint charts (editable) and the tables are real tables.
 */
export const THEME = { navy: '0A2A66', blue: '1E6BFF', sky: '9CC2FF', ice: 'EEF4FF', line: 'DCE6F8', orange: 'F97316', orangeSoft: 'FFF1E0', orangeInk: 'B45309', ink: '1E293B', muted: '64748B', white: 'FFFFFF' } as const;
const FONT = 'Tahoma';
const T = THEME;

export async function buildPptx(input: Slide[], author = 'DocHUB'): Promise<ArrayBuffer> {
  const PptxGenJS = (await import('pptxgenjs')).default;
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';                       // 13.33 × 7.5 in
  pptx.author = author;
  pptx.title = 'RFT ITC-SK';
  pptx.defineSlideMaster({ title: 'RFT', background: { color: T.white } });
  const footer = deckTitle(input);
  const slides = paginate(input);

  slides.forEach((sl, n) => {
    const slide = pptx.addSlide({ masterName: 'RFT' });
    if (sl.kind === 'cover') {
      slide.addImage({ data: coverArt, x: 0, y: 0, w: 13.33, h: 7.5 });
      slide.addText('MONTHLY QUALITY REPORT', { x: 0.9, y: 1.75, w: 7, h: 0.4, fontSize: 14, bold: true, color: T.orange, charSpacing: 6, fontFace: FONT });
      slide.addText(sl.lines[0] ?? '', { x: 0.9, y: 2.2, w: 7.2, h: 0.9, fontSize: 38, bold: true, color: T.white, fontFace: FONT, valign: 'middle' });
      slide.addText(sl.lines[1] ?? '', { x: 0.9, y: 3.05, w: 7.2, h: 1.3, fontSize: 80, bold: true, color: T.white, fontFace: FONT, valign: 'middle' });
      slide.addShape(pptx.ShapeType.roundRect, { x: 0.95, y: 4.5, w: 1.1, h: 0.08, fill: { color: T.orange }, line: { color: T.orange }, rectRadius: 0.04 });
      slide.addText(sl.lines[2] ?? '', { x: 0.9, y: 4.75, w: 7.2, h: 0.7, fontSize: 30, color: T.sky, fontFace: FONT, valign: 'middle' });
      return;
    }
    if (sl.kind === 'closing') {
      slide.addImage({ data: coverArt, x: 0, y: 0, w: 13.33, h: 7.5 });
      slide.addText(sl.lines[0] ?? '', { x: 0.9, y: 2.7, w: 7.2, h: 1.3, fontSize: 64, bold: true, color: T.white, fontFace: FONT, valign: 'middle' });
      slide.addShape(pptx.ShapeType.roundRect, { x: 0.95, y: 4.15, w: 1.1, h: 0.08, fill: { color: T.orange }, line: { color: T.orange }, rectRadius: 0.04 });
      slide.addText(sl.lines[1] ?? '', { x: 0.9, y: 4.4, w: 7.2, h: 0.6, fontSize: 22, color: T.sky, fontFace: FONT, valign: 'middle' });
      return;
    }
    // content slide: navy band with the title, orange rule, round avatar, footer
    slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 1.05, fill: { color: T.navy }, line: { color: T.navy } });
    slide.addShape(pptx.ShapeType.rect, { x: 0, y: 1.05, w: 13.33, h: 0.06, fill: { color: T.orange }, line: { color: T.orange } });
    const title = sl.title;
    const sub = sl.kind === 'trend' ? sl.subtitle : undefined;
    slide.addText(title, { x: 0.5, y: sub ? 0.08 : 0.15, w: 10.8, h: sub ? 0.55 : 0.75, fontSize: sub ? 24 : 28, bold: true, color: T.white, fontFace: FONT, valign: 'middle' });
    if (sub) slide.addText(sub, { x: 0.5, y: 0.6, w: 10.8, h: 0.38, fontSize: 16, color: T.sky, fontFace: FONT, valign: 'middle' });
    slide.addImage({ data: n % 2 === 0 ? dogAvatar : catAvatar, x: 12.1, y: 0.1, w: 0.85, h: 0.85 });
    slide.addShape(pptx.ShapeType.line, { x: 0.5, y: 7.05, w: 12.33, h: 0, line: { color: T.line, width: 1 } });
    slide.addText(footer, { x: 0.5, y: 7.08, w: 8, h: 0.3, fontSize: 10, color: T.muted, fontFace: FONT });
    slide.addText(String(n), { x: 11.8, y: 7.08, w: 1.03, h: 0.3, fontSize: 10, color: T.muted, align: 'right', fontFace: FONT });
    if (sl.kind === 'trend') trend(pptx, slide, sl);
    else { let y = 1.4; for (const t of sl.tables) y = table(slide, t, y); }
  });
  return (await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer;
}

const fmtPct = (v: number | null) => (v === null ? '–' : `${v.toFixed(2)}%`);

function chip(pptx: any, slide: any, x: number, label: string, value: string, color: string, w = 2.9) {
  slide.addShape(pptx.ShapeType.roundRect, { x, y: 1.35, w, h: 0.85, fill: { color: T.white }, line: { color: T.line, width: 1 }, rectRadius: 0.1 });
  slide.addShape(pptx.ShapeType.rect, { x: x + 0.02, y: 1.5, w: 0.07, h: 0.55, fill: { color }, line: { color } });
  slide.addText(label, { x: x + 0.2, y: 1.38, w: w - 0.3, h: 0.3, fontSize: 11, color: T.muted, fontFace: FONT });
  slide.addText(value, { x: x + 0.2, y: 1.66, w: w - 0.3, h: 0.5, fontSize: 24, bold: true, color, fontFace: FONT, valign: 'middle' });
}

function trend(pptx: any, slide: any, s: TrendSlide) {
  const k = s.kpi;
  if (k) {
    const gap = k.value !== null && k.target !== null ? k.value - k.target * 100 : null;
    chip(pptx, slide, 0.5, `%RFT ${k.label}`, fmtPct(k.value), T.blue);
    chip(pptx, slide, 3.6, 'Target', k.target === null ? '–' : fmtPct(k.target * 100), T.orange);
    chip(pptx, slide, 6.7, 'vs Target', gap === null ? '–' : `${gap >= 0 ? '+' : ''}${gap.toFixed(2)} pt`, gap === null || gap >= 0 ? '16A34A' : 'DC2626');
  }
  const box = { x: 0.5, y: 2.4, w: 12.33, h: 4.5 };
  slide.addShape(pptx.ShapeType.roundRect, { ...box, fill: { color: T.white }, line: { color: T.line, width: 1 }, rectRadius: 0.1 });
  const { min, max } = axisRange(s.values, s.target);
  if (!s.values.some((v) => v !== null)) { slide.addText('ยังไม่มีข้อมูลในช่วงนี้', { ...box, align: 'center', valign: 'middle', fontSize: 20, color: T.muted, fontFace: FONT }); return; }
  const common = { x: box.x + 0.15, y: box.y + 0.1, w: box.w - 0.3, h: box.h - 0.2, catAxisLabelFontFace: FONT, catAxisLabelFontSize: 13, catAxisLabelColor: T.ink, valAxisLabelFontSize: 12, valAxisLabelColor: T.muted, valAxisLabelFontFace: FONT, valAxisMinVal: min, valAxisMaxVal: max, valAxisLabelFormatCode: '0"%"', valGridLine: { color: 'E5EAF5', style: 'dash', size: 0.5 }, catGridLine: { style: 'none' }, showLegend: true, legendPos: 'b', legendFontSize: 12, legendFontFace: FONT, legendColor: T.ink };
  const series = [{ name: s.legend, labels: s.labels, values: s.values.map((v) => v ?? (null as unknown as number)) }];
  const target = s.target === null ? null : { name: `${s.targetLegend} ${(s.target * 100).toFixed(1)}%`, labels: s.labels, values: s.labels.map(() => +(s.target! * 100).toFixed(2)) };
  const dl = { showValue: true, dataLabelFormatCode: '0.00"%"', dataLabelPosition: 't', dataLabelFontSize: 11, dataLabelFontBold: true, dataLabelColor: T.navy, dataLabelFontFace: FONT };
  if (target) {
    slide.addChart([
      { type: pptx.charts.LINE, data: series, options: { chartColors: [T.blue], lineSize: 3, lineDataSymbol: 'circle', lineDataSymbolSize: 9, ...dl } },
      { type: pptx.charts.LINE, data: [target], options: { chartColors: [T.orange], lineSize: 2, lineDash: 'dash', lineDataSymbol: 'none', showValue: false } },
    ], common);
  } else {
    slide.addChart(pptx.charts.LINE, series, { ...common, chartColors: [T.blue], lineSize: 3, lineDataSymbol: 'circle', lineDataSymbolSize: 9, ...dl });
  }
}

function table(slide: any, t: DeckTable, y: number): number {
  const rowH = 0.27;
  slide.addShape('rect', { x: 0.5, y: y + 0.04, w: 0.09, h: 0.22, fill: { color: T.orange }, line: { color: T.orange } });
  slide.addText(t.title, { x: 0.68, y, w: 12, h: 0.3, bold: true, fontSize: 13, color: T.navy, fontFace: FONT, valign: 'middle' });
  const cell = (text: string, o: Record<string, unknown> = {}) => ({ text, options: { fontFace: FONT, fontSize: 10, align: 'right', valign: 'middle', border: { type: 'solid', color: T.line, pt: 0.5 }, color: T.ink, ...o } });
  const textCols = t.head.includes('Plant') || t.head.includes('PKG') ? 3 : 2;
  const head = t.head.map((h) => cell(h, { bold: true, color: T.white, fill: { color: T.navy }, align: 'center', fontSize: 9.5 }));
  const body = t.rows.map((r, ri) => r.map((v, i) => cell(v, { align: i < textCols ? 'center' : 'right', fill: { color: ri % 2 === 0 ? T.ice : T.white } })));
  const rows = [head, ...body];
  if (t.total) rows.push(t.total.map((v, i) => cell(v, { bold: true, color: T.orangeInk, align: i < textCols ? 'left' : 'right', fill: { color: T.orangeSoft } })));
  slide.addTable(rows, { x: 0.5, y: y + 0.33, w: 12.33, rowH, autoPage: false });
  return y + 0.33 + rowH * rows.length + 0.2;
}
