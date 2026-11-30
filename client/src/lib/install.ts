import { create } from 'zustand';

/**
 * ติดตั้ง DocHUB เป็นแอปบนเครื่อง (PWA) + เลือกหน้าที่เปิดหลังเข้าสู่ระบบ (Workspace / แบบเดิม)
 * import ไฟล์นี้ตั้งแต่ main.tsx: เบราว์เซอร์ส่ง beforeinstallprompt มาครั้งเดียวตอนเปิดหน้า
 */
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

/** เปิดจากแอปที่ติดตั้ง (ไม่มีแถบเบราว์เซอร์) */
export function isStandalone(): boolean {
  try {
    return matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: window-controls-overlay)').matches
      || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  } catch { return false; }
}
/** หน้านี้อยู่ใน iframe ของ Workspace (DocHUB เอง) — ซ่อนแถบเมนูของตัวเอง */
export function isEmbedded(): boolean {
  try { return window.self !== window.top && window.top!.location.origin === window.location.origin; } catch { return false; }
}

export const useInstall = create<{ evt: InstallEvent | null; installed: boolean }>(() => ({ evt: null, installed: isStandalone() }));
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); useInstall.setState({ evt: e as InstallEvent }); });
window.addEventListener('appinstalled', () => useInstall.setState({ evt: null, installed: true }));

/** เปิดหน้าต่างติดตั้งของเบราว์เซอร์ (Chrome / Edge / Android) — iPhone ไม่มี ต้องใช้ปุ่มแชร์ → เพิ่มไปยังหน้าจอโฮม */
export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const e = useInstall.getState().evt;
  if (!e) return 'unavailable';
  await e.prompt();
  const r = await e.userChoice;
  useInstall.setState({ evt: null });
  return r.outcome;
}

export type UiMode = 'auto' | 'workspace' | 'classic';
/** กด "กลับมุมมองเดิม" ใน Workspace: ไม่พากลับ Workspace อีกจนปิดแท็บ/แอป */
export const CLASSIC_FLAG = 'dh.classic';
/** หลังเข้าสู่ระบบเปิด Workspace ไหม: auto = เปิดจากแอปที่ติดตั้ง */
export function wantsWorkspace(mode?: string | null): boolean {
  try { if (sessionStorage.getItem(CLASSIC_FLAG)) return false; } catch { /* private mode */ }
  if (mode === 'classic') return false;
  if (mode === 'workspace') return true;
  return isStandalone();
}
