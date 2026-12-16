import { env } from '../../config/env';
import { q, q1, T, withTx } from '../../config/db';
import { loadAuthUser } from '../../middleware/auth';
import { createRowTx } from '../../services/rowCreate';
import { bulkCreateRowsTx, bulkSupported } from '../../services/rowBulk';
import { LV, requireSheet } from '../../shared/permissions';
import { logger } from '../../shared/logger';
import { emitToSheet } from '../../socket';
import { dailyDue } from '../connectors/runner';
import { decryptJson, encryptJson } from '../connectors/secret';
import { msConfigured, msToken } from '../connectors/source';
import { dateOfDailyName } from './daily';
import { planFile } from './importPlan';
import { detectKind } from './naming';
import { loadRegistry } from './registry';

/**
 * Daily pull of the production files (form F3PFPF06-2: PF1 "F3PFPF01 dd-mm-yy DS.xlsx", PF2 "F3PFPF06-dd-mm-yy DS.xlsx") from the OneDrive /
 * SharePoint folders the owner names (owner's request 2026-12-16; the Power BI queries read the same folders). An admin / master pastes the
 * link of each folder (PF1, PF2) and signs in with Microsoft once (delegated Files.Read.All, the same Azure app as the connectors, docs/CONNECTORS.md);
 * the refresh token is kept encrypted in SystemSettings. Every day at the set time the folders are listed through Microsoft Graph, each new file
 * is read exactly like an uploaded one (planFile) and its rows are appended to "ยอดผลิตรายวัน yyyy-MM" as the person who signed in.
 *  - only days BEFORE today are taken (today's form is still being filled), from `lookbackDays` back (a late file is still caught);
 *  - a file is taken once; one that changes after it was taken is only reported (its rows are not touched);
 *  - rows already in the sheet are never added twice (same signature as the upload page).
 */
const KEY = 'rft.dailySync';
export const SYNC_PLANTS = ['PF1', 'PF2'] as const;
export interface SyncSource { plant: (typeof SYNC_PLANTS)[number]; url: string }
export interface SyncConfig { enabled: boolean; runAt: string; lookbackDays: number; sources: SyncSource[] }
export interface SyncStatus {
  at: string; trigger: 'schedule' | 'manual'; status: 'ok' | 'warn' | 'error'; message: string;
  files: number; imported: number; rows: number; duplicates: number; changed: string[]; errors: string[];
}
interface Stored { cfg: SyncConfig; refresh?: string; account?: string; name?: string; by?: string; signedAt?: string; seen: Record<string, string>; last?: SyncStatus }

export const DEFAULT_CONFIG: SyncConfig = { enabled: false, runAt: '07:30', lookbackDays: 3, sources: [{ plant: 'PF1', url: '' }, { plant: 'PF2', url: '' }] };
const MAX_SEEN = 6000;
const MAX_BYTES = 40 * 1024 * 1024;
const GRAPH = 'https://graph.microsoft.com/v1.0';

