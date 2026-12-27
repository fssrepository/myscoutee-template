import { Injectable, inject } from '@angular/core';
import { LocalMemoryDb } from '@fssrepository/myscoutee-base/app/shared/core/common/app.db';
import { seedCards } from '@common/showcase/seed';
@Injectable({ providedIn: 'root' })
export class SeedShowcaseRepository {
  private readonly db = inject(LocalMemoryDb);
  seedDefaults(): void {
    seedCards(this.db);
  }
}
