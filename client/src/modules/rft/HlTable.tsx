import { useEffect, useRef } from 'react';
import { cn } from '@/lib/cn';

/**
 * A table of the RFT Report: a line between the columns (`.rft-grid`, index.css) and a click on a row highlights it — for a presentation, so the
 * audience looks at one row at a time. A second click on the row (or a click on a header) takes the highlight away; it also goes when a sort or
 * a filter puts other data in that row. `keepBg`: the cells have their own colour (heatmap) — only the frame and the first cell are coloured.
 */
export function HlTable({ className, keepBg, onClick, children, ...rest }: React.ComponentProps<'table'> & { keepBg?: boolean }) {
  const cur = useRef<{ tr: HTMLElement; sig: string } | null>(null);
  const clear = () => { cur.current?.tr.removeAttribute('data-hl'); cur.current = null; };
  useEffect(() => {
    const h = cur.current;
    if (h && (!h.tr.isConnected || h.tr.textContent !== h.sig)) clear();
  });
  useEffect(() => clear, []);
  return (
    <table
      {...rest}
      className={cn('rft-grid', keepBg && 'rft-keepbg', className)}
      onClick={(e) => {
        onClick?.(e);
        const t = e.target as HTMLElement;
        if (t.closest('thead')) { clear(); return; }
        if (t.closest('a, button, input, select, textarea, label')) return;
        const tr = t.closest('tbody > tr') as HTMLElement | null;
        if (!tr || tr.children.length < 2) return; // an "no data" line
        const same = cur.current?.tr === tr;
        clear();
        if (same) return;
        tr.setAttribute('data-hl', '1');
        cur.current = { tr, sig: tr.textContent ?? '' };
      }}
    >{children}</table>
  );
}
