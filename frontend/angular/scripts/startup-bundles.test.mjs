import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
import { consolidateStartupBundles } from '@fssrepository/myscoutee-base/startup-bundles';

function fixture({ localAdapters = false, httpEntryAdapters = false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'myscoutee-startup-bundles-'));
  const files = {
    'chunk-BOOT0001.js': 'export const token = {}; export const state = {ready:false};',
    'chunk-SHARED01.js': `import {token,state} from './chunk-BOOT0001.js'; if(!state.ready) throw Error('App evaluated before environment selection'); export const service={token};`,
    'chunk-APP00001.js': `import {service} from './chunk-SHARED01.js'; export class App { static service=service; }`,
    'chunk-CONFIG01.js': `import {service} from './chunk-SHARED01.js'; export const appConfig={service};`,
    'chunk-ENTRY001.js': `import {service} from './chunk-SHARED01.js'; export class EntryPageComponent { static service=service; } export const openFeature=()=>import('./chunk-FEATURE1.js'); export const openHome=()=>import('./chunk-HOME0001.js'); export const openMenu=()=>import('./chunk-MENU0001.js');`,
    'chunk-MEMBER01.js': `import {service} from './chunk-SHARED01.js'; export const memberService={rootService:service};`,
    'chunk-HOME0001.js': `import {memberService} from './chunk-MEMBER01.js'; globalThis.__homeLoaded=true; export class HomeComponent {static service=memberService;}`,
    'chunk-MENU0001.js': `import {memberService} from './chunk-MEMBER01.js'; globalThis.__menuLoaded=true; export class SideMenuComponent {static service=memberService;}`,
    'chunk-FEATURE1.js': `import {service} from './chunk-SHARED01.js'; globalThis.__optionalFeatureLoaded=true; export {service};`,
    'main-ORIGINAL.js': `import {state} from './chunk-BOOT0001.js'; globalThis.__startupBundleProof=(async()=>{state.ready=true;const [app,config,entry]=await Promise.all([import('./chunk-APP00001.js'),import('./chunk-CONFIG01.js'),import('./chunk-ENTRY001.js')]);return {app,config,entry};})();`
  };
  const entries = {
    'main-ORIGINAL.js': 'src/main.ts', 'chunk-APP00001.js': 'node_modules/@fssrepository/myscoutee-base/dist/app/app.js',
    'chunk-CONFIG01.js': 'node_modules/@fssrepository/myscoutee-base/dist/app/app.config.js',
    'chunk-ENTRY001.js': 'src/app/entry/components/entry-page.component.ts',
    'chunk-HOME0001.js': 'src/app/member/components/member-page.component.ts',
    'chunk-MENU0001.js': 'src/app/shared/ui/components/side-menu/side-menu.component.ts'
  };
  if (localAdapters) {
    files['chunk-LOCAL001.js'] = `import {service} from './chunk-SHARED01.js'; globalThis.__localAdaptersLoaded=true; export const localAdapter={service};`;
    files['chunk-HTTP0001.js'] = `import {service} from './chunk-SHARED01.js'; globalThis.__httpAdaptersLoaded=true; export const httpAdapter={service};`;
    files['chunk-ENTRY001.js'] += ` export const openLocalAdapters=()=>import('./chunk-LOCAL001.js'); export const openHttpAdapters=()=>import('./chunk-HTTP0001.js');`;
    entries['chunk-LOCAL001.js'] = 'src/app/shared/core/base/local-adapters.ts';
    entries['chunk-HTTP0001.js'] = 'src/app/shared/core/base/http-adapters.ts';
  }
  if (httpEntryAdapters) {
    files['chunk-PUBLIC01.js'] = 'export const publicAdapter={};';
    files['chunk-HTTP0001.js'] = "import {publicAdapter} from './chunk-PUBLIC01.js'; globalThis.__httpAdaptersLoaded=true; export {publicAdapter};";
    files['chunk-ENTRY001.js'] += " export const openPublicAdapters=()=>import('./chunk-PUBLIC01.js');";
    entries['chunk-PUBLIC01.js'] = 'node_modules/@fssrepository/myscoutee-base/dist/app/shared/core/base/http-entry-adapters.js';
  }
  for (const [name, source] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), source);
  fs.writeFileSync(path.join(dir, 'browser-stats.json'), JSON.stringify({ outputs: Object.fromEntries(
    Object.keys(files).map(name => [name, entries[name] ? {entryPoint:entries[name]} : {}])
  ) }));
  fs.writeFileSync(path.join(dir, 'index.html'), '<link rel="modulepreload" href="chunk-BOOT0001.js"><script type="module" src="main-ORIGINAL.js"></script>');
  return dir;
}

