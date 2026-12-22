import { LocalShowcaseService } from '../../../local/source/services/showcase/showcase.service';
import { HttpShowcaseService } from '../../../http/services/showcase/showcase.service';
import { Injectable, Injector, inject } from '@angular/core';
import { defer, from, map } from 'rxjs';
import type { InfoCardData, SmartListLoadPage } from '@fssrepository/myscoutee-components';
import type { SampleCardDto } from '../../../contracts/showcase/showcase.interface';
import { BaseRouteModeService } from '@fssrepository/myscoutee-base/app/shared/core/base/services/platform/base-route-mode.service';
@Injectable({ providedIn: 'root' })
export class ShowcaseService extends BaseRouteModeService {
  private readonly injector = inject(Injector);

  readonly loadPage: SmartListLoadPage<SampleCardDto & { card: InfoCardData }> = query => defer(() => {
    const identity = this.sessionService.identity();
    const day = !query.view || query.view === 'day';
    // The day list requests 20 cards first, then 10 per page.
    const start = Number(query.cursor ?? 0);
    const page = day ? start / query.pageSize : query.page;
    const adapter = this.isLocalRouteEnabled('/showcase/cards')
      ? this.injector.get(LocalShowcaseService) : this.injector.get(HttpShowcaseService);
    return from(adapter.queryPage(page, query.pageSize)).pipe(map(result => {
      if (identity !== this.sessionService.identity()) throw new Error('Session changed while loading cards.');
      const items = result.items.map(item => ({
        ...item,
        card: {
          id: item.id, title: item.title, description: item.description, imageUrl: item.imageUrl,
          i18nIgnoreContent: true, hasMenuOptions: false
        }
      }));
      if (!day) return { ...result, items };
      const end = start + items.length;
      return { ...result, items, nextCursor: items.length && end < result.total ? String(end) : null };
    }));
  });
}
