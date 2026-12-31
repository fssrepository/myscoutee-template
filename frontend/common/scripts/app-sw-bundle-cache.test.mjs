import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';

const source = readFileSync(new URL('../src/app-sw.js', import.meta.url), 'utf8');

function runtime(entries = [], previousEntries = [], mediaEntries = []) {
  const current = new Map(entries);
  const previous = new Map(previousEntries);
  const media = new Map(mediaEntries);
  const handlers = new Map();
  const fetched = [];
  const fetchOptions = [];
  let offline = false;
  let status = 200;
  let rejectStorage = false;
  const url = request => request.url ?? new URL(request, 'https://qa.example').href;
  const match = (cache, request) => cache.has(url(request))
    ? new Response(cache.get(url(request))) : undefined;
  const removed = [];
  const installed = [];
  const clients = [];
  const api = new Map();
  const context = vm.createContext({
    URL, Response, Headers, AbortSignal,
    Request: class extends Request {
      constructor(path, options) { super(new URL(path, 'https://qa.example'), options); }
    },
    caches: {
      open: async name => {
        const cache = name.includes('-media-') ? media : name.includes('-api-') ? api : current;
        return {
          match: async request => match(cache, request),
          put: async (request, response) => {
            if (rejectStorage) throw new Error('Quota exceeded');
            cache.set(url(request), await response.text());
          },
          keys: async () => Array.from(cache.keys(), value => new Request(value)),
          delete: async request => cache.delete(url(request)),
          addAll: async requests => {
            if (offline) throw new Error('Offline');
            installed.push(...requests);
          }
        };
      },
      match: async (request, options) => match(
        options.cacheName.endsWith('-previous') ? previous : current, request
      ),
      delete: async name => removed.push(name),
      keys: async () => ['unrelated', 'myscoutee-template-runtime-app-old', 'myscoutee-template-runtime-app-previous', 'myscoutee-template-runtime-app-v1']
    },
    fetch: async (request, options) => {
      fetched.push(request.url);
      fetchOptions.push(options);
      if (offline) throw new Error('Offline');
      return new Response('NETWORK BUNDLE', { status });
    },
    self: {
      location: { origin: 'https://qa.example' },
      clients: { claim: async () => clients.push('claimed') },
      skipWaiting: async () => clients.push('skip'),
      addEventListener: (name, handler) => handlers.set(name, handler)
    }
  });
  vm.runInContext(source, context, { filename: new URL('../src/app-sw.js', import.meta.url).href });
  return {
    fetched,
    fetchOptions,
    media, api, installed, removed, clients,
    async dispatch(name, event = {}) {
      let pending;
      handlers.get(name)({ origin: 'https://qa.example', ...event, waitUntil(task) { pending = task; } });
      await pending;
    },
    goOffline() { offline = true; },
    setStatus(code) { status = code; },
    storageFull() { rejectStorage = true; },
    // The production build injects hashed bundle paths into this list.
    addBuildAsset(path) { vm.runInContext('PRECACHE_URLS', context).push(path); },
    networkFirst: context.networkFirst,
    escapeHtml: context.escapeHtml,
    isStaticAsset: context.isStaticAsset,
    async load(path, destination, cache = 'default', headers) {
      let result, pending;
      const request = new Request(`https://qa.example${path}`, { cache, headers });
      Object.defineProperty(request, 'destination', { value: destination ?? (path.endsWith('.css') ? 'style' : /\.woff2?$/.test(path) ? 'font' : 'script') });
      if (destination === 'document') Object.defineProperty(request, 'mode', { value: 'navigate' });
      handlers.get('fetch')({
        request,
        waitUntil(task) { pending = task; },
        respondWith: response => { result = response; }
      });
      const response = await result;
      await pending;
      return response.text();
    }
  };
}