test('keeps only the build profile adapter side in the existing startup pair and preserves shared identities', async () => {
  for (const standalone of [false, true]) {
    const dir = fixture({ localAdapters: true });
    try {
      const manifest = await consolidateStartupBundles(dir, { localAdaptersInStartup: standalone });
      assert.equal(manifest.startup.length, 2);
      await import(pathToFileURL(path.join(dir, manifest.main)));
      const { app, entry } = await globalThis.__startupBundleProof;
      assert.equal(globalThis.__localAdaptersLoaded, standalone ? true : undefined);
      assert.equal(globalThis.__httpAdaptersLoaded, standalone ? undefined : true);
      const selected = standalone ? await entry.openLocalAdapters() : await entry.openHttpAdapters();
      assert.equal((standalone ? selected.localAdapter : selected.httpAdapter).service, app.App.service);
      const counterpart = standalone ? await entry.openHttpAdapters() : await entry.openLocalAdapters();
      assert.equal((standalone ? counterpart.httpAdapter : counterpart.localAdapter).service, app.App.service);
      assert.equal(globalThis.__localAdaptersLoaded, true);
      assert.equal(globalThis.__httpAdaptersLoaded, true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
      delete globalThis.__localAdaptersLoaded;
      delete globalThis.__httpAdaptersLoaded;
      delete globalThis.__startupBundleProof;
    }
  }
});

test('loads optional Firebase SDKs together without evaluating them on the landing', async () => {
  const dir = fixture();
  try {
    const metadata = JSON.parse(fs.readFileSync(path.join(dir, 'browser-stats.json')));
    const authSource = 'src/app/shared/core/base/services/accounts/firebase-auth.service.ts';
    const messagingSource = 'node_modules/firebase/messaging/dist/esm/index.esm.js';
    fs.writeFileSync(path.join(dir, 'chunk-AUTH0001.js'), "import {service} from './chunk-SHARED01.js'; globalThis.__firebaseAuthLoaded=true; export {service};");
    fs.writeFileSync(path.join(dir, 'chunk-PUSH0001.js'), "import {service} from './chunk-SHARED01.js'; globalThis.__firebaseMessagingLoads=(globalThis.__firebaseMessagingLoads??0)+1; export {service};");
    metadata.outputs['chunk-AUTH0001.js'] = {entryPoint:authSource};
    metadata.outputs['chunk-PUSH0001.js'] = {entryPoint:messagingSource};
    fs.appendFileSync(path.join(dir, 'chunk-ENTRY001.js'), " export const openAuth=()=>import('./chunk-AUTH0001.js'); export const openMessaging=()=>import('./chunk-PUSH0001.js');");
    fs.writeFileSync(path.join(dir, 'browser-stats.json'), JSON.stringify(metadata));
    const manifest = await consolidateStartupBundles(dir);
    const authChunk = manifest.loads[authSource][0];
    assert.equal(authChunk, manifest.loads[messagingSource][0]);
    assert.ok(!manifest.startup.includes(authChunk));
    assert.equal(manifest.files.length, 6);
    await import(pathToFileURL(path.join(dir, manifest.main)));
    const {app, entry} = await globalThis.__startupBundleProof;
    assert.equal(globalThis.__firebaseAuthLoaded, undefined);
    assert.equal(globalThis.__firebaseMessagingLoads, undefined);
    const messaging = await entry.openMessaging();
    assert.equal(messaging.service, app.App.service);
    assert.equal(globalThis.__firebaseAuthLoaded, true);
    assert.equal(globalThis.__firebaseMessagingLoads, 1);
    assert.equal((await entry.openAuth()).service, messaging.service);
    assert.equal(globalThis.__firebaseMessagingLoads, 1);
  } finally {
    fs.rmSync(dir, {recursive:true, force:true});
    for (const key of ['__startupBundleProof', '__firebaseAuthLoaded', '__firebaseMessagingLoads']) delete globalThis[key];
  }
});

test('keeps startup preloads outside an earlier optional script condition', async () => {
  const dir = fixture();
  try {
    const index = path.join(dir, 'index.html');
    fs.writeFileSync(index, '<!--# if expr="$optional = 1" --><script src="assets/optional.js" async></script><!--# endif -->'
      + fs.readFileSync(index, 'utf8'));
    const manifest = await consolidateStartupBundles(dir);
    const html = fs.readFileSync(index, 'utf8');
    const conditional = html.match(/<!--# if[\s\S]*?<!--# endif -->/)[0];
    assert.ok(!conditional.includes('modulepreload'));
    const enabledOrDisabled = html.replace(conditional, '');
    const preloads = [...enabledOrDisabled.matchAll(/<link rel="modulepreload" href="([^"]+)">/g)].map(match => match[1]);
    assert.deepEqual(preloads, manifest.startup.filter(name => name !== manifest.main));
    assert.ok(enabledOrDisabled.indexOf('modulepreload') < enabledOrDisabled.indexOf(`src="${manifest.main}"`));
  } finally {
    fs.rmSync(dir, {recursive:true, force:true});
  }
});

test('groups startup while preserving environment ordering, shared identities and genuinely lazy features', async () => {
  const dir = fixture();
  try {
    const manifest = await consolidateStartupBundles(dir);
    assert.equal(manifest.startup.length, 2);
    assert.equal(manifest.files.length, 5);
    const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
    assert.ok(html.includes(manifest.main));
    const preloads = [...html.matchAll(/<link rel="modulepreload" href="([^"]+)">/g)].map(match => match[1]);
    assert.deepEqual(preloads, manifest.startup.filter(name => name !== manifest.main));
    assert.ok(!html.includes('chunk-BOOT0001.js'));
    assert.ok(!fs.existsSync(path.join(dir, 'main-ORIGINAL.js')));
    assert.ok(!fs.existsSync(path.join(dir, 'browser-stats.json')));
    await import(pathToFileURL(path.join(dir, manifest.main)));
    const { app, config, entry } = await globalThis.__startupBundleProof;
    assert.equal(app.App.service, config.appConfig.service);
    assert.equal(app.App.service, entry.EntryPageComponent.service);
    assert.equal(globalThis.__optionalFeatureLoaded, undefined);
    const feature = await entry.openFeature();
    assert.equal(globalThis.__optionalFeatureLoaded, true);
    assert.equal(feature.service, app.App.service);
  } finally {
    fs.rmSync(dir, {recursive:true,force:true});
    delete globalThis.__startupBundleProof;
    delete globalThis.__optionalFeatureLoaded;
  }
});

test('shares lazy base services and their facade without another physical request or early evaluation', async () => {
  const dir = fixture();
  try {
    const metadata = JSON.parse(fs.readFileSync(path.join(dir, 'browser-stats.json')));
    fs.writeFileSync(path.join(dir, 'chunk-SERVICE1.js'), 'globalThis.__baseServiceLoads=(globalThis.__baseServiceLoads??0)+1; export class ResourceService {}');
    metadata.outputs['chunk-SERVICE1.js'] = {inputs:{
      'src/app/shared/core/base/services/integrations/integration.service.ts':{bytesInOutput:100}
    }};
    fs.appendFileSync(path.join(dir, 'chunk-FEATURE1.js'), " export {ResourceService} from './chunk-SERVICE1.js';");
    fs.writeFileSync(path.join(dir, 'chunk-SECOND01.js'), "export {ResourceService} from './chunk-SERVICE1.js'; export const second=true;");
    metadata.outputs['chunk-SECOND01.js'] = {entryPoint:'src/app/second-popup.ts'};
    fs.writeFileSync(path.join(dir, 'chunk-FACADE01.js'), "export {ResourceService} from './chunk-SERVICE1.js';");
    metadata.outputs['chunk-FACADE01.js'] = {entryPoint:'src/app/resource-service.ts'};
    fs.appendFileSync(path.join(dir, 'chunk-ENTRY001.js'), " export const openSecond=()=>import('./chunk-SECOND01.js'); export const openFacade=()=>import('./chunk-FACADE01.js');");
    fs.writeFileSync(path.join(dir, 'browser-stats.json'), JSON.stringify(metadata));
    const manifest = await consolidateStartupBundles(dir);
    assert.equal(manifest.files.length, 6);
    assert.equal(manifest.startup.length, 2);
    await import(pathToFileURL(path.join(dir, manifest.main)));
    const {entry} = await globalThis.__startupBundleProof;
    assert.equal(globalThis.__baseServiceLoads, undefined);
    assert.equal(globalThis.__homeLoaded, undefined);
    const feature = await entry.openFeature();
    assert.equal(globalThis.__baseServiceLoads, 1);
    assert.equal(feature.ResourceService, (await entry.openSecond()).ResourceService);
    assert.equal(feature.ResourceService, (await entry.openFacade()).ResourceService);
    assert.equal(globalThis.__baseServiceLoads, 1);
  } finally {
    fs.rmSync(dir, {recursive:true, force:true});
    for (const key of ['__baseServiceLoads','__startupBundleProof','__optionalFeatureLoaded','__homeLoaded','__menuLoaded']) delete globalThis[key];
  }
});

test('a shared public popup helper does not load workspace HTTP constructors', async () => {
  const dir = fixture({localAdapters:true, httpEntryAdapters:true});
  try {
    fs.writeFileSync(path.join(dir, 'chunk-CHOICE01.js'), 'export const choice={};');
    fs.writeFileSync(path.join(dir, 'chunk-DEMO0001.js'), "export {choice} from './chunk-CHOICE01.js';");
    fs.appendFileSync(path.join(dir, 'chunk-HTTP0001.js'), " export {choice} from './chunk-CHOICE01.js';");
    fs.appendFileSync(path.join(dir, 'chunk-ENTRY001.js'), " export const openDemo=()=>import('./chunk-DEMO0001.js');");
    const metadata = JSON.parse(fs.readFileSync(path.join(dir, 'browser-stats.json')));
    metadata.outputs['chunk-CHOICE01.js'] = {inputs:{'src/app/shared/core/common/user-profile-state.ts':{bytesInOutput:20}}};
    metadata.outputs['chunk-DEMO0001.js'] = {entryPoint:'src/app/shared/ui/components/demo-bootstrap-selector/demo-bootstrap-selector.component.ts'};
    fs.writeFileSync(path.join(dir, 'browser-stats.json'), JSON.stringify(metadata));
    const manifest = await consolidateStartupBundles(dir);
    assert.ok(manifest.loads['src/app/shared/core/base/http-entry-adapters.ts'].every(file => manifest.startup.includes(file)));
    await import(pathToFileURL(path.join(dir, manifest.main)));
    const {entry} = await globalThis.__startupBundleProof;
    const demo = await entry.openDemo();
    assert.equal(globalThis.__httpAdaptersLoaded, undefined);
    assert.equal(demo.choice, (await entry.openHttpAdapters()).choice);
    assert.equal(globalThis.__httpAdaptersLoaded, true);
  } finally {
    fs.rmSync(dir, {recursive:true, force:true});
    for (const key of ['__startupBundleProof','__httpAdaptersLoaded','__localAdaptersLoaded']) delete globalThis[key];
  }
});

test('loads the template member content together while keeping it outside anonymous startup', async () => {
  const dir = fixture();
  try {
    await consolidateStartupBundles(dir);
    const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'startup-bundles.json')));
    await import(pathToFileURL(path.join(dir, manifest.main)));
    const {app, entry} = await globalThis.__startupBundleProof;
    assert.equal(globalThis.__homeLoaded, undefined);
    assert.equal(globalThis.__menuLoaded, undefined);
    const menu = await entry.openMenu();
    assert.equal(globalThis.__menuLoaded, true);
    assert.equal(globalThis.__homeLoaded, true);
    assert.equal(menu.SideMenuComponent.service.rootService, app.App.service);
    const home = await entry.openHome();
    assert.equal(globalThis.__homeLoaded, true);
    assert.equal(home.HomeComponent.service, menu.SideMenuComponent.service);
    assert.equal(globalThis.__optionalFeatureLoaded, undefined);
  } finally {
    fs.rmSync(dir, {recursive:true,force:true});
    delete globalThis.__startupBundleProof;
    delete globalThis.__homeLoaded;
    delete globalThis.__menuLoaded;
  }
});

