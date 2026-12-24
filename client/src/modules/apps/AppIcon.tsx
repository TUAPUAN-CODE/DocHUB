import { AppWindow, FileSpreadsheet, Folder, Globe, LayoutDashboard } from 'lucide-react';
import type { AppItem } from './api';

const KIND_ICON = { dashboard: LayoutDashboard, page: FileSpreadsheet, file: FileSpreadsheet, folder: Folder, url: Globe } as const;

/** The square icon of an app: the uploaded picture, or the kind's symbol on the app's colour */
export function AppIcon({ app, size = 64 }: { app: Pick<AppItem, 'iconUrl' | 'color' | 'kind' | 'name'>; size?: number }) {
  const Glyph = KIND_ICON[app.kind] ?? AppWindow;
  if (app.iconUrl) return <img src={app.iconUrl} alt="" className="shrink-0 rounded-[22%] object-cover shadow-sm" style={{ width: size, height: size }} />;
  return (
    <span className="grid shrink-0 place-items-center rounded-[22%] text-white shadow-sm" style={{ width: size, height: size, background: `linear-gradient(140deg, ${app.color}, ${app.color}cc)` }}>
      <Glyph style={{ width: size * 0.46, height: size * 0.46 }} strokeWidth={1.8} />
    </span>
  );
}
