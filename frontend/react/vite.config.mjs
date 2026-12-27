import { cpSync, readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const shared = resolve('../common/src');
const assets = resolve('node_modules/@fssrepository/myscoutee-base/dist/assets');
const publicDir = resolve('build/public');
const profiles = { production: 'prod', github: 'docs', dev: 'dev', e2e: 'e2e', development: 'local', test: 'local' };

function copyPublicFiles() {
  rmSync(publicDir, { recursive: true, force: true });
  cpSync(assets, resolve(publicDir, 'assets'), { recursive: true });
  cpSync(resolve(assets, 'icon/favicon.ico'), resolve(publicDir, 'favicon.ico'));
  for (const name of ['assets', '404.html', 'robots.txt', 'manifest.webmanifest', 'app-sw.js', 'app-version.json']) {
    cpSync(resolve(shared, name), resolve(publicDir, name), { recursive: true });
  }
}

export default defineConfig(({ mode, command }) => {
  const outDir = profiles[mode];
  if (!outDir) throw new Error('Unsupported frontend mode ' + mode);
  const suffix = outDir === 'local' ? '' : '.' + mode;
  if (mode !== 'test') copyPublicFiles();
  return {
    base: './',
    publicDir,
    test: {
      coverage: { allowExternal: true, exclude: ['**/*.json'] },
      reporters: ['default', ['vitest-sonar-reporter', { outputFile: 'test-results/sonar.xml' }]]
    },
    resolve: { alias: { '@environment': resolve(shared, 'environments/environment' + suffix + '.ts') } },
    server: { fs: { allow: [resolve('.'), shared] } },
    build: { outDir, license: { fileName: '3rdpartylicenses.txt' } },
    plugins: [{
      name: 'template-shell',
      // Insert Vite's generated entry into the existing SSI, font and warmup shell.
      // Keep public server paths and conditional comments intact.
      transformIndexHtml: {
        order: 'post',
        handler(entry) {
          let shell = readFileSync(resolve(shared, 'index.html'), 'utf8');
          // Only nginx supplies the optional diagnostic script and evaluates SSI.
          if (command === 'serve' || outDir === 'local' || outDir === 'docs') {
            shell = shell.replace(/<script id="myscoutee-landing-debug-recorder"[^>]*><\/script>/, '');
          }
          const base = mode === 'github' ? '/myscoutee-template-frontend/' : '/';
          return shell.replace('<base href="/">', '<base href="' + base + '">')
            .replace('</body>', () => entry + '</body>');
        }
      }
    }]
  };
});