test('absorbs export-only wrappers into their existing loading phase without pulling optional code forward', async () => {
  const dir = fixture();
  try {
    const entryPath = path.join(dir, 'chunk-ENTRY001.js');
    fs.appendFileSync(entryPath, `export const openAlias=()=>import('./chunk-ALIAS001.js'); export const openMixed=()=>import('./chunk-MIXED001.js');`);
    fs.writeFileSync(path.join(dir, 'chunk-ALIAS001.js'), `export { service } from './chunk-SHARED01.js';`);
    fs.writeFileSync(path.join(dir, 'chunk-MIXED001.js'), `export { service } from './chunk-FEATURE1.js';`);
    const statsPath = path.join(dir, 'browser-stats.json');
    const metadata = JSON.parse(fs.readFileSync(statsPath));
    metadata.outputs['chunk-ALIAS001.js'] = {entryPoint:'src/app/alias.ts'};
    metadata.outputs['chunk-MIXED001.js'] = {entryPoint:'src/app/mixed.ts'};
    fs.writeFileSync(statsPath, JSON.stringify(metadata));
    const manifest = await consolidateStartupBundles(dir);
    assert.equal(manifest.startup.length, 2);
    assert.ok(manifest.loads['src/app/alias.ts'].every(file => manifest.startup.includes(file)));
    await import(pathToFileURL(path.join(dir, manifest.main)));
    const {app, entry} = await globalThis.__startupBundleProof;
    assert.equal((await entry.openAlias()).service, app.App.service);
    assert.equal(globalThis.__optionalFeatureLoaded, undefined);
    assert.equal((await entry.openMixed()).service, app.App.service);
    assert.equal(globalThis.__optionalFeatureLoaded, true);
  } finally {
    fs.rmSync(dir, {recursive:true,force:true});
    delete globalThis.__startupBundleProof;
    delete globalThis.__optionalFeatureLoaded;
  }
});

