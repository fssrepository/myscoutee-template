import { startApplication } from '@fssrepository/myscoutee-base';
import { version as packageVersion } from '../package.json';
import { version as catalogVersion } from './assets/i18n/en.json';
import { version as seedVersion } from './app-version.json';
import { environment } from './environments/environment';
import { showcase } from './app/showcase';

void startApplication(environment, {
  storagePrefix: 'myscoutee-template',
  packageVersion, catalogVersion, seedVersion,
  ...showcase
});