for (const path of ['/main-ABCDEFGH.js', '/chunk-1234ABCD.js', '/chunk-a1b2c3d4.js', '/styles-ABCDEFGH.css', '/media/roboto-latin-400-normal-LOX3CHMS.woff2', '/media/material-icons-JLIDJUWE.woff']) {
  test(`cached ${path} avoids another network download`, async () => {
    const app = runtime([[`https://qa.example${path}`, 'CACHED BUNDLE']]);
    assert.equal(await app.load(path), 'CACHED BUNDLE');
    assert.equal(app.fetched.length, 0);
  });
}

test('a changed hash downloads once and is reused on the next request', async () => {
  const app = runtime([['https://qa.example/chunk-AAAAAAAA.js', 'OLD BUNDLE']]);
  assert.equal(await app.load('/chunk-BBBBBBBB.js'), 'NETWORK BUNDLE');
  assert.equal(await app.load('/chunk-BBBBBBBB.js'), 'NETWORK BUNDLE');
  assert.equal(app.fetched.length, 1);
});

test('an open older tab can reuse its retained immutable chunk without a request', async () => {
  const app = runtime([], [['https://qa.example/chunk-AAAAAAAA.js', 'PREVIOUS BUNDLE']]);
  assert.equal(await app.load('/chunk-AAAAAAAA.js'), 'PREVIOUS BUNDLE');
  assert.equal(app.fetched.length, 0);
});

test('unhashed scripts still refresh from the network', async () => {
  const app = runtime([['https://qa.example/config.js', 'OLD CONFIG']]);
  assert.equal(await app.load('/config.js'), 'NETWORK BUNDLE');
  assert.equal(app.fetched.length, 1);
});

for (const path of ['/chunk-LAZY0001.js', '/media/roboto-latin-400-normal.woff2']) {
  test(`an on-demand ${path} remains available offline after use`, async () => {
    const app = runtime();
    assert.equal(await app.load(path), 'NETWORK BUNDLE');
    app.goOffline();
    assert.equal(await app.load(path), 'NETWORK BUNDLE');
  });
}

for (const path of ['/media/roboto-latin-400-normal-LOX3CHMS.woff2', '/media/material-icons-JLIDJUWE.woff']) {
  test(`a new immutable ${path} can reuse HTTP cache and then stays in the worker cache`, async () => {
    const app = runtime();
    assert.equal(await app.load(path), 'NETWORK BUNDLE');
    assert.equal(await app.load(path), 'NETWORK BUNDLE');
    assert.equal(app.fetched.length, 1);
    assert.equal(app.fetchOptions[0]?.cache, 'default');
  });
}

test('a precached logo is reused without a second download or a second cache copy', async () => {
  const path = '/assets/logo/heart.webp';
  const app = runtime([[`https://qa.example${path}`, 'PRECACHED LOGO']]);
  assert.equal(await app.load(path, 'image'), 'PRECACHED LOGO');
  assert.equal(app.fetched.length, 0);
  assert.equal(app.media.size, 0);
});

test('on-demand public images use their exact URL and remain available offline', async () => {
  const first = '/media/public?key=images/system/idea-posts/first/medium.webp';
  const second = '/media/public?key=images/system/idea-posts/second/medium.webp';
  const app = runtime();
  assert.equal(await app.load(first, 'image'), 'NETWORK BUNDLE');
  assert.equal(await app.load(first, 'image'), 'NETWORK BUNDLE');
  assert.deepEqual(app.fetched, [`https://qa.example${first}`]);
  assert.equal(await app.load(second, 'image'), 'NETWORK BUNDLE');
  assert.equal(app.fetched.length, 2);
  app.goOffline();
  assert.equal(await app.load(first, 'image'), 'NETWORK BUNDLE');
  assert.equal(await app.load(second, 'image'), 'NETWORK BUNDLE');
  assert.equal(app.fetched.length, 2);
});

for (const path of [
  '/media/public?key=images/system/idea-posts/idea-social-first-dating/v1/medium.webp',
  '/api/media/public?key=images%2Fsystem%2Fidea-posts%2Ffirst%2Fv1%2Flarge.webp'
]) {
  test(`a new build bypasses the old HTTP copy of ${path} only on the first load`, async () => {
    const app = runtime();
    assert.equal(await app.load(path, 'image'), 'NETWORK BUNDLE');
    assert.equal(app.fetchOptions[0]?.cache, 'reload');
    assert.equal(await app.load(path, 'image'), 'NETWORK BUNDLE');
    assert.equal(app.fetched.length, 1);
  });
}

