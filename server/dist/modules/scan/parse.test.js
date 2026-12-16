"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = __importDefault(require("node:test"));
const strict_1 = __importDefault(require("node:assert/strict"));
const parse_1 = require("./parse");
const A = { id: 'a', name: 'ถาด', delimiter: '|', fields: [{ index: 1, columnId: 'code' }, { index: 2, columnId: 'batch' }, { index: 3, columnId: 'map' }, { index: 4, columnId: 'qty' }, { index: 5, columnId: 'unit' }], action: 'create' };
const B = { id: 'b', name: 'สลีป', delimiter: ' | ', match: { prefix: '14M', fieldCount: 7 }, fields: [{ index: 4, columnId: 'map' }], action: 'update', keyColumnId: 'map' };
(0, node_test_1.default)('split by a custom delimiter and trim the pieces', () => {
    strict_1.default.deepEqual((0, parse_1.splitScan)('14L11DFF | BATCH123 | 12345 | 25 | KG.\r\n', '|'), ['14L11DFF', 'BATCH123', '12345', '25', 'KG.']);
    strict_1.default.deepEqual((0, parse_1.splitScan)('a;b;c', ';'), ['a', 'b', 'c']);
    strict_1.default.deepEqual((0, parse_1.splitScan)('a\tb', '\\t'), ['a', 'b']);
    strict_1.default.deepEqual((0, parse_1.splitScan)('abc', ''), ['abc']);
});
(0, node_test_1.default)('map pieces to columns; skip empty / missing pieces', () => {
    strict_1.default.deepEqual((0, parse_1.parseScan)('14L11DFF | BATCH123 | 12345 | 25 | KG.', A).values, { code: '14L11DFF', batch: 'BATCH123', map: '12345', qty: '25', unit: 'KG.' });
    strict_1.default.deepEqual((0, parse_1.parseScan)('X||7', { ...A, fields: [{ index: 1, columnId: 'code' }, { index: 2, columnId: 'batch' }, { index: 3, columnId: 'map' }] }).values, { code: 'X', map: '7' });
});
(0, node_test_1.default)('detect the profile: most criteria wins, a profile needing missing pieces does not fit', () => {
    const slip = '14M230000001 | LCMTP019AP | LCMTP019AP | 695089 | 245 | kg | PFCM';
    strict_1.default.equal((0, parse_1.detectProfile)(slip, [A, B])?.id, 'b');
    strict_1.default.equal((0, parse_1.detectProfile)('14L11DFF | BATCH123 | 12345 | 25 | KG.', [A, B])?.id, 'a');
    strict_1.default.equal((0, parse_1.detectProfile)('only one', [A, B]), null);
    strict_1.default.equal((0, parse_1.detectProfile)('x | y | z | 1 | 2', [{ ...A, match: { regex: '^Q' } }]), null);
});
(0, node_test_1.default)('stamps go to the first empty column in order', () => {
    strict_1.default.equal((0, parse_1.firstEmptyStamp)([false, false]), 0);
    strict_1.default.equal((0, parse_1.firstEmptyStamp)([true, false]), 1);
    strict_1.default.equal((0, parse_1.firstEmptyStamp)([true, true]), -1);
    strict_1.default.equal((0, parse_1.firstEmptyStamp)([false, true]), 0);
});
(0, node_test_1.default)('mergeFill copies from the other sheet but keeps what was scanned', () => {
    const fill = [{ fromColumnId: 'r_tro', toColumnId: 'tro' }, { fromColumnId: 'r_mat', toColumnId: 'mat' }];
    strict_1.default.deepEqual((0, parse_1.mergeFill)({ epc: 'E1' }, fill, { r_tro: '1234', r_mat: null }), { epc: 'E1', tro: '1234' });
    strict_1.default.deepEqual((0, parse_1.mergeFill)({ epc: 'E1', tro: '9' }, fill, { r_tro: '1234', r_mat: 'ไก่' }), { epc: 'E1', tro: '9', mat: 'ไก่' });
});
(0, node_test_1.default)('the "-" DelayHUB prints for a missing value is no value', () => {
    strict_1.default.deepEqual((0, parse_1.parseScan)('14L110000042 | - | NTB9KS29L5 | 853237 | 250 | kg | PFCM', { ...A, fields: [{ index: 2, columnId: 'batch' }, { index: 3, columnId: 'b2' }] }).values, { b2: 'NTB9KS29L5' });
});
(0, node_test_1.default)('Bone slip: piece 2 is the batch, piece 4 the mapping_id', () => {
    const slip = '14L110000042 | NTB9KS29L5 | ntb9ks29l5 | 853237 | 250 | kg | pfcm';
    const bone = { id: 'slip', name: 'สลีป DelayHUB', delimiter: '|', match: { fieldCount: 7 }, fields: [{ index: 2, columnId: 'batch' }], action: 'create', external: { source: 'delayhub_mapping', pieceIndex: 4, fill: [], onMiss: 'reject' } };
    strict_1.default.equal((0, parse_1.detectProfile)(slip, [bone])?.id, 'slip');
    strict_1.default.deepEqual((0, parse_1.parseScan)(slip, bone).values, { batch: 'NTB9KS29L5' });
    strict_1.default.equal((0, parse_1.splitScan)(slip, bone.delimiter)[3], '853237');
});
const NOW = { dateColumnId: 'd', timeColumnId: 't', shift: { columnId: 's', dayFrom: '06:00', nightFrom: '18:00', dayValue: 'DS', nightValue: 'NS' }, nightKeepsStartDate: true };
const at = (iso) => new Date(iso); // UTC instants; the app zone is UTC+7 (420 min)
(0, node_test_1.default)('scan time → date / time / shift in the app time zone (DS 06:00–17:59, NS 18:00–05:59)', () => {
    strict_1.default.deepEqual((0, parse_1.nowValues)(NOW, at('2026-12-02T06:50:00Z'), 420), { s: 'DS', d: '2026-12-02', t: '13.50' }); // 13:50 Thai time
    strict_1.default.deepEqual((0, parse_1.nowValues)(NOW, at('2026-12-01T23:00:00Z'), 420), { s: 'DS', d: '2026-12-02', t: '06.00' }); // 06:00 sharp = day
    strict_1.default.equal((0, parse_1.nowValues)(NOW, at('2026-12-02T10:59:00Z'), 420).s, 'DS'); // 17:59
    strict_1.default.equal((0, parse_1.nowValues)(NOW, at('2026-12-02T11:00:00Z'), 420).s, 'NS'); // 18:00 sharp = night
    strict_1.default.deepEqual((0, parse_1.nowValues)(NOW, at('2026-12-02T16:30:00Z'), 420), { s: 'NS', d: '2026-12-02', t: '23.30' });
});
(0, node_test_1.default)('night shift after midnight keeps the date the shift started (as the Excel log was kept) — unless switched off', () => {
    strict_1.default.deepEqual((0, parse_1.nowValues)(NOW, at('2026-12-02T18:05:00Z'), 420), { s: 'NS', d: '2026-12-02', t: '01.05' }); // 01:05 on 3 Dec → 2 Dec
    strict_1.default.deepEqual((0, parse_1.nowValues)(NOW, at('2026-12-02T22:59:00Z'), 420), { s: 'NS', d: '2026-12-02', t: '05.59' }); // 05:59 on 3 Dec
    strict_1.default.equal((0, parse_1.nowValues)(NOW, at('2026-12-02T23:00:00Z'), 420).d, '2026-12-03'); // 06:00 → new day shift
    strict_1.default.equal((0, parse_1.nowValues)({ ...NOW, nightKeepsStartDate: false }, at('2026-12-02T18:05:00Z'), 420).d, '2026-12-03');
    strict_1.default.equal((0, parse_1.nowValues)({ ...NOW, shift: null }, at('2026-12-02T18:05:00Z'), 420).d, '2026-12-03');
    strict_1.default.equal((0, parse_1.nowValues)({ ...NOW, timeFormat: 'HH:mm' }, at('2026-12-02T06:50:00Z'), 420).t, '13:50');
    strict_1.default.deepEqual((0, parse_1.nowValues)({ shift: NOW.shift }, at('2026-12-02T06:50:00Z'), 420), { s: 'DS' }); // only what the profile asks for
});
(0, node_test_1.default)('time of the slip\'s "เตรียมเสร็จ" (DelayHUB rmit_date) for the Bone รอบอบ', () => {
    strict_1.default.equal((0, parse_1.timeOfDateTime)('2026-12-02 13:08'), '13:08');
    strict_1.default.equal((0, parse_1.timeOfDateTime)('2026-12-02 13:08:00'), '13:08');
    strict_1.default.equal((0, parse_1.timeOfDateTime)('2026-12-02T01:05:00.000Z'), '01:05');
    strict_1.default.equal((0, parse_1.timeOfDateTime)('2026-12-02'), null);
    strict_1.default.equal((0, parse_1.timeOfDateTime)(null), null);
    strict_1.default.equal((0, parse_1.timeOfDateTime)('ไม่มีข้อมูล'), null);
});
//# sourceMappingURL=parse.test.js.map