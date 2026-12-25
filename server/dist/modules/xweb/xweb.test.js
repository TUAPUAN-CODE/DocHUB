"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = __importDefault(require("node:test"));
const strict_1 = __importDefault(require("node:assert/strict"));
const http_1 = __importDefault(require("http"));
const ws_1 = require("ws");
const client_1 = require("./client");
const model_1 = require("./model");
const rooms_1 = require("./rooms");
// made-up plant: the shape follows the XWEB page's code, the names and values are invented
const v = (vgrp, extra = {}) => ({ vgrp, vfr: 1, ...extra });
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
(0, node_test_1.default)('setup: names, units, kinds, the main probe and the alarm points', () => {
    const d = (0, model_1.parseSetup)(SETUP).get(7);
    strict_1.default.equal(d.name, 'ห้อง 1');
    strict_1.default.equal(d.group, 'Cold room');
    strict_1.default.equal(d.probeId, 2);
    strict_1.default.equal(d.setpointId, 5);
    strict_1.default.equal(d.points.get(2).label, 'Room temp');
    strict_1.default.equal(d.points.get(2).unit, '°C');
    strict_1.default.equal(d.points.get(40).isAlarm, true);
    strict_1.default.equal(d.points.get(30).isAlarm, false);
});
(0, node_test_1.default)('values: shown as sent, "-" when they cannot be trusted', () => {
    const d = (0, model_1.parseSetup)(SETUP).get(7), live = new model_1.Live(), probe = d.points.get(2);
    strict_1.default.equal((0, model_1.stateOf)(live, d, []), 'waiting');
    live.apply(FIRST);
    strict_1.default.deepEqual((0, model_1.read)(live, d, probe), { value: -18.5, on: null, text: '-18.5 °C' });
    strict_1.default.deepEqual((0, model_1.activeAlarms)(live, d).map((a) => a.label), ['High temp']);
    strict_1.default.equal((0, model_1.stateOf)(live, d, (0, model_1.activeAlarms)(live, d)), 'alarm');
    live.apply({ alrms: [{ n: 7, p: 50, v: 0 }] });
    strict_1.default.equal((0, model_1.stateOf)(live, d, (0, model_1.activeAlarms)(live, d)), 'ok');
    live.apply({ values: [{ n: 7, p: 2, v: '!' }] });
    strict_1.default.equal((0, model_1.read)(live, d, probe).text, '-');
    live.apply({ values: [{ n: 7, p: 2, v: '-18.0' }, { n: 7, p: 100002, v: 0 }] });
    strict_1.default.equal((0, model_1.stateOf)(live, d, []), 'off');
    strict_1.default.equal((0, model_1.read)(live, d, probe).text, '-');
    strict_1.default.equal((0, model_1.read)(live, d, d.points.get(31)).text, 'OFF');
    live.apply({ values: [{ n: 7, p: 100002, v: 1 }], alrms: [{ n: 7, p: 100000, v: 1 }] });
    strict_1.default.equal((0, model_1.stateOf)(live, d, (0, model_1.activeAlarms)(live, d)), 'nolink');
    strict_1.default.equal((0, model_1.read)(live, d, probe).text, '-');
    live.apply({ alrms: [{ n: 7, p: 100000, v: 0 }], values: [{ n: 7, p: 100003, v: 1 }] });
    strict_1.default.equal((0, model_1.stateOf)(live, d, []), 'maintenance');
    live.apply({ acq: 0 });
    strict_1.default.equal((0, model_1.read)(live, d, probe).text, '-');
    strict_1.default.equal(live.raw(7, 2), null);
});
(0, node_test_1.default)('frames: several objects in one message are all read', () => {
    strict_1.default.equal((0, model_1.parseFrame)('{"g":1}\n{"g":2}').length, 2);
    strict_1.default.equal((0, model_1.parseFrame)('nonsense').length, 0);
});
function fakeXweb(o) {
    const calls = [], srv = http_1.default.createServer((req, res) => {
        let b = '';
        req.on('data', (c) => { b += c; });
        req.on('end', () => {
            const f = new URLSearchParams(b), path = req.url;
            calls.push(`${path} ${f.get('action') ?? f.get('init') ?? ''}`.trim());
            const send = (x) => res.end(JSON.stringify(x));
            if (path.endsWith('sysinfo.lua'))
                return send({ status: 'ok', info: { name: 'Plant%20A', platform_hardware: 'arm' } });
            if (path.endsWith('login.lua') && f.get('action') === 'login')
                return send(f.get('password') === (o.password ?? 'p&w') ? { status: 'ok', user: { sses: 'S1', language: 'en' } } : { status: 'error', error: 'INVALID_PASSWORD' });
            if (path.endsWith('login.lua'))
                return send({ status: 'ok' });
            if (path.endsWith('getsetup.lua'))
                return send(SETUP);
            if (path.endsWith('clistreampoll.cgi'))
                return send(f.get('init') ? FIRST : { g: 1700000005, values: [{ n: 7, p: 2, v: '-17.0' }] });
            res.statusCode = 404;
            res.end();
        });
    });
    if (o.ws)
        new ws_1.WebSocketServer({ server: srv, path: '/evocli' }).on('connection', (s) => s.on('message', (m) => { calls.push(`ws ${m}`); s.send(JSON.stringify(FIRST)); }));
    return new Promise((r) => srv.listen(0, '127.0.0.1', () => r({ url: `http://127.0.0.1:${srv.address().port}`, calls, close: () => { srv.closeAllConnections(); srv.close(); } })));
}
const until = async (f) => { for (let i = 0; i < 200 && !f(); i++)
    await new Promise((r) => setTimeout(r, 20)); strict_1.default.ok(f(), 'timed out'); };