test('a forced cover refresh replaces a stale worker entry and survives an offline reload', async () => {
  const path = '/media/public?key=images/system/idea-posts/first/v1/medium.webp';
  const app = runtime([], [], [[`https://qa.example${path}`, 'OLD PHOTO']]);
  assert.equal(await app.load(path, 'image', 'reload'), 'NETWORK BUNDLE');
  assert.equal(await app.load(path, 'image'), 'NETWORK BUNDLE');
  assert.equal(app.fetched.length, 1);
  app.goOffline();
  assert.equal(await app.load(path, 'image', 'no-cache'), 'NETWORK BUNDLE');
  assert.equal(app.fetched.length, 2);
});

test('unrelated public images keep the browser HTTP cache policy', async () => {
  const app = runtime();
  await app.load('/media/public?key=images/demo-profiles/first/medium.webp', 'image');
  assert.equal(app.fetchOptions[0]?.cache ?? 'default', 'default');
});

test('offline navigation clears cached readiness and debug while leaving other data intact', async () => {
  const app = runtime([['https://qa.example/entry', [
    '<script id="myscoutee-runtime-status" type="application/json">{"ready":true}</script>',
    '<script id="myscoutee-landing-debug" type="application/json">1</script>',
    '<script id="other">1</script>'
  ].join('')]]);
  app.goOffline();
  assert.equal(await app.load('/entry', 'document'), [
    '<script id="myscoutee-runtime-status" type="application/json">null</script>',
    '<script id="myscoutee-landing-debug" type="application/json">0</script>',
    '<script id="other">1</script>'
  ].join(''));
});

test('install reloads the shell and rolls back an incomplete precache', async () => {
  const app = runtime();
  await app.dispatch('install');
  assert.ok(app.installed.some(request => request.url === 'https://qa.example/index.html'));
  assert.ok(app.installed.every(request => request.cache === 'reload'));
  assert.deepEqual(app.removed, []);
  app.goOffline();
  await assert.rejects(app.dispatch('install'), /Offline/);
  assert.deepEqual(app.removed, ['myscoutee-template-runtime-app-v1']);
});

test('activation retains the previous bundle cache while purging private data', async () => {
  const app = runtime();
  app.api.set('https://qa.example/api/auth/me', 'account');
  app.media.set('https://qa.example/media/private', 'private');
  app.media.set('https://qa.example/assets/logo.webp', 'logo');
  await app.dispatch('activate');
  assert.deepEqual(app.removed, ['myscoutee-template-runtime-app-old']);
  assert.deepEqual(app.clients, ['claimed']);
  assert.equal(app.api.size, 0);
  assert.deepEqual([...app.media.values()], ['logo']);
});

test('only same-origin messages can activate a waiting worker or set offline branding', async () => {
  const app = runtime();
  const data = { type: 'DEPLOYMENT_BRANDING', branding: { productName: ' A & <B> ', logoUrl: '/logo.png' } };
  await app.dispatch('message', { data, origin: 'https://another.example' });
  assert.equal(app.api.size, 0);
  await app.dispatch('message', { data });
  await app.dispatch('message', { data: { type: 'SKIP_WAITING' } });
  assert.deepEqual(app.clients, ['skip']);
  app.goOffline();
  assert.match(await app.load('/entry', 'document'), /<title>A &amp; &lt;B&gt;<\/title>/);
});

test('a stale landing page refreshes its own group and language without leaking into another group', async () => {
  const path = '/api/landing/content?group=A&lang=en';
  const app = runtime();
  app.api.set('https://qa.example' + path, 'A');
  assert.equal(await app.load(path, ''), 'A');
  app.goOffline();
  assert.equal(await app.load(path, ''), 'NETWORK BUNDLE');
  assert.equal(await app.load('/api/landing/content?group=B&lang=en', ''), '');
});

