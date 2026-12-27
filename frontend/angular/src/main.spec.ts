import { startApplication } from '@fssrepository/myscoutee-base';
import { version as packageVersion } from '../package.json';
import { version as catalogVersion } from '@common/assets/i18n/en.json';
import { version as seedVersion } from '@common/app-version.json';
import { environment } from '@common/environments/environment';
import { showcase } from './app/showcase';

vi.mock('@fssrepository/myscoutee-base', () => ({startApplication:vi.fn()}));

it('starts the Angular Template with its own versions, storage scope and lazy showcase registration', async () => {
  await import('./main');
  expect(startApplication).toHaveBeenCalledExactlyOnceWith(environment, {
    storagePrefix:'myscoutee-template', packageVersion, catalogVersion, seedVersion, ...showcase
  });
});
