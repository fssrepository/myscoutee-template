// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { environment } from '@environment';
import { version as packageVersion } from '../package.json';
import { version as catalogVersion } from '../../common/src/assets/i18n/en.json';
import { version as seedVersion } from '../../common/src/app-version.json';
import { showcase } from './showcase';

const { render, createRoot } = vi.hoisted(() => {
  const render = vi.fn();
  return { render, createRoot: vi.fn(() => ({render})) };
});
vi.mock('react-dom/client', () => ({createRoot}));
vi.mock('@fssrepository/myscoutee-base', () => ({Application: () => null}));

it('mounts the Template host with its own versions, storage scope and lazy showcase registration', async () => {
  document.body.innerHTML = '<app-root></app-root>';
  await import('./main');
  expect(createRoot).toHaveBeenCalledExactlyOnceWith(document.querySelector('app-root'));
  expect(render).toHaveBeenCalledOnce();
  const element = render.mock.calls[0][0];
  expect(element.type).toBe((await import('@fssrepository/myscoutee-base')).Application);
  expect(element.props.environment).toBe(environment);
  expect(element.props.options).toEqual({storagePrefix:'myscoutee-template', packageVersion,
    catalogVersion, seedVersion, ...showcase});
});
