import { expect, it } from 'vitest';
import { environment as selected } from '@environment';
import { environment as local } from '../../common/src/environments/environment';
import { environment as dev } from '../../common/src/environments/environment.dev';
import { environment as e2e } from '../../common/src/environments/environment.e2e';
import { environment as github } from '../../common/src/environments/environment.github';
import { environment as production } from '../../common/src/environments/environment.production';

it('uses the offline profile in tests and keeps GitHub Pages independent of a live API', () => {
  expect(selected).toBe(local);
  for (const profile of [local, github]) {
    expect(profile.activitiesDataSource).toBe('local');
    expect(profile.firebaseLoginEnabled).toBe(false);
  }
  expect(local.serviceWorkerEnabled).toBe(false);
  expect(github.serviceWorkerEnabled).toBe(true);
});

it('keeps hosted builds on HTTP and isolates E2E from service worker state and live sign-in', () => {
  for (const profile of [dev, e2e, production]) {
    expect(profile.activitiesDataSource).toBe('http');
    expect(profile.apiBaseUrl).toBe('/api');
  }
  expect(e2e.serviceWorkerEnabled).toBe(false);
  expect(e2e.firebaseLoginEnabled).toBe(false);
  expect(production.serviceWorkerEnabled).toBe(true);
  expect(production.firebaseLoginEnabled).toBe(true);
});
