import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';

const source = readFileSync(new URL('../src/app-sw.js', import.meta.url), 'utf8');
function worker(clients, branding, offline, overrides = {}) {
  const handlers = new Map(), notifications = [], opened = [];
  const context = vm.createContext({
    URL, Response, Request,
    caches: { open: async () => ({ match: async () => offline ? null : ({ json: async () => branding }) }) },
    fetch: async () => { throw new Error('offline'); },
    ...overrides,
    self: {
      location: { origin: 'https://qa.example' },
      registration: { scope: 'https://qa.example/app/', showNotification: async (...args) => notifications.push(args) },
      clients: { matchAll: async () => clients, openWindow: async url => opened.push(url) },
      addEventListener: (name, fn) => handlers.set(name, fn)
    }
  });
  vm.runInContext(source, context, { filename: new URL('../src/app-sw.js', import.meta.url).href });
  async function push(data) {
    let pending;
    handlers.get('push')({ data, waitUntil(task) { pending = task; } });
    await pending;
    return notifications;
  }
  return { handlers, notifications, opened, push };
}

async function deliver(clients, branding = { productName: 'QA' }, { offline = false, payload = {} } = {}) {
  return worker(clients, branding, offline).push({
    json: () => ({ data: { title: 'Chat', body: 'Message', tag: 'chat-qa', url: '/app/game?chatId=qa', ...payload } })
  });
}

test('visible app handles foreground delivery without a system notification', async () => {
  assert.equal((await deliver([{ url: 'https://qa.example/app/game', visibilityState: 'visible' }])).length, 0);
});
test('background app receives one notification with its tag and target', async () => {
  const notifications = await deliver([{ url: 'https://qa.example/app/game', visibilityState: 'hidden' }]);
  assert.equal(notifications.length, 1);
  assert.equal(notifications[0][1].tag, 'chat-qa');
  assert.equal(notifications[0][1].data.url, '/app/game?chatId=qa');
});
test('closed app receives one system notification', async () => {
  assert.equal((await deliver([])).length, 1);
});
test('another visible surface outside app scope does not suppress delivery', async () => {
  assert.equal((await deliver([{ url: 'https://qa.example/other', visibilityState: 'visible' }])).length, 1);
});


test('a missing saved logo is not replaced with bundled branding', async () => {
  const notifications = await deliver([], { productName: 'Configured', logoUrl: '' });
  assert.equal(notifications[0][1].icon, '');
  assert.equal(notifications[0][1].badge, '');
});

test('cold offline push uses the supplied title without inventing app branding', async () => {
  const notifications = await deliver([], {}, { offline: true });
  assert.equal(notifications[0][0], 'Chat');
  assert.equal(notifications[0][1].icon, '');
  assert.equal(notifications[0][1].badge, '');
});

test('configured app badge and sender photo retain distinct roles', async () => {
  const notifications = await deliver([], { productName: 'Configured', logoUrl: '/media/public?key=public/branding/logo.webp' },
    { payload: { icon: '/media/sender.webp' } });
  assert.equal(notifications[0][1].icon, '/media/sender.webp');
  assert.equal(notifications[0][1].badge, 'https://qa.example/media/public?key=public/branding/logo.webp');
});

for (const running of [true, false]) {
  test('notification click ' + (running ? 'focuses the existing client' : 'opens the app'), async () => {
    const calls = [];
    const clients = running ? [{
      focus: async () => calls.push('focus'),
      navigate: async target => calls.push(target)
    }] : [];
    const { handlers, opened } = worker(clients);
    let completion;
    handlers.get('notificationclick')({
      notification: { close: () => calls.push('close'), data: running ? { url: '/chat/1' } : {} },
      waitUntil: task => { completion = task; }
    });
    await completion;
    assert.deepEqual(calls, running ? ['close', 'focus', 'https://qa.example/chat/1'] : ['close']);
    assert.deepEqual(opened, running ? [] : ['https://qa.example/game']);
  });
}

test('no notification is sent for an empty push event', async () => {
  assert.deepEqual(await worker([]).push(null), []);
});

test('a plain text message uses the local product name and default route', async () => {
  const [[title, options]] = await worker([], { productName: 'Local' }).push({
    json: () => JSON.parse('plain text'),
    text: () => 'Message'
  });
  assert.equal(title, 'Local');
  assert.equal(options.body, 'Message');
  assert.equal(options.data.url, '/game');
});

test('notification fields take precedence over data and keep the click action', async () => {
  const [[title, options]] = await worker([], {}).push({ json: () => ({
    notification: { title: 'Notice', body: 'Updated', icon: '/photo', badge: '/badge', tag: 'one' },
    data: { title: 'Other', body: 'Ignored', click_action: '/updates' }
  }) });
  assert.equal(title, 'Notice');
  assert.equal(options.body, 'Updated');
  assert.equal(options.icon, '/photo');
  assert.equal(options.badge, '/badge');
  assert.equal(options.tag, 'one');
  assert.equal(options.data.url, '/updates');
});

test('invalid saved branding is removed, downloaded once and reused', async () => {
  const deleted = [];
  let saved = 'invalid', requests = 0;
  const cache = {
    match: async () => new Response(saved),
    delete: async key => deleted.push(key),
    put: async (key, response) => {
      assert.equal(key, deleted[0]);
      saved = await response.text();
    }
  };
  const app = worker([], null, false, {
    caches: { open: async () => cache },
    fetch: async (path, options) => {
      requests++;
      assert.equal(path, './api/deployment/configuration');
      assert.equal(options.cache, 'no-store');
      return Response.json({ productName: ' Local ', homeLabel: ' Home ', logoUrl: '/logo.png', other: 1 });
    }
  });
  const payload = { json: () => ({}) };
  await app.push(payload);
  const notices = await app.push(payload);
  assert.deepEqual(deleted, ['./__deployment-branding__']);
  assert.deepEqual(JSON.parse(saved), { productName: 'Local', homeLabel: 'Home', logoUrl: 'https://qa.example/logo.png' });
  assert.equal(requests, 1);
  assert.equal(notices.length, 2);
  assert.equal(notices[0][0], 'Local');
  assert.equal(notices[1][1].badge, 'https://qa.example/logo.png');
});

test('a failed configuration response does not replace the notification content', async () => {
  const [[title, options]] = await worker([], null, true, {
    fetch: async () => Response.json({ productName: 'Error page' }, { status: 503 })
  }).push({ json: () => ({ notification: { body: 'Message' } }) });
  assert.equal(title, '');
  assert.equal(options.body, 'Message');
});

for (const logoUrl of ['http://[', 'http://other.example/logo', 'https://user:pass@other.example/logo']) {
  test('invalid or unsafe branding cannot supply a notification image ' + logoUrl, async () => {
    const [[, options]] = await deliver([], { logoUrl });
    assert.equal(options.icon, '');
    assert.equal(options.badge, '');
  });
}

test('clicking focuses a client without navigation support without opening a second window', async () => {
  const calls = [];
  const { handlers, opened } = worker([{}, { focus: async () => calls.push('focus') }]);
  let pending;
  handlers.get('notificationclick')({
    notification: { close: () => calls.push('close') },
    waitUntil(task) { pending = task; }
  });
  await pending;
  assert.deepEqual(calls, ['close', 'focus']);
  assert.deepEqual(opened, []);
});

test('a notification without a target still opens the default app route', async () => {
  const [[, options]] = await deliver([], { productName: 'Example' }, { payload: { url: '', click_action: '' } });
  assert.equal(options.data.url, '/game');
});
