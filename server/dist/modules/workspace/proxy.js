"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.workspaceProxy = exports.proxyDeps = exports.slugOfHost = exports.PROXY_TTL_S = exports.PROXY_COOKIE = void 0;
exports.proxyTargets = proxyTargets;
exports.isProxiedLink = isProxiedLink;
exports.setAppTargets = setAppTargets;
exports.refreshAppTargets = refreshAppTargets;
exports.proxiedPath = proxiedPath;
exports.cleanResponseHeaders = cleanResponseHeaders;
exports.attachWorkspaceProxyUpgrade = attachWorkspaceProxyUpgrade;
const http_1 = __importDefault(require("http"));
const https_1 = __importDefault(require("https"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const env_1 = require("../../config/env");
const db_1 = require("../../config/db");
const auth_1 = require("../../middleware/auth");
const logger_1 = require("../../shared/logger");
/**
 * Workspace: ส่งต่อระบบภายใน (http ในวง LAN) ให้เปิดผ่าน DocHUB เป็น https ใต้ /x/<slug>/
 *   - หน้า https ฝังหน้า http ไม่ได้ (mixed content) และเบราว์เซอร์ข้างนอกเข้าวง LAN ไม่ได้ → DocHUB เป็นตัวกลางให้
 *   - เปิดได้เฉพาะคนที่เข้าสู่ระบบ DocHUB: Workspace ขอ cookie `dh_ws` (path /x) จาก POST /api/workspace/proxy-session
 *   - ปลายทาง = WORKSPACE_APPS ใน .env + แอปลิงก์เว็บที่ Admin เพิ่มในหน้า Application: ลิงก์ http://, https://<IP> (ใบรับรองของตัวเอง)
 *     และลิงก์ที่ตั้ง "ผ่าน DocHUB" (open_mode = proxy) — slug = host-port เช่น 172-48-0-116-3000 (https ต่อท้าย -https)
 *     ผู้ใช้ทั่วไปส่งต่อไปที่อื่นไม่ได้ · ระบบที่ส่งต่อทำงานบนโดเมนเดียวกับ DocHUB — ใส่เฉพาะระบบของบริษัทที่ไว้ใจ
 *   - ระบบปลายทางต้องเรียกไฟล์/API แบบ path สัมพัทธ์ (ไม่ขึ้นต้นด้วย /) จึงจะทำงานใต้ /x/<slug>/ ได้ (docs/WORKSPACE.md)
 */
exports.PROXY_COOKIE = 'dh_ws';
exports.PROXY_TTL_S = 12 * 3600;
let cached = null;
/** ลิงก์ http:// ของแอปที่ Admin เพิ่ม (ตาราง Apps) — อัปเดตทุกครั้งที่อ่านรายการแอป และทุก 60 วินาที */
let appTargets = [];
/** ปลายทางทั้งหมด: WORKSPACE_APPS ก่อน แล้วตามด้วยแอปลิงก์ http (host:port เดียวกันใช้ slug ของ .env) */
function proxyTargets() {
    const own = envTargets();
    const origins = new Set(own.map((t) => t.url.origin));
    return [...own, ...appTargets.filter((t) => !origins.has(t.url.origin))];
}
/** 172.48.0.116:3000 → 172-48-0-116-3000 · https://172.48.9.15 → 172-48-9-15-https */
const slugOfHost = (u) => (u.host.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 52) + (u.protocol === 'https:' ? '-https' : ''));
exports.slugOfHost = slugOfHost;
const isIpHost = (h) => /^\d{1,3}(\.\d{1,3}){3}$/.test(h) || h.startsWith('[');
/** แอปลิงก์นี้ DocHUB ส่งต่อให้ไหม: http:// ทุกตัว · https://<IP> (ใบรับรองของตัวเอง) · ลิงก์ที่ตั้ง "ผ่าน DocHUB" — ยกเว้นตั้ง "แสดงตรงกลาง" (iframe ตรง) */
function isProxiedLink(r) {
    if (r.kind !== 'url' || !r.url)
        return false;
    let u;
    try {
        u = new URL(r.url);
    }
    catch {
        return false;
    }
    if (r.open_mode === 'proxy')
        return u.protocol === 'http:' || u.protocol === 'https:';
    if (r.open_mode === 'embed')
        return u.protocol === 'http:';
    return u.protocol === 'http:' || (u.protocol === 'https:' && isIpHost(u.hostname));
}
/** แอปลิงก์เว็บที่ส่งต่อได้ → ปลายทาง (ต่อ scheme+host:port หนึ่งตัว) */
function setAppTargets(rows) {
    const seen = new Map();
    for (const r of rows) {
        if (!isProxiedLink(r))
            continue;
        const origin = new URL(new URL(r.url).origin);
        if (!seen.has(origin.origin))
            seen.set(origin.origin, { slug: (0, exports.slugOfHost)(origin), name: r.app_name?.trim() || origin.host, url: origin, insecure: origin.protocol === 'https:' });
    }
    appTargets = [...seen.values()];
}
/** อ่านลิงก์ของแอปจากฐานข้อมูลใหม่ (ตัวส่งต่อของ worker อื่นใน PM2 / แอปที่เพิ่งเพิ่ม) */
exports.proxyDeps = {
    userActive: async (id) => !!(await (0, auth_1.loadAuthUser)(id)),
    loadAppRows: async () => (await (0, db_1.q)(`SELECT kind, url, app_name, open_mode FROM Apps WHERE kind = N'url' AND (url LIKE N'http://%' OR url LIKE N'https://%')`)),
};
let lastLoad = 0;
async function refreshAppTargets(force = false) {
    if (!force && Date.now() - lastLoad < 5_000)
        return; // ลิงก์ที่ไม่มีอยู่จริงถูกเรียกรัวๆ ไม่ต้องอ่านฐานข้อมูลทุกครั้ง
    lastLoad = Date.now();
    try {
        setAppTargets(await exports.proxyDeps.loadAppRows());
    }
    catch (e) {
        logger_1.logger.warn(`workspace proxy: อ่านแอปลิงก์เว็บไม่ได้ ${e.message}`);
    }
}
setInterval(() => void refreshAppTargets(true), 60_000).unref();
/** ลิงก์ของแอป → ที่อยู่ใต้ /x/<slug>/ (null = ไม่ได้ส่งต่อ) */
function proxiedPath(raw) {
    if (!raw || !/^https?:\/\//i.test(raw))
        return null;
    let u;
    try {
        u = new URL(raw);
    }
    catch {
        return null;
    }
    const t = proxyTargets().find((x) => x.url.origin === u.origin && u.pathname.startsWith(x.url.pathname.replace(/\/?$/, '/')));
    if (!t)
        return null;
    const base = t.url.pathname.replace(/\/$/, '');
    return `/x/${t.slug}${u.pathname.slice(base.length) || '/'}${u.search}${u.hash}`;
}
/** WORKSPACE_APPS="autoweight=http://172.48.0.116:3000|AutoWeight;pfcm=http://172.48.0.116:5175|PFCM" */
function envTargets() {
    const raw = env_1.env.workspaceApps;
    if (cached && cached.raw === raw)
        return cached.list;
    const list = [];
    for (const part of raw.split(/[;\n]/)) {
        const m = part.trim().match(/^([a-z0-9-]{1,40})\s*=\s*(https?:\/\/[^|\s]+)\s*(?:\|\s*(.+))?$/i);
        if (!m) {
            if (part.trim())
                logger_1.logger.warn(`WORKSPACE_APPS: ข้าม "${part.trim()}" (รูปแบบ slug=http://host:port|ชื่อ)`);
            continue;
        }
        try {
            list.push({ slug: m[1].toLowerCase(), url: new URL(m[2]), name: (m[3] ?? m[1]).trim() });
        }
        catch {
            logger_1.logger.warn(`WORKSPACE_APPS: URL ไม่ถูกต้อง "${m[2]}"`);
        }
    }
    cached = { raw, list };
    return list;
}
function readCookie(header, name) {
    for (const p of (header ?? '').split(';')) {
        const i = p.indexOf('=');
        if (i > 0 && p.slice(0, i).trim() === name) {
            try {
                return decodeURIComponent(p.slice(i + 1).trim());
            }
            catch {
                return null;
            }
        }
    }
    return null;
}
/** cookie ของ DocHUB เองไม่ส่งต่อให้ระบบปลายทาง */
function stripOwnCookies(header) {
    const kept = (header ?? '').split(';').map((s) => s.trim()).filter((s) => s && !s.startsWith(`${exports.PROXY_COOKIE}=`) && !s.startsWith('dsp_'));
    return kept.length ? kept.join('; ') : undefined;
}
async function authorized(req) {
    const tok = readCookie(req.headers.cookie, exports.PROXY_COOKIE);
    if (!tok)
        return false;
    try {
        const t = jsonwebtoken_1.default.verify(tok, env_1.env.jwt.secret);
        if (t?.k !== 'ws' || !t.sub)
            return false;
        return await exports.proxyDeps.userActive(String(t.sub)); // บัญชีที่ถูกปิดใช้งานเปิดไม่ได้ทันที (cache 30 วิ)
    }
    catch {
        return false;
    }
}
/** /x/<slug>/rest?q → เป้าหมาย + path ที่เหลือ */
function match(url) {
    const u = url ?? '';
    if (!u.startsWith('/x/'))
        return null;
    const q = u.indexOf('?');
    const path = q < 0 ? u : u.slice(0, q), search = q < 0 ? '' : u.slice(q);
    const m = /^\/x\/([A-Za-z0-9-]+)(\/.*)?$/.exec(path);
    if (!m)
        return null;
    const slug = m[1].toLowerCase();
    return { target: proxyTargets().find((t) => t.slug === slug) ?? null, slug, rest: m[2] ? m[2] + search : null };
}
const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const page = (title, text) => `<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:Prompt,'Leelawadee UI',system-ui,sans-serif;background:#F1F4FB;color:#1B2333}
div{max-width:440px;margin:24px;padding:28px;background:#fff;border:1px solid #E3E8F2;border-radius:16px;text-align:center}h1{font-size:18px;margin:0 0 8px}p{color:#6B7489;line-height:1.6;margin:0}</style>
</head><body><div><h1>${esc(title)}</h1><p>${esc(text)}</p></div></body></html>`;
/** ที่อยู่ redirect ของปลายทาง → ให้อยู่ใต้ /x/<slug>/ ต่อ */
function rewriteLocation(loc, t) {
    const prefix = `/x/${t.slug}`, base = t.url.pathname.replace(/\/$/, '');
    try {
        const u = new URL(loc, t.url);
        if (u.origin !== t.url.origin)
            return loc; // ไปเว็บอื่น ปล่อยไป
        const p = base && u.pathname.startsWith(base) ? u.pathname.slice(base.length) || '/' : u.pathname;
        return prefix + p + u.search + u.hash;
    }
    catch {
        return loc;
    }
}
function rewriteReferer(ref, t) {
    try {
        const u = new URL(ref), prefix = `/x/${t.slug}`;
        if (!u.pathname.startsWith(prefix + '/'))
            return t.url.origin + '/';
        return t.url.origin + t.url.pathname.replace(/\/$/, '') + u.pathname.slice(prefix.length) + u.search;
    }
    catch {
        return t.url.origin + '/';
    }
}
/** หัวตอบกลับที่ห้ามฝัง / ผูกกับโดเมนของปลายทาง ไม่ส่งต่อ (DocHUB ฝังระบบที่ Admin เพิ่มเอง และตั้ง HSTS ของตัวเอง) */
function cleanResponseHeaders(src, t) {
    const h = { ...src };
    delete h['x-frame-options'];
    delete h['strict-transport-security'];
    for (const k of ['content-security-policy', 'content-security-policy-report-only']) {
        if (!h[k])
            continue;
        const v = String(h[k]).split(';').map((s) => s.trim()).filter((s) => s && !/^frame-ancestors\b/i.test(s)).join('; ');
        if (v)
            h[k] = v;
        else
            delete h[k];
    }
    if (h.location)
        h.location = rewriteLocation(String(h.location), t);
    if (h['set-cookie'])
        h['set-cookie'] = h['set-cookie'].map((c) => c.replace(/;\s*domain=[^;]*/i, '').replace(/;\s*path=\/?/i, `; Path=/x/${t.slug}/`));
    return h;
}
function forwardHeaders(req, t, proto) {
    const h = { ...req.headers, host: t.url.host };
    // ปลายทางเห็นเหมือนเปิดจากตัวเอง (ตรวจ CORS / CSRF / Socket.IO origin ผ่าน)
    if (req.headers.origin)
        h.origin = t.url.origin;
    if (req.headers.referer)
        h.referer = rewriteReferer(String(req.headers.referer), t);
    const ck = stripOwnCookies(req.headers.cookie);
    if (ck)
        h.cookie = ck;
    else
        delete h.cookie;
    delete h.authorization; // token ของ DocHUB ไม่ส่งต่อ
    const ip = req.socket.remoteAddress ?? '';
    h['x-forwarded-for'] = req.headers['x-forwarded-for'] ? `${req.headers['x-forwarded-for']}, ${ip}` : ip;
    h['x-forwarded-proto'] = proto;
    h['x-forwarded-host'] = req.headers.host ?? '';
    h['x-forwarded-prefix'] = `/x/${t.slug}`;
    return h;
}
/** วางก่อน express.json(): ต้องส่งต่อ body ดิบ (ไฟล์อัปโหลด / JSON) */
const workspaceProxy = async (req, res, next) => {
    let m = match(req.url);
    if (!m)
        return next();
    if (!m.target) {
        await refreshAppTargets();
        m = match(req.url);
    } // แอปที่เพิ่งเพิ่ม (หรือเพิ่มจาก worker อื่น)
    if (!m.target) {
        res.status(404).type('html').send(page('ไม่พบระบบนี้', `ไม่มีแอปลิงก์ http ของ "${m.slug}" ในหน้า Application และไม่ได้ตั้งใน WORKSPACE_APPS ของเครื่อง DocHUB`));
        return;
    }
    const t = m.target, rest = m.rest;
    if (rest === null) {
        res.redirect(302, `/x/${t.slug}/${req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : ''}`);
        return;
    }
    void authorized(req).then((ok) => {
        if (!ok) {
            res.status(401).type('html').send(page('ต้องเข้าสู่ระบบ DocHUB ก่อน', `เปิด ${t.name} จาก Workspace ของ DocHUB (เมนู Application → Workspace) ระบบจะให้สิทธิ์เข้าให้เอง`));
            return;
        }
        const mod = t.url.protocol === 'https:' ? https_1.default : http_1.default;
        const preq = mod.request({
            protocol: t.url.protocol, hostname: t.url.hostname, port: t.url.port || undefined, method: req.method,
            path: t.url.pathname.replace(/\/$/, '') + rest, headers: forwardHeaders(req, t, req.protocol), timeout: 120_000,
            ...(t.insecure ? { rejectUnauthorized: false } : {}),
        }, (pres) => {
            res.writeHead(pres.statusCode ?? 502, pres.statusMessage, cleanResponseHeaders(pres.headers, t));
            pres.pipe(res);
        });
        preq.on('timeout', () => preq.destroy(new Error('หมดเวลารอ')));
        preq.on('error', (e) => {
            logger_1.logger.warn(`workspace proxy ${t.slug}${rest}: ${e.message}`);
            if (!res.headersSent)
                res.status(502).type('html').send(page(`ติดต่อ ${t.name} ไม่ได้`, `${t.url.host} ไม่ตอบ (${e.message}) — ตรวจว่าเครื่องนั้นเปิดอยู่ และเครื่อง DocHUB มองเห็นในวง LAN`));
            else
                res.destroy();
        });
        req.pipe(preq);
    }).catch(next);
};
exports.workspaceProxy = workspaceProxy;
/** WebSocket (เช่น Socket.IO ของระบบปลายทาง) ใต้ /x/<slug>/ */
function attachWorkspaceProxyUpgrade(server) {
    server.on('upgrade', (req, socket, head) => {
        if (!match(req.url))
            return; // ไม่ใช่ของเรา (socket.io / AI live จัดการเอง)
        socket.on('error', () => socket.destroy());
        void (async () => {
            let m = match(req.url);
            if (!m.target) {
                await refreshAppTargets();
                m = match(req.url);
            }
            const ok = await authorized(req);
            const t = m.target;
            if (!ok || !t || m.rest === null) {
                socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
                socket.destroy();
                return;
            }
            const mod = t.url.protocol === 'https:' ? https_1.default : http_1.default;
            const proto = String(req.headers['x-forwarded-proto'] ?? 'http').split(',')[0].trim();
            const preq = mod.request({ hostname: t.url.hostname, port: t.url.port || undefined, method: req.method, path: t.url.pathname.replace(/\/$/, '') + m.rest, headers: forwardHeaders(req, t, proto), ...(t.insecure ? { rejectUnauthorized: false } : {}) });
            preq.on('upgrade', (pres, psock, phead) => {
                let out = `HTTP/1.1 ${pres.statusCode ?? 101} ${pres.statusMessage ?? 'Switching Protocols'}\r\n`;
                for (let i = 0; i < pres.rawHeaders.length; i += 2)
                    out += `${pres.rawHeaders[i]}: ${pres.rawHeaders[i + 1]}\r\n`;
                socket.write(out + '\r\n');
                if (phead?.length)
                    socket.write(phead);
                if (head?.length)
                    psock.write(head);
                psock.on('error', () => socket.destroy());
                socket.on('close', () => psock.destroy());
                psock.pipe(socket);
                socket.pipe(psock);
            });
            preq.on('response', (pres) => { socket.write(`HTTP/1.1 ${pres.statusCode} ${pres.statusMessage}\r\n\r\n`); socket.destroy(); pres.resume(); });
            preq.on('error', () => socket.destroy());
            preq.end();
        })().catch(() => socket.destroy());
    });
}
//# sourceMappingURL=proxy.js.map