test('the build id is sent only to the requesting same-origin port', async () => {
  const app = runtime();
  const ids = [];
  const event = { data: { type: 'GET_BUILD_ID' }, ports: [{ postMessage: value => ids.push(value.buildId) }] };
  await app.dispatch('message', { ...event, origin: 'https://other.example' });
  await app.dispatch('message', { data: event.data });
  assert.deepEqual(ids, []);
  await app.dispatch('message', event);
  assert.deepEqual(ids, ['']);
});

test('writes, worker upgrades and third-party assets bypass the cache', async () => {
  const app = runtime();
  for (const [url, method, destination] of [
    ['https://qa.example/api/landing/content', 'POST', ''],
    ['https://qa.example/app-sw.js', 'GET', 'worker'],
    ['https://other.example/main.js', 'GET', 'script'],
    ['https://other.example/assets/logo.png', 'GET', 'image'],
    ['https://qa.example/account/private.png', 'GET', 'image']
  ]) {
    const request = new Request(url, { method });
    Object.defineProperty(request, 'destination', { value: destination });
    await app.dispatch('fetch', { request, respondWith: () => assert.fail(url) });
  }
  assert.deepEqual(app.fetched, []);
});

test('locale requests without a destination replace stale translations for offline use', async () => {
  const path = '/assets/i18n/hu.json';
  const app = runtime([['https://qa.example' + path, 'OLD']]);
  assert.equal(await app.load(path, ''), 'NETWORK BUNDLE');
  assert.equal(app.fetchOptions[0].cache, 'no-store');
  app.goOffline();
  assert.equal(await app.load(path, ''), 'NETWORK BUNDLE');
});

test('a successful navigation is retained for an offline restart on that route', async () => {
  const app = runtime();
  assert.equal(await app.load('/entry', 'document'), 'NETWORK BUNDLE');
  assert.equal(app.fetchOptions[0].cache, 'no-store');
  app.goOffline();
  assert.equal(await app.load('/entry', 'document'), 'NETWORK BUNDLE');
});

test('an unseen route falls back to the installed index with stale readiness removed', async () => {
  const app = runtime([['https://qa.example/index.html',
    '<script id="myscoutee-runtime-status">{"ready":true}</script><main>App</main>']]);
  app.goOffline();
  assert.equal(await app.load('/new-route', 'document'),
    '<script id="myscoutee-runtime-status">null</script><main>App</main>');
});

test('installation uses the browser cache for content-hashed release files only', async () => {
  const app = runtime();
  app.addBuildAsset('./main-1A2B3C4D.js');
  app.addBuildAsset('./styles-AABBCCDD.css');
  await app.dispatch('install');
  const immutable = app.installed.filter(request => request.cache === 'default');
  assert.deepEqual(immutable.map(request => new URL(request.url).pathname), ['/main-1A2B3C4D.js', '/styles-AABBCCDD.css']);
});

test('missing keys and private paths never enter the public media cache', async () => {
  const app = runtime();
  for (const path of ['/media/public', '/api/media/public?key=', '/media/public?key=private/avatar', '/api/account']) {
    await app.dispatch('fetch', {
      request: { url: 'https://qa.example' + path, method: 'GET', destination: path === '/api/account' ? '' : 'image' },
      respondWith: () => assert.fail(path)
    });
  }
  assert.equal(app.media.size, 0);
  assert.deepEqual(app.fetched, []);
});

test('HTML assets open offline independently from a cached application shell', async () => {
  const app = runtime([['https://qa.example/index.html', 'APP'], ['https://qa.example/assets/terms.html', 'TERMS']]);
  app.goOffline();
  assert.equal(await app.load('/assets/terms.html', 'document'), 'TERMS');
  assert.equal(await app.load('/assets/other.html', 'document'), '<!doctype html><title></title><body></body>');
  assert.equal(await app.load('/assets/unknown', 'document'), 'APP');
});

