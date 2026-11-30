"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.workspaceProxy = exports.proxyDeps = exports.PROXY_TTL_S = exports.PROXY_COOKIE = void 0;
exports.proxyTargets = proxyTargets;
exports.attachWorkspaceProxyUpgrade = attachWorkspaceProxyUpgrade;
const http_1 = __importDefault(require("http"));
const https_1 = __importDefault(require("https"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const env_1 = require("../../config/env");
const auth_1 = require("../../middleware/auth");
const logger_1 = require("../../shared/logger");
/**
 * Workspace: ส่งต่อระบบภายใน (http ในวง LAN) ให้เปิดผ่าน DocHUB เป็น https ใต้ /x/<slug>/
 *   - หน้า https ฝังหน้า http ไม่ได้ (mixed content) และเบราว์เซอร์ข้างนอกเข้าวง LAN ไม่ได้ → DocHUB เป็นตัวกลางให้
 *   - เปิดได้เฉพาะคนที่เข้าสู่ระบบ DocHUB: Workspace ขอ cookie `dh_ws` (path /x) จาก POST /api/workspace/proxy-session
 *   - ปลายทางกำหนดใน .env เท่านั้น (WORKSPACE_APPS) — ผู้ใช้ส่งต่อไปที่อื่นไม่ได้
 *   - ระบบปลายทางต้องเรียกไฟล์/API แบบ path สัมพัทธ์ (ไม่ขึ้นต้นด้วย /) จึงจะทำงานใต้ /x/<slug>/ ได้ (docs/WORKSPACE.md)
 */
exports.PROXY_COOKIE = 'dh_ws';
exports.PROXY_TTL_S = 12 * 3600;
let cached = null;
/** WORKSPACE_APPS="autoweight=http://172.48.0.116:3000|AutoWeight;pfcm=http://172.48.0.116:5175|PFCM" */
function proxyTargets() {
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
/** แยกไว้ให้เทสต์แทนได้ (ไม่ต้องมีฐานข้อมูล) */
exports.proxyDeps = { userActive: async (id) => !!(await (0, auth_1.loadAuthUser)(id)) };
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
function forwardHeaders(req, t, proto) {
    const h = { ...req.headers, host: t.url.host };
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
const workspaceProxy = (req, res, next) => {
    const m = match(req.url);
    if (!m)
        return next();
    if (!m.target) {
        res.status(404).type('html').send(page('ไม่พบระบบนี้', `ยังไม่ได้ตั้งค่าระบบ "${m.slug}" ใน WORKSPACE_APPS ของเครื่อง DocHUB`));
        return;
    }
    const t = m.target;
    if (m.rest === null) {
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
            path: t.url.pathname.replace(/\/$/, '') + m.rest, headers: forwardHeaders(req, t, req.protocol), timeout: 120_000,
        }, (pres) => {
            const h = { ...pres.headers };
            if (h.location)
                h.location = rewriteLocation(String(h.location), t);
            if (h['set-cookie'])
                h['set-cookie'] = h['set-cookie'].map((c) => c.replace(/;\s*domain=[^;]*/i, '').replace(/;\s*path=\/?/i, `; Path=/x/${t.slug}/`));
            res.writeHead(pres.statusCode ?? 502, pres.statusMessage, h);
            pres.pipe(res);
        });
        preq.on('timeout', () => preq.destroy(new Error('หมดเวลารอ')));
        preq.on('error', (e) => {
            logger_1.logger.warn(`workspace proxy ${t.slug}${m.rest}: ${e.message}`);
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
        const m = match(req.url);
        if (!m)
            return; // ไม่ใช่ของเรา (socket.io / AI live จัดการเอง)
        socket.on('error', () => socket.destroy());
        void authorized(req).then((ok) => {
            const t = m.target;
            if (!ok || !t || m.rest === null) {
                socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
                socket.destroy();
                return;
            }
            const mod = t.url.protocol === 'https:' ? https_1.default : http_1.default;
            const proto = String(req.headers['x-forwarded-proto'] ?? 'http').split(',')[0].trim();
            const preq = mod.request({ hostname: t.url.hostname, port: t.url.port || undefined, method: req.method, path: t.url.pathname.replace(/\/$/, '') + m.rest, headers: forwardHeaders(req, t, proto) });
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
        }).catch(() => socket.destroy());
    });
}
//# sourceMappingURL=proxy.js.map