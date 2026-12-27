import { cardPage, route } from '@common/showcase/cards';
import { LocalShowcaseService } from '../../../local/source/services/showcase/showcase.service';
import { HttpShowcaseService } from '../../../http/services/showcase/showcase.service';
import { Injectable, Injector, inject } from '@angular/core';
import { defer } from 'rxjs';
import type { InfoCardData, SmartListLoadPage } from '@fssrepository/myscoutee-components';
import type { SampleCardDto } from '@common/showcase/showcase.interface';
import { BaseRouteModeService } from '@fssrepository/myscoutee-base/app/shared/core/base/services/platform/base-route-mode.service';
@Injectable({ providedIn: 'root' })
export class ShowcaseService extends BaseRouteModeService {
  private readonly injector = inject(Injector);

  readonly loadPage: SmartListLoadPage<SampleCardDto & { card: InfoCardData }> =
    (query, context) => defer(() => cardPage(query, () => this.sessionService.identity(), (page, pageSize) => {
      const adapter = this.isLocalRouteEnabled(route)
        ? this.injector.get(LocalShowcaseService) : this.injector.get(HttpShowcaseService);
      return adapter.queryPage(page, pageSize);
    }, context?.signal));
}
