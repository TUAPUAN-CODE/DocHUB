import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import { AddressInfo } from 'net';
import { WebSocketServer } from 'ws';
import { XwebClient } from './client';
import { activeAlarms, Live, parseFrame, parseSetup, read, stateOf } from './model';
import { placed } from './rooms';

// made-up plant: the shape follows the XWEB page's code, the names and values are invented
const v = (vgrp: number, extra = {}) => ({ vgrp, vfr: 1, ...extra });
const SETUP = {
  setup: { ctgs: { 1: { term: 'Cold%20room', devs: [7] } }, vtag: {} }, alarmCategories: { devices: { 7: { 40: 1 } } }, maps: {},
  devices: {
    7: { dev: { gen: { addr: 3, name: '%E0%B8%AB%E0%B9%89%E0%B8%AD%E0%B8%87%201', en: 1 }, cmds: {},
      vrs: { 1: v(0, { vudm: '%C2%B0C' }), 2: v(0, { vudm: '%C2%B0C', t: { haccp: ['probe'] } }), 5: v(0, { vudm: '%C2%B0C', cwi: 9 }), 30: v(4), 31: v(1, { t: { common: ['onoff'] } }), 40: v(1), 50: v(2), 60: v(0, { vfr: 0 }), 100000: v(2) } },
      lng: { cmds: {}, vrs: { 1: { vun: 'Probe A' }, 2: { vun: 'Probe B', uvun: 'Room%20temp' }, 5: { vun: 'Set point' }, 50: { vun: 'High temp' }, 100000: { vun: 'No link' } } } },
    8: { dev: { gen: { addr: 4, name: 'Spare', en: 0 }, cmds: {}, vrs: { 1: v(0) } }, lng: { cmds: {}, vrs: {} } },
  },
};
const FIRST = { first: 1, acq: 1, g: 1700000000, values: [{ n: 7, p: 1, v: '-20.0' }, { n: 7, p: 2, v: '-18.5' }, { n: 7, p: 5, v: '-19.0' }, { n: 7, p: 100002, v: 1 }], alrms: [{ n: 7, p: 50, v: 1 }] };

test('setup: names, units, kinds, the main probe and the alarm points', () => {
  const d = parseSetup(SETUP).get(7)!;
  assert.equal(d.name, 'ห้อง 1'); assert.equal(d.group, 'Cold room');
  assert.equal(d.probeId, 2); assert.equal(d.setpointId, 5);
  assert.equal(d.points.get(2)!.label, 'Room temp'); assert.equal(d.points.get(2)!.unit, '°C');
  assert.equal(d.points.get(40)!.isAlarm, true); assert.equal(d.points.get(30)!.isAlarm, false);
});

test('values: shown as sent, "-" when they cannot be trusted', () => {
  const d = parseSetup(SETUP).get(7)!, live = new Live(), probe = d.points.get(2)!;
  assert.equal(stateOf(live, d, []), 'waiting');
  live.apply(FIRST);
  assert.deepEqual(read(live, d, probe), { value: -18.5, on: null, text: '-18.5 °C' });
  assert.deepEqual(activeAlarms(live, d).map((a) => a.label), ['High temp']);
  assert.equal(stateOf(live, d, activeAlarms(live, d)), 'alarm');
  live.apply({ alrms: [{ n: 7, p: 50, v: 0 }] });
  assert.equal(stateOf(live, d, activeAlarms(live, d)), 'ok');
  live.apply({ values: [{ n: 7, p: 2, v: '!' }] });
  assert.equal(read(live, d, probe).text, '-');
  live.apply({ values: [{ n: 7, p: 2, v: '-18.0' }, { n: 7, p: 100002, v: 0 }] });
  assert.equal(stateOf(live, d, []), 'off'); assert.equal(read(live, d, probe).text, '-'); assert.equal(read(live, d, d.points.get(31)!).text, 'OFF');
  live.apply({ values: [{ n: 7, p: 100002, v: 1 }], alrms: [{ n: 7, p: 100000, v: 1 }] });
  assert.equal(stateOf(live, d, activeAlarms(live, d)), 'nolink'); assert.equal(read(live, d, probe).text, '-');
  live.apply({ alrms: [{ n: 7, p: 100000, v: 0 }], values: [{ n: 7, p: 100003, v: 1 }] });
  assert.equal(stateOf(live, d, []), 'maintenance');
  live.apply({ acq: 0 });
  assert.equal(read(live, d, probe).text, '-'); assert.equal(live.raw(7, 2), null);
});