test('a second stamp verifies and reuses the same consolidated artifacts', async () => {
  const dir = fixture();
  try {
    const manifest = await consolidateStartupBundles(dir);
    const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
    assert.deepEqual(await consolidateStartupBundles(dir), manifest);
    assert.equal(fs.readFileSync(path.join(dir, 'index.html'), 'utf8'), html);
    fs.appendFileSync(path.join(dir, manifest.main), '\n// changed');
    await assert.rejects(consolidateStartupBundles(dir), /changed after consolidation/);
  } finally { fs.rmSync(dir, {recursive:true,force:true}); }
});

test('missing Angular entry metadata fails before changing the original build', async () => {
  const dir = fixture();
  try {
    const statsPath = path.join(dir, 'browser-stats.json');
    const metadata = JSON.parse(fs.readFileSync(statsPath));
    delete metadata.outputs['chunk-APP00001.js'].entryPoint;
    fs.writeFileSync(statsPath, JSON.stringify(metadata));
    await assert.rejects(consolidateStartupBundles(dir), /Missing startup entry/);
    assert.ok(fs.readFileSync(path.join(dir, 'index.html'), 'utf8').includes('main-ORIGINAL.js'));
    assert.ok(fs.existsSync(path.join(dir, 'main-ORIGINAL.js')));
  } finally { fs.rmSync(dir, {recursive:true,force:true}); }
});

