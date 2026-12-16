"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = __importDefault(require("node:test"));
const strict_1 = __importDefault(require("node:assert/strict"));
const alert_1 = require("./alert");
(0, node_test_1.default)('local date / hour and the day before', () => {
    strict_1.default.deepEqual((0, alert_1.localParts)(new Date('2026-12-16T01:30:00Z'), 420), { date: '2026-12-16', hour: 8 });
    strict_1.default.deepEqual((0, alert_1.localParts)(new Date('2026-12-15T20:00:00Z'), 420), { date: '2026-12-16', hour: 3 });
    strict_1.default.equal((0, alert_1.previousDay)('2026-12-01'), '2026-11-30');
    strict_1.default.equal((0, alert_1.previousDay)('2027-01-01'), '2026-12-31');
});
(0, node_test_1.default)('sent once a day, from the chosen hour, only when switched on with a target', () => {
    const on = { ...alert_1.DEFAULT_ALERT, enabled: true, targetId: 'C123', hour: 8 };
    strict_1.default.equal((0, alert_1.isDue)(alert_1.DEFAULT_ALERT, { date: '2026-12-16', hour: 9 }), false);
    strict_1.default.equal((0, alert_1.isDue)(on, { date: '2026-12-16', hour: 7 }), false);
    strict_1.default.equal((0, alert_1.isDue)(on, { date: '2026-12-16', hour: 8 }), true);
    strict_1.default.equal((0, alert_1.isDue)({ ...on, lastSent: '2026-12-16' }, { date: '2026-12-16', hour: 12 }), false);
    strict_1.default.equal((0, alert_1.isDue)({ ...on, lastSent: '2026-12-15' }, { date: '2026-12-16', hour: 12 }), true);
    strict_1.default.equal((0, alert_1.isDue)({ ...on, targetId: '' }, { date: '2026-12-16', hour: 12 }), false);
});
(0, node_test_1.default)('message only lists scopes under their limit', () => {
    const rows = [
        { label: 'ITC-SK', rft: 0.9712, limit: 0.97, production: 1000, nrft: 29 },
        { label: 'Spout', rft: 0.95, limit: 0.97, production: 200, nrft: 10 },
    ];
    const text = (0, alert_1.buildRftMessage)('2026-12-15', rows, [{ problem: 'ซีลไม่สนิท', qty: 7 }], 'http://x/rft');
    strict_1.default.match(text, /Spout: 95\.00%/);
    strict_1.default.doesNotMatch(text, /ITC-SK/);
    strict_1.default.match(text, /1\. ซีลไม่สนิท — 7/);
    strict_1.default.match(text, /15\/12\/2026/);
    strict_1.default.equal((0, alert_1.buildRftMessage)('2026-12-15', [rows[0]], [], null), null);
});
//# sourceMappingURL=alert.test.js.map