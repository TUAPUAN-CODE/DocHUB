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
            res.writeHead(200, { 'content-type': 'application/json' });
            res.end(JSON.stringify({ method: req.method, url: req.url, cookie: req.headers.cookie ?? null, auth: req.headers.authorization ?? null, prefix: req.headers['x-forwarded-prefix'] ?? null, body }));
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
//# sourceMappingURL=proxy.test.js.map