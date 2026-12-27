import { strict as assert } from 'node:assert';
import { existsSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import test from 'node:test';
import { chromium } from 'playwright-core';

const origin = 'http://localhost:45632';
const root = resolve('local');

test('local member, profile, chat, cards and calendar navigation in Chrome', async t => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  t.after(() => browser.close());

  for (const width of [1320, 393]) {
    await t.test('viewport ' + width, async t => {
      const mobile = width < 760;
      const context = await browser.newContext({
        serviceWorkers: 'block', locale: 'en-US', isMobile: mobile, hasTouch: mobile,
        viewport: { width, height: 830 }
      });
      t.after(() => context.close());
      const page = await context.newPage();
      page.setDefaultTimeout(6000);
      const failures = [];
      page.on('pageerror', error => failures.push(error.message));

      // Serve only the built app. No server, personal profile or external media.
      await context.route('**/*', route => {
        const request = route.request();
        const url = new URL(request.url());
        if (url.origin !== origin) return route.abort();
        const file = resolve(root, request.isNavigationRequest() ? 'index.html' : decodeURIComponent(url.pathname.slice(1)));
        if (!file.startsWith(root + sep) || !existsSync(file)) {
          failures.push(url.pathname);
          return route.fulfill({ status: 404 });
        }
        return route.fulfill({ path: file });
      });

      const field = id => page.locator('[data-guide-field="' + id + '"]').first();
      const item = id => page.locator('[data-guide-item="' + id + '"]').first();
      const close = () => page.locator('[data-guide-control="close"]').last().click();
      const chooseView = async view => {
        await page.locator('[data-guide-control="view"] button').first().click();
        await item(view).click();
        await page.waitForURL(url => url.searchParams.get('view') === view);
      };

      await page.goto(origin);
      await page.getByRole('button', { name: 'Done', exact: true }).click();
      await field('entry-login').click();
      await field('entry-privacy-accept').click();
      await field('member-card').click();

      await field('member-avatar').click();
      await field('navigation-profile').click();
      await field('profile-shortcuts').waitFor();
      await close();
      await field('member-avatar').click();
      await item('chat').click();
      await field('chat-list').waitFor();
      await close();
      await field('member-avatar').click();
      await item('showcase').click();
      await page.getByText('Coastal light', { exact: true }).first().waitFor();
      await page.getByText('Forest canopy', { exact: true }).first().waitFor();
      const panel = page.locator('.ui-popup__panel--wide').last();
      const bounds = await panel.boundingBox();
      assert.ok(bounds.width > Math.min(900, width - 32) && bounds.width <= width);
      await chooseView('month');
      await page.locator('.smart-list__month-grid').waitFor();
      await chooseView('week');
      await page.locator('.smart-list--week').waitFor();
      await page.goBack();
      await page.locator('.smart-list__month-grid').waitFor();
      await page.goBack();
      await page.getByText('Coastal light', { exact: true }).first().waitFor();
      assert.deepEqual(failures, []);
    });
  }
});
