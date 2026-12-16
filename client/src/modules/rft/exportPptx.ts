import { axisRange, paginate, Slide, TrendSlide, DeckTable } from './deck';

/** PowerPoint (16:9) of the monthly deck: the trends are real PowerPoint charts (editable), the tables are real tables. */
const NAVY = '0B1F5C', TEAL = '0F7A8C', CREAM = 'FFF6DC', LINE = '1F2EB8', RED = 'E11D48', FONT = 'Tahoma';

export async function buildPptx(input: Slide[], author = 'DocHUB'): Promise<ArrayBuffer> {
  const PptxGenJS = (await import('pptxgenjs')).default;
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';                       // 13.33 × 7.5 in
  pptx.author = author;
  pptx.title = 'RFT ITC-SK';
  pptx.defineSlideMaster({ title: 'RFT', background: { color: CREAM } });

  const heading = (slide: ReturnType<typeof pptx.addSlide>, title: string, sub?: string) => {
    slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: sub ? 1.55 : 1.25, fill: { color: 'FFFFFF' }, line: { color: 'FFFFFF' } });
    slide.addText([{ text: title, options: { fontSize: 34, bold: true, color: NAVY, breakLine: !!sub } }, ...(sub ? [{ text: sub, options: { fontSize: 30, bold: true, color: NAVY } }] : [])],
      { x: 0.4, y: 0.1, w: 12.5, h: sub ? 1.4 : 1.1, align: 'center', valign: 'middle', fontFace: FONT });
  };

  for (const sl of paginate(input)) {
    const slide = pptx.addSlide({ masterName: 'RFT' });
    if (sl.kind === 'cover') {
      slide.addText(sl.lines[0] ?? '', { x: 0.5, y: 2.3, w: 12.3, h: 1, align: 'center', fontSize: 48, bold: true, color: NAVY, fontFace: FONT });
      slide.addText(sl.lines[1] ?? '', { x: 0.5, y: 3.4, w: 12.3, h: 0.9, align: 'center', fontSize: 44, bold: true, color: NAVY, fontFace: FONT });
      slide.addText(sl.lines[2] ?? '', { x: 0.5, y: 4.4, w: 12.3, h: 0.9, align: 'center', fontSize: 44, bold: true, color: NAVY, fontFace: FONT });
    } else if (sl.kind === 'trend') {
      heading(slide, sl.title, sl.subtitle);
      trendChart(pptx, slide, sl);
    } else {
      heading(slide, sl.title);
      let y = 1.45;
      for (const t of sl.tables) y = table(slide, t, y);
    }
  }
  return (await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer;
}

function trendChart(pptx: any, slide: any, s: TrendSlide) {
  const box = { x: 0.9, y: 1.85, w: 11.5, h: 5.2 };
  slide.addShape(pptx.ShapeType.rect, { ...box, fill: { color: 'FFFDF5' }, line: { color: 'B8A98A', width: 1 } });
  const { min, max } = axisRange(s.values, s.target);
  const has = s.values.some((v) => v !== null);
  if (!has) { slide.addText('ยังไม่มีข้อมูลในช่วงนี้', { ...box, align: 'center', valign: 'middle', fontSize: 20, color: '64748B', fontFace: FONT }); return; }
  const common = { x: box.x + 0.1, y: box.y + 0.1, w: box.w - 0.2, h: box.h - 0.2, catAxisLabelFontFace: FONT, catAxisLabelFontSize: 13, catAxisLabelColor: '000000', valAxisLabelFontSize: 12, valAxisLabelFontFace: FONT, valAxisMinVal: min, valAxisMaxVal: max, valAxisLabelFormatCode: '0"%"', valGridLine: { color: 'E5E7EB', style: 'dash', size: 0.5 }, catGridLine: { style: 'none' }, showLegend: true, legendPos: 't', legendFontSize: 12, legendFontFace: FONT };
  const series = [{ name: s.legend, labels: s.labels, values: s.values.map((v) => v ?? (null as unknown as number)) }];
  const target = s.target === null ? null : { name: s.targetLegend, labels: s.labels, values: s.labels.map(() => +(s.target! * 100).toFixed(2)) };
  const dl = { showValue: true, dataLabelFormatCode: '0.00"%"', dataLabelPosition: 't', dataLabelFontSize: 11, dataLabelFontBold: true, dataLabelColor: '0B6E80', dataLabelFontFace: FONT };
  if (target) {
    slide.addChart([
      { type: pptx.charts.LINE, data: series, options: { chartColors: [LINE], lineSize: 2.25, lineDataSymbol: 'circle', lineDataSymbolSize: 8, ...dl } },
      { type: pptx.charts.LINE, data: [target], options: { chartColors: [RED], lineSize: 1.75, lineDash: 'dash', lineDataSymbol: 'none', showValue: false } },
    ], common);
  } else {
    slide.addChart(pptx.charts.LINE, series, { ...common, chartColors: [LINE], lineSize: 2.25, lineDataSymbol: 'circle', lineDataSymbolSize: 8, ...dl });
  }
}

function table(slide: any, t: DeckTable, y: number): number {
  const rowH = 0.27;
  slide.addText(t.title, { x: 0.4, y, w: 12.5, h: 0.3, align: 'center', bold: true, fontSize: 13, color: '000000', fill: { color: '9FE3F0' }, fontFace: FONT });
  const cell = (text: string, o: Record<string, unknown> = {}) => ({ text, options: { fontFace: FONT, fontSize: 10, align: 'right', valign: 'middle', border: { type: 'solid', color: 'D1D5DB', pt: 0.5 }, ...o } });
  const head = t.head.map((h, i) => cell(h, { bold: true, color: 'FFFFFF', fill: { color: TEAL }, align: i < (t.head.includes('Plant') ? 3 : 2) ? 'center' : 'center', fontSize: 9.5 }));
  const textCols = t.head.includes('Plant') ? 3 : t.head.includes('PKG') ? 3 : 2;
  const body = t.rows.map((r, ri) => r.map((v, i) => cell(v, { align: i < textCols ? 'center' : 'right', fill: { color: ri % 2 === 0 ? 'E9FBFD' : 'FFFFFF' } })));
  const rows = [head, ...body];
  if (t.total) rows.push(t.total.map((v, i) => cell(v, { bold: true, color: '7A4B14', align: i < textCols ? 'left' : 'right', fill: { color: 'FFF1D6' } })));
  slide.addTable(rows, { x: 0.4, y: y + 0.3, w: 12.5, rowH, colW: undefined, autoPage: false });
  return y + 0.3 + rowH * rows.length + 0.25;
}
