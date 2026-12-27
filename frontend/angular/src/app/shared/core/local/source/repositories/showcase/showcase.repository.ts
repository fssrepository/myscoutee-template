import { localCards } from '@common/showcase/cards';
import { Injectable, inject } from '@angular/core';
import { LocalMemoryDb } from '@fssrepository/myscoutee-base/app/shared/core/common/app.db';
import type { SampleCardDto } from '@common/showcase/showcase.interface';
import type { PageResult } from '@fssrepository/myscoutee-components';
@Injectable({ providedIn: 'root' })
export class LocalShowcaseRepository {
  private readonly db = inject(LocalMemoryDb);
  async queryPage(page: number, pageSize: number): Promise<PageResult<SampleCardDto>> {
    await this.db.whenReady();
    return localCards(this.db.read().sampleCards, page, pageSize);
  }
}
