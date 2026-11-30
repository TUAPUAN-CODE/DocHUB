"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = __importDefault(require("node:test"));
const strict_1 = __importDefault(require("node:assert/strict"));
const http_1 = __importDefault(require("http"));
const express_1 = __importDefault(require("express"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const env_1 = require("../../config/env");
const proxy_1 = require("./proxy");
/** ระบบปลายทางจำลอง: ตอบ path / cookie / body ที่ได้รับ, /redir ตอบ redirect + Set-Cookie */
function upstream() {
    return http_1.default.createServer((req, res) => {
        let body = '';
        req.on('data', (c) => { body += c; });
        req.on('end', () => {
            if (req.url === '/redir') {
                res.writeHead(302, { location: '/login?x=1', 'set-cookie': ['sid=1; Path=/; HttpOnly'] });
                res.end();
                return;
            }
            res.writeHead(200, { 'content-type': 'application/json', 'x-frame-options': 'DENY', 'strict-transport-security': 'max-age=63072000; includeSubDomains; preload',
                'content-security-policy': "default-src 'self'; frame-ancestors 'none'; connect-src 'self' ws:" });
            res.end(JSON.stringify({ method: req.method, url: req.url, cookie: req.headers.cookie ?? null, auth: req.headers.authorization ?? null, prefix: req.headers['x-forwarded-prefix'] ?? null,
                origin: req.headers.origin ?? null, referer: req.headers.referer ?? null, body }));
        });
    });
}
const listen = (s) => new Promise((r) => s.listen(0, '127.0.0.1', () => r(s.address().port)));
function call(port, path, opts = {}) {
    return new Promise((resolve, reject) => {
        const req = http_1.default.request({ host: '127.0.0.1', port, path, method: opts.method ?? 'GET', headers: { ...(opts.cookie ? { cookie: opts.cookie } : {}), ...(opts.headers ?? {}) } }, (res) => {
            let b = '';
            res.on('data', (c) => { b += c; });
            res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: b }));
        });
        req.on('error', reject);
        if (opts.body)
            req.write(opts.body);
        req.end();
    });
}
(0, node_test_1.default)('workspace proxy: ต้องมีสิทธิ์, ส่งต่อ path/body, ไม่ส่ง cookie/token ของ DocHUB, แก้ redirect/cookie path', async () => {
    const up = upstream();
    const upPort = await listen(up);
    env_1.env.workspaceApps = `demo=http://127.0.0.1:${upPort}|Demo`;
    proxy_1.proxyDeps.userActive = async () => true;
    proxy_1.proxyDeps.loadAppRows = async () => [];
    (0, proxy_1.setAppTargets)([]);
    const app = (0, express_1.default)();
    app.use(proxy_1.workspaceProxy);
    app.use(express_1.default.json());
    app.use((_req, res) => { res.status(418).end('not proxied'); });
    const srv = http_1.default.createServer(app);
    const port = await listen(srv);
    const tok = jsonwebtoken_1.default.sign({ sub: '00000000-0000-0000-0000-000000000001', k: 'ws' }, env_1.env.jwt.secret, { expiresIn: 60 });
    const cookie = `${proxy_1.PROXY_COOKIE}=${tok}; dsp_rt=secret; theme=dark`;
    try {
        strict_1.default.equal((await call(port, '/x/demo/hello')).status, 401, 'ไม่มี cookie = 401');
        strict_1.default.equal((await call(port, '/x/demo/hello', { cookie: `${proxy_1.PROXY_COOKIE}=${jsonwebtoken_1.default.sign({ sub: 'u', k: 'live' }, env_1.env.jwt.secret)}` })).status, 401, 'token ชนิดอื่นใช้ไม่ได้');
        strict_1.default.equal((await call(port, '/x/nope/hello', { cookie })).status, 404, 'ระบบที่ไม่ได้ตั้งไว้ = 404');
        const slash = await call(port, '/x/demo?a=1', { cookie });
        strict_1.default.equal(slash.status, 302);
        strict_1.default.equal(slash.headers.location, '/x/demo/?a=1');
        strict_1.default.equal((await call(port, '/other')).status, 418, 'path อื่นไม่ถูกส่งต่อ');
        const g = await call(port, '/x/demo/api/items?q=%E0%B8%81', { cookie, headers: { authorization: 'Bearer dochub-token' } });
        strict_1.default.equal(g.status, 200);
        const gj = JSON.parse(g.body);
        strict_1.default.equal(gj.url, '/api/items?q=%E0%B8%81');
        strict_1.default.equal(gj.cookie, 'theme=dark', 'cookie ของ DocHUB (dh_ws, dsp_rt) ไม่ถูกส่งต่อ');
        strict_1.default.equal(gj.auth, null, 'token ของ DocHUB ไม่ถูกส่งต่อ');
        strict_1.default.equal(gj.prefix, '/x/demo');
        strict_1.default.equal(g.headers['x-frame-options'], undefined, 'หัวห้ามฝังไม่ถูกส่งต่อ');
        strict_1.default.equal(g.headers['strict-transport-security'], undefined, 'HSTS ของปลายทางไม่ผูกกับโดเมน DocHUB');
        strict_1.default.equal(g.headers['content-security-policy'], "default-src 'self'; connect-src 'self' ws:");
        const o = JSON.parse((await call(port, '/x/demo/api/save', { cookie, headers: { origin: 'https://dochub.example', referer: 'https://dochub.example/x/demo/history.html?a=1' } })).body);
        strict_1.default.equal(o.origin, `http://127.0.0.1:${upPort}`, 'ปลายทางเห็น origin ของตัวเอง (CORS / Socket.IO)');
        strict_1.default.equal(o.referer, `http://127.0.0.1:${upPort}/history.html?a=1`);
        const p = await call(port, '/x/demo/api/save', { cookie, method: 'POST', body: '{"w":73.2}', headers: { 'content-type': 'application/json' } });
        strict_1.default.deepEqual(JSON.parse(p.body).body, '{"w":73.2}', 'body ดิบถูกส่งต่อ (ก่อน express.json)');
        const r = await call(port, '/x/demo/redir', { cookie });
        strict_1.default.equal(r.status, 302);
        strict_1.default.equal(r.headers.location, '/x/demo/login?x=1');
        strict_1.default.match(String(r.headers['set-cookie']), /Path=\/x\/demo\//);
    }
    finally {
        srv.close();
        up.close();
    }
});
(0, node_test_1.default)('workspace proxy: ลิงก์ http ที่ Admin เพิ่มเป็นแอป ส่งต่อได้เองทาง /x/<host-port>/ (ไม่ต้องตั้ง .env)', async () => {
    const up = upstream();
    const upPort = await listen(up);
    env_1.env.workspaceApps = '';
    proxy_1.proxyDeps.userActive = async () => true;
    let rows = [];
    proxy_1.proxyDeps.loadAppRows = async () => rows;
    (0, proxy_1.setAppTargets)([{ kind: 'url', url: 'https://github.com/x', app_name: 'GitHub' }, { kind: 'file', url: null }]);
    strict_1.default.equal((0, proxy_1.proxyTargets)().length, 0, 'https / ไฟล์ ไม่ถูกส่งต่อ');
    const app = (0, express_1.default)();
    app.use(proxy_1.workspaceProxy);
    const srv = http_1.default.createServer(app);
    const port = await listen(srv);
    const slug = `127-0-0-1-${upPort}`;
    const cookie = `${proxy_1.PROXY_COOKIE}=${jsonwebtoken_1.default.sign({ sub: '00000000-0000-0000-0000-000000000001', k: 'ws' }, env_1.env.jwt.secret, { expiresIn: 60 })}`;
    try {
        strict_1.default.equal((await call(port, `/x/${slug}/history.html`, { cookie })).status, 404, 'ยังไม่มีแอปลิงก์นี้');
        // เพิ่มแอปจาก worker อื่น: ตัวส่งต่ออ่านฐานข้อมูลใหม่เมื่อเจอ slug ที่ไม่รู้จัก (เว้น 5 วินาทีระหว่างการอ่าน)
        rows = [{ kind: 'url', url: `http://127.0.0.1:${upPort}/history.html?scale=1`, app_name: 'Weight Checker' }];
        (0, proxy_1.setAppTargets)(await proxy_1.proxyDeps.loadAppRows());
        strict_1.default.equal((0, proxy_1.proxiedPath)(`http://127.0.0.1:${upPort}/history.html?scale=1#top`), `/x/${slug}/history.html?scale=1#top`);
        strict_1.default.equal((0, proxy_1.proxiedPath)(`http://127.0.0.1:${upPort}`), `/x/${slug}/`);
        strict_1.default.equal((0, proxy_1.proxiedPath)('http://10.0.0.9:3000/'), null, 'host ที่ไม่มีในแอป ไม่ส่งต่อ');
        const g = await call(port, `/x/${slug}/api/items?id=1`, { cookie });
        strict_1.default.equal(g.status, 200);
        strict_1.default.equal(JSON.parse(g.body).url, '/api/items?id=1');
        strict_1.default.equal((await call(port, `/x/${slug}/api/items`)).status, 401, 'ยังต้องมี cookie ของ DocHUB');
        // host เดียวกับ WORKSPACE_APPS → ใช้ slug ของ .env
        env_1.env.workspaceApps = `aw=http://127.0.0.1:${upPort}|AutoWeight`;
        strict_1.default.equal((0, proxy_1.proxiedPath)(`http://127.0.0.1:${upPort}/dashboard.html`), '/x/aw/dashboard.html');
        strict_1.default.equal((0, proxy_1.proxyTargets)().length, 1);
    }
    finally {
        srv.close();
        up.close();
        env_1.env.workspaceApps = '';
        (0, proxy_1.setAppTargets)([]);
    }
});
(0, node_test_1.default)('workspace proxy: ลิงก์ไหนส่งต่อผ่าน DocHUB', () => {
    const L = (url, open_mode = null) => (0, proxy_1.isProxiedLink)({ kind: 'url', url, open_mode });
    strict_1.default.equal(L('http://pfcm.example.local/'), true, 'http ทุกตัว');
    strict_1.default.equal(L('https://172.48.9.15/'), true, 'https บน IP (ใบรับรองของตัวเอง)');
    strict_1.default.equal(L('https://gmp.example.ts.net/retort.html'), false, 'https ชื่อโดเมน: ไม่ส่งต่อเอง');
    strict_1.default.equal(L('https://gmp.example.ts.net/retort.html', 'proxy'), true, 'ตั้ง "ผ่าน DocHUB"');
    strict_1.default.equal(L('https://172.48.9.15/', 'embed'), false, 'ตั้ง "แสดงตรงกลาง" = iframe ตรง');
    strict_1.default.equal(L('http://10.0.0.1/', 'embed'), true, 'http ฝังตรงไม่ได้อยู่แล้ว');
    strict_1.default.equal((0, proxy_1.isProxiedLink)({ kind: 'file', url: 'http://x/' }), false);
    strict_1.default.equal((0, proxy_1.slugOfHost)(new URL('https://172.48.9.15/')), '172-48-9-15-https');
    strict_1.default.equal((0, proxy_1.slugOfHost)(new URL('http://172.48.9.15/')), '172-48-9-15');
    (0, proxy_1.setAppTargets)([{ kind: 'url', url: 'https://172.48.9.15/', app_name: 'Retort' }, { kind: 'url', url: 'https://gmp.example.ts.net/retort.html', open_mode: 'proxy' }, { kind: 'url', url: 'https://github.com/' }]);
    const ts = (0, proxy_1.proxyTargets)();
    strict_1.default.deepEqual(ts.map((t) => [t.slug, !!t.insecure]), [['172-48-9-15-https', true], ['gmp-example-ts-net-https', true]]);
    strict_1.default.equal((0, proxy_1.proxiedPath)('https://gmp.example.ts.net/retort.html?l=2'), '/x/gmp-example-ts-net-https/retort.html?l=2');
    strict_1.default.equal((0, proxy_1.proxiedPath)('https://github.com/'), null);
    const h = (0, proxy_1.cleanResponseHeaders)({ 'x-frame-options': 'SAMEORIGIN', 'content-security-policy': "frame-ancestors 'self'", location: 'https://172.48.9.15/login' }, ts[0]);
    strict_1.default.equal(h['content-security-policy'], undefined);
    strict_1.default.equal(h.location, '/x/172-48-9-15-https/login');
    (0, proxy_1.setAppTargets)([]);
});
//# sourceMappingURL=proxy.test.js.map