const fast = { idleMs: 500, refreshMs: 100, retryMs: 50, pollGapMs: 30, openMs: 500 };
(0, node_test_1.default)('session over WebSocket: reads, refreshes, and logs out when nobody looks', async () => {
    const x = await fakeXweb({ ws: true }), c = new client_1.XwebClient({ url: x.url, user: 'u', password: 'p&w' }, fast);
    c.look();
    c.look();
    await until(() => c.live.raw(7, 2) === '-18.5');
    strict_1.default.equal(c.transport, 'websocket');
    strict_1.default.equal(c.systemName, 'Plant A');
    strict_1.default.ok(c.connected);
    await until(() => x.calls.includes('/cgi-bin/login.lua logout'));
    strict_1.default.equal(x.calls.filter((s) => s.endsWith('login.lua login')).length, 1);
    strict_1.default.ok(x.calls.includes('/cgi-bin/login.lua refresh'));
    strict_1.default.ok(x.calls.includes('ws S1'));
    x.close();
});
(0, node_test_1.default)('session without WebSocket falls back to polling', async () => {
    const x = await fakeXweb({ ws: false }), c = new client_1.XwebClient({ url: x.url, user: 'u', password: 'p&w' }, fast);
    c.look();
    await until(() => c.live.raw(7, 2) === '-17.0');
    strict_1.default.equal(c.transport, 'poll');
    await until(() => x.calls.includes('/cgi-bin/login.lua logout'));
    x.close();
});
(0, node_test_1.default)('a refused password is not tried again and again', async () => {
    const x = await fakeXweb({ ws: true }), c = new client_1.XwebClient({ url: x.url, user: 'u', password: 'bad' }, fast);
    c.look();
    await until(() => c.error !== null);
    for (let i = 0; i < 10; i++) {
        c.look();
        await new Promise((r) => setTimeout(r, 20));
    }
    strict_1.default.equal(x.calls.filter((s) => s.endsWith('login.lua login')).length, 1);
    strict_1.default.match(c.error, /รหัสผ่าน/);
    x.close();
});
(0, node_test_1.default)('rooms: a device is shown only where an admin put it, and not after the XWEB gave its id to another device', () => {
    const setup = (0, model_1.parseSetup)(SETUP), name = setup.get(7).name;
    strict_1.default.deepEqual((0, rooms_1.placed)(setup, {}), []);
    strict_1.default.deepEqual((0, rooms_1.placed)(setup, { 7: { room: 'CHILL 2', name }, 8: { room: 'CHILL 3', name: 'Spare' }, 99: { room: 'CHILL 4', name: 'gone' } }).map((x) => [x.d.id, x.room]), [[7, 'CHILL 2']]);
    strict_1.default.deepEqual((0, rooms_1.placed)(setup, { 7: { room: 'CHILL 2', name: 'old name' } }), []);
});
//# sourceMappingURL=xweb.test.js.map