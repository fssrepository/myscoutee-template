import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { SessionService } from '@fssrepository/myscoutee-base/app/shared/core/base/services/accounts/session.service';
import { LocalShowcaseService } from '../../../local/source/services/showcase/showcase.service';
import { ShowcaseService } from './showcase.service';

describe('showcase list pages', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('continues at card 21 after the initial desktop page and preserves calendar pages', async () => {
    const ids = Array.from({ length: 35 }, (_, i) => String(i + 1));
    const queryPage = vi.fn(async (page: number, size: number) => ({
      items: ids.slice(page * size, (page + 1) * size).map(id => ({ id, title: 'Card ' + id, dateIso: '2026-12-01' })), total: ids.length
    }));
    TestBed.configureTestingModule({ providers: [
      { provide: SessionService, useValue: { identity: () => 'viewer' } },
      { provide: LocalShowcaseService, useValue: { queryPage } }
    ] });
    const service = TestBed.inject(ShowcaseService);
    const read = (page: number, pageSize: number, cursor?: string | null, view = 'day') =>
      firstValueFrom(service.loadPage({ page, pageSize, cursor, view }));
    const first = await read(0, 20);
    const next = await read(1, 10, first.nextCursor);
    const end = await read(2, 10, next.nextCursor);
    expect([...first.items, ...next.items, ...end.items].map(card => card.id)).toEqual(ids);
    expect(first.items[0]).toMatchObject({
      dateIso: '2026-12-01', card: { id: '1', title: 'Card 1', i18nIgnoreContent: true, hasMenuOptions: false }
    });
    expect(next.items[0].card.id).toBe('21');
    expect(end.nextCursor).toBeNull();
    for (const view of ['week', 'month']) {
      await read(1, 50, null, view);
      expect(queryPage).toHaveBeenLastCalledWith(1, 50);
    }
  });
});
