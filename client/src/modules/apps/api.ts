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
}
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
  settings: () => get<{ defaultType: string }>('/apps/settings'),
  setDefaultType: (defaultType: string) => put<{ defaultType: string }>('/apps/settings', { defaultType }),
  remove: (key: string) => del(`/apps/item?key=${encodeURIComponent(key)}`),
};
