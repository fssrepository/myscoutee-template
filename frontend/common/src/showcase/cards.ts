import type { SampleCardsTable } from './showcase.entity';
import type { SampleCardDto } from './showcase.interface';

export const route = '/showcase/cards';
export const loadFailure = 'Unable to load cards.';

function compareIds(left: string, right: string) {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

export function localCards(table: SampleCardsTable, page: number, pageSize: number) {
  // The server sorts string ids in code-unit order, independent of locale.
  const ids = [...table.ids].sort(compareIds);
  const items = ids.slice(page * pageSize, (page + 1) * pageSize).map(id => structuredClone(table.byId[id]));
  return { items, total: ids.length };
}

interface Query {
  page: number;
  pageSize: number;
  view?: string;
  cursor?: string | null;
}

export async function cardPage(
  query: Query,
  identity: () => unknown,
  load: (page: number, pageSize: number) => Promise<{ items: SampleCardDto[]; total: number }>,
  signal?: AbortSignal
) {
  signal?.throwIfAborted();
  const account = identity();
  const day = !query.view || query.view === 'day';
  // The initial day page requests 20 cards, subsequent pages request 10.
  const start = Number(query.cursor ?? 0);
  const page = day ? start / query.pageSize : query.page;
  const result = await load(page, query.pageSize);
  signal?.throwIfAborted();
  if (identity() !== account) throw new Error('Session changed while loading cards.');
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
}
