import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dayLabels, daySpan } from './widgetData';

test('daySpan: every day of the date filter, labelled 1, 2, 3 …', () => {
  const days = daySpan(['2026-12-02', '2026-12-05'], [{ columnId: 'D', op: 'between', value: '2026-12-01', value2: '2026-12-08' }], 'd');
  assert.equal(days.length, 8);
  assert.deepEqual(dayLabels(days), ['1', '2', '3', '4', '5', '6', '7', '8']);
});

test('daySpan: no date filter = first to last day of the data; two months get d/m; blanks are not days', () => {
  const days = daySpan(['2026-12-01', '(ว่าง)', '2026-11-29'], [], 'd');
  assert.deepEqual(days, ['2026-11-29', '2026-11-30', '2026-12-01']);
  assert.deepEqual(dayLabels(days), ['29/11', '30/11', '1/12']);
});

test('daySpan: nothing to show, and a very long range keeps the latest days', () => {
  assert.deepEqual(daySpan([], [], 'd'), []);
  const long = daySpan(['2020-01-01', '2026-12-08'], [], 'd');
  assert.equal(long.length, 93);
  assert.equal(long[long.length - 1], '2026-12-08');
});

test('dayLabels: full = DD/MM/YYYY for every day', () => {
  assert.deepEqual(dayLabels(['2026-12-05', '2026-12-06'], true), ['05/12/2026', '06/12/2026']);
});
