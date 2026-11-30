import { get, post, put } from '@/api/client';
import type { UiMode } from '@/lib/install';

export interface ProxiedApp { slug: string; name: string; path: string }
export interface EmbedCheck { embeddable: boolean | null; reason: string; suggest?: 'auto' | 'embed' | 'proxy' | 'window' }

export const workspaceApi = {
  /** หน้าที่เปิดหลังเข้าสู่ระบบ */
  setUiMode: (mode: UiMode) => put<{ uiMode: UiMode }>('/workspace/ui-mode', { mode }),
  /** สิทธิ์เปิดระบบภายใน /x/<slug>/ (cookie 12 ชม.) + รายชื่อระบบภายในที่ตั้งไว้ */
  proxySession: () => post<{ apps: ProxiedApp[] }>('/workspace/proxy-session', {}),
  /** ลิงก์นี้แสดงตรงกลาง Workspace ได้ไหม (Admin) */
  embedCheck: (url: string) => get<EmbedCheck>('/workspace/embed-check', { url }),
};
