import { SAMPLE_CARDS_TABLE_NAME } from '../../entity/showcase/showcase.entity';
import { AppUtils } from '@fssrepository/myscoutee-base/app/shared/core/base/app-utils';
import { Injectable, inject } from '@angular/core';
import { LocalMemoryDb } from '@fssrepository/myscoutee-base/app/shared/core/common/app.db';
import type { SampleCardDto } from '../../../../contracts/showcase/showcase.interface';
import type { PageResult } from '@fssrepository/myscoutee-components';
@Injectable({ providedIn: 'root' })
export class LocalShowcaseRepository {
  private readonly db = inject(LocalMemoryDb);
  async queryPage(page: number, pageSize: number): Promise<PageResult<SampleCardDto>> {
    await this.db.whenReady();
    const table = this.db.read()[SAMPLE_CARDS_TABLE_NAME];
    const ids = [...table.ids].sort(AppUtils.compareCodeUnits);
    return { items: ids.slice(page * pageSize, (page + 1) * pageSize).map(id => structuredClone(table.byId[id])), total: ids.length };
  }
}
