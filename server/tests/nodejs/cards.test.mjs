import assert from 'node:assert/strict';
import test from 'node:test';
import { MongoServerError } from 'mongodb';
import { cards, pageOffset } from '../../app/nodejs/domain/showcase/cards.mjs';

test('card query bounds', () => {
  for (const [page, size] of [[-1, 12], [1001, 12], [0, 0], [0, 51]]) {
    assert.throws(() => pageOffset(page, size), { statusCode: 400 });
  }
  assert.equal(pageOffset(0, 1), 0);
  assert.equal(pageOffset(1000, 50), 50000);
});


function request(query, { userId = 'member', rows = [], total = 0 } = {}) {
  const calls = [];
  let handler;
  cards({ get(path, fn) {
    assert.equal(path, '/showcase/cards');
    handler = fn;
  } });
  const db = {
    collection(name) {
      assert.equal(name, 'sampleCards');
      return {
        find(filter, options) {
          calls.push({ filter, options });
          if (rows instanceof Error) throw rows;
          return { map: (project) => ({ toArray: async () => rows.map(project) }) };
        },
        async countDocuments(filter) {
          calls.push({ count: filter });
          if (total instanceof Error) throw total;
          return total;
        },
      };
    },
  };
  return { calls, response: handler({ query, delegated: { userId }, db }) };
}

test('invalid requests never read cards', async () => {
  for (const query of [{ page: '-1' }, { page: '1.5' }, { pageSize: '4294967297' }, { pageSize: '0' }]) {
    const { response, calls } = request(query);
    await assert.rejects(response, { statusCode: 400 });
    assert.deepEqual(calls, []);
  }
  const { response, calls } = request({ page: 'invalid' }, { userId: ' ' });
  await assert.rejects(response, { statusCode: 401 });
  assert.deepEqual(calls, []);
});

test('read only the requested page and count only when necessary', async () => {
  const row = { _id: 'a', title: ' Third ', private: true, description: null };
  const expected = { id: 'a', title: ' Third ', description: null, imageUrl: null, palette: null, dateIso: null, endDateIso: null };
  for (const [query, skip, limit, rows, total, count] of [
    [{}, 0, 12, [], 0, false],
    [{ page: ' ', pageSize: ' ' }, 0, 12, [], 0, false],
    [{ page: ['1', '4'], pageSize: '2' }, 2, 2, [row], 3, false],
    [{ page: '1', pageSize: '1' }, 1, 1, [row], 10, true],
    [{ page: '1000', pageSize: '50' }, 50000, 50, [], 7, true],
  ]) {
    const { response, calls } = request(query, { rows, total });
    assert.deepEqual(await response, { items: rows.length ? [expected] : [], total });
    const commands = [{ filter: {}, options: { sort: { _id: 1 }, skip, limit } }];
    if (count) commands.push({ count: {} });
    assert.deepEqual(calls, commands);
  }
});

test('read failures return no partial results', async () => {
  const failure = new MongoServerError({ message: 'query failed' });
  for (const options of [{ rows: failure }, { rows: [{ _id: 'a' }], total: failure }, { rows: [{ _id: 'a', title: {} }] }]) {
    await assert.rejects(request({ pageSize: '1' }, options).response, { statusCode: 503 });
  }
});
