import type { ReactNode } from 'react';

const Eye = ({ d }: { d: string }) => <path d={d} strokeWidth={2.6} />;
const SIDE = (
  <>
    <path d="M2.5 12.4C5 8.6 8.4 7 12 7c3 0 5.2 1.9 7 5.4-1.8 3.2-4 5.1-7 5.1-3.6 0-7-1.6-9.5-5.1Z" />
    <path d="m19 12.4 2.8-5.2M19 12.4l2.8 4.9M10.2 7.1 13 3.6l1.9 4" /><Eye d="M7.2 11.3h.01" />
  </>
);
/** the fish as it is seen after pressing the button, head on the left like the model; lines like the other icons of the app (24 x 24) */
const GLYPHS: Record<string, ReactNode> = {
  side: SIDE,
  top: <path d="M2.5 12C6 9.7 9 9 12 9s6 1.3 9.5 3c-3.5 1.7-6.5 3-9.5 3s-6-.7-9.5-3ZM9.5 9.2l4.7-5.7M9.5 14.8l4.7 5.7M9 12h6" />,
  front: (
    <>
      <ellipse cx="12" cy="13" rx="5" ry="6.5" />
      <path d="M12 6.5v-4M7.4 15.2 3 18.5M16.6 15.2l4.4 3.3M10.6 16.2c.9.6 1.9.6 2.8 0" /><Eye d="M9.7 11.2h.01M14.3 11.2h.01" />
    </>
  ),
  tilt: <g transform="rotate(-32 12 12)">{SIDE}</g>,
};
export const FishView = ({ of }: { of: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden>{GLYPHS[of]}</svg>
);
