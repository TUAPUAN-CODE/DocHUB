import test from 'node:test';
import assert from 'node:assert/strict';
import { frameAncestorsAllows } from './embedCheck';

test('frame-ancestors: none / self / list / wildcard', () => {
  const o = 'https://dochub.example.com';
  assert.equal(frameAncestorsAllows("default-src 'self'", o), null);
  assert.equal(frameAncestorsAllows("frame-ancestors 'none'", o), false);
  assert.equal(frameAncestorsAllows("frame-ancestors 'self'", o), false);
  assert.equal(frameAncestorsAllows("frame-ancestors 'self' https://dochub.example.com", o), true);
  assert.equal(frameAncestorsAllows("frame-ancestors https://*.example.com", o), true);
  assert.equal(frameAncestorsAllows('frame-ancestors *', o), true);
});
