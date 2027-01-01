import assert from 'node:assert/strict';
import test from 'node:test';
import Fastify from 'fastify';
import * as bootstrap from '../../base/common/bootstrap.mjs';

test('Template registers its routes and schedules the shared background jobs', async t => {
  const app = Fastify();
  t.after(() => app.close());
  app.realDB = app.demoDB = { collection: name => {
    assert.equal(name, 'userSessionStates');
    return {};
  } };
  app.addHook('onRequest', async req => { req.db = app.realDB; });
  const serve = t.mock.fn(async register => register(app));
  const schedule = t.mock.fn();
  t.mock.module('../../base/common/bootstrap.mjs', { exports: { ...bootstrap, serve } });
  t.mock.module('../../base/domain/notifications/jobs.mjs', { exports: { schedule } });
  await import('../../app/nodejs/main.mjs');
  assert.equal(serve.mock.callCount(), 1);
  assert.equal(schedule.mock.callCount(), 1);
  const [server, jobs, check] = schedule.mock.calls[0].arguments;
  assert.equal(server, app);
  assert.deepEqual(Object.keys(jobs).sort(), [
    'account-deletion-warning', 'account-purge', 'integration-webhooks', 'media-deletion', 'notification-outbox',
  ]);
  assert.ok([check, ...Object.values(jobs)].every(handler => typeof handler === 'function'));
  for (const [method, url, status] of [
    ['GET', '/showcase/cards', 401], ['GET', '/navigator/chat-access', 401],
    ['PUT', '/navigator/chat-access/peer', 401], ['POST', '/auth/me/realtime/long-poll', 401],
    ['GET', '/operator/updates', 401], ['GET', '/navigator/contacts', 404], ['GET', '/payment-methods', 404],
  ]) assert.equal((await app.inject({ method, url })).statusCode, status, url);
  const failure = new Error('startup failed');
  serve.mock.mockImplementationOnce(async () => { throw failure; });
  await assert.rejects(import('../../app/nodejs/main.mjs?failure'), failure);
  assert.equal(schedule.mock.callCount(), 1);
});
