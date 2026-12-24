import { del, get, post, put } from '@/api/client';

/** Workspace: embed = แสดงตรงกลาง (iframe ตรง), proxy = แสดงตรงกลางผ่าน DocHUB (/x/…), window = หน้าต่างแยก */
export type OpenMode = 'auto' | 'embed' | 'proxy' | 'window';

export interface AppItem {
  key: string; kind: 'dashboard' | 'page' | 'file' | 'folder' | 'url'; name: string; defaultName: string; iconUrl: string | null; color: string;
  description: string | null; to: string | null; external: string | null; hidden: boolean; roles: string[]; tagIds: string[]; source: string;
  sortOrder: number | null; custom: boolean; type: string | null;
  /** Workspace: ลิงก์เว็บแสดงตรงกลาง (embed) / หน้าต่างแยก (window) / auto = ลิงก์ที่ขึ้นต้นด้วย / แสดงตรงกลาง */
  openMode: OpenMode;
  /** ลิงก์ http:// → ที่อยู่ที่ DocHUB ส่งต่อให้ (/x/<host-port>/…) */
  proxied?: string | null;
  /** ทุกบัญชีเห็นทุกแอป — แอปนี้บัญชีนี้ยังเปิดไม่ได้ (ไม่มีสิทธิ์อ่านไฟล์ / หน้าของ role) กดเปิดแล้วส่งคำขอสิทธิ์ได้ */
  locked?: boolean;
  /** โฟลเดอร์ที่จัดกลุ่มไว้; null = อยู่หน้ารวม */
  folderId?: string | null;
}
/** โฟลเดอร์จัดกลุ่มแอปในหน้า Application (ไม่เกี่ยวกับสิทธิ์) */
export interface AppFolder { id: string; name: string; color: string | null; sortOrder: number | null }
export interface AppFolderEdit { name: string; color: string | null; sortOrder: number | null; keys: string[] }
export interface AppDetails {
  app: AppItem;
  source: { kind: string; path: string; link: string | null; fileId: string | null; folderId: string | null };
  access: {
    note: string;
    users: { name: string; role: string; permission: string; via: string }[];
    tags: { name: string; color: string; permission: string; via: string }[];
    limitRoles: string[]; limitTags: { name: string; color: string }[];
  };
}
export interface AppEdit { name?: string | null; iconUrl?: string | null; color?: string | null; description?: string | null; roles: string[]; tagIds: string[]; hidden: boolean; sortOrder?: number | null; type?: string | null; openMode?: OpenMode }

export const appsApi = {
  list: () => get<AppItem[]>('/apps'),
  details: (key: string) => get<AppDetails>('/apps/details', { key }),
  update: (key: string, b: AppEdit) => put<AppItem>(`/apps/item?key=${encodeURIComponent(key)}`, b),
  add: (b: AppEdit & { kind: 'file' | 'folder' | 'dashboard' | 'url'; refId?: string | null; url?: string | null }) => post<{ key: string }>('/apps', b),
  settings: () => get<{ defaultType: string; showAll: boolean }>('/apps/settings'),
  setDefaultType: (defaultType: string) => put<{ defaultType: string; showAll: boolean }>('/apps/settings', { defaultType }),
  /** Admin: ทุกบัญชีเห็นทุกแอป (ปิด = กลับไปเห็นตามสิทธิ์ไฟล์ / role / Tag ของแต่ละแอป) */
  setShowAll: (showAll: boolean) => put<{ defaultType: string; showAll: boolean }>('/apps/settings', { showAll }),
  folders: () => get<AppFolder[]>('/apps/folders'),
  addFolder: (b: AppFolderEdit) => post<{ id: string }>('/apps/folders', b),
  updateFolder: (id: string, b: AppFolderEdit) => put<{ id: string }>(`/apps/folders/${id}`, b),
  removeFolder: (id: string) => del(`/apps/folders/${id}`),
  move: (key: string, folderId: string | null) => put<{ moved: boolean }>('/apps/move', { key, folderId }),
  remove: (key: string) => del(`/apps/item?key=${encodeURIComponent(key)}`),
};
