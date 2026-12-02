import test from 'node:test';
import assert from 'node:assert/strict';
import { detectProfile, firstEmptyStamp, mergeFill, nowValues, timeOfDateTime, parseScan, ScanNow, ScanProfile, splitScan } from './parse';

const A: ScanProfile = { id: 'a', name: 'ถาด', delimiter: '|', fields: [{ index: 1, columnId: 'code' }, { index: 2, columnId: 'batch' }, { index: 3, columnId: 'map' }, { index: 4, columnId: 'qty' }, { index: 5, columnId: 'unit' }], action: 'create' };
const B: ScanProfile = { id: 'b', name: 'สลีป', delimiter: ' | ', match: { prefix: '14M', fieldCount: 7 }, fields: [{ index: 4, columnId: 'map' }], action: 'update', keyColumnId: 'map' };

test('split by a custom delimiter and trim the pieces', () => {
  assert.deepEqual(splitScan('14L11DFF | BATCH123 | 12345 | 25 | KG.\r\n', '|'), ['14L11DFF', 'BATCH123', '12345', '25', 'KG.']);
  assert.deepEqual(splitScan('a;b;c', ';'), ['a', 'b', 'c']);
  assert.deepEqual(splitScan('a\tb', '\\t'), ['a', 'b']);
  assert.deepEqual(splitScan('abc', ''), ['abc']);
});
test('map pieces to columns; skip empty / missing pieces', () => {
  assert.deepEqual(parseScan('14L11DFF | BATCH123 | 12345 | 25 | KG.', A).values, { code: '14L11DFF', batch: 'BATCH123', map: '12345', qty: '25', unit: 'KG.' });
  assert.deepEqual(parseScan('X||7', { ...A, fields: [{ index: 1, columnId: 'code' }, { index: 2, columnId: 'batch' }, { index: 3, columnId: 'map' }] }).values, { code: 'X', map: '7' });
});
test('detect the profile: most criteria wins, a profile needing missing pieces does not fit', () => {
  const slip = '14M230000001 | LCMTP019AP | LCMTP019AP | 695089 | 245 | kg | PFCM';
  assert.equal(detectProfile(slip, [A, B])?.id, 'b');
  assert.equal(detectProfile('14L11DFF | BATCH123 | 12345 | 25 | KG.', [A, B])?.id, 'a');
  assert.equal(detectProfile('only one', [A, B]), null);
  assert.equal(detectProfile('x | y | z | 1 | 2', [{ ...A, match: { regex: '^Q' } }]), null);
});

test('stamps go to the first empty column in order', () => {
  assert.equal(firstEmptyStamp([false, false]), 0);
  assert.equal(firstEmptyStamp([true, false]), 1);
  assert.equal(firstEmptyStamp([true, true]), -1);
  assert.equal(firstEmptyStamp([false, true]), 0);
});

test('mergeFill copies from the other sheet but keeps what was scanned', () => {
  const fill = [{ fromColumnId: 'r_tro', toColumnId: 'tro' }, { fromColumnId: 'r_mat', toColumnId: 'mat' }];
  assert.deepEqual(mergeFill({ epc: 'E1' } as Record<string, unknown>, fill, { r_tro: '1234', r_mat: null }), { epc: 'E1', tro: '1234' });
  assert.deepEqual(mergeFill({ epc: 'E1', tro: '9' } as Record<string, unknown>, fill, { r_tro: '1234', r_mat: 'ไก่' }), { epc: 'E1', tro: '9', mat: 'ไก่' });
});

test('the "-" DelayHUB prints for a missing value is no value', () => {
  assert.deepEqual(parseScan('14L110000042 | - | NTB9KS29L5 | 853237 | 250 | kg | PFCM', { ...A, fields: [{ index: 2, columnId: 'batch' }, { index: 3, columnId: 'b2' }] }).values, { b2: 'NTB9KS29L5' });
});

