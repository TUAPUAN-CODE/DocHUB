import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import type { AddressInfo } from 'net';
import express from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env';
import { cleanResponseHeaders, isProxiedLink, PROXY_COOKIE, proxiedPath, proxyDeps, proxyTargets, setAppTargets, slugOfHost, workspaceProxy } from './proxy';

/** ระบบปลายทางจำลอง: ตอบ path / cookie / body ที่ได้รับ, /redir ตอบ redirect + Set-Cookie */
function upstream() {
  return http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      if (req.url === '/redir') { res.writeHead(302, { location: '/login?x=1', 'set-cookie': ['sid=1; Path=/; HttpOnly'] }); res.end(); return; }
      res.writeHead(200, { 'content-type': 'application/json', 'x-frame-options': 'DENY', 'strict-transport-security': 'max-age=63072000; includeSubDomains; preload',
        'content-security-policy': "default-src 'self'; frame-ancestors 'none'; connect-src 'self' ws:" });
      res.end(JSON.stringify({ method: req.method, url: req.url, cookie: req.headers.cookie ?? null, auth: req.headers.authorization ?? null, prefix: req.headers['x-forwarded-prefix'] ?? null,
        origin: req.headers.origin ?? null, referer: req.headers.referer ?? null, body }));
    });
  });
}
const listen = (s: http.Server) => new Promise<number>((r) => s.listen(0, '127.0.0.1', () => r((s.address() as AddressInfo).port)));
function call(port: number, path: string, opts: { method?: string; cookie?: string; body?: string; headers?: Record<string, string> } = {}) {
  return new Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }>((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path, method: opts.method ?? 'GET', headers: { ...(opts.cookie ? { cookie: opts.cookie } : {}), ...(opts.headers ?? {}) } }, (res) => {
      let b = ''; res.on('data', (c) => { b += c; }); res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: b }));
    });
    req.on('error', reject);
    if (opts.body) req.write(opts.body);
    req.end();
  });
}