// ---- pure helpers (tested in rft.test.ts) -------------------------------------------------------------------------------------------
/** Graph's id of a sharing link: "u!" + base64url of the URL */
export const shareId = (url: string) => 'u!' + Buffer.from(url.trim()).toString('base64').replace(/=+$/, '').replace(/\//g, '_').replace(/\+/g, '-');
/** today's date (YYYY-MM-DD) in the app's time zone */
export const localToday = (now = new Date(), tzOffsetMin = env.tzOffsetMinutes) => new Date(now.getTime() + tzOffsetMin * 60_000).toISOString().slice(0, 10);
export const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
export interface Window { today: string; lookbackDays: number; full?: boolean }
/** from … to (inclusive) of the file dates to take: yesterday and back `lookbackDays`; a full pull goes back to 1 January */
export function windowOf(w: Window): { from: string; to: string } {
  const to = addDays(w.today, -1);
  return { from: w.full ? `${w.today.slice(0, 4)}-01-01` : addDays(w.today, -Math.max(1, w.lookbackDays)), to };
}
/** a daily production file of the window: an Excel file named like the form, not a lock file, dated inside the window */
export function wantedFile(name: string, win: { from: string; to: string }): boolean {
  if (!/\.(xlsx|xlsm|xls)$/i.test(name) || name.startsWith('~$') || detectKind(name) !== 'daily') return false;
  const d = dateOfDailyName(name);
  return !!d && d >= win.from && d <= win.to;
}
/** year folders ("2026") outside the years of the window are not opened */
export const folderWanted = (name: string, win: { from: string; to: string }): boolean => {
  if (!/^\d{4}$/.test(name.trim())) return true;
  const y = +name.trim() > 2500 ? +name.trim() - 543 : +name.trim();
  return y >= +win.from.slice(0, 4) && y <= +win.to.slice(0, 4);
};
export const validRunAt = (s: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

// ---- storage ------------------------------------------------------------------------------------------------------------------------
async function read(): Promise<Stored> {
  const s = decryptJson<Stored>((await q1(`SELECT setting_value FROM SystemSettings WHERE setting_key = @k`, { k: KEY }))?.setting_value);
  return { ...s, cfg: { ...DEFAULT_CONFIG, ...(s?.cfg ?? {}), sources: mergeSources(s?.cfg?.sources) }, seen: s?.seen ?? {} } as Stored;
}
const mergeSources = (src?: SyncSource[]): SyncSource[] => SYNC_PLANTS.map((p) => ({ plant: p, url: src?.find((x) => x.plant === p)?.url ?? '' }));
async function write(v: Stored, userId: string | null) {
  const keys = Object.keys(v.seen);
  if (keys.length > MAX_SEEN) for (const k of keys.slice(0, keys.length - MAX_SEEN)) delete v.seen[k];
  await q(`MERGE SystemSettings AS t USING (SELECT @k AS setting_key) AS s ON t.setting_key = s.setting_key
           WHEN MATCHED THEN UPDATE SET setting_value = @v, updated_by = @u, updated_at = SYSUTCDATETIME()
           WHEN NOT MATCHED THEN INSERT (setting_key, setting_value, updated_by) VALUES (@k, @v, @u);`, { k: KEY, v: T.text(encryptJson(v)), u: T.uuid(userId) });
}

export async function syncState() {
  const s = await read();
  return { configured: msConfigured(), connected: !!s.refresh, account: s.account ?? null, name: s.name ?? null, signedAt: s.signedAt ?? null, config: s.cfg, last: s.last ?? null, running };
}
export async function saveSyncConfig(cfg: Partial<SyncConfig>, userId: string) {
  const s = await read();
  const next: SyncConfig = {
    enabled: cfg.enabled ?? s.cfg.enabled,
    runAt: cfg.runAt !== undefined ? cfg.runAt : s.cfg.runAt,
    lookbackDays: Math.min(31, Math.max(1, Math.round(cfg.lookbackDays ?? s.cfg.lookbackDays))),
    sources: cfg.sources ? mergeSources(cfg.sources.map((x) => ({ plant: x.plant, url: String(x.url ?? '').trim() }))) : s.cfg.sources,
  };
  if (!validRunAt(next.runAt)) throw new Error('เวลาต้องเป็นรูปแบบ HH:mm เช่น 07:30');
  for (const x of next.sources) if (x.url && !/^https:\/\/[^\s]+$/i.test(x.url)) throw new Error(`ลิงก์ของ ${x.plant} ต้องขึ้นต้นด้วย https://`);
  await write({ ...s, cfg: next }, userId);
  return next;
}
/** Called by the Microsoft sign-in callback (state kind "rftsync") */
export async function saveSyncSignIn(refresh: string, accessToken: string | undefined, userId: string) {
  const s = await read();
  let account: string | undefined, name: string | undefined;
  try { if (accessToken) { const me: any = await graph(accessToken, '/me?$select=displayName,mail,userPrincipalName'); account = me?.mail || me?.userPrincipalName; name = me?.displayName; } } catch { /* the name is only shown */ }
  await write({ ...s, refresh, account, name, by: userId, signedAt: new Date().toISOString() }, userId);
}
export async function syncDisconnect(userId: string) {
  const s = await read();
  delete s.refresh; delete s.account; delete s.name; delete s.by; delete s.signedAt;
  await write({ ...s, cfg: { ...s.cfg, enabled: false } }, userId);
}

// ---- Microsoft Graph ----------------------------------------------------------------------------------------------------------------
async function graph(token: string, path: string, init?: RequestInit): Promise<any> {
  const r = await fetch(path.startsWith('https://') ? path : `${GRAPH}${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, ...(init?.headers ?? {}) }, signal: AbortSignal.timeout(60_000) });
  if (!r.ok) { const j: any = await r.json().catch(() => ({})); throw new Error(j?.error?.message || `Microsoft Graph ${r.status}`); }
  return r.json();
}
interface Remote { id: string; driveId: string; name: string; size: number; eTag: string; modified: string }
const SELECT = '$select=id,name,size,eTag,cTag,lastModifiedDateTime,file,folder,parentReference';

/** Every daily file of the window under a folder link (sub-folders such as year / month are walked, 5 levels deep at most) */
export async function listFolder(token: string, url: string, win: { from: string; to: string }): Promise<{ files: Remote[]; seenFiles: number; folders: number }> {
  const root = await graph(token, `/shares/${shareId(url)}/driveItem?${SELECT}`);
  const asRemote = (it: any, driveId: string): Remote => ({ id: it.id, driveId, name: it.name, size: it.size ?? 0, eTag: String(it.eTag ?? it.cTag ?? it.lastModifiedDateTime ?? ''), modified: it.lastModifiedDateTime ?? '' });
  const driveId = root.parentReference?.driveId;
  if (!driveId) throw new Error('อ่านโฟลเดอร์ไม่ได้ (ไม่พบ drive) — ใช้ลิงก์ "แชร์" ของโฟลเดอร์ หรือที่อยู่ของโฟลเดอร์ใน SharePoint');
  const out: Remote[] = [];
  let seenFiles = 0, folders = 0;
  if (root.file) { seenFiles++; if (wantedFile(root.name, win)) out.push(asRemote(root, driveId)); return { files: out, seenFiles, folders }; }
  const queue = [{ id: root.id as string, depth: 0 }];
  while (queue.length) {
    const cur = queue.shift()!;
    folders++;
    let next: string | null = `/drives/${driveId}/items/${cur.id}/children?$top=200&${SELECT}`;
    while (next) {
      const page: any = await graph(token, next);
      for (const it of page.value ?? []) {
        if (it.folder) { if (cur.depth < 5 && folderWanted(it.name, win)) queue.push({ id: it.id, depth: cur.depth + 1 }); }
        else if (it.file) { seenFiles++; if (wantedFile(it.name, win)) out.push(asRemote(it, driveId)); }
      }
      next = page['@odata.nextLink'] ?? null;
    }
  }
  return { files: out, seenFiles, folders };
}
async function download(token: string, f: Remote): Promise<Buffer> {
  if (f.size > MAX_BYTES) throw new Error(`ไฟล์ใหญ่เกิน ${MAX_BYTES / 1048576} MB`);
  const r = await fetch(`${GRAPH}/drives/${f.driveId}/items/${f.id}/content`, { headers: { Authorization: `Bearer ${token}` }, redirect: 'follow', signal: AbortSignal.timeout(120_000) });
  if (!r.ok) throw new Error(`ดาวน์โหลดไม่สำเร็จ (HTTP ${r.status})`);
  return Buffer.from(await r.arrayBuffer());
}

async function accessToken(s: Stored): Promise<string> {
  if (!msConfigured()) throw new Error('ยังไม่ได้ตั้งค่า MS_CLIENT_ID / MS_CLIENT_SECRET บนเซิร์ฟเวอร์ (docs/CONNECTORS.md)');
  if (!s.refresh) throw new Error('ยังไม่ได้เข้าสู่ระบบ Microsoft สำหรับดึงไฟล์');
  let tok;
  try { tok = await msToken({ grant_type: 'refresh_token', refresh_token: s.refresh }, 'offline_access Files.Read.All Sites.Read.All'); }
  catch (e) { throw new Error(`การเข้าสู่ระบบ Microsoft หมดอายุ — เข้าสู่ระบบใหม่ (${(e as Error).message})`); }
  if (tok.refresh_token && tok.refresh_token !== s.refresh) { s.refresh = tok.refresh_token; await write(s, null); }
  return tok.access_token;
}

/** What a run WOULD take, per folder — nothing is imported (the "ทดสอบลิงก์" button) */
export async function testSources(full = false) {
  const s = await read();
  const token = await accessToken(s);
  const win = windowOf({ today: localToday(), lookbackDays: s.cfg.lookbackDays, full });
  const out: { plant: string; ok: boolean; error: string | null; files: number; fresh: number; sample: string[]; folders?: number; scanned?: number }[] = [];
  for (const src of s.cfg.sources) {
    if (!src.url) { out.push({ plant: src.plant, ok: false, error: 'ยังไม่ได้ใส่ลิงก์', files: 0, fresh: 0, sample: [] as string[] }); continue; }
    try {
      const r = await listFolder(token, src.url, win);
      const fresh = r.files.filter((f) => !s.seen[f.id]);
      out.push({ plant: src.plant, ok: true, error: null, files: r.files.length, fresh: fresh.length, sample: fresh.slice(0, 5).map((f) => f.name), folders: r.folders, scanned: r.seenFiles });
    } catch (e) { out.push({ plant: src.plant, ok: false, error: (e as Error).message, files: 0, fresh: 0, sample: [] as string[] }); }
  }
  return { window: win, sources: out };
}

// ---- writing -----------------------------------------------------------------------------------------------------------------------
/** Appends rows to a sheet as `userId` (the same validation / history as typing in the grid; 500 to a transaction) */
async function appendRows(userId: string, sheetId: string, rows: { values: Record<string, unknown> }[]): Promise<{ created: number; errors: string[] }> {
  const user = await loadAuthUser(userId);
  if (!user) throw new Error('ผู้ที่เข้าสู่ระบบ Microsoft ไว้ถูกปิดการใช้งาน — เข้าสู่ระบบใหม่ด้วยบัญชีที่ใช้งานได้');
  const { sheet } = await requireSheet(user, sheetId, LV.write);
  const res = { created: 0, errors: [] as string[] };
  const one = async (v: Record<string, unknown>, n: number) => {
    try { await withTx((tx) => createRowTx(tx, user, sheet, sheetId, v, 'connector')); res.created++; }
    catch (e) { if (res.errors.length < 5) res.errors.push(`แถวที่ ${n}: ${(e as Error).message}`); }
  };
  const all = rows.map((r) => r.values);
  const bulk = all.length > 1 && await bulkSupported(sheetId);
  for (let i = 0; i < all.length; i += 500) {
    const batch = all.slice(i, i + 500);
    if (!bulk) { for (const [j, v] of batch.entries()) await one(v, i + j + 1); continue; }
    try {
      const r = await withTx((tx) => bulkCreateRowsTx(tx, user, sheet, sheetId, batch, 'connector'));
      res.created += r.inserted;
      for (const x of r.invalid) if (res.errors.length < 5) res.errors.push(`แถวที่ ${i + x.index + 1}: ${x.message}`);
    } catch (e) {
      logger.warn(`RFT sync: bulk insert failed (${(e as Error).message}) — one by one`);
      for (const [j, v] of batch.entries()) await one(v, i + j + 1);
    }
  }
  emitToSheet(sheetId, 'rows:changed', { sheetId, action: 'import', by: 'rft-sync' });
  return res;
}

// ---- the run -----------------------------------------------------------------------------------------------------------------------
let running = false;
const listeners: (() => void)[] = [];
/** the report registers here to reload its numbers after new rows came in */
export const onSynced = (fn: () => void) => { listeners.push(fn); };

export async function runSync(opts: { trigger: 'schedule' | 'manual'; full?: boolean; force?: boolean } = { trigger: 'manual' }): Promise<SyncStatus> {
  if (running) throw new Error('กำลังดึงข้อมูลอยู่ กรุณารอสักครู่');
  running = true;
  const st: SyncStatus = { at: new Date().toISOString(), trigger: opts.trigger, status: 'ok', message: '', files: 0, imported: 0, rows: 0, duplicates: 0, changed: [], errors: [] };
  const s = await read();
  try {
    const token = await accessToken(s);
    if (!s.by) throw new Error('ไม่พบผู้ที่เข้าสู่ระบบ Microsoft — เข้าสู่ระบบใหม่');
    const urls = s.cfg.sources.filter((x) => x.url);
    if (!urls.length) throw new Error('ยังไม่ได้ใส่ลิงก์โฟลเดอร์ PF1 / PF2');
    const lines = (await loadRegistry()).registry;
    const win = windowOf({ today: localToday(), lookbackDays: s.cfg.lookbackDays, full: opts.full });
    for (const src of urls) {
      let found;
      try { found = await listFolder(token, src.url, win); }
      catch (e) { st.errors.push(`${src.plant}: ${(e as Error).message}`); continue; }
      for (const f of found.files.sort((a, b) => a.name.localeCompare(b.name))) {
        st.files++;
        const was = s.seen[f.id];
        if (was !== undefined && !opts.force) { if (was !== f.eTag) st.changed.push(`${src.plant} ${f.name}`); continue; }
        try {
          const item = await planFile({ name: f.name, buffer: await download(token, f), kindHint: detectKind(f.name) }, lines, s.by);
          if (item.error || !item.sheetId) { st.errors.push(`${src.plant} ${f.name}: ${item.error ?? 'ไม่พบตารางปลายทาง'}`); continue; }
          st.duplicates += item.duplicates;
          const w = item.rows.length ? await appendRows(s.by, item.sheetId, item.rows) : { created: 0, errors: [] as string[] };
          st.rows += w.created;
          for (const e of w.errors) st.errors.push(`${src.plant} ${f.name}: ${e}`);
          // marked as taken only when every row went in; a file with a failed row is tried again tomorrow (duplicates are skipped)
          if (!w.errors.length && w.created === item.rows.length) { s.seen[f.id] = f.eTag; st.imported++; }
        } catch (e) { st.errors.push(`${src.plant} ${f.name}: ${(e as Error).message}`); }
      }
    }
    st.status = st.errors.length ? (st.imported || !st.files ? 'warn' : 'error') : 'ok';
    st.message = `พบไฟล์ ${st.files} · นำเข้า ${st.imported} ไฟล์ (${st.rows.toLocaleString()} แถว)${st.duplicates ? ` · ซ้ำข้าม ${st.duplicates}` : ''}${st.changed.length ? ` · แก้ไขหลังนำเข้า ${st.changed.length} ไฟล์` : ''}${st.errors.length ? ` · ผิดพลาด ${st.errors.length}` : ''}`;
  } catch (e) {
    st.status = 'error'; st.message = (e as Error).message; st.errors.push((e as Error).message);
  } finally {
    running = false;
  }
  st.errors = st.errors.slice(0, 30); st.changed = st.changed.slice(0, 30);
  const fresh = await read();                                              // the settings may have been edited while the run was going
  await write({ ...fresh, seen: { ...fresh.seen, ...s.seen }, refresh: s.refresh ?? fresh.refresh, last: st }, null);
  logger.info(`RFT sync (${opts.trigger}): ${st.message}`);
  if (st.rows) for (const fn of listeners) { try { fn(); } catch { /* a listener must not break the run */ } }
  return st;
}

/** Scheduler (one server, see services/leader.ts): every minute, start the run when today's time has come and it has not run since */
export function startRftSyncScheduler() {
  const tick = async () => {
    try {
      const s = await read();
      if (!s.cfg.enabled || !s.refresh || !s.cfg.sources.some((x) => x.url)) return;
      if (dailyDue(s.cfg.runAt, s.last?.at ?? null)) await runSync({ trigger: 'schedule' });
    } catch (e) { logger.warn(`RFT sync scheduler: ${(e as Error).message}`); }
  };
  const t = setInterval(() => void tick(), 60_000);
  return () => clearInterval(t);
}
