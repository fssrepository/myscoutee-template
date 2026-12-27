import type { SampleCardDto } from './showcase.interface';
export const SAMPLE_CARDS_TABLE_NAME = 'sampleCards';
export interface SampleCardsTable { byId: Record<string, SampleCardDto>; ids: string[]; }
export type ShowcaseMemorySchema = Record<typeof SAMPLE_CARDS_TABLE_NAME, SampleCardsTable>;

export function sampleCardsTable(value: unknown, fallback: unknown): SampleCardsTable {
  const stored = value as Partial<SampleCardsTable> | undefined;
  const defaults = fallback as SampleCardsTable | undefined;
  return {
    byId: stored?.byId && typeof stored.byId === 'object' ? { ...stored.byId } : defaults?.byId ?? {},
    ids: Array.isArray(stored?.ids) ? [...stored.ids] : defaults?.ids ?? []
  };
}