test('workspace proxy: ต้องมีสิทธิ์, ส่งต่อ path/body, ไม่ส่ง cookie/token ของ DocHUB, แก้ redirect/cookie path', async () => {
  const up = upstream(); const upPort = await listen(up);
  (env as { workspaceApps: string }).workspaceApps = `demo=http://127.0.0.1:${upPort}|Demo`;
  proxyDeps.userActive = async () => true;
  proxyDeps.loadAppRows = async () => [];
  setAppTargets([]);
  const app = express();
  app.use(workspaceProxy);
  app.use(express.json());
  app.use((_req, res) => { res.status(418).end('not proxied'); });
  const srv = http.createServer(app); const port = await listen(srv);
  const tok = jwt.sign({ sub: '00000000-0000-0000-0000-000000000001', k: 'ws' }, env.jwt.secret, { expiresIn: 60 });
  const cookie = `${PROXY_COOKIE}=${tok}; dsp_rt=secret; theme=dark`;
  try {
    assert.equal((await call(port, '/x/demo/hello')).status, 401, 'ไม่มี cookie = 401');
    assert.equal((await call(port, '/x/demo/hello', { cookie: `${PROXY_COOKIE}=${jwt.sign({ sub: 'u', k: 'live' }, env.jwt.secret)}` })).status, 401, 'token ชนิดอื่นใช้ไม่ได้');
    assert.equal((await call(port, '/x/nope/hello', { cookie })).status, 404, 'ระบบที่ไม่ได้ตั้งไว้ = 404');
    const slash = await call(port, '/x/demo?a=1', { cookie });
    assert.equal(slash.status, 302); assert.equal(slash.headers.location, '/x/demo/?a=1');
    assert.equal((await call(port, '/other')).status, 418, 'path อื่นไม่ถูกส่งต่อ');

    const g = await call(port, '/x/demo/api/items?q=%E0%B8%81', { cookie, headers: { authorization: 'Bearer dochub-token' } });
    assert.equal(g.status, 200);
    const gj = JSON.parse(g.body);
    assert.equal(gj.url, '/api/items?q=%E0%B8%81');
    assert.equal(gj.cookie, 'theme=dark', 'cookie ของ DocHUB (dh_ws, dsp_rt) ไม่ถูกส่งต่อ');
    assert.equal(gj.auth, null, 'token ของ DocHUB ไม่ถูกส่งต่อ');
    assert.equal(gj.prefix, '/x/demo');
    assert.equal(g.headers['x-frame-options'], undefined, 'หัวห้ามฝังไม่ถูกส่งต่อ');
    assert.equal(g.headers['strict-transport-security'], undefined, 'HSTS ของปลายทางไม่ผูกกับโดเมน DocHUB');
    assert.equal(g.headers['content-security-policy'], "default-src 'self'; connect-src 'self' ws:");
    const o = JSON.parse((await call(port, '/x/demo/api/save', { cookie, headers: { origin: 'https://dochub.example', referer: 'https://dochub.example/x/demo/history.html?a=1' } })).body);
    assert.equal(o.origin, `http://127.0.0.1:${upPort}`, 'ปลายทางเห็น origin ของตัวเอง (CORS / Socket.IO)');
    assert.equal(o.referer, `http://127.0.0.1:${upPort}/history.html?a=1`);

    const p = await call(port, '/x/demo/api/save', { cookie, method: 'POST', body: '{"w":73.2}', headers: { 'content-type': 'application/json' } });
    assert.deepEqual(JSON.parse(p.body).body, '{"w":73.2}', 'body ดิบถูกส่งต่อ (ก่อน express.json)');

    const r = await call(port, '/x/demo/redir', { cookie });
    assert.equal(r.status, 302);
    assert.equal(r.headers.location, '/x/demo/login?x=1');
    assert.match(String(r.headers['set-cookie']), /Path=\/x\/demo\//);
  } finally {
    srv.close(); up.close();
  }
});

test('workspace proxy: ลิงก์ http ที่ Admin เพิ่มเป็นแอป ส่งต่อได้เองทาง /x/<host-port>/ (ไม่ต้องตั้ง .env)', async () => {
  const up = upstream(); const upPort = await listen(up);
  (env as { workspaceApps: string }).workspaceApps = '';
  proxyDeps.userActive = async () => true;
  let rows: { kind: string; url: string | null; app_name: string | null }[] = [];
  proxyDeps.loadAppRows = async () => rows;
  setAppTargets([{ kind: 'url', url: 'https://github.com/x', app_name: 'GitHub' }, { kind: 'file', url: null }]);
  assert.equal(proxyTargets().length, 0, 'https / ไฟล์ ไม่ถูกส่งต่อ');
  const app = express();
  app.use(workspaceProxy);
  const srv = http.createServer(app); const port = await listen(srv);
  const slug = `127-0-0-1-${upPort}`;
  const cookie = `${PROXY_COOKIE}=${jwt.sign({ sub: '00000000-0000-0000-0000-000000000001', k: 'ws' }, env.jwt.secret, { expiresIn: 60 })}`;
  try {
    assert.equal((await call(port, `/x/${slug}/history.html`, { cookie })).status, 404, 'ยังไม่มีแอปลิงก์นี้');
    // เพิ่มแอปจาก worker อื่น: ตัวส่งต่ออ่านฐานข้อมูลใหม่เมื่อเจอ slug ที่ไม่รู้จัก (เว้น 5 วินาทีระหว่างการอ่าน)
    rows = [{ kind: 'url', url: `http://127.0.0.1:${upPort}/history.html?scale=1`, app_name: 'Weight Checker' }];
    setAppTargets(await proxyDeps.loadAppRows());
    assert.equal(proxiedPath(`http://127.0.0.1:${upPort}/history.html?scale=1#top`), `/x/${slug}/history.html?scale=1#top`);
    assert.equal(proxiedPath(`http://127.0.0.1:${upPort}`), `/x/${slug}/`);
    assert.equal(proxiedPath('http://10.0.0.9:3000/'), null, 'host ที่ไม่มีในแอป ไม่ส่งต่อ');
    const g = await call(port, `/x/${slug}/api/items?id=1`, { cookie });
    assert.equal(g.status, 200);
    assert.equal(JSON.parse(g.body).url, '/api/items?id=1');
    assert.equal((await call(port, `/x/${slug}/api/items`)).status, 401, 'ยังต้องมี cookie ของ DocHUB');
    // host เดียวกับ WORKSPACE_APPS → ใช้ slug ของ .env
    (env as { workspaceApps: string }).workspaceApps = `aw=http://127.0.0.1:${upPort}|AutoWeight`;
    assert.equal(proxiedPath(`http://127.0.0.1:${upPort}/dashboard.html`), '/x/aw/dashboard.html');
    assert.equal(proxyTargets().length, 1);
  } finally {
    srv.close(); up.close();
    (env as { workspaceApps: string }).workspaceApps = '';
    setAppTargets([]);
  }
});

test('workspace proxy: ลิงก์ไหนส่งต่อผ่าน DocHUB', () => {
  const L = (url: string, open_mode: string | null = null) => isProxiedLink({ kind: 'url', url, open_mode });
  assert.equal(L('http://pfcm.example.local/'), true, 'http ทุกตัว');
  assert.equal(L('https://172.48.9.15/'), true, 'https บน IP (ใบรับรองของตัวเอง)');
  assert.equal(L('https://gmp.example.ts.net/retort.html'), false, 'https ชื่อโดเมน: ไม่ส่งต่อเอง');
  assert.equal(L('https://gmp.example.ts.net/retort.html', 'proxy'), true, 'ตั้ง "ผ่าน DocHUB"');
  assert.equal(L('https://172.48.9.15/', 'embed'), false, 'ตั้ง "แสดงตรงกลาง" = iframe ตรง');
  assert.equal(L('http://10.0.0.1/', 'embed'), true, 'http ฝังตรงไม่ได้อยู่แล้ว');
  assert.equal(isProxiedLink({ kind: 'file', url: 'http://x/' }), false);
  assert.equal(slugOfHost(new URL('https://172.48.9.15/')), '172-48-9-15-https');
  assert.equal(slugOfHost(new URL('http://172.48.9.15/')), '172-48-9-15');
  setAppTargets([{ kind: 'url', url: 'https://172.48.9.15/', app_name: 'Retort' }, { kind: 'url', url: 'https://gmp.example.ts.net/retort.html', open_mode: 'proxy' }, { kind: 'url', url: 'https://github.com/' }]);
  const ts = proxyTargets();
  assert.deepEqual(ts.map((t) => [t.slug, !!t.insecure]), [['172-48-9-15-https', true], ['gmp-example-ts-net-https', true]]);
  assert.equal(proxiedPath('https://gmp.example.ts.net/retort.html?l=2'), '/x/gmp-example-ts-net-https/retort.html?l=2');
  assert.equal(proxiedPath('https://github.com/'), null);
  const h = cleanResponseHeaders({ 'x-frame-options': 'SAMEORIGIN', 'content-security-policy': "frame-ancestors 'self'", location: 'https://172.48.9.15/login' }, ts[0]);
  assert.equal(h['content-security-policy'], undefined);
  assert.equal(h.location, '/x/172-48-9-15-https/login');
  setAppTargets([]);
});
