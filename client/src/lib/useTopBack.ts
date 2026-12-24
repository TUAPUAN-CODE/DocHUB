import { useLocation } from 'react-router-dom';
import { isEmbedded } from '@/lib/install';
import { useUi } from '@/store/ui';

/**
 * Is the top bar showing its ← button? A page shows its own back button only when this is false (opened by a direct link,
 * inside Workspace, focus mode), so there is never a pair of them and never a page without one.
 */
export function useTopBack() {
  useLocation(); // re-render on every navigation
  const focus = useUi((s) => s.focusMode);
  // react-router numbers the history entries it makes; 0 = the page this tab was opened on
  return !focus && !isEmbedded() && ((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0;
}