test('the stamped worker installs the startup shell without fetching unused features or font subsets', async () => {
  const dir = fixture();
  try {
    fs.copyFileSync(new URL('../../common/src/app-sw.js', import.meta.url), path.join(dir, 'app-sw.js'));
    fs.mkdirSync(path.join(dir, 'assets/diagnostics'), {recursive:true});
    fs.writeFileSync(path.join(dir, 'assets/diagnostics/landing.js'), '// diagnostic recorder');
    fs.mkdirSync(path.join(dir, 'media'));
    fs.writeFileSync(path.join(dir, 'media/roboto-latin.woff2'), 'LATIN');
    fs.writeFileSync(path.join(dir, 'media/roboto-greek.woff2'), 'GREEK');
    fs.writeFileSync(path.join(dir, 'media/material-icons-FILLED001.woff2'), 'FILLED');
    fs.writeFileSync(path.join(dir, 'styles-STYLE001.css'), '@font-face{font-family:Roboto;src:url(media/roboto-latin.woff2)}@font-face{font-family:Material Icons;src:url("./media/material-icons-FILLED001.woff2")}');
    fs.appendFileSync(path.join(dir, 'index.html'), '<script id="myscoutee-landing-debug-recorder" src="/assets/diagnostics/landing.js" async></script><link rel="stylesheet" href="styles-STYLE001.css">');
    const stamp = () => execFileSync(process.execPath, [new URL('../../common/scripts/stamp-prod-build.js', import.meta.url).pathname], {
      env: {...process.env, FRONTEND_BUILD_OUTPUT_DIR:dir, MYSCOUTEE_UI_BUILD_ID:'startup-precache-test', MYSCOUTEE_VERSION:'9.8.7-test'},
      stdio:'pipe'
    });
    stamp();
    stamp(); // Re-stamping must not bring the blanket precache back.
    const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
    assert.equal((html.match(/name="myscoutee-app-version" content="9.8.7-test"/g) ?? []).length, 1);
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'app-version.json'))).version, '9.8.7-test');
    assert.equal((html.match(/data-myscoutee-icon-font/g) ?? []).length, 1);
    assert.ok(html.includes('href="media/material-icons-FILLED001.woff2" crossorigin'));
    assert.ok(html.indexOf('data-myscoutee-icon-font') < html.indexOf('rel="stylesheet"'));
    const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'startup-bundles.json')));
    const handlers = new Map();
    let fetched;
    let requests;
    vm.runInNewContext(fs.readFileSync(path.join(dir, 'app-sw.js'), 'utf8'), {
      URL,
      Request: class extends Request {
        constructor(url, options) { super(new URL(url, 'https://qa.example/myscoutee/'), options); }
      },
      caches: {open: async () => ({addAll: async entries => {
        requests = Array.from(entries);
        fetched = requests.map(request => request.url);
      }})},
      self: {location: {origin: 'https://qa.example'}, addEventListener: (name, handler) => handlers.set(name, handler)}
    });
    const replies = [];
    const message = origin => handlers.get('message')({
      origin, data: {type: 'GET_BUILD_ID'}, ports: [{postMessage: payload => replies.push(payload.buildId)}]
    });
    message('https://other.example');
    assert.deepEqual(replies, []);
    message('https://qa.example');
    assert.deepEqual(replies, ['startup-precache-test']);
    let install;
    handlers.get('install')({waitUntil: promise => {install = promise;}});
    await install;
    const buildRequests = fetched.filter(url => /\.(?:js|css|woff2?)$/.test(url));
    assert.deepEqual(buildRequests.sort(), [
      ...manifest.startup, 'styles-STYLE001.css'
    ].map(name => `https://qa.example/myscoutee/${name}`).sort());
    assert.ok(!fetched.some(url => url.includes('/media/')));
    assert.ok(!fetched.some(url => url.includes('/assets/diagnostics/')), 'Disabled diagnostics are not cached during worker installation');
    assert.ok(!fetched.some(url => url.includes('/assets/i18n/')), 'Language assets are cached on use, never downloaded by worker installation');
    assert.equal(requests.find(request => request.url.endsWith('/' + manifest.main)).cache, 'default');
    assert.equal(requests.find(request => request.url.endsWith('/index.html')).cache, 'reload');
    for (const file of manifest.files.filter(file => !manifest.startup.includes(file.name))) {
      assert.ok(!fetched.some(url => url.endsWith('/' + file.name)), file.name);
      assert.ok(fs.existsSync(path.join(dir, file.name)), 'Lazy features remain available on demand');
    }
  } finally { fs.rmSync(dir, {recursive:true,force:true}); }
});


