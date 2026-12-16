import { axisRange, deckTitle, DeckTable, paginate, Slide, TrendSlide } from './deck';
import type { DeckOptions } from './exportPptx';

/** PDF (A4 landscape) of the monthly deck, same pages and theme as the PowerPoint (white pages, hairlines, navy + one orange accent). Fonts: Prompt for headings, Sarabun for text. */
const NAVY = '#0B1F44', SLATE = '#5B6B8A', PAPER = '#F7F9FC', HAIR = '#E3E8F0', ORANGE = '#F28C28', ORANGE_SOFT = '#FFF6EB', INK = '#1E293B', MUTED = '#8A97AD';
const W = 842, H = 595, MX = 40, TOP = 100;
const HEAD = 'Prompt';

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const fmt = (v: number | null) => (v === null ? '–' : `${v.toFixed(2)}%`);

/** the trend as an SVG (pdfmake draws it as vector): three figures, hairline grid, navy line with value labels, dashed orange target */
export function trendSvg(s: TrendSlide, w: number, h: number): string {
  const CH = s.kpi ? 58 : 0;                          // height of the figures row
  const L = 46, R = 14, T = CH + 26, B = 62;
  const pw = w - L - R, ph = h - T - B;
  const { min, max } = axisRange(s.values, s.target);
  const y = (v: number) => T + ph - ((v - min) / (max - min)) * ph;
  const x = (i: number) => L + (s.labels.length === 1 ? pw / 2 : (i + 0.5) * (pw / s.labels.length));
  const step = max - min > 12 ? 5 : max - min > 6 ? 2 : 1;
  const grid: string[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max; v += step) grid.push(`<line x1="${L}" y1="${y(v)}" x2="${w - R}" y2="${y(v)}" stroke="${HAIR}"/><text x="${L - 8}" y="${y(v) + 3.5}" font-size="9.5" text-anchor="end" fill="${MUTED}" font-family="Sarabun">${v}%</text>`);
  const cats = s.labels.map((l, i) => `<text x="${x(i)}" y="${T + ph + 18}" font-size="10.5" text-anchor="middle" fill="${SLATE}" font-family="Sarabun">${l}</text>`);
  const have = s.values.map((v, i) => (v === null ? null : { v, px: x(i), py: y(v) })).filter((p): p is { v: number; px: number; py: number } => p !== null);
  const path = have.length > 1 ? `<polyline fill="none" stroke="${NAVY}" stroke-width="2.2" stroke-linejoin="round" points="${have.map((p) => `${p.px},${p.py}`).join(' ')}"/>` : '';
  const dots = have.map((p) => `<circle cx="${p.px}" cy="${p.py}" r="4" fill="#fff" stroke="${NAVY}" stroke-width="2"/>`);
  // the % of each period in a row under the month names (none on the line itself)
  const labels = s.values.map((v, i) => (v === null ? '' : `<text x="${x(i)}" y="${T + ph + 36}" font-size="9.5" font-weight="bold" text-anchor="middle" fill="${NAVY}" font-family="Sarabun">${v.toFixed(2)}%</text>`));
  const target = s.target === null ? '' : `<line x1="${L}" y1="${y(s.target * 100)}" x2="${w - R}" y2="${y(s.target * 100)}" stroke="${ORANGE}" stroke-width="1.6" stroke-dasharray="6 4"/>`;
  const ly = h - 6;
  const legend = `<circle cx="${L + 5}" cy="${ly - 4}" r="3.5" fill="#fff" stroke="${NAVY}" stroke-width="1.8"/><text x="${L + 14}" y="${ly}" font-size="9.5" fill="${SLATE}" font-family="Sarabun">${esc(s.legend)}</text>` +
    (s.target === null ? '' : `<line x1="${L + 190}" y1="${ly - 4}" x2="${L + 208}" y2="${ly - 4}" stroke="${ORANGE}" stroke-width="1.6" stroke-dasharray="4 3"/><text x="${L + 214}" y="${ly}" font-size="9.5" fill="${SLATE}" font-family="Sarabun">${esc(s.targetLegend)} ${(s.target * 100).toFixed(1)}%</text>`);
  let stats = '';
  if (s.kpi) {
    const k = s.kpi;
    const gap = k.value !== null && k.target !== null ? k.value - k.target * 100 : null;
    const items: [string, string, string][] = [[`%RFT ${k.label}`, fmt(k.value), NAVY], ['BASELINE', k.target === null ? '–' : fmt(k.target * 100), ORANGE], ['VS BASELINE', gap === null ? '–' : `${gap >= 0 ? '+' : ''}${gap.toFixed(2)}%`, gap === null || gap >= 0 ? '#15803D' : '#B91C1C']];
    const cw = w / 3;
    stats = items.map(([lab, val, col], i) => `<line x1="${i * cw}" y1="6" x2="${i * cw}" y2="${CH - 6}" stroke="${HAIR}"/><text x="${i * cw + 14}" y="16" font-size="8" fill="${MUTED}" letter-spacing="1.6" font-family="Sarabun">${esc(lab.toUpperCase())}</text><text x="${i * cw + 14}" y="${CH - 14}" font-size="22" fill="${col}" font-family="${HEAD}">${esc(val)}</text>`).join('');
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${stats}${grid.join('')}${target}${path}${dots.join('')}${labels.join('')}${cats.join('')}${legend}</svg>`;
}

function tableNode(t: DeckTable) {
  const textCols = t.head.includes('Plant') || t.head.includes('PKG') ? 3 : 2;
  const head = t.head.map((h) => ({ text: h, bold: true, color: '#FFFFFF', fillColor: NAVY, alignment: 'center', fontSize: 8 }));
  const body = t.rows.map((r, ri) => r.map((v, i) => ({ text: v, alignment: i < textCols ? 'center' : 'right', fontSize: 8, color: INK, fillColor: ri % 2 === 1 ? PAPER : '#FFFFFF' })));
  const rows: any[][] = [head, ...body];
  if (t.total) rows.push(t.total.map((v, i) => ({ text: v, bold: true, color: NAVY, fillColor: ORANGE_SOFT, fontSize: 8, alignment: i < textCols ? 'left' : 'right' })));
  const totalAt = t.total ? rows.length - 1 : -1;
  return [
    { columns: [{ canvas: [{ type: 'rect', x: 0, y: 2, w: 3.5, h: 11, color: ORANGE }], width: 10 }, { text: t.title, bold: true, fontSize: 10, color: NAVY }], margin: [0, 0, 0, 3] },
    { table: { headerRows: 1, widths: t.head.map(() => '*'), body: rows }, layout: { hLineColor: (i: number) => (i === totalAt ? ORANGE : HAIR), vLineColor: () => '#FFFFFF', hLineWidth: (i: number) => (i === totalAt ? 1.4 : 0.4), vLineWidth: () => 0, paddingTop: () => 1.6, paddingBottom: () => 1.6 }, margin: [0, 0, 0, 9] },
  ];
}

/** pdfmake document definition (pure data: testable without a browser) */
export function buildPdfDoc(input: Slide[], opt: DeckOptions = {}): any {
  const slides = paginate(input);
  const footer = deckTitle(input);
  const content: any[] = [];
  const PX = 511, CX = 676, CY = 234;                // navy panel and the sun of the cover (the PowerPoint's 8.1 in / 10.7 in / 3.7 in)
  slides.forEach((sl, n) => {
    const brk = n < slides.length - 1 ? { pageBreak: 'after' } : {};
    const art = opt.art ? [{ image: opt.art, fit: [300, 262], absolutePosition: { x: CX - 150, y: CY - 134 } }, ...(opt.credit ? [{ text: opt.credit, fontSize: 6.5, color: MUTED, alignment: 'right', absolutePosition: { x: PX + 10, y: H - 18 }, width: W - PX - 30 }] : [])] : [];
    if (sl.kind === 'cover') {
      content.push({ stack: [
        { canvas: [{ type: 'rect', x: 0, y: 0, w: 35, h: 3, color: ORANGE }], absolutePosition: { x: 57, y: 122 } },
        { text: 'MONTHLY QUALITY REPORT', fontSize: 8, bold: true, color: SLATE, characterSpacing: 3, absolutePosition: { x: 57, y: 138 } },
        { text: sl.lines[0] ?? '', fontSize: 15, italics: true, color: SLATE, absolutePosition: { x: 57, y: 176 } },
        { text: sl.lines[1] ?? '', font: HEAD, bold: true, fontSize: 62, color: NAVY, absolutePosition: { x: 55, y: 200 } },
        { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 400, y2: 0, lineWidth: 0.8, lineColor: HAIR }], absolutePosition: { x: 57, y: 306 } },
        { text: sl.lines[2] ?? '', font: HEAD, fontSize: 19, color: ORANGE, absolutePosition: { x: 57, y: 322 } },
        ...art,
      ], ...brk });
    } else if (sl.kind === 'closing') {
      const wide = !!opt.artWide;
      content.push({ stack: [
        { canvas: [{ type: 'rect', x: 0, y: 0, w: 35, h: 3, color: ORANGE }], absolutePosition: { x: 57, y: wide ? 80 : 176 } },
        { text: sl.lines[0] ?? '', font: HEAD, bold: true, fontSize: wide ? 36 : 40, color: NAVY, absolutePosition: { x: 55, y: wide ? 94 : 192 } },
        { text: sl.lines[1] ?? '', fontSize: 12, color: SLATE, absolutePosition: { x: 57, y: wide ? 150 : 262 } },
        ...(wide ? [
          { image: opt.artWide!, fit: [762, 220], absolutePosition: { x: 40, y: 250 } },
          { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 762, y2: 0, lineWidth: 1.2, lineColor: ORANGE }], absolutePosition: { x: 40, y: 476 } },
          ...(opt.credit ? [{ text: opt.credit, fontSize: 6.5, color: MUTED, alignment: 'right', absolutePosition: { x: 40, y: H - 22 }, width: 762 }] : []),
        ] : art),
      ], ...brk });
    } else if (sl.kind === 'trend') {
      const has = sl.values.some((v) => v !== null);
      content.push({
        stack: [
          { text: (sl.subtitle ?? '').toUpperCase(), fontSize: 7.5, bold: true, color: ORANGE, characterSpacing: 2.4, absolutePosition: { x: MX, y: 24 } },
          { text: sl.title, font: HEAD, fontSize: 19, color: NAVY, absolutePosition: { x: MX, y: 38 } },
          ...(sl.period ? [{ text: sl.period, italics: true, fontSize: 11, color: SLATE, alignment: 'right', width: 300, absolutePosition: { x: W - MX - 300, y: 48 } }] : []),
          has ? { svg: trendSvg(sl, W - 2 * MX, 390), margin: [0, 0, 0, 0] } : { text: 'ยังไม่มีข้อมูลในช่วงนี้', alignment: 'center', color: MUTED, fontSize: 13, margin: [0, 120, 0, 0] },
        ], ...brk,
      });
    } else {
      const head = [
        { text: (sl.subtitle ?? 'TABLES').toUpperCase(), fontSize: 7.5, bold: true, color: ORANGE, characterSpacing: 2.4, absolutePosition: { x: MX, y: 24 } },
        { text: sl.title, font: HEAD, fontSize: 19, color: NAVY, absolutePosition: { x: MX, y: 38 } },
        ...(sl.period ? [{ text: sl.period, italics: true, fontSize: 11, color: SLATE, alignment: 'right', width: 300, absolutePosition: { x: W - MX - 300, y: 48 } }] : []),
      ];
      // side by side on one page: two columns of the same height
      if (sl.side && sl.tables.length === 2) content.push({ stack: [...head, { columns: sl.tables.map((t) => ({ stack: tableNode(t), width: '*' })), columnGap: 18 }], ...brk });
      else content.push({ stack: [...head, ...sl.tables.flatMap(tableNode)], ...brk });
    }
  });
  const kinds = slides.map((s) => s.kind);
  const plain = (page: number) => kinds[page - 1] !== 'cover' && kinds[page - 1] !== 'closing';
  const hasBg = (page: number) => kinds[page - 1] === 'cover' || (kinds[page - 1] === 'closing' && !opt.artWide);
  return {
    pageSize: { width: W, height: H }, pageMargins: [MX, TOP, MX, 40], defaultStyle: { font: 'Sarabun', color: INK },
    background: (page: number) => {
      if (hasBg(page)) {
        return { canvas: [
          { type: 'rect', x: PX, y: 0, w: W - PX, h: H, color: NAVY },
          { type: 'ellipse', x: CX, y: CY, r1: 162, r2: 162, lineWidth: 0.6, lineColor: '#27406F' },
          { type: 'ellipse', x: CX, y: CY, r1: 142, r2: 142, lineWidth: 0.6, lineColor: '#34507F' },
          { type: 'ellipse', x: CX, y: CY, r1: 123, r2: 123, color: ORANGE },
          { type: 'ellipse', x: CX - 40, y: CY - 52, r1: 50, r2: 50, color: '#F6A24D' },
        ] };
      }
      if (kinds[page - 1] === 'closing') return null;
      return { canvas: [{ type: 'line', x1: MX, y1: 88, x2: W - MX, y2: 88, lineWidth: 1.2, lineColor: NAVY }, { type: 'line', x1: MX, y1: H - 32, x2: W - MX, y2: H - 32, lineWidth: 0.6, lineColor: HAIR }] };
    },
    header: (page: number) => (plain(page) ? { text: 'RFT · ITC-SK', fontSize: 7.5, color: MUTED, characterSpacing: 2, alignment: 'right', margin: [MX, 26, MX, 0] } : null),
    footer: (page: number) => (plain(page) ? { margin: [MX, 10, MX, 0], columns: [{ text: footer, fontSize: 7.5, color: MUTED }, { text: String(page - 1).padStart(2, '0'), fontSize: 7.5, color: MUTED, alignment: 'right' }] } : null),
    content,
  };
}

export async function buildPdf(slides: Slide[], opt: DeckOptions = {}): Promise<Blob> {
  const { loadPdfMake, withSymbols } = await import('@/lib/pdf/fonts');
  const pm = await loadPdfMake(['Sarabun', 'Prompt']);
  return pm.createPdf(withSymbols(buildPdfDoc(slides, opt))).getBlob();
}
