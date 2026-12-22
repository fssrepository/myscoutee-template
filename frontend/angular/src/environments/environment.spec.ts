import { environment } from './environment';
import { environment as devEnvironment } from './environment.dev';
import { environment as e2eEnvironment } from './environment.e2e';
import { environment as productionEnvironment } from './environment.production';
import { environment as githubEnvironment } from './environment.github';
import { resolveDataSourceRouteMode } from '@fssrepository/myscoutee-base/app/shared/core/base/services/platform/base-route-mode.service';

it('keeps dev, e2e, and production HTTP while local and GitHub remain explicit offline builds', () => {
  expect([
    devEnvironment.activitiesDataSource,
    e2eEnvironment.activitiesDataSource,
    productionEnvironment.activitiesDataSource
  ].map(resolveDataSourceRouteMode)).toEqual(['http', 'http', 'http']);
  expect([
    environment.activitiesDataSource,
    githubEnvironment.activitiesDataSource
  ].map(resolveDataSourceRouteMode)).toEqual(['local', 'local']);
});