test('absorbs an empty optional entry without adding a network chunk', async () => {
  const baseline = fixture();
  const dir = fixture();
  try {
    const expected = await consolidateStartupBundles(baseline);
    fs.writeFileSync(path.join(dir, 'chunk-EMPTY001.js'), 'export {};');
    fs.appendFileSync(path.join(dir, 'chunk-ENTRY001.js'), `export const openEmpty=()=>import('./chunk-EMPTY001.js');`);
    const statsPath = path.join(dir, 'browser-stats.json');
    const stats = JSON.parse(fs.readFileSync(statsPath));
    stats.outputs['chunk-EMPTY001.js'] = { entryPoint: 'src/app/optional-empty.ts' };
    fs.writeFileSync(statsPath, JSON.stringify(stats));
    const manifest = await consolidateStartupBundles(dir);
    assert.equal(manifest.files.length, expected.files.length);
    assert.ok(manifest.files.every(file => fs.readFileSync(path.join(dir, file.name), 'utf8').trim()));
    await import(pathToFileURL(path.join(dir, manifest.main)));
    const { entry } = await globalThis.__startupBundleProof;
    assert.deepEqual(Object.keys(await entry.openEmpty()), []);
  } finally {
    fs.rmSync(baseline, { recursive: true, force: true });
    fs.rmSync(dir, { recursive: true, force: true });
    delete globalThis.__startupBundleProof;
  }
});