test('frames: several objects in one message are all read', () => {
  assert.equal(parseFrame('{"g":1}\n{"g":2}').length, 2);
  assert.equal(parseFrame('nonsense').length, 0);
});

function fakeXweb(o: { ws: boolean; password?: string }) {
  const calls: string[] = [], srv = http.createServer((req, res) => {
    let b = ''; req.on('data', (c) => { b += c; }); req.on('end', () => {
      const f = new URLSearchParams(b), path = req.url!; calls.push(`${path} ${f.get('action') ?? f.get('init') ?? ''}`.trim());
      const send = (x: unknown) => res.end(JSON.stringify(x));
      if (path.endsWith('sysinfo.lua')) return send({ status: 'ok', info: { name: 'Plant%20A', platform_hardware: 'arm' } });
      if (path.endsWith('login.lua') && f.get('action') === 'login') return send(f.get('password') === (o.password ?? 'p&w') ? { status: 'ok', user: { sses: 'S1', language: 'en' } } : { status: 'error', error: 'INVALID_PASSWORD' });
      if (path.endsWith('login.lua')) return send({ status: 'ok' });
      if (path.endsWith('getsetup.lua')) return send(SETUP);
      if (path.endsWith('clistreampoll.cgi')) return send(f.get('init') ? FIRST : { g: 1700000005, values: [{ n: 7, p: 2, v: '-17.0' }] });
      res.statusCode = 404; res.end();
    });
  });
  if (o.ws) new WebSocketServer({ server: srv, path: '/evocli' }).on('connection', (s) => s.on('message', (m) => { calls.push(`ws ${m}`); s.send(JSON.stringify(FIRST)); }));
  return new Promise<{ url: string; calls: string[]; close: () => void }>((r) => srv.listen(0, '127.0.0.1', () => r({ url: `http://127.0.0.1:${(srv.address() as AddressInfo).port}`, calls, close: () => { srv.closeAllConnections(); srv.close(); } })));
}
const until = async (f: () => boolean) => { for (let i = 0; i < 200 && !f(); i++) await new Promise((r) => setTimeout(r, 20)); assert.ok(f(), 'timed out'); };
const fast = { idleMs: 500, refreshMs: 100, retryMs: 50, pollGapMs: 30, openMs: 500 };

test('session over WebSocket: reads, refreshes, and logs out when nobody looks', async () => {
  const x = await fakeXweb({ ws: true }), c = new XwebClient({ url: x.url, user: 'u', password: 'p&w' }, fast);
  c.look(); c.look();
  await until(() => c.live.raw(7, 2) === '-18.5');
  assert.equal(c.transport, 'websocket'); assert.equal(c.systemName, 'Plant A'); assert.ok(c.connected);
  await until(() => x.calls.includes('/cgi-bin/login.lua logout'));
  assert.equal(x.calls.filter((s) => s.endsWith('login.lua login')).length, 1);
  assert.ok(x.calls.includes('/cgi-bin/login.lua refresh')); assert.ok(x.calls.includes('ws S1'));
  x.close();
});

test('session without WebSocket falls back to polling', async () => {
  const x = await fakeXweb({ ws: false }), c = new XwebClient({ url: x.url, user: 'u', password: 'p&w' }, fast);
  c.look();
  await until(() => c.live.raw(7, 2) === '-17.0');
  assert.equal(c.transport, 'poll');
  await until(() => x.calls.includes('/cgi-bin/login.lua logout'));
  x.close();
});

test('a refused password is not tried again and again', async () => {
  const x = await fakeXweb({ ws: true }), c = new XwebClient({ url: x.url, user: 'u', password: 'bad' }, fast);
  c.look();
  await until(() => c.error !== null);
  for (let i = 0; i < 10; i++) { c.look(); await new Promise((r) => setTimeout(r, 20)); }
  assert.equal(x.calls.filter((s) => s.endsWith('login.lua login')).length, 1);
  assert.match(c.error!, /รหัสผ่าน/);
  x.close();
});

test('rooms: a device is shown only where an admin put it, and not after the XWEB gave its id to another device', () => {
  const setup = parseSetup(SETUP), name = setup.get(7)!.name;
  assert.deepEqual(placed(setup, {}), []);
  assert.deepEqual(placed(setup, { 7: { room: 'CHILL 2', name }, 8: { room: 'CHILL 3', name: 'Spare' }, 99: { room: 'CHILL 4', name: 'gone' } }).map((x) => [x.d.id, x.room]), [[7, 'CHILL 2']]);
  assert.deepEqual(placed(setup, { 7: { room: 'CHILL 2', name: 'old name' } }), []);
});
