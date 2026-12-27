import cards from './sample-cards.json';
import type { ShowcaseMemorySchema } from './showcase.entity';

export function seedCards<T extends ShowcaseMemorySchema>(db: {
  read(): T;
  write(update: (state: T) => T): void;
}) {
  const table = db.read().sampleCards;
  const missing = cards.filter(card => {
    const current = table.byId[card.id];
    return !current || Object.keys(card).some(key => !(key in current));
  });
  if (!missing.length) return;
  db.write(state => {
    const { byId, ids } = state.sampleCards;
    const additions = missing.map(card => [card.id, { ...structuredClone(card), ...byId[card.id] }]);
    return {
      ...state,
      sampleCards: {
        byId: { ...byId, ...Object.fromEntries(additions) },
        ids: [...new Set([...ids, ...missing.map(card => card.id)])]
      }
    };
  });
}
