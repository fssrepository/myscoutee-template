import { version as catalogVersion } from '../assets/i18n/en.json';
import { Injector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { convertToParamMap, type ActivatedRoute, type Router } from '@angular/router';
import { configureApplication } from '@fssrepository/myscoutee-base';
import { environment } from '../environments/environment';
import { showcase } from './showcase';

describe('Sample Card registration in the installed application', () => {
  beforeAll(() => configureApplication(environment, {
    storagePrefix: 'myscoutee-template',
    packageVersion: '1.5.2', catalogVersion, seedVersion: '1.4.0',
    ...showcase
  }));

  it('hydrates a separate template database and preserves edits when seeding twice', async () => {
    const { APP_SCOPED_INDEXED_DB_NAME, APP_STORAGE_KEYS } =
      await import('@fssrepository/myscoutee-base/app/shared/core/common/storage-scope');
    expect(APP_SCOPED_INDEXED_DB_NAME).toBe('myscoutee-template_demo_db');
    expect(APP_STORAGE_KEYS.session).toBe('myscoutee-template.demo.session.v1');
    const { LocalMemoryDb } = await import('@fssrepository/myscoutee-base/app/shared/core/common/app.db');
    const db = TestBed.inject(LocalMemoryDb);
    await db.whenReady();
    expect(db.read().sampleCards.ids).toEqual([]);
    const injector = TestBed.inject(Injector);
    await showcase.seed(injector);
    const id = db.read().sampleCards.ids[0];
    db.write(state => {
      const updated = structuredClone(state);
      updated.sampleCards.byId[id].title = 'My card';
      return updated;
    });
    await showcase.seed(injector);
    expect(db.read().sampleCards.ids).toHaveLength(4);
    expect(db.read().sampleCards.byId[id].title).toBe('My card');
    await db.flushToIndexedDb();
  });

  it('keeps the query-selected calendar view and the day fallback', async () => {
    const [page] = await showcase.loadMemberPages();
    expect(page.menu.id).toBe('showcase');
    for (const [view, label] of [['week', 'week'], ['unknown', 'day']]) {
      const model = page.popup(convertToParamMap({ view }), {} as Router, {} as ActivatedRoute);
      expect(model.headerControls).toMatchObject([{ trigger: { label } }]);
    }
  });
});
