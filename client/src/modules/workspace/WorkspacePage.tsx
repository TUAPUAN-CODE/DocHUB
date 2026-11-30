import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppWindow, ArrowLeftRight, Download, ExternalLink, FileSpreadsheet, Folder, Globe, Home, LayoutDashboard, Lock, Menu, RotateCw, Search, Settings2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Spinner } from '@/components/ui/misc';
import { cn } from '@/lib/cn';
import { getSocket } from '@/lib/socket';
import { CLASSIC_FLAG, isEmbedded, promptInstall, useInstall, type UiMode } from '@/lib/install';
import { useAppInfo } from '@/store/appInfo';
import { useAuth } from '@/store/auth';
import { toast } from '@/store/ui';
import { AppItem, appsApi } from '@/modules/apps/api';
import { workspaceApi } from './api';

/**
 * Workspace (/w): ทุกโปรแกรมอยู่หน้าเดียว — แถบไอคอนวงกลมด้านซ้าย (ชี้เมาส์แล้วขยายเห็นชื่อ) + แอปเต็มพื้นที่ตรงกลาง
 *  - หน้าใน DocHUB และระบบภายในที่ DocHUB ส่งต่อให้ (/x/<slug>/) แสดงตรงกลางใน iframe; สลับแอปแล้วหน้าเดิมค้างอยู่ ไม่โหลดใหม่
 *  - เว็บนอกที่ห้ามฝัง (Power Apps, GitHub, LINE, Excel Online …) เปิดเป็นหน้าต่างแยกชื่อเดียวกันทุกครั้ง (กดซ้ำ = กลับไปหน้าต่างเดิม)
 * รายการแอปมาจากหน้า Application (/apps) — แอดมินเพิ่ม/ซ่อน/จำกัดสิทธิ์ที่นั่น; กลุ่มบนแถบ = "ประเภท" ของแอป
 */
type Mode = 'embed' | 'window';
/** src = ที่อยู่ที่เปิดจริง (ลิงก์ http ในวง LAN → /x/<host-port>/… ที่ DocHUB ส่งต่อให้), link = ลิงก์ตามที่ตั้งไว้ */
interface WsApp { key: string; name: string; sub: string; group: string; color: string; iconUrl: string | null; kind: AppItem['kind'] | 'home'; src: string; link: string; mode: Mode; locked?: boolean }

const KEEP_ALIVE = 8; // แอปที่ค้างไว้พร้อมกันมากสุด (เกินนี้ ตัวที่ไม่ได้เปิดนานสุดจะถูกปิด)
const KIND_ICON = { home: Home, dashboard: LayoutDashboard, page: FileSpreadsheet, file: FileSpreadsheet, folder: Folder, url: Globe } as const;
const store = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };

function modeOf(a: AppItem): Mode {
  if (a.to) return 'embed';
  if (a.openMode === 'embed' || a.openMode === 'proxy') return 'embed';
  if (a.openMode === 'window') return 'window';
  if (a.proxied) return 'embed';                                   // http:// / https://<IP> ในวง LAN: DocHUB ส่งต่อให้ทาง /x/…
  return (a.external ?? '').startsWith('/') ? 'embed' : 'window';  // หน้าใน DocHUB / ระบบภายใน (/x/…) แสดงตรงกลาง
}
/** ที่อยู่ที่กรอบตรงกลางเปิด: "แสดงตรงกลาง" ของลิงก์ https = iframe ตรง (ไม่ผ่าน DocHUB) */
function embedSrc(a: AppItem): string {
  if (a.to) return a.to;
  const ext = a.external ?? '';
  if (a.openMode === 'embed' && /^https:\/\//i.test(ext)) return ext;
  return a.proxied ?? ext;
}
const isProxied = (src: string) => src.startsWith('/x/');
/** หน้าที่ส่งต่อมาโหลดแล้วว่างเปล่า = ระบบนั้นยังเปิดใต้ path ย่อยไม่ได้ (เรียกไฟล์ด้วย path เต็ม /assets/…) */
function looksBlank(d: Document): boolean {
  const b = d.body;
  if (!b) return true;
  return (b.innerText ?? '').trim().length < 2 && !b.querySelector('img, canvas, svg, video, iframe, input, button, table');
}
function hostOf(src: string) { try { return src.startsWith('/') ? `${location.host}${src}` : new URL(src).host; } catch { return src; } }

function RailIcon({ app, size = 48, active }: { app: WsApp; size?: number; active?: boolean }) {
  const Glyph = KIND_ICON[app.kind] ?? AppWindow;
  return (
    <span className={cn('relative grid shrink-0 place-items-center overflow-visible text-white transition-[border-radius] duration-200', active ? 'rounded-2xl' : 'rounded-[50%] group-hover:rounded-2xl')}
      style={{ width: size, height: size, background: app.iconUrl ? 'transparent' : app.color }}>
      {app.iconUrl ? <img src={app.iconUrl} alt="" className={cn('h-full w-full object-cover transition-[border-radius] duration-200', active ? 'rounded-2xl' : 'rounded-[50%] group-hover:rounded-2xl')} />
        : <Glyph style={{ width: size * 0.46, height: size * 0.46 }} strokeWidth={1.9} />}
      {app.locked && (
        <span className="absolute -bottom-1 -right-1 grid h-[18px] w-[18px] place-items-center rounded-full bg-warning text-white ring-2" style={{ ['--tw-ring-color' as string]: 'var(--ws-bg, rgb(var(--c-surface)))' }} title="ยังไม่มีสิทธิ์เปิด — กดเพื่อขอสิทธิ์">
          <Lock className="h-2.5 w-2.5" strokeWidth={3} />
        </span>
      )}
      {app.mode === 'window' && (
        <span className="absolute -right-1 -top-1 grid h-[18px] w-[18px] place-items-center rounded-full bg-surface text-muted ring-2" style={{ ['--tw-ring-color' as string]: 'var(--ws-bg, rgb(var(--c-surface)))' }} title="เปิดในหน้าต่างแยก">
          <ExternalLink className="h-2.5 w-2.5" strokeWidth={3} />
        </span>
      )}
    </span>
  );
}

export default function WorkspacePage() {
  const nav = useNavigate();
  const user = useAuth((s) => s.user);
  const setUser = useAuth((s) => s.setUser);
  const appName = useAppInfo((s) => s.name) || 'DocHUB';
  const canInstall = useInstall((s) => !!s.evt && !s.installed);
  const [list, setList] = useState<AppItem[] | null>(null);
  const [current, setCurrent] = useState<string>(() => store.get('ws.current') || 'home');
  const [alive, setAlive] = useState<string[]>([]);            // แอปที่ค้างไว้ (ใหม่สุดท้าย)
  const [loaded, setLoaded] = useState<Record<string, boolean>>({});
  const [reload, setReload] = useState<Record<string, number>>({});
  const [railOpen, setRailOpen] = useState(false);
  const [wsReady, setWsReady] = useState(false);               // ได้สิทธิ์เปิดระบบที่ส่งต่อ (/x/…) แล้ว — โหลดกรอบหลังจากนี้ ไม่งั้นได้หน้า "ต้องเข้าสู่ระบบ"
  const [broken, setBroken] = useState<Record<string, boolean>>({});
  const retried = useRef<Record<string, boolean>>({});
  const [quick, setQuick] = useState(false);
  const [settings, setSettings] = useState(false);
  const hoverTimer = useRef<number>();

  // Workspace ซ้อนอยู่ใน Workspace (กดลิงก์ /w จากหน้าที่ฝังไว้) → ไปที่หน้าต่างบนสุดแทน
  useEffect(() => { if (isEmbedded()) window.top!.location.href = '/w'; }, []);

  const load = useCallback(() => appsApi.list().then(setList).catch((e) => { toast.error(e, 'โหลดรายการแอปไม่สำเร็จ'); setList([]); }), []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { const s = getSocket(); const h = () => void load(); s?.on('apps:changed', h); return () => { s?.off('apps:changed', h); }; }, [load]);
  // สิทธิ์เปิดระบบภายใน (/x/…) — ต่ออายุทุก 30 นาที
  useEffect(() => {
    const go = () => workspaceApi.proxySession().catch(() => undefined).finally(() => setWsReady(true));
    void go(); const t = window.setInterval(() => void go(), 30 * 60_000); return () => window.clearInterval(t);
  }, []);
  const reloadApp = (key: string) => { setLoaded((l) => ({ ...l, [key]: false })); setBroken((b) => ({ ...b, [key]: false })); setReload((r) => ({ ...r, [key]: (r[key] ?? 0) + 1 })); };
  // ระบบที่ส่งต่อ (/x/…): สิทธิ์หมดอายุ → ขอใหม่แล้วโหลดซ้ำครั้งเดียว · หน้าว่าง → แนะนำเปิดหน้าต่างแยก
  const onFrameLoad = (key: string, src: string, el: HTMLIFrameElement) => {
    setLoaded((l) => ({ ...l, [key]: true }));
    if (!isProxied(src)) return;
    let d: Document | null = null;
    try { d = el.contentDocument; } catch { return; }
    if (!d) return;
    if (d.title.startsWith('ต้องเข้าสู่ระบบ DocHUB') && !retried.current[key]) {
      retried.current[key] = true;
      void workspaceApi.proxySession().then(() => reloadApp(key)).catch(() => undefined);
      return;
    }
    retried.current[key] = false;
    window.setTimeout(() => { try { if (el.isConnected && el.contentDocument && looksBlank(el.contentDocument)) setBroken((b) => ({ ...b, [key]: true })); } catch { /* ไปโดเมนอื่นแล้ว */ } }, 4000);
  };

  const apps: WsApp[] = useMemo(() => {
    const home: WsApp = { key: 'home', name: appName, sub: 'หน้าแรก', group: '', color: 'rgb(var(--c-primary))', iconUrl: null, kind: 'home', src: '/', link: '/', mode: 'embed' };
    const rest = (list ?? []).filter((a) => !a.hidden && (a.to || a.external)).map<WsApp>((a) => {
      const mode = modeOf(a), link = (a.to ?? a.external)!;
      return { key: a.key, name: a.name, sub: a.kind === 'url' ? hostOf(a.external ?? '') : a.source, group: a.type || 'แอป', color: a.color, iconUrl: a.iconUrl,
        kind: a.kind, link, src: mode === 'embed' ? embedSrc(a) : link, mode, locked: !!a.locked };
    });
    return [home, ...rest];
  }, [list, appName]);
  const byKey = useMemo(() => new Map(apps.map((a) => [a.key, a])), [apps]);
  const groups = useMemo(() => {
    const g = new Map<string, WsApp[]>();
    for (const a of apps) { if (!g.has(a.group)) g.set(a.group, []); g.get(a.group)!.push(a); }
    return [...g.entries()];
  }, [apps]);
  const cur = byKey.get(current) ?? apps[0];

  const openWindow = (a: WsApp) => {
    // ชื่อหน้าต่างเดิมทุกครั้ง: กดซ้ำ = กลับไปหน้าต่างเดิม ไม่เปิดซ้อน
    const w = window.open(a.src, `dh-app-${a.key.replace(/[^a-z0-9]/gi, '')}`, 'popup=yes,width=1280,height=820');
    if (!w) toast.error('เบราว์เซอร์บล็อกหน้าต่างแยก — อนุญาตป๊อปอัปสำหรับ DocHUB แล้วกดอีกครั้ง');
    else w.focus();
  };
  const select = useCallback((key: string, fromClick = true) => {
    const a = byKey.get(key); if (!a) return;
    // a built-in page the role cannot open: say so instead of showing the home page inside the frame
    if (a.locked && a.kind === 'page') { toast.info('หน้านี้ role ของคุณยังเปิดไม่ได้ — ติดต่อผู้ดูแลระบบเพื่อขอสิทธิ์'); return; }
    setCurrent(key); store.set('ws.current', key);
    if (a.mode === 'embed') setAlive((l) => [...l.filter((k) => k !== key), key].slice(-KEEP_ALIVE));
    else if (fromClick) openWindow(a);
    window.clearTimeout(hoverTimer.current);
    if (!matchMedia('(hover: hover) and (pointer: fine)').matches) setRailOpen(false);
  }, [byKey]);
  // แอปที่เปิดค้างไว้ตอนเข้ามา
  useEffect(() => { if (cur && cur.mode === 'embed') setAlive((l) => (l.includes(cur.key) ? l : [...l, cur.key].slice(-KEEP_ALIVE))); }, [cur]);

  // คีย์ลัด: Ctrl/⌘+K = ค้นหาแอป, Alt+1…9 = แอปตามลำดับบนแถบ
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setQuick(true); }
      if (e.altKey && /^[1-9]$/.test(e.key)) { const a = apps[Number(e.key) - 1]; if (a) { e.preventDefault(); select(a.key); } }
    };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  }, [apps, select]);

  const toClassic = () => { try { sessionStorage.setItem(CLASSIC_FLAG, '1'); } catch { /* ไม่เป็นไร */ } nav('/'); };
  const install = async () => {
    const r = await promptInstall();
    if (r === 'unavailable') toast.info('ติดตั้งจากเมนูของเบราว์เซอร์: Chrome/Edge กดไอคอน ⊕ ท้ายช่องที่อยู่เว็บ · iPhone กดปุ่มแชร์ → เพิ่มไปยังหน้าจอโฮม');
  };
  // ขยายแถบเมื่อชี้เมาส์ (เฉพาะเครื่องที่มีเมาส์ — บนจอสัมผัส การแตะก็ส่ง mouseenter มาด้วย) หรือเลื่อนด้วยคีย์บอร์ด (Tab)
  const enterRail = () => {
    if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    window.clearTimeout(hoverTimer.current); hoverTimer.current = window.setTimeout(() => setRailOpen(true), 140);
  };
  const leaveRail = () => { window.clearTimeout(hoverTimer.current); setRailOpen(false); };

  if (!list) return <div className="grid h-full place-items-center bg-app"><Spinner className="h-7 w-7" /></div>;

  return (
    <div className="relative flex h-full bg-app" style={{ paddingLeft: 'env(safe-area-inset-left, 0px)' }}>
      {/* แถบที่ขยายอยู่ทับแอป: แตะนอกแถบเพื่อย่อ (มือถือ / เปิดด้วยปุ่ม ย่อ-ขยาย) */}
      {railOpen && <div aria-hidden className="absolute inset-0 z-20 max-sm:bg-black/30" onClick={() => setRailOpen(false)} />}
      {/* ---------- แถบไอคอนซ้าย ---------- */}
      <div className="relative z-30 w-[72px] shrink-0 max-sm:w-16">
        <nav aria-label="แอปทั้งหมด" onMouseEnter={enterRail} onMouseLeave={leaveRail}
          onFocus={(e) => { if ((e.target as Element).matches(':focus-visible')) setRailOpen(true); }} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setRailOpen(false); }}
          className={cn('ws-rail absolute inset-y-0 left-0 flex flex-col overflow-hidden transition-[width,box-shadow] duration-200', railOpen ? 'w-[272px] shadow-2xl' : 'w-[72px] max-sm:w-16')}>
          <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden py-3 [scrollbar-width:thin]">
            <button type="button" onClick={() => setRailOpen((v) => !v)} aria-label="แสดงชื่อแอป" className="group mb-1 hidden w-full items-center gap-3 px-2 py-1 max-sm:flex">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-white/15"><Menu className="h-5 w-5" /></span>
              <span className={cn('truncate font-semibold transition-opacity', railOpen ? 'opacity-100' : 'opacity-0')}>ย่อ / ขยาย</span>
            </button>
            {groups.map(([g, items], gi) => (
              <div key={g || 'home'}>
                {gi > 0 && <div className="mx-5 my-2 h-0.5 rounded bg-white/20 max-sm:mx-3" />}
                {g && <div className={cn('h-5 truncate pl-5 text-[11px] font-semibold uppercase tracking-wider opacity-0 transition-opacity', railOpen && 'opacity-70')}>{g}</div>}
                {items.map((a) => {
                  const active = a.key === cur?.key;
                  return (
                    <button key={a.key} type="button" onClick={() => select(a.key)} title={railOpen ? undefined : a.name} aria-label={a.name} aria-current={active ? 'page' : undefined}
                      className="group relative flex w-full items-center gap-3 py-1 pl-3 pr-3 text-left max-sm:pl-2">
                      <span className={cn('absolute left-0 top-1/2 w-1 -translate-y-1/2 rounded-r bg-white transition-all', active ? 'h-10' : 'h-0 group-hover:h-5')} />
                      <RailIcon app={a} active={active} />
                      <span className={cn('min-w-0 transition-opacity duration-150', railOpen ? 'opacity-100' : 'opacity-0')}>
                        <b className="block truncate text-sm font-semibold">{a.name}</b>
                        <small className="block truncate text-[11.5px] opacity-75">{a.sub}</small>
                      </span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
          <div className="border-t border-white/15 py-2" style={{ paddingBottom: 'calc(8px + env(safe-area-inset-bottom, 0px))' }}>
            {[
              { k: 'search', icon: Search, label: 'ค้นหาแอป', sub: 'Ctrl + K', on: () => setQuick(true) },
              { k: 'settings', icon: Settings2, label: 'ตั้งค่าการเปิด', sub: 'Workspace / มุมมองเดิม', on: () => setSettings(true) },
              { k: 'classic', icon: ArrowLeftRight, label: 'กลับมุมมองเดิม', sub: `หน้าจอ ${appName} แบบปกติ`, on: toClassic },
            ].map((b) => (
              <button key={b.k} type="button" onClick={b.on} title={railOpen ? undefined : b.label} aria-label={b.label} className="group flex w-full items-center gap-3 py-1 pl-3 pr-3 text-left max-sm:pl-2">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-white/15 transition-[border-radius] group-hover:rounded-2xl"><b.icon className="h-5 w-5" /></span>
                <span className={cn('min-w-0 transition-opacity', railOpen ? 'opacity-100' : 'opacity-0')}><b className="block truncate text-sm font-semibold">{b.label}</b><small className="block truncate text-[11.5px] opacity-75">{b.sub}</small></span>
              </button>
            ))}
          </div>
        </nav>
      </div>

      {/* ---------- แอปตรงกลาง ---------- */}
      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex min-h-[56px] flex-wrap items-center gap-2 border-b border-line bg-surface px-3 py-2 sm:px-4">
          {cur && <RailIcon app={cur} size={32} active />}
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[15px] font-semibold">{cur?.name}</h1>
            <p className="truncate text-xs text-muted">{cur ? (cur.link.startsWith('/') ? hostOf(cur.link) : cur.link.replace(/^https?:\/\//, '')) : ''}</p>
          </div>
          {cur && <span className={cn('hidden rounded-full px-2.5 py-0.5 text-xs font-medium sm:inline', cur.mode === 'embed' ? 'bg-success/10 text-success' : 'bg-warning/15 text-warning')}>{cur.mode === 'embed' ? 'แสดงในหน้านี้' : 'หน้าต่างแยก'}</span>}
          <Button size="sm" variant="secondary" icon={<Search className="h-4 w-4" />} onClick={() => setQuick(true)} className="max-md:hidden">ค้นหาแอป</Button>
          {cur?.mode === 'embed' && <Button size="sm" variant="secondary" icon={<RotateCw className="h-4 w-4" />} onClick={() => reloadApp(cur.key)} title="โหลดแอปนี้ใหม่"><span className="max-sm:hidden">โหลดใหม่</span></Button>}
          {cur && <Button size="sm" variant="secondary" icon={<ExternalLink className="h-4 w-4" />} onClick={() => openWindow(broken[cur.key] ? { ...cur, src: cur.link } : cur)} title="เปิดในหน้าต่างแยก"><span className="max-sm:hidden">หน้าต่างแยก</span></Button>}
          {canInstall && <Button size="sm" icon={<Download className="h-4 w-4" />} onClick={() => void install()}>ติดตั้งแอป</Button>}
        </header>
        <div className="relative min-h-0 flex-1">
          {alive.map((key) => {
            const a = byKey.get(key); if (!a || a.mode !== 'embed') return null;
            const show = key === cur?.key;
            return (
              <div key={key} className="absolute inset-0" hidden={!show}>
                {!loaded[key] && show && <div className="absolute inset-0 grid place-items-center bg-app"><Spinner className="h-7 w-7" /></div>}
                {(wsReady || !isProxied(a.src)) && (
                  <iframe key={reload[key] ?? 0} src={a.src} title={a.name} onLoad={(e) => onFrameLoad(key, a.src, e.currentTarget)}
                    className="h-full w-full border-0 bg-app" allow="clipboard-read; clipboard-write; camera; microphone; fullscreen; geolocation" />
                )}
                {broken[key] && (
                  <div className="absolute inset-0 overflow-auto bg-app p-6">
                    <div className="mx-auto mt-[8vh] max-w-lg text-center">
                      <div className="mx-auto mb-4 w-fit"><RailIcon app={a} size={72} active /></div>
                      <h2 className="text-xl font-semibold">{a.name} แสดงในหน้านี้ไม่ได้</h2>
                      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">หน้าโหลดมาว่างเปล่า — ระบบนี้ยังไม่รองรับการเปิดผ่าน DocHUB (ต้องเรียกไฟล์แบบ path สัมพัทธ์) เปิดในหน้าต่างแยกแทนได้</p>
                      <div className="mt-4 flex flex-wrap justify-center gap-2">
                        <Button icon={<ExternalLink className="h-4 w-4" />} onClick={() => openWindow({ ...a, src: a.link })}>เปิดในหน้าต่างแยก</Button>
                        <Button variant="secondary" icon={<RotateCw className="h-4 w-4" />} onClick={() => reloadApp(key)}>ลองอีกครั้ง</Button>
                      </div>
                      <p className="mt-6 text-xs text-muted">Admin: ตั้ง "เปิดใน Workspace" ของแอปนี้เป็น หน้าต่างแยก ได้ที่หน้า Application › ⓘ › ตั้งค่าแอป</p>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          {cur?.mode === 'window' && (
            <div className="absolute inset-0 overflow-auto p-6">
              <div className="mx-auto mt-[8vh] max-w-lg text-center">
                <div className="mx-auto mb-4 w-fit"><RailIcon app={cur} size={72} active /></div>
                <h2 className="text-xl font-semibold">{cur.name} เปิดในหน้าต่างแยก</h2>
                <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">เว็บนี้ไม่อนุญาตให้แสดงซ้อนอยู่ในเว็บอื่น จึงเปิดเป็นหน้าต่างของตัวเอง (ไม่ใช่แท็บใหม่) — กดไอคอนนี้อีกครั้งจะกลับไปหน้าต่างเดิม</p>
                <Button className="mt-4" icon={<ExternalLink className="h-4 w-4" />} onClick={() => openWindow(cur)}>เปิด {cur.name}</Button>
                <p className="mt-6 text-xs text-muted">{cur.link}</p>
              </div>
            </div>
          )}
        </div>
      </main>

      <QuickSwitch open={quick} apps={apps} onClose={() => setQuick(false)} onPick={(k) => { setQuick(false); select(k); }} />
      <UiModeDialog open={settings} value={(user?.uiMode as UiMode) ?? 'auto'} onClose={() => setSettings(false)}
        onSaved={(m) => { if (user) setUser({ ...user, uiMode: m }); setSettings(false); }} />
    </div>
  );
}

/** ค้นหาแอป (Ctrl+K) */
function QuickSwitch({ open, apps, onClose, onPick }: { open: boolean; apps: WsApp[]; onClose: () => void; onPick: (key: string) => void }) {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  useEffect(() => { if (open) { setQ(''); setSel(0); } }, [open]);
  const hits = useMemo(() => { const s = q.trim().toLowerCase(); return apps.filter((a) => !s || `${a.name} ${a.sub} ${a.group}`.toLowerCase().includes(s)); }, [apps, q]);
  return (
    <Modal open={open} onClose={onClose} title="ค้นหาแอป" size="sm">
      <input autoFocus value={q} placeholder="พิมพ์ชื่อแอป…" onChange={(e) => { setQ(e.target.value); setSel(0); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(hits.length - 1, s + 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
          if (e.key === 'Enter' && hits[sel]) onPick(hits[sel].key);
        }}
        className="h-11 w-full rounded-xl border border-line bg-app px-3 text-[16px] outline-none focus:border-primary" />
      <ul className="mt-3 max-h-[50vh] space-y-0.5 overflow-auto">
        {hits.map((a, i) => (
          <li key={a.key}>
            <button type="button" onClick={() => onPick(a.key)} className={cn('flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-primary/10', i === sel && 'bg-primary/10')}>
              <RailIcon app={a} size={34} active />
              <span className="min-w-0"><b className="block truncate text-sm font-semibold">{a.name}</b><small className="block truncate text-xs text-muted">{a.group ? `${a.group} · ` : ''}{a.sub}</small></span>
            </button>
          </li>
        ))}
        {!hits.length && <li className="p-3 text-sm text-muted">ไม่พบแอป</li>}
      </ul>
      <p className="mt-3 text-xs text-muted">Enter = เปิด · ↑↓ = เลือก · Alt+1…9 = แอปตามลำดับบนแถบซ้าย</p>
    </Modal>
  );
}

/** หน้าที่เปิดหลังเข้าสู่ระบบ — ใช้ทั้งใน Workspace และหน้าตั้งค่า */
export function UiModeOptions({ value, onChange }: { value: UiMode; onChange: (m: UiMode) => void }) {
  const opts: { v: UiMode; t: string; d: string; rec?: boolean }[] = [
    { v: 'auto', t: 'อัตโนมัติ', d: 'เปิดจากแอปที่ติดตั้งบนเครื่อง → Workspace · เปิดในเบราว์เซอร์ → มุมมองเดิม', rec: true },
    { v: 'workspace', t: 'Workspace ทุกครั้ง', d: 'แถบไอคอนซ้าย + ทุกโปรแกรมในหน้าต่างเดียว' },
    { v: 'classic', t: 'มุมมองเดิมทุกครั้ง', d: 'หน้าแรกแบบปัจจุบัน — เปิด Workspace ได้จากหน้า Application' },
  ];
  return (
    <div className="space-y-2">
      {opts.map((o) => (
        <label key={o.v} className={cn('flex cursor-pointer items-start gap-3 rounded-xl border p-3', value === o.v ? 'border-primary bg-primary/5' : 'border-line hover:border-primary/50')}>
          <input type="radio" name="ui-mode" className="mt-1 accent-[rgb(var(--c-primary))]" checked={value === o.v} onChange={() => onChange(o.v)} />
          <span><b className="font-semibold">{o.t}</b>{o.rec && <span className="ml-2 text-xs font-semibold text-success">แนะนำ</span>}<small className="block text-xs text-muted">{o.d}</small></span>
        </label>
      ))}
    </div>
  );
}
function UiModeDialog({ open, value, onClose, onSaved }: { open: boolean; value: UiMode; onClose: () => void; onSaved: (m: UiMode) => void }) {
  const [v, setV] = useState<UiMode>(value);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) setV(value); }, [open, value]);
  const save = async () => { setBusy(true); try { await workspaceApi.setUiMode(v); toast.success('บันทึกแล้ว — มีผลตอนเข้าสู่ระบบครั้งถัดไป'); onSaved(v); } catch (e) { toast.error(e); } finally { setBusy(false); } };
  return (
    <Modal open={open} onClose={onClose} title="เมื่อเข้าสู่ระบบ ให้เปิดแบบไหน" size="sm"
      footer={<><Button variant="secondary" onClick={onClose}>ยกเลิก</Button><Button loading={busy} onClick={() => void save()}>บันทึก</Button></>}>
      <UiModeOptions value={v} onChange={setV} />
      <p className="mt-3 text-xs text-muted">ค่านี้เก็บกับบัญชีของคุณ ตามไปทุกเครื่อง</p>
    </Modal>
  );
}
