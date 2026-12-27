import { SAMPLE_CARDS_TABLE_NAME, sampleCardsTable } from './showcase.entity';

export const registration = {
  tables: { [SAMPLE_CARDS_TABLE_NAME]: sampleCardsTable },
  guideFields: [{
    id: 'showcase', screenKey: 'navigation', group: 'controls',
    i18nKey: 'guide.template.navigation.showcase', order: 1
  }]
};
