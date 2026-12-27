import React from 'react';
import { createRoot } from 'react-dom/client';
import { Application } from '@fssrepository/myscoutee-base';
import '@fssrepository/myscoutee-components/styles/fonts.css';
import '@fssrepository/myscoutee-components/style.css';
import '@fssrepository/myscoutee-base/style.css';
import { version as packageVersion } from '../package.json';
import { version as catalogVersion } from '../../common/src/assets/i18n/en.json';
import { version as seedVersion } from '../../common/src/app-version.json';
import { environment } from '@environment';
import { showcase } from './showcase';

const options = {
  storagePrefix: 'myscoutee-template',
  packageVersion, catalogVersion, seedVersion,
  ...showcase
};

createRoot(document.querySelector('app-root')).render(
  <Application environment={environment} options={options} />
);
