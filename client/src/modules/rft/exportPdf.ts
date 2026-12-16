import { axisRange, DeckTable, paginate, Slide, TrendSlide } from './deck';

/** PDF (A4 landscape) of the monthly deck, same pages as the PowerPoint. Thai fonts come from lib/pdf (Sarabun). */
const NAVY = '#0B1F5C', TEAL = '#0F7A8C', CREAM = '#FFF6DC';
const W = 842, H = 595;

/** the trend as an SVG (pdfmake draws it as vector): axes, grid, line, value labels, dashed target */
export function trendSvg(s: TrendSlide, w: number, h: number): string {
  const L = 52, R = 16, T = 34, B = 30;
  const pw = w - L - R, ph = h - T - B;
  const { min, max } = axisRange(s.values, s.target);
  const y = (v: number) => T + ph - ((v - min) / (max - min)) * ph;
  const x = (i: number) => L + (s.labels.length === 1 ? pw / 2 : (i + 0.5) * (pw / s.labels.length));
  const step = max - min > 12 ? 5 : max - min > 6 ? 2 : 1;
  const grid: string[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max; v += step) grid.push(`<line x1="${L}" y1="${y(v)}" x2="${w - R}" y2="${y(v)}" stroke="#E5E7EB" stroke-dasharray="3 3"/><text x="${L - 6}" y="${y(v) + 4}" font-size="10" text-anchor="end" fill="#111" font-family="Sarabun">${v}%</text>`);
  const cats = s.labels.map((l, i) => `<text x="${x(i)}" y="${h - 10}" font-size="11" text-anchor="middle" fill="#111" font-family="Sarabun">${l}</text>`);
  const pts = s.values.map((v, i) => (v === null ? null : { i, v, px: x(i), py: y(v) }));
  const have = pts.filter((p): p is NonNullable<typeof p> => p !== null);
  const path = have.length > 1 ? `<polyline fill="none" stroke="#1F2EB8" stroke-width="2" points="${have.map((p) => `${p.px},${p.py}`).join(' ')}"/>` : '';
  const dots = have.map((p) => `<circle cx="${p.px}" cy="${p.py}" r="3.5" fill="#1F2EB8"/>`);
  const labels = have.map((p, k) => {
    const prev = have[k - 1]?.v ?? p.v, next = have[k + 1]?.v ?? p.v;
    const above = p.v >= (prev + next) / 2;
    const ly = above ? p.py - 24 : p.py + 8;
    const t = `${p.v.toFixed(2)}%`;
    return `<rect x="${p.px - 24}" y="${ly}" width="48" height="16" rx="3" fill="#2A8CA3"/><text x="${p.px}" y="${ly + 12}" font-size="10" font-weight="bold" text-anchor="middle" fill="#fff" font-family="Sarabun">${t}</text>`;
  });
  const target = s.target === null ? '' : `<line x1="${L}" y1="${y(s.target * 100)}" x2="${w - R}" y2="${y(s.target * 100)}" stroke="#E11D48" stroke-width="1.5" stroke-dasharray="6 4"/>`;
  const legend = `<circle cx="${L + 6}" cy="12" r="4" fill="#1F2EB8"/><text x="${L + 14}" y="16" font-size="10" fill="#555" font-family="Sarabun">${esc(s.legend)}</text>` +
    (s.target === null ? '' : `<line x1="${L + 190}" y1="12" x2="${L + 206}" y2="12" stroke="#E11D48" stroke-width="1.5" stroke-dasharray="4 3"/><text x="${L + 212}" y="16" font-size="10" fill="#555" font-family="Sarabun">${esc(s.targetLegend)} ${(s.target * 100).toFixed(1)}%</text>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#FFFDF5" stroke="#B8A98A"/>${legend}${grid.join('')}${target}${path}${dots.join('')}${labels.join('')}${cats.join('')}</svg>`;
}
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function tableNode(t: DeckTable) {
  const textCols = t.head.includes('Plant') || t.head.includes('PKG') ? 3 : 2;
  const head = t.head.map((h) => ({ text: h, bold: true, color: '#FFFFFF', fillColor: TEAL, alignment: 'center', fontSize: 8 }));
  const body = t.rows.map((r, ri) => r.map((v, i) => ({ text: v, alignment: i < textCols ? 'center' : 'right', fontSize: 8, fillColor: ri % 2 === 0 ? '#E9FBFD' : '#FFFFFF' })));
  const rows: any[][] = [head, ...body];
  if (t.total) rows.push(t.total.map((v, i) => ({ text: v, bold: true, color: '#7A4B14', fillColor: '#FFF1D6', fontSize: 8, alignment: i < textCols ? 'left' : 'right' })));
  return [
    { text: t.title, bold: true, fontSize: 10, alignment: 'center', fillColor: '#9FE3F0', margin: [0, 2, 0, 2] },
    { table: { headerRows: 1, widths: t.head.map(() => '*'), body: rows }, layout: { hLineColor: () => '#D1D5DB', vLineColor: () => '#D1D5DB', hLineWidth: () => 0.4, vLineWidth: () => 0.4, paddingTop: () => 1.5, paddingBottom: () => 1.5 }, margin: [0, 0, 0, 8] },
  ];
}

/** pdfmake document definition (pure data: testable without a browser) */
export function buildPdfDoc(input: Slide[]): any {
  const content: any[] = [];
  const slides = paginate(input);
  slides.forEach((sl, n) => {
    const brk = n < slides.length - 1 ? { pageBreak: 'after' } : {};
    if (sl.kind === 'cover') {
      content.push({ stack: [{ text: sl.lines[0] ?? '', fontSize: 34, bold: true, color: NAVY, alignment: 'center', margin: [0, 170, 0, 10] }, { text: sl.lines[1] ?? '', fontSize: 30, bold: true, color: NAVY, alignment: 'center', margin: [0, 0, 0, 10] }, { text: sl.lines[2] ?? '', fontSize: 30, bold: true, color: NAVY, alignment: 'center' }], ...brk });
    } else if (sl.kind === 'trend') {
      const has = sl.values.some((v) => v !== null);
      content.push({
        stack: [
          { text: sl.title, fontSize: 24, bold: true, color: NAVY, alignment: 'center' },
          ...(sl.subtitle ? [{ text: sl.subtitle, fontSize: 22, bold: true, color: NAVY, alignment: 'center' }] : []),
          has ? { svg: trendSvg(sl, 740, 390), margin: [0, 14, 0, 0] } : { text: 'ยังไม่มีข้อมูลในช่วงนี้', alignment: 'center', color: '#64748B', fontSize: 14, margin: [0, 120, 0, 0] },
        ], ...brk,
      });
    } else {
      content.push({ stack: [{ text: sl.title, fontSize: 22, bold: true, color: NAVY, alignment: 'center', margin: [0, 0, 0, 8] }, ...sl.tables.flatMap(tableNode)], ...brk });
    }
  });
  return { pageSize: { width: W, height: H }, pageMargins: [40, 28, 40, 24], background: () => ({ canvas: [{ type: 'rect', x: 0, y: 0, w: W, h: H, color: CREAM }] }), defaultStyle: { font: 'Sarabun' }, content };
}

export async function buildPdf(slides: Slide[]): Promise<Blob> {
  const { loadPdfMake, withSymbols } = await import('@/lib/pdf/fonts');
  const pm = await loadPdfMake(['Sarabun']);
  return pm.createPdf(withSymbols(buildPdfDoc(slides))).getBlob();
}