test('Bone slip: piece 2 is the batch, piece 4 the mapping_id', () => {
  const slip = '14L110000042 | NTB9KS29L5 | ntb9ks29l5 | 853237 | 250 | kg | pfcm';
  const bone: ScanProfile = { id: 'slip', name: 'สลีป DelayHUB', delimiter: '|', match: { fieldCount: 7 }, fields: [{ index: 2, columnId: 'batch' }], action: 'create', external: { source: 'delayhub_mapping', pieceIndex: 4, fill: [], onMiss: 'reject' } };
  assert.equal(detectProfile(slip, [bone])?.id, 'slip');
  assert.deepEqual(parseScan(slip, bone).values, { batch: 'NTB9KS29L5' });
  assert.equal(splitScan(slip, bone.delimiter)[3], '853237');
});

const NOW: ScanNow = { dateColumnId: 'd', timeColumnId: 't', shift: { columnId: 's', dayFrom: '06:00', nightFrom: '18:00', dayValue: 'DS', nightValue: 'NS' }, nightKeepsStartDate: true };
const at = (iso: string) => new Date(iso); // UTC instants; the app zone is UTC+7 (420 min)

test('scan time → date / time / shift in the app time zone (DS 06:00–17:59, NS 18:00–05:59)', () => {
  assert.deepEqual(nowValues(NOW, at('2026-12-02T06:50:00Z'), 420), { s: 'DS', d: '2026-12-02', t: '13.50' }); // 13:50 Thai time
  assert.deepEqual(nowValues(NOW, at('2026-12-01T23:00:00Z'), 420), { s: 'DS', d: '2026-12-02', t: '06.00' }); // 06:00 sharp = day
  assert.equal(nowValues(NOW, at('2026-12-02T10:59:00Z'), 420).s, 'DS');                                        // 17:59
  assert.equal(nowValues(NOW, at('2026-12-02T11:00:00Z'), 420).s, 'NS');                                        // 18:00 sharp = night
  assert.deepEqual(nowValues(NOW, at('2026-12-02T16:30:00Z'), 420), { s: 'NS', d: '2026-12-02', t: '23.30' });
});
test('night shift after midnight keeps the date the shift started (as the Excel log was kept) — unless switched off', () => {
  assert.deepEqual(nowValues(NOW, at('2026-12-02T18:05:00Z'), 420), { s: 'NS', d: '2026-12-02', t: '01.05' }); // 01:05 on 3 Dec → 2 Dec
  assert.deepEqual(nowValues(NOW, at('2026-12-02T22:59:00Z'), 420), { s: 'NS', d: '2026-12-02', t: '05.59' }); // 05:59 on 3 Dec
  assert.equal(nowValues(NOW, at('2026-12-02T23:00:00Z'), 420).d, '2026-12-03');                                 // 06:00 → new day shift
  assert.equal(nowValues({ ...NOW, nightKeepsStartDate: false }, at('2026-12-02T18:05:00Z'), 420).d, '2026-12-03');
  assert.equal(nowValues({ ...NOW, shift: null }, at('2026-12-02T18:05:00Z'), 420).d, '2026-12-03');
  assert.equal(nowValues({ ...NOW, timeFormat: 'HH:mm' }, at('2026-12-02T06:50:00Z'), 420).t, '13:50');
  assert.deepEqual(nowValues({ shift: NOW.shift }, at('2026-12-02T06:50:00Z'), 420), { s: 'DS' }); // only what the profile asks for
});

test('time of the slip\'s "เตรียมเสร็จ" (DelayHUB rmit_date) for the Bone รอบอบ', () => {
  assert.equal(timeOfDateTime('2026-12-02 13:08'), '13:08');
  assert.equal(timeOfDateTime('2026-12-02 13:08:00'), '13:08');
  assert.equal(timeOfDateTime('2026-12-02T01:05:00.000Z'), '01:05');
  assert.equal(timeOfDateTime('2026-12-02'), null);
  assert.equal(timeOfDateTime(null), null);
  assert.equal(timeOfDateTime('ไม่มีข้อมูล'), null);
});
