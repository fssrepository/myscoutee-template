import { startApplication } from '@fssrepository/myscoutee-base';
import { version as packageVersion } from '../package.json';
import { version as catalogVersion } from '@common/assets/i18n/en.json';
import { version as seedVersion } from '@common/app-version.json';
import { environment } from '@common/environments/environment';
import { showcase } from './app/showcase';

void startApplication(environment, {
  storagePrefix: 'myscoutee-template',
  packageVersion, catalogVersion, seedVersion,
  ...showcase
});
