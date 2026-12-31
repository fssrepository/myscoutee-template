import assert from 'node:assert/strict';
import test from 'node:test';
import { pageOffset } from '../../app/nodejs/domain/showcase/cards.mjs';

test('card query bounds', () => {
  for (const [page, size] of [[-1, 12], [1001, 12], [0, 0], [0, 51]]) {
    assert.throws(() => pageOffset(page, size), { statusCode: 400 });
  }
  assert.equal(pageOffset(0, 1), 0);
  assert.equal(pageOffset(1000, 50), 50000);
});
