"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = __importDefault(require("node:test"));
const strict_1 = __importDefault(require("node:assert/strict"));
const plan_1 = require("./plan");
const T0 = Date.UTC(2026, 11, 26, 0, 0);
/** one value every 5 minutes */
const line = (...v) => v.map((x, i) => ({ t: T0 + i * 5 * plan_1.MIN, v: x }));
const rep = (v, n) => Array.from({ length: n }, () => v);
const last = (s) => s[s.length - 1].t;
const J = (s, i, now = last(s)) => (0, plan_1.judge)(s, i, 4, 90, now);
(0, node_test_1.default)('defrost: up and down again', () => {
    const s = line(...rep(3, 6), 4.5, 6, 8, 9, 7, 5, 3.8, 3);
    const j = J(s, 8);
    strict_1.default.equal(j.verdict, 'defrost');
    strict_1.default.equal(j.final, true);
    strict_1.default.equal(j.peak, 9);
    strict_1.default.equal(j.to - j.from, 30 * plan_1.MIN);
});
(0, node_test_1.default)('while it is going on: watch when rising, defrost once it falls, watch when flat', () => {
    strict_1.default.equal(J(line(3, 3, 5, 7), 3).verdict, 'watch');
    const fall = J(line(3, 3, 5, 8, 9, 6.5), 3);
    strict_1.default.equal(fall.verdict, 'defrost');
    strict_1.default.equal(fall.final, false);
    strict_1.default.equal(J(line(3, 3, 5, 5.1, 5, 5.1, 5), 3).verdict, 'watch');
});
(0, node_test_1.default)('flat over the target for long = real', () => {
    const s = line(3, 3, ...rep(5.2, 20));
    strict_1.default.deepEqual([J(s, 4).verdict, J(s, 4).final], ['real', true]);
});
(0, node_test_1.default)('a defrost that never comes back under the target turns into a real problem', () => {
    const s = line(3, 3, 6, 9, 7, ...rep(5.5, 18));
    strict_1.default.equal(J(s.slice(0, 6), 3).verdict, 'defrost');
    strict_1.default.equal(J(s, 3).verdict, 'real');
});
(0, node_test_1.default)('hovering around the target for hours is not a defrost', () => {
    const s = line(...Array.from({ length: 60 }, (_, i) => (i % 5 === 4 ? 3.9 : 4.6)));
    strict_1.default.equal(J(s, 50).verdict, 'real');
    strict_1.default.equal((0, plan_1.episodes)(s, 4, 90, last(s)).filter((e) => e.verdict === 'real').length, 1);
});
(0, node_test_1.default)('the controller says defrost', () => {
    const s = line(3, 3, 5, 7);
    s[2].defrost = true;
    strict_1.default.equal(J(s, 3).verdict, 'defrost');
});
(0, node_test_1.default)('readings stopped: not decided, never guessed', () => {
    const s = line(3, 3, 5, 6);
    strict_1.default.deepEqual([J(s, 3, last(s) + 40 * plan_1.MIN).verdict, J(s, 3, last(s) + 40 * plan_1.MIN).final], ['unknown', false]);
    strict_1.default.equal(J(s, 3, last(s) + 100 * plan_1.MIN).final, true);
    strict_1.default.equal(J(line(3, 5, 6, null, null), 2, T0 + 60 * plan_1.MIN).verdict === 'defrost', false);
});
(0, node_test_1.default)('no value is not "back under the target"', () => {
    const s = line(3, 5, 6, null);
    strict_1.default.equal(J(s, 2).ended, false);
});
(0, node_test_1.default)('two defrosts of a day are two episodes, a good day none', () => {
    const day = line(...rep(3, 20), 5, 8, 5, ...rep(3, 60), 5, 8, 5, ...rep(3, 20));
    const e = (0, plan_1.episodes)(day, 4, 90, last(day));
    strict_1.default.deepEqual(e.map((x) => x.verdict), ['defrost', 'defrost']);
    strict_1.default.equal((0, plan_1.episodes)(line(...rep(3.9, 50)), 4, 90, T0).length, 0);
    strict_1.default.equal(J(line(3, 3, ...rep(4, 20)), 4).verdict, 'real'); // the target is "< 4": 4.0 does not pass
});
(0, node_test_1.default)('rounds are 00 04 08 12 16 20 Thai time', () => {
    const at = (h, m = 0) => Date.UTC(2026, 11, 26, h - 7, m);
    strict_1.default.equal((0, plan_1.slotOf)(at(8, 0), 420), at(8));
    strict_1.default.equal((0, plan_1.slotOf)(at(11, 59), 420), at(8));
    strict_1.default.equal((0, plan_1.slotOf)(at(0, 1), 420), at(0));
    strict_1.default.deepEqual([0, 4, 8, 12, 16, 20].map((h) => (0, plan_1.isDay)(at(h), 420, plan_1.DEFAULTS)), [false, false, true, true, true, false]);
});
(0, node_test_1.default)('thinning keeps the peak and the hole', () => {
    const s = line(...rep(3, 1000));
    s[500].v = 12;
    s[700].v = null;
    const t = (0, plan_1.thin)(s, 200);
    strict_1.default.ok(t.length <= 320);
    strict_1.default.ok(t.some((x) => x.v === 12));
    strict_1.default.ok(t.some((x) => x.v === null));
});
(0, node_test_1.default)('targets of the owner: Chill < 4, Ante < 10, CSR3 < 10', () => {
    strict_1.default.deepEqual(plan_1.DEFAULTS.rooms.map((r) => r.target), [4, 4, 4, 4, 4, 10, 10]);
});
(0, node_test_1.default)('texts of the form', () => {
    strict_1.default.deepEqual((0, plan_1.textsFor)('defrost', 'Chill2', plan_1.DEFAULTS), { result: 'Pass', cause: 'Defrost', remark: 'Chill2 — ช่วง Defrost' });
    strict_1.default.equal((0, plan_1.textsFor)('real', 'Chill2', plan_1.DEFAULTS).result, 'Not Pass');
    strict_1.default.equal((0, plan_1.textsFor)('nodata', 'Chill2', plan_1.DEFAULTS).result, null);
});
(0, node_test_1.default)('device of a room: only when there is one answer', () => {
    const r = { key: 'chill2', name: 'Chill2', kind: 'chill', target: 4, deviceId: null, deviceName: null };
    strict_1.default.ok((0, plan_1.nameHas)('F3 CHILLER-2', 'Chill2'));
    strict_1.default.ok(!(0, plan_1.nameHas)('Chill 20', 'Chill2'));
    strict_1.default.ok(!(0, plan_1.nameHas)('Chill 12', 'Chill2'));
    strict_1.default.ok((0, plan_1.nameHas)('ANTE 1B', 'Ante 1B'));
    strict_1.default.equal((0, plan_1.matchDevice)(r, [{ id: 1, name: 'Chill 2' }, { id: 2, name: 'Chill 3' }]).deviceId, 1);
    strict_1.default.equal((0, plan_1.matchDevice)(r, [{ id: 1, name: 'Chill 2 A' }, { id: 2, name: 'Chill 2 B' }]).deviceId, null);
    strict_1.default.equal((0, plan_1.matchDevice)(r, [{ id: 1, name: 'Chill 2 A' }, { id: 2, name: 'Chill 2 B', layoutRoom: 'CHILL 2' }]).deviceId, 2);
    strict_1.default.equal((0, plan_1.matchDevice)({ ...r, deviceId: 1, deviceName: 'Chill 2' }, [{ id: 1, name: 'Freezer' }]).deviceId, null);
});
//# sourceMappingURL=plan.test.js.map