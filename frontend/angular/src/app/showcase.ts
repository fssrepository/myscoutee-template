import type { ApplicationOptions } from '@fssrepository/myscoutee-base';
import { SAMPLE_CARDS_TABLE_NAME, sampleCardsTable } from './shared/core/local/source/entity/showcase/showcase.entity';

export const showcase = {
  tables: { [SAMPLE_CARDS_TABLE_NAME]: sampleCardsTable },
  guideFields: [{ id: 'showcase', screenKey: 'navigation', group: 'controls',
    i18nKey: 'guide.template.navigation.showcase', order: 1 }],
  async loadMemberPages() {
    const { showcasePage } = await import('./member/components/showcase/showcase.component');
    return [showcasePage];
  },
  async seed(injector) {
    const { SeedShowcaseRepository } = await import('./shared/core/local/seed/repositories/showcase/showcase-seed.repository');
    injector.get(SeedShowcaseRepository).seedDefaults();
  }
} satisfies Partial<ApplicationOptions>;
