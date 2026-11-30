import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import type { AddressInfo } from 'net';
import express from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env';
import { PROXY_COOKIE, proxyDeps, workspaceProxy } from './proxy';

/** ระบบปลายทางจำลอง: ตอบ path / cookie / body ที่ได้รับ, /redir ตอบ redirect + Set-Cookie */
function upstream() {
  return http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      if (req.url === '/redir') { res.writeHead(302, { location: '/login?x=1', 'set-cookie': ['sid=1; Path=/; HttpOnly'] }); res.end(); return; }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ method: req.method, url: req.url, cookie: req.headers.cookie ?? null, auth: req.headers.authorization ?? null, prefix: req.headers['x-forwarded-prefix'] ?? null, body }));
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
