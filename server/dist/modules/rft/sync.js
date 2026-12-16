"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.onSynced = exports.validRunAt = exports.folderWanted = exports.addDays = exports.localToday = exports.shareId = exports.DEFAULT_CONFIG = exports.SYNC_PLANTS = void 0;
exports.windowOf = windowOf;
exports.wantedFile = wantedFile;
exports.syncState = syncState;
exports.saveSyncConfig = saveSyncConfig;
exports.saveSyncSignIn = saveSyncSignIn;
exports.syncDisconnect = syncDisconnect;
exports.listFolder = listFolder;
exports.testSources = testSources;
exports.runSync = runSync;
exports.startRftSyncScheduler = startRftSyncScheduler;
const env_1 = require("../../config/env");
const db_1 = require("../../config/db");
const auth_1 = require("../../middleware/auth");
const rowCreate_1 = require("../../services/rowCreate");
const rowBulk_1 = require("../../services/rowBulk");
const permissions_1 = require("../../shared/permissions");
const logger_1 = require("../../shared/logger");
const socket_1 = require("../../socket");
const runner_1 = require("../connectors/runner");
const secret_1 = require("../connectors/secret");
const source_1 = require("../connectors/source");
const daily_1 = require("./daily");
const importPlan_1 = require("./importPlan");
const naming_1 = require("./naming");
const registry_1 = require("./registry");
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
exports.SYNC_PLANTS = ['PF1', 'PF2'];
exports.DEFAULT_CONFIG = { enabled: false, runAt: '07:30', lookbackDays: 3, sources: [{ plant: 'PF1', url: '' }, { plant: 'PF2', url: '' }] };
const MAX_SEEN = 6000;
const MAX_BYTES = 40 * 1024 * 1024;
const GRAPH = 'https://graph.microsoft.com/v1.0';
// ---- pure helpers (tested in rft.test.ts) -------------------------------------------------------------------------------------------
/** Graph's id of a sharing link: "u!" + base64url of the URL */
const shareId = (url) => 'u!' + Buffer.from(url.trim()).toString('base64').replace(/=+$/, '').replace(/\//g, '_').replace(/\+/g, '-');
exports.shareId = shareId;
/** today's date (YYYY-MM-DD) in the app's time zone */
const localToday = (now = new Date(), tzOffsetMin = env_1.env.tzOffsetMinutes) => new Date(now.getTime() + tzOffsetMin * 60_000).toISOString().slice(0, 10);
exports.localToday = localToday;
const addDays = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
exports.addDays = addDays;
/** from … to (inclusive) of the file dates to take: yesterday and back `lookbackDays`; a full pull goes back to 1 January */
function windowOf(w) {
    const to = (0, exports.addDays)(w.today, -1);
    return { from: w.full ? `${w.today.slice(0, 4)}-01-01` : (0, exports.addDays)(w.today, -Math.max(1, w.lookbackDays)), to };
}
/** a daily production file of the window: an Excel file named like the form, not a lock file, dated inside the window */
function wantedFile(name, win) {
    if (!/\.(xlsx|xlsm|xls)$/i.test(name) || name.startsWith('~$') || (0, naming_1.detectKind)(name) !== 'daily')
        return false;
    const d = (0, daily_1.dateOfDailyName)(name);
    return !!d && d >= win.from && d <= win.to;
}
/** year folders ("2026") outside the years of the window are not opened */
const folderWanted = (name, win) => {
    if (!/^\d{4}$/.test(name.trim()))
        return true;
    const y = +name.trim() > 2500 ? +name.trim() - 543 : +name.trim();
    return y >= +win.from.slice(0, 4) && y <= +win.to.slice(0, 4);
};
exports.folderWanted = folderWanted;
const validRunAt = (s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
exports.validRunAt = validRunAt;
// ---- storage ------------------------------------------------------------------------------------------------------------------------
async function read() {
    const s = (0, secret_1.decryptJson)((await (0, db_1.q1)(`SELECT setting_value FROM SystemSettings WHERE setting_key = @k`, { k: KEY }))?.setting_value);
    return { ...s, cfg: { ...exports.DEFAULT_CONFIG, ...(s?.cfg ?? {}), sources: mergeSources(s?.cfg?.sources) }, seen: s?.seen ?? {} };
}
const mergeSources = (src) => exports.SYNC_PLANTS.map((p) => ({ plant: p, url: src?.find((x) => x.plant === p)?.url ?? '' }));
async function write(v, userId) {
    const keys = Object.keys(v.seen);
    if (keys.length > MAX_SEEN)
        for (const k of keys.slice(0, keys.length - MAX_SEEN))
            delete v.seen[k];
    await (0, db_1.q)(`MERGE SystemSettings AS t USING (SELECT @k AS setting_key) AS s ON t.setting_key = s.setting_key
           WHEN MATCHED THEN UPDATE SET setting_value = @v, updated_by = @u, updated_at = SYSUTCDATETIME()
           WHEN NOT MATCHED THEN INSERT (setting_key, setting_value, updated_by) VALUES (@k, @v, @u);`, { k: KEY, v: db_1.T.text((0, secret_1.encryptJson)(v)), u: db_1.T.uuid(userId) });
}
async function syncState() {
    const s = await read();
    return { configured: (0, source_1.msConfigured)(), connected: !!s.refresh, account: s.account ?? null, name: s.name ?? null, signedAt: s.signedAt ?? null, config: s.cfg, last: s.last ?? null, running };
}
async function saveSyncConfig(cfg, userId) {
    const s = await read();
    const next = {
        enabled: cfg.enabled ?? s.cfg.enabled,
        runAt: cfg.runAt !== undefined ? cfg.runAt : s.cfg.runAt,
        lookbackDays: Math.min(31, Math.max(1, Math.round(cfg.lookbackDays ?? s.cfg.lookbackDays))),
        sources: cfg.sources ? mergeSources(cfg.sources.map((x) => ({ plant: x.plant, url: String(x.url ?? '').trim() }))) : s.cfg.sources,
    };
    if (!(0, exports.validRunAt)(next.runAt))
        throw new Error('เวลาต้องเป็นรูปแบบ HH:mm เช่น 07:30');
    for (const x of next.sources)
        if (x.url && !/^https:\/\/[^\s]+$/i.test(x.url))
            throw new Error(`ลิงก์ของ ${x.plant} ต้องขึ้นต้นด้วย https://`);
    await write({ ...s, cfg: next }, userId);
    return next;
}
/** Called by the Microsoft sign-in callback (state kind "rftsync") */
async function saveSyncSignIn(refresh, accessToken, userId) {
    const s = await read();
    let account, name;
    try {
        if (accessToken) {
            const me = await graph(accessToken, '/me?$select=displayName,mail,userPrincipalName');
            account = me?.mail || me?.userPrincipalName;
            name = me?.displayName;
        }
    }
    catch { /* the name is only shown */ }
    await write({ ...s, refresh, account, name, by: userId, signedAt: new Date().toISOString() }, userId);
}
async function syncDisconnect(userId) {
    const s = await read();
    delete s.refresh;
    delete s.account;
    delete s.name;
    delete s.by;
    delete s.signedAt;
    await write({ ...s, cfg: { ...s.cfg, enabled: false } }, userId);
}
// ---- Microsoft Graph ----------------------------------------------------------------------------------------------------------------
async function graph(token, path, init) {
    const r = await fetch(path.startsWith('https://') ? path : `${GRAPH}${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, ...(init?.headers ?? {}) }, signal: AbortSignal.timeout(60_000) });
    if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        throw new Error(j?.error?.message || `Microsoft Graph ${r.status}`);
    }
    return r.json();
}
const SELECT = '$select=id,name,size,eTag,cTag,lastModifiedDateTime,file,folder,parentReference';
/** Every daily file of the window under a folder link (sub-folders such as year / month are walked, 5 levels deep at most) */
async function listFolder(token, url, win) {
    const root = await graph(token, `/shares/${(0, exports.shareId)(url)}/driveItem?${SELECT}`);
    const asRemote = (it, driveId) => ({ id: it.id, driveId, name: it.name, size: it.size ?? 0, eTag: String(it.eTag ?? it.cTag ?? it.lastModifiedDateTime ?? ''), modified: it.lastModifiedDateTime ?? '' });
    const driveId = root.parentReference?.driveId;
    if (!driveId)
        throw new Error('อ่านโฟลเดอร์ไม่ได้ (ไม่พบ drive) — ใช้ลิงก์ "แชร์" ของโฟลเดอร์ หรือที่อยู่ของโฟลเดอร์ใน SharePoint');
    const out = [];
    let seenFiles = 0, folders = 0;
    if (root.file) {
        seenFiles++;
        if (wantedFile(root.name, win))
            out.push(asRemote(root, driveId));
        return { files: out, seenFiles, folders };
    }
    const queue = [{ id: root.id, depth: 0 }];
    while (queue.length) {
        const cur = queue.shift();
        folders++;
        let next = `/drives/${driveId}/items/${cur.id}/children?$top=200&${SELECT}`;
        while (next) {
            const page = await graph(token, next);
            for (const it of page.value ?? []) {
                if (it.folder) {
                    if (cur.depth < 5 && (0, exports.folderWanted)(it.name, win))
                        queue.push({ id: it.id, depth: cur.depth + 1 });
                }
                else if (it.file) {
                    seenFiles++;
                    if (wantedFile(it.name, win))
                        out.push(asRemote(it, driveId));
                }
            }
            next = page['@odata.nextLink'] ?? null;
        }
    }
    return { files: out, seenFiles, folders };
}
async function download(token, f) {
    if (f.size > MAX_BYTES)
        throw new Error(`ไฟล์ใหญ่เกิน ${MAX_BYTES / 1048576} MB`);
    const r = await fetch(`${GRAPH}/drives/${f.driveId}/items/${f.id}/content`, { headers: { Authorization: `Bearer ${token}` }, redirect: 'follow', signal: AbortSignal.timeout(120_000) });
    if (!r.ok)
        throw new Error(`ดาวน์โหลดไม่สำเร็จ (HTTP ${r.status})`);
    return Buffer.from(await r.arrayBuffer());
}
async function accessToken(s) {
    if (!(0, source_1.msConfigured)())
        throw new Error('ยังไม่ได้ตั้งค่า MS_CLIENT_ID / MS_CLIENT_SECRET บนเซิร์ฟเวอร์ (docs/CONNECTORS.md)');
    if (!s.refresh)
        throw new Error('ยังไม่ได้เข้าสู่ระบบ Microsoft สำหรับดึงไฟล์');
    let tok;
    try {
        tok = await (0, source_1.msToken)({ grant_type: 'refresh_token', refresh_token: s.refresh }, 'offline_access Files.Read.All Sites.Read.All');
    }
    catch (e) {
        throw new Error(`การเข้าสู่ระบบ Microsoft หมดอายุ — เข้าสู่ระบบใหม่ (${e.message})`);
    }
    if (tok.refresh_token && tok.refresh_token !== s.refresh) {
        s.refresh = tok.refresh_token;
        await write(s, null);
    }
    return tok.access_token;
}
/** What a run WOULD take, per folder — nothing is imported (the "ทดสอบลิงก์" button) */
async function testSources(full = false) {
    const s = await read();
    const token = await accessToken(s);
    const win = windowOf({ today: (0, exports.localToday)(), lookbackDays: s.cfg.lookbackDays, full });
    const out = [];
    for (const src of s.cfg.sources) {
        if (!src.url) {
            out.push({ plant: src.plant, ok: false, error: 'ยังไม่ได้ใส่ลิงก์', files: 0, fresh: 0, sample: [] });
            continue;
        }
        try {
            const r = await listFolder(token, src.url, win);
            const fresh = r.files.filter((f) => !s.seen[f.id]);
            out.push({ plant: src.plant, ok: true, error: null, files: r.files.length, fresh: fresh.length, sample: fresh.slice(0, 5).map((f) => f.name), folders: r.folders, scanned: r.seenFiles });
        }
        catch (e) {
            out.push({ plant: src.plant, ok: false, error: e.message, files: 0, fresh: 0, sample: [] });
        }
    }
    return { window: win, sources: out };
}
// ---- writing -----------------------------------------------------------------------------------------------------------------------
/** Appends rows to a sheet as `userId` (the same validation / history as typing in the grid; 500 to a transaction) */
async function appendRows(userId, sheetId, rows) {
    const user = await (0, auth_1.loadAuthUser)(userId);
    if (!user)
        throw new Error('ผู้ที่เข้าสู่ระบบ Microsoft ไว้ถูกปิดการใช้งาน — เข้าสู่ระบบใหม่ด้วยบัญชีที่ใช้งานได้');
    const { sheet } = await (0, permissions_1.requireSheet)(user, sheetId, permissions_1.LV.write);
    const res = { created: 0, errors: [] };
    const one = async (v, n) => {
        try {
            await (0, db_1.withTx)((tx) => (0, rowCreate_1.createRowTx)(tx, user, sheet, sheetId, v, 'connector'));
            res.created++;
        }
        catch (e) {
            if (res.errors.length < 5)
                res.errors.push(`แถวที่ ${n}: ${e.message}`);
        }
    };
    const all = rows.map((r) => r.values);
    const bulk = all.length > 1 && await (0, rowBulk_1.bulkSupported)(sheetId);
    for (let i = 0; i < all.length; i += 500) {
        const batch = all.slice(i, i + 500);
        if (!bulk) {
            for (const [j, v] of batch.entries())
                await one(v, i + j + 1);
            continue;
        }
        try {
            const r = await (0, db_1.withTx)((tx) => (0, rowBulk_1.bulkCreateRowsTx)(tx, user, sheet, sheetId, batch, 'connector'));
            res.created += r.inserted;
            for (const x of r.invalid)
                if (res.errors.length < 5)
                    res.errors.push(`แถวที่ ${i + x.index + 1}: ${x.message}`);
        }
        catch (e) {
            logger_1.logger.warn(`RFT sync: bulk insert failed (${e.message}) — one by one`);
            for (const [j, v] of batch.entries())
                await one(v, i + j + 1);
        }
    }
    (0, socket_1.emitToSheet)(sheetId, 'rows:changed', { sheetId, action: 'import', by: 'rft-sync' });
    return res;
}
// ---- the run -----------------------------------------------------------------------------------------------------------------------
let running = false;
const listeners = [];
/** the report registers here to reload its numbers after new rows came in */
const onSynced = (fn) => { listeners.push(fn); };
exports.onSynced = onSynced;
async function runSync(opts = { trigger: 'manual' }) {
    if (running)
        throw new Error('กำลังดึงข้อมูลอยู่ กรุณารอสักครู่');
    running = true;
    const st = { at: new Date().toISOString(), trigger: opts.trigger, status: 'ok', message: '', files: 0, imported: 0, rows: 0, duplicates: 0, changed: [], errors: [] };
    const s = await read();
    try {
        const token = await accessToken(s);
        if (!s.by)
            throw new Error('ไม่พบผู้ที่เข้าสู่ระบบ Microsoft — เข้าสู่ระบบใหม่');
        const urls = s.cfg.sources.filter((x) => x.url);
        if (!urls.length)
            throw new Error('ยังไม่ได้ใส่ลิงก์โฟลเดอร์ PF1 / PF2');
        const lines = (await (0, registry_1.loadRegistry)()).registry;
        const win = windowOf({ today: (0, exports.localToday)(), lookbackDays: s.cfg.lookbackDays, full: opts.full });
        for (const src of urls) {
            let found;
            try {
                found = await listFolder(token, src.url, win);
            }
            catch (e) {
                st.errors.push(`${src.plant}: ${e.message}`);
                continue;
            }
            for (const f of found.files.sort((a, b) => a.name.localeCompare(b.name))) {
                st.files++;
                const was = s.seen[f.id];
                if (was !== undefined && !opts.force) {
                    if (was !== f.eTag)
                        st.changed.push(`${src.plant} ${f.name}`);
                    continue;
                }
                try {
                    const item = await (0, importPlan_1.planFile)({ name: f.name, buffer: await download(token, f), kindHint: (0, naming_1.detectKind)(f.name) }, lines, s.by);
                    if (item.error || !item.sheetId) {
                        st.errors.push(`${src.plant} ${f.name}: ${item.error ?? 'ไม่พบตารางปลายทาง'}`);
                        continue;
                    }
                    st.duplicates += item.duplicates;
                    const w = item.rows.length ? await appendRows(s.by, item.sheetId, item.rows) : { created: 0, errors: [] };
                    st.rows += w.created;
                    for (const e of w.errors)
                        st.errors.push(`${src.plant} ${f.name}: ${e}`);
                    // marked as taken only when every row went in; a file with a failed row is tried again tomorrow (duplicates are skipped)
                    if (!w.errors.length && w.created === item.rows.length) {
                        s.seen[f.id] = f.eTag;
                        st.imported++;
                    }
                }
                catch (e) {
                    st.errors.push(`${src.plant} ${f.name}: ${e.message}`);
                }
            }
        }
        st.status = st.errors.length ? (st.imported || !st.files ? 'warn' : 'error') : 'ok';
        st.message = `พบไฟล์ ${st.files} · นำเข้า ${st.imported} ไฟล์ (${st.rows.toLocaleString()} แถว)${st.duplicates ? ` · ซ้ำข้าม ${st.duplicates}` : ''}${st.changed.length ? ` · แก้ไขหลังนำเข้า ${st.changed.length} ไฟล์` : ''}${st.errors.length ? ` · ผิดพลาด ${st.errors.length}` : ''}`;
    }
    catch (e) {
        st.status = 'error';
        st.message = e.message;
        st.errors.push(e.message);
    }
    finally {
        running = false;
    }
    st.errors = st.errors.slice(0, 30);
    st.changed = st.changed.slice(0, 30);
    const fresh = await read(); // the settings may have been edited while the run was going
    await write({ ...fresh, seen: { ...fresh.seen, ...s.seen }, refresh: s.refresh ?? fresh.refresh, last: st }, null);
    logger_1.logger.info(`RFT sync (${opts.trigger}): ${st.message}`);
    if (st.rows)
        for (const fn of listeners) {
            try {
                fn();
            }
            catch { /* a listener must not break the run */ }
        }
    return st;
}
/** Scheduler (one server, see services/leader.ts): every minute, start the run when today's time has come and it has not run since */
function startRftSyncScheduler() {
    const tick = async () => {
        try {
            const s = await read();
            if (!s.cfg.enabled || !s.refresh || !s.cfg.sources.some((x) => x.url))
                return;
            if ((0, runner_1.dailyDue)(s.cfg.runAt, s.last?.at ?? null))
                await runSync({ trigger: 'schedule' });
        }
        catch (e) {
            logger_1.logger.warn(`RFT sync scheduler: ${e.message}`);
        }
    };
    const t = setInterval(() => void tick(), 60_000);
    return () => clearInterval(t);
}
//# sourceMappingURL=sync.js.map