import type { ApplicationOptions } from '@fssrepository/myscoutee-base';
import type { ShowcaseMemorySchema } from '@common/showcase/showcase.entity';
import { registration } from '@common/showcase/registration';

export const showcase = {
  ...registration,
  async loadMemberPages() {
    const { showcasePage } = await import('./member/components/showcase/showcase.component');
    return [showcasePage];
  },
  async seed(injector) {
    const { SeedShowcaseRepository } = await import('./shared/core/local/seed/repositories/showcase/showcase-seed.repository');
    injector.get(SeedShowcaseRepository).seedDefaults();
  }
} satisfies Partial<ApplicationOptions>;

declare module '@fssrepository/myscoutee-base/app/shared/core/local/common/memory.schema' {
  interface ApplicationTables extends ShowcaseMemorySchema {}
}
