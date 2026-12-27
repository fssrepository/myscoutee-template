import { BehaviorSubject, of } from 'rxjs';
import { By } from '@angular/platform-browser';
import { SmartListComponent, UI_TRANSLATIONS } from '@fssrepository/myscoutee-components';
import { version as catalogVersion } from '@common/assets/i18n/en.json';
import { Injector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { convertToParamMap, ActivatedRoute, type Router } from '@angular/router';
import { configureApplication } from '@fssrepository/myscoutee-base';
import { environment } from '@common/environments/environment';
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

  it('merges the selected calendar view into the active route without replacing other parameters', async () => {
    const [page] = await showcase.loadMemberPages();
    const navigate = vi.fn();
    const route = {} as ActivatedRoute;
    const model = page.popup(convertToParamMap({view:'day'}), {navigate} as unknown as Router, route);
    model.onMenuSelect?.({itemSelect:{id:'month'}} as Parameters<NonNullable<typeof model.onMenuSelect>>[0]);
    expect(navigate).toHaveBeenCalledExactlyOnceWith([], {relativeTo:route,
      queryParams:{view:'month'},queryParamsHandling:'merge'});
  });

  async function renderList() {
    const [page] = await showcase.loadMemberPages();
    const { AppRuntimeStore } = await import('@fssrepository/myscoutee-base/app/shared/ui/context/stores/app/app-runtime.store');
    const { ShowcaseService } = await import('./shared/core/base/services/showcase/showcase.service');
    const queryParamMap = new BehaviorSubject(convertToParamMap({view:'week'}));
    const runtime = { isDataSourceAvailable: vi.fn(() => true) };
    TestBed.configureTestingModule({providers:[
      {provide:UI_TRANSLATIONS, useValue:{revision:() => 0, currentLanguage:() => 'en',
        translate:(key:string) => key, translateParams:(key:string) => key}},
      {provide:ActivatedRoute, useValue:{queryParamMap, snapshot:{queryParamMap:queryParamMap.value}}},
      {provide:AppRuntimeStore, useValue:runtime},
      {provide:ShowcaseService, useValue:{loadPage:() => of({items:[],total:0})}}
    ]});
    const fixture = TestBed.createComponent(page.component);
    fixture.detectChanges();
    const list = fixture.debugElement.query(By.directive(SmartListComponent)).componentInstance;
    return { fixture, list, queryParamMap, runtime };
  }

  it('uses the card identity, calendar range and badge in the installed list', async () => {
    const { list } = await renderList();
    const card = {
      id: 'event-1', title: 'Evening', palette: 'violet',
      dateIso: '2026-03-15T23:30:00Z', endDateIso: '2026-03-16T00:15:00Z'
    };
    const { calendar, trackBy } = list.config;
    expect(trackBy(3, card)).toBe(card.id);
    expect(calendar.badgeLabel(card)).toBe(card.title);
    expect(calendar.badgeColors.resolveKey(card)).toBe(card.palette);
    expect(calendar.resolveDateRange(card)).toEqual({start: new Date(card.dateIso), end: new Date(card.endDateIso)});
    expect(calendar.resolveDateRange({...card, dateIso: 'invalid'})).toBeNull();
    expect(calendar.resolveDateRange({...card, endDateIso: 'invalid'})).toBeNull();
  });

  it('updates the installed list as route parameters and data availability change', async () => {
    const { fixture, list, queryParamMap, runtime } = await renderList();
    expect(list.query).toEqual({view:'week'});
    expect(list.config.headerProgress.state()).toBe('active');
    expect(list.config.groupBy({dateIso:'2026-03-15'})).toBeTruthy();
    runtime.isDataSourceAvailable.mockReturnValue(false);
    queryParamMap.next(convertToParamMap({view:'unsupported'}));
    fixture.detectChanges();
    expect(list.query).toEqual({view:'day'});
    expect(list.config.headerProgress.state()).toBe('inactive');
  });
});