test('standalone stamping removes recorder elements without reconstructing script markup', async () => {
  const dir = fixture();
  try {
    fs.copyFileSync(new URL('../../common/src/app-sw.js', import.meta.url), path.join(dir, 'app-sw.js'));
    fs.mkdirSync(path.join(dir, 'assets/diagnostics'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'assets/diagnostics/landing.js'), '// recorder');
    const recorder = '<script id="myscoutee-landing-debug-recorder" src="assets/diagnostics/landing.js"></script>';
    fs.appendFileSync(path.join(dir, 'index.html'),
      recorder + '<script id=myscoutee-landing-debug-recorder>globalThis.recorder = true;</script>'
      + '<scrip' + recorder + 't src="injected.js"></script>'
      + '<pre>&lt;script id="literal-text"&gt;</pre>');
    execFileSync(process.execPath, [new URL('../../common/scripts/stamp-prod-build.js', import.meta.url).pathname], {
      env: { ...process.env, FRONTEND_BUILD_OUTPUT_DIR: dir, FRONTEND_BUILD_PROFILE: 'standalone', MYSCOUTEE_UI_BUILD_ID: 'recorder-removal-test' },
      stdio: 'pipe'
    });
    const { JSDOM } = await import('jsdom');
    const dom = new JSDOM(fs.readFileSync(path.join(dir, 'index.html'), 'utf8'));
    try {
      assert.equal(dom.window.document.querySelector('script#myscoutee-landing-debug-recorder'), null);
      assert.equal(dom.window.document.querySelector('script[src="injected.js"]'), null);
      assert.equal(dom.window.document.querySelector('pre').textContent, '<script id="literal-text">');
      assert.ok(dom.window.document.querySelector('script[type="module"][src]'));
    } finally { dom.window.close(); }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});


test('absorbs the Angular Rolldown runtime and still rejects unreviewed JavaScript entries', async () => {
  for (const entryPoint of [undefined, 'src/unreviewed.ts']) {
    const dir = fixture();
    try {
      const file = 'rolldown-runtime-GENERATED.js';
      fs.writeFileSync(path.join(dir, file), 'export const compilerRuntimeValue = 42;');
      const metadata = JSON.parse(fs.readFileSync(path.join(dir, 'browser-stats.json'), 'utf8'));
      metadata.outputs[file] = { inputs: {}, entryPoint };
      fs.writeFileSync(path.join(dir, 'browser-stats.json'), JSON.stringify(metadata));
      fs.appendFileSync(path.join(dir, 'main-ORIGINAL.js'),
        `import {compilerRuntimeValue} from './${file}'; globalThis.__compilerRuntimeValue = compilerRuntimeValue;`);
      if (entryPoint) {
        await assert.rejects(consolidateStartupBundles(dir), /Review additional JavaScript entry points/);
      } else {
        const manifest = await consolidateStartupBundles(dir);
        await import(pathToFileURL(path.join(dir, manifest.main)));
        await globalThis.__startupBundleProof;
        assert.equal(globalThis.__compilerRuntimeValue, 42);
        assert.ok(!fs.existsSync(path.join(dir, file)), 'The generated helper is included in the consolidated graph');
      }
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }
});
