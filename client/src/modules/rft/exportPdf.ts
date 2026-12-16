import { axisRange, deckTitle, DeckTable, paginate, Slide, TrendSlide } from './deck';
import { catAvatar, coverArt, dogAvatar } from './deckArt';

/** PDF (A4 landscape) of the monthly deck, same pages and theme as the PowerPoint (blue + orange on white). Thai fonts come from lib/pdf (Sarabun). */
const NAVY = '#0A2A66', BLUE = '#1E6BFF', SKY = '#9CC2FF', ICE = '#EEF4FF', LINE = '#DCE6F8', ORANGE = '#F97316', ORANGE_SOFT = '#FFF1E0', ORANGE_INK = '#B45309', INK = '#1E293B', MUTED = '#64748B';
const W = 842, H = 595, MX = 40, BAND = 66;

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const fmt = (v: number | null) => (v === null ? '–' : `${v.toFixed(2)}%`);

/** the trend as an SVG (pdfmake draws it as vector): three figure cards, axes, grid, line with value labels, dashed target */
export function trendSvg(s: TrendSlide, w: number, h: number): string {
  const CH = s.kpi ? 52 : 0;                          // height of the cards row
  const L = 50, R = 18, T = CH + 36, B = 40;
  const pw = w - L - R, ph = h - T - B;
  const { min, max } = axisRange(s.values, s.target);
  const y = (v: number) => T + ph - ((v - min) / (max - min)) * ph;
  const x = (i: number) => L + (s.labels.length === 1 ? pw / 2 : (i + 0.5) * (pw / s.labels.length));
  const step = max - min > 12 ? 5 : max - min > 6 ? 2 : 1;
  const grid: string[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max; v += step) grid.push(`<line x1="${L}" y1="${y(v)}" x2="${w - R}" y2="${y(v)}" stroke="#E5EAF5" stroke-dasharray="3 3"/><text x="${L - 6}" y="${y(v) + 4}" font-size="10" text-anchor="end" fill="${MUTED}" font-family="Sarabun">${v}%</text>`);
  const cats = s.labels.map((l, i) => `<text x="${x(i)}" y="${T + ph + 18}" font-size="11" text-anchor="middle" fill="${INK}" font-family="Sarabun">${l}</text>`);
  const pts = s.values.map((v, i) => (v === null ? null : { i, v, px: x(i), py: y(v) }));
  const have = pts.filter((p): p is NonNullable<typeof p> => p !== null);
  const path = have.length > 1 ? `<polyline fill="none" stroke="${BLUE}" stroke-width="2.6" stroke-linejoin="round" points="${have.map((p) => `${p.px},${p.py}`).join(' ')}"/>` : '';
  const dots = have.map((p) => `<circle cx="${p.px}" cy="${p.py}" r="4.5" fill="#fff" stroke="${BLUE}" stroke-width="2.4"/>`);
  const labels = have.map((p, k) => {
    const prev = have[k - 1]?.v ?? p.v, next = have[k + 1]?.v ?? p.v;
    const above = p.v >= (prev + next) / 2;
    const ly = above ? p.py - 27 : p.py + 9;
    return `<rect x="${p.px - 25}" y="${ly}" width="50" height="17" rx="8.5" fill="${NAVY}"/><text x="${p.px}" y="${ly + 12.5}" font-size="10" font-weight="bold" text-anchor="middle" fill="#fff" font-family="Sarabun">${p.v.toFixed(2)}%</text>`;
  });
  const target = s.target === null ? '' : `<line x1="${L}" y1="${y(s.target * 100)}" x2="${w - R}" y2="${y(s.target * 100)}" stroke="${ORANGE}" stroke-width="1.8" stroke-dasharray="6 4"/>`;
  const legendY = h - 8;
  const legend = `<circle cx="${L + 6}" cy="${legendY - 4}" r="4" fill="${BLUE}"/><text x="${L + 15}" y="${legendY}" font-size="10" fill="${MUTED}" font-family="Sarabun">${esc(s.legend)}</text>` +
    (s.target === null ? '' : `<line x1="${L + 200}" y1="${legendY - 4}" x2="${L + 218}" y2="${legendY - 4}" stroke="${ORANGE}" stroke-width="1.8" stroke-dasharray="4 3"/><text x="${L + 224}" y="${legendY}" font-size="10" fill="${MUTED}" font-family="Sarabun">${esc(s.targetLegend)} ${(s.target * 100).toFixed(1)}%</text>`);
  let cards = '';
  if (s.kpi) {
    const k = s.kpi;
    const gap = k.value !== null && k.target !== null ? k.value - k.target * 100 : null;
    const items: [string, string, string][] = [[`%RFT ${k.label}`, fmt(k.value), BLUE], ['Target', k.target === null ? '–' : fmt(k.target * 100), ORANGE], ['vs Target', gap === null ? '–' : `${gap >= 0 ? '+' : ''}${gap.toFixed(2)} pt`, gap === null || gap >= 0 ? '#16A34A' : '#DC2626']];
    const cw = (w - 2 * 12) / 3;
    cards = items.map(([lab, val, col], i) => `<rect x="${i * (cw + 12)}" y="0" width="${cw}" height="${CH - 6}" rx="9" fill="#fff" stroke="${LINE}"/><rect x="${i * (cw + 12) + 1}" y="12" width="4" height="${CH - 30}" fill="${col}"/><text x="${i * (cw + 12) + 16}" y="16" font-size="9.5" fill="${MUTED}" font-family="Sarabun">${esc(lab)}</text><text x="${i * (cw + 12) + 16}" y="${CH - 14}" font-size="20" font-weight="bold" fill="${col}" font-family="Sarabun">${esc(val)}</text>`).join('');
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${cards}<rect x="0" y="${CH}" width="${w}" height="${h - CH}" rx="10" fill="#fff" stroke="${LINE}"/>${grid.join('')}${target}${path}${dots.join('')}${labels.join('')}${cats.join('')}${legend}</svg>`;
}

function tableNode(t: DeckTable) {
  const textCols = t.head.includes('Plant') || t.head.includes('PKG') ? 3 : 2;
  const head = t.head.map((h) => ({ text: h, bold: true, color: '#FFFFFF', fillColor: NAVY, alignment: 'center', fontSize: 8 }));
  const body = t.rows.map((r, ri) => r.map((v, i) => ({ text: v, alignment: i < textCols ? 'center' : 'right', fontSize: 8, color: INK, fillColor: ri % 2 === 0 ? ICE : '#FFFFFF' })));
  const rows: any[][] = [head, ...body];
  if (t.total) rows.push(t.total.map((v, i) => ({ text: v, bold: true, color: ORANGE_INK, fillColor: ORANGE_SOFT, fontSize: 8, alignment: i < textCols ? 'left' : 'right' })));
  return [
    { columns: [{ canvas: [{ type: 'rect', x: 0, y: 1, w: 5, h: 12, color: ORANGE }], width: 10 }, { text: t.title, bold: true, fontSize: 10.5, color: NAVY }], margin: [0, 0, 0, 3] },
    { table: { headerRows: 1, widths: t.head.map(() => '*'), body: rows }, layout: { hLineColor: () => LINE, vLineColor: () => LINE, hLineWidth: () => 0.4, vLineWidth: () => 0.4, paddingTop: () => 1.5, paddingBottom: () => 1.5 }, margin: [0, 0, 0, 8] },
  ];
}

/** pdfmake document definition (pure data: testable without a browser) */
export function buildPdfDoc(input: Slide[]): any {
  const slides = paginate(input);
  const footer = deckTitle(input);
  const content: any[] = [];
  slides.forEach((sl, n) => {
    const brk = n < slides.length - 1 ? { pageBreak: 'after' } : {};
    if (sl.kind === 'cover') {
      content.push({ stack: [
        { text: 'MONTHLY QUALITY REPORT', fontSize: 9, bold: true, color: ORANGE, characterSpacing: 3, absolutePosition: { x: 57, y: 150 } },
        { text: sl.lines[0] ?? '', fontSize: 24, bold: true, color: '#FFFFFF', absolutePosition: { x: 57, y: 168 } },
        { text: sl.lines[1] ?? '', fontSize: 50, bold: true, color: '#FFFFFF', absolutePosition: { x: 57, y: 196 } },
        { canvas: [{ type: 'rect', x: 0, y: 0, w: 52, h: 4, r: 2, color: ORANGE }], absolutePosition: { x: 60, y: 262 } },
        { text: sl.lines[2] ?? '', fontSize: 19, color: SKY, absolutePosition: { x: 57, y: 276 } },
      ], ...brk });
    } else if (sl.kind === 'closing') {
      content.push({ stack: [
        { text: sl.lines[0] ?? '', fontSize: 40, bold: true, color: '#FFFFFF', absolutePosition: { x: 57, y: 200 } },
        { canvas: [{ type: 'rect', x: 0, y: 0, w: 52, h: 4, r: 2, color: ORANGE }], absolutePosition: { x: 60, y: 262 } },
        { text: sl.lines[1] ?? '', fontSize: 14, color: SKY, absolutePosition: { x: 57, y: 276 } },
      ], ...brk });
    } else if (sl.kind === 'trend') {
      const has = sl.values.some((v) => v !== null);
      content.push({
        stack: [
          { text: sl.title, fontSize: sl.subtitle ? 16 : 19, bold: true, color: '#FFFFFF', absolutePosition: { x: MX, y: sl.subtitle ? 10 : 20 } },
          ...(sl.subtitle ? [{ text: sl.subtitle, fontSize: 11, color: SKY, absolutePosition: { x: MX, y: 36 } }] : []),
          has ? { svg: trendSvg(sl, W - 2 * MX, 400), margin: [0, 0, 0, 0] } : { text: 'ยังไม่มีข้อมูลในช่วงนี้', alignment: 'center', color: MUTED, fontSize: 14, margin: [0, 120, 0, 0] },
        ], ...brk,
      });
    } else {
      content.push({ stack: [{ text: sl.title, fontSize: 19, bold: true, color: '#FFFFFF', absolutePosition: { x: MX, y: 20 } }, ...sl.tables.flatMap(tableNode)], ...brk });
    }
  });
  const kinds = slides.map((s) => s.kind);
  return {
    pageSize: { width: W, height: H }, pageMargins: [MX, BAND + 18, MX, 34], defaultStyle: { font: 'Sarabun', color: INK },
    background: (page: number) => {
      const kind = kinds[page - 1];
      if (kind === 'cover' || kind === 'closing') return { image: coverArt, width: W, height: H };
      return [
        { canvas: [{ type: 'rect', x: 0, y: 0, w: W, h: BAND, color: NAVY }, { type: 'rect', x: 0, y: BAND, w: W, h: 4, color: ORANGE }] },
        { image: (page - 1) % 2 === 0 ? dogAvatar : catAvatar, width: 46, absolutePosition: { x: W - MX - 46, y: 10 } },
      ];
    },
    footer: (page: number) => (kinds[page - 1] === 'cover' || kinds[page - 1] === 'closing' ? null : {
      margin: [MX, 8, MX, 0], columns: [{ text: footer, fontSize: 8, color: MUTED }, { text: String(page - 1), fontSize: 8, color: MUTED, alignment: 'right' }],
    }),
    content,
  };
}

export async function buildPdf(slides: Slide[]): Promise<Blob> {
  const { loadPdfMake, withSymbols } = await import('@/lib/pdf/fonts');
  const pm = await loadPdfMake(['Sarabun']);
  return pm.createPdf(withSymbols(buildPdfDoc(slides))).getBlob();
}