test('static asset classification includes workers, manifests and index requests', async () => {
  const app = runtime();
  for (const [path, destination] of [['/helper.js', 'worker'], ['/manifest.webmanifest', 'manifest'], ['/', ''], ['/index.html', '']]) {
    assert.equal(await app.load(path, destination), 'NETWORK BUNDLE');
  }
  assert.equal(app.isStaticAsset(new URL('https://qa.example/assets/logo.png'), { destination: 'image' }), true);
  assert.equal(app.isStaticAsset(new URL('https://qa.example/private'), { destination: '' }), false);
  assert.equal(app.fetched.length, 4);
});

test('non-navigation fallback returns the cached resource intact and works without a deadline', async () => {
  const app = runtime([['https://qa.example/probe', '<script id="myscoutee-runtime-status">1</script>']]);
  const request = new Request('https://qa.example/probe');
  app.setStatus(503);
  const initial = await app.networkFirst(request, 'myscoutee-template-runtime-app-v1');
  assert.equal(initial.status, 503);
  assert.equal(app.fetchOptions[0].signal, undefined);
  app.goOffline();
  const cached = await app.networkFirst(request, 'myscoutee-template-runtime-app-v1');
  assert.equal(await cached.text(), '<script id="myscoutee-runtime-status">1</script>');
  const missing = await app.networkFirst(new Request('https://qa.example/never-seen'), 'myscoutee-template-runtime-app-v1');
  assert.equal(missing.status, 503);
});

test('a failed asset refresh keeps the previous response and exposes an uncached failure', async () => {
  const app = runtime([['https://qa.example/config.js', 'GOOD']]);
  app.setStatus(500);
  assert.equal(await app.load('/config.js'), 'GOOD');
  assert.equal(await app.load('/other.js'), 'NETWORK BUNDLE');
  app.goOffline();
  assert.equal(await app.load('/config.js'), 'GOOD');
  assert.equal(await app.load('/other.js'), '');
});

test('an unsuccessful response never poisons landing or media caches', async () => {
  const app = runtime();
  app.setStatus(404);
  await app.load('/api/landing/content?lang=de', '');
  await app.load('/media/public?key=images/system/cover', 'image');
  assert.equal(app.api.size, 0);
  assert.equal(app.media.size, 0);
  app.goOffline();
  assert.equal(await app.load('/media/public?key=images/system/cover', 'image'), '');
});

test('quota exhaustion still returns the downloaded document, script and cover', async () => {
  const app = runtime();
  app.storageFull();
  assert.equal(await app.load('/entry', 'document'), 'NETWORK BUNDLE');
  assert.equal(await app.load('/config.js'), 'NETWORK BUNDLE');
  assert.equal(await app.load('/api/landing/content?lang=hu', ''), 'NETWORK BUNDLE');
  assert.equal(app.api.size, 0);
  assert.equal(await app.load('/media/public?key=public/demo/cover', 'image'), 'NETWORK BUNDLE');
  assert.equal(app.media.size, 0);
});

test('invalid deployment branding leaves the offline shell unbranded', async () => {
  const app = runtime();
  await app.dispatch('message', { data: { type: 'DEPLOYMENT_BRANDING', branding: 'bad' } });
  app.goOffline();
  assert.equal(app.escapeHtml(null), '');
  assert.equal(await app.load('/', 'document'), '<!doctype html><title></title><body></body>');
});

test('explicit landing revalidation returns fresh text immediately and preserves the exact offline fallback', async () => {
  const app = runtime();
  const path = '/api/landing/content?lang=de&groupId=A';
  const read = url => app.load(url, '', 'default', { 'Cache-Control': 'no-cache' });
  app.api.set('https://qa.example' + path, 'OLD');
  assert.equal(await read(path), 'NETWORK BUNDLE');
  assert.equal(app.fetched.length, 1);
  app.goOffline();
  assert.equal(await read(path), 'NETWORK BUNDLE');
  assert.equal(await read(path.replace('de', 'es')), '');
  assert.equal(await read(path.replace('=A', '=B')), '');
});
