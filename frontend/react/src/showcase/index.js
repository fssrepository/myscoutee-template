import { registration } from '../../../common/src/showcase/registration';

export const showcase = {
  ...registration,
  async loadMemberPages() {
    const { showcasePage } = await import('./Showcase.jsx');
    return [showcasePage];
  },
  async seed({ db }) {
    const { seedCards } = await import('../../../common/src/showcase/seed');
    seedCards(db);
  }
};
