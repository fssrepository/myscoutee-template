// @vitest-environment jsdom
import React, { act } from 'react';
import { Popup } from '@fssrepository/myscoutee-components';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { showcase } from './index';
import { cardLoader } from './cards';
import { listConfig, viewMenu } from './Showcase';

function fixture(local = true) {
  let state = { sampleCards: showcase.tables.sampleCards() };
  const db = {
    read: () => state, write: vi.fn(update => { state = update(state); }), whenReady: async () => {}
  };
  return {
    db, request: vi.fn(), isLocalRouteEnabled: vi.fn(() => local),
    runtime: { isDataSourceAvailable: () => true },
    delay: {
      waitForRouteDelay: vi.fn(async () => {}),
      withRequestTimeout: vi.fn((_route, promise) => promise)
    }
  };
}

describe('Sample Card registration', () => {
  it('hydrates a separate table, repairs missing seed fields and preserves edits without rewriting on reentry', async () => {
    const { db } = fixture();
    await showcase.seed({ db });
    const table = db.read().sampleCards;
    const id = table.ids[0];
    const copy = showcase.tables.sampleCards(table);
    expect(copy.byId).not.toBe(table.byId);
    expect(copy.ids).not.toBe(table.ids);
    table.byId[id].title = 'My saved card';
    delete table.byId[id].endDateIso;
    await showcase.seed({ db });
    await showcase.seed({ db });
    expect(db.write).toHaveBeenCalledTimes(2);
    expect(db.read().sampleCards.ids).toHaveLength(4);
    const card = db.read().sampleCards.byId[id];
    expect(card.title).toBe('My saved card');
    expect(Date.parse(card.endDateIso)).toBeGreaterThan(Date.parse(card.dateIso));
  });

  it('selects only supported calendar views and maps event boundaries, labels and palette', () => {
    const { runtime } = fixture();
    const config = listConfig(runtime);
    for (const [view, expected] of [['week', 'week'], ['month', 'month'], ['day', 'day'], ['unknown', 'day'], [null, 'day']]) {
      const menu = viewMenu(view);
      expect(menu.trigger.label).toBe(expected);
      expect(menu.items.filter(item => item.active).map(item => item.id)).toEqual([expected]);
    }
    const card = { title: 'Card', palette: 'green', dateIso: '2026-10-12T09:00:00Z', endDateIso: '2026-10-12T10:00:00Z' };
    expect(config.calendar.resolveDateRange(card)).toEqual({ start: new Date(card.dateIso), end: new Date(card.endDateIso) });
    expect(config.calendar.resolveDateRange({ ...card, endDateIso: 'unknown' })).toBeNull();
    expect(config.calendar.badgeColors.resolveKey(card)).toBe('green');
    expect(config.calendar.badgeLabel(card)).toBe('Card');
  });

  it('renders the registered page using the installed React controls and merges the selected view into existing parameters', async () => {
    const services = fixture();
    await showcase.seed(services);
    const [page] = await showcase.loadMemberPages();
    expect(page.menu.id).toBe('showcase');
    expect(showcase.guideFields[0].id).toBe(page.menu.id);
    const open = vi.fn();
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    try {
      const params = { page: 'showcase', view: 'unknown', source: 'menu' };
      await act(async () => root.render(<Popup history={false} model={page.popup(params, open)}>
        <page.component services={services} identity={() => 'viewer'} params={params} />
      </Popup>));
      const control = host.querySelector('[data-guide-control="view"] button');
      expect(control.getAttribute('aria-label')).toBe('day');
      expect(host.textContent).toContain('Coastal light');
      await act(async () => control.click());
      await act(async () => document.querySelector('[role="menuitemradio"][aria-label="week"]').click());
      expect(open).toHaveBeenCalledWith('showcase', { page: 'showcase', view: 'week', source: 'menu' });
    } finally {
      act(() => root.unmount());
      host.remove();
      vi.unstubAllGlobals();
    }
  });
});

describe('Sample Card data source', () => {
  it('returns stable separate local pages and protects stored cards from presentation changes', async () => {
    const services = fixture();
    await showcase.seed(services);
    services.db.read().sampleCards.ids.reverse();
    const read = cardLoader(services, () => 'viewer');
    const first = await read({ page: 0, pageSize: 2 });
    const next = await read({ page: 1, pageSize: 2, cursor: first.nextCursor });
    expect(first.items.map(item => item.title)).toEqual(['Coastal light', 'Quiet peaks']);
    expect(next.items.map(item => item.title)).toEqual(['Desert rhythm', 'Forest canopy']);
    expect(next.nextCursor).toBeNull();
    first.items[0].title = 'Outside change';
    expect((await read({ page: 0, pageSize: 2 })).items[0].title).toBe('Coastal light');
    expect(services.request).not.toHaveBeenCalled();
    expect(services.delay.waitForRouteDelay).toHaveBeenCalledTimes(3);
  });

  it('continues at item 21 over HTTP and uses normal page numbers for week and month', async () => {
    const services = fixture(false);
    const all = Array.from({ length: 35 }, (_, i) => ({ id: String(i + 1), title: 'Card ' + (i + 1) }));
    services.request.mockImplementation(async (_path, { page, pageSize }) =>
      ({ items: all.slice(page * pageSize, (page + 1) * pageSize), total: all.length }));
    const read = cardLoader(services, () => 'viewer');
    const first = await read({ page: 0, pageSize: 20, view: 'day' });
    const next = await read({ page: 1, pageSize: 10, view: 'day', cursor: first.nextCursor });
    const last = await read({ page: 2, pageSize: 10, view: 'day', cursor: next.nextCursor });
    expect(next.items[0].card).toMatchObject({ id: '21', title: 'Card 21', i18nIgnoreContent: true, hasMenuOptions: false });
    expect([...first.items, ...next.items, ...last.items].map(item => item.id)).toEqual(all.map(item => item.id));
    expect(last.nextCursor).toBeNull();
    for (const view of ['week', 'month']) {
      await read({ page: 1, pageSize: 50, view });
      expect(services.request).toHaveBeenLastCalledWith('/showcase/cards', { page: 1, pageSize: 50 }, undefined);
    }
    expect(services.delay.withRequestTimeout).toHaveBeenCalledTimes(5);
    expect(services.delay.waitForRouteDelay).not.toHaveBeenCalled();
  });

  it('discards stale and aborted responses and never substitutes local data for an HTTP failure', async () => {
    const services = fixture(false);
    await showcase.seed(services);
    let account = 'first';
    const read = cardLoader(services, () => account);
    const query = { page: 0, pageSize: 20 };
    services.request.mockResolvedValue({ items: [], total: 0 });
    const stale = read(query);
    account = 'second';
    await expect(stale).rejects.toThrow('Session changed');
    const controller = new AbortController();
    const cancelled = read(query, { signal: controller.signal });
    controller.abort();
    await expect(cancelled).rejects.toMatchObject({ name: 'AbortError' });
    services.request.mockRejectedValue(new Error('Offline'));
    await expect(read(query)).rejects.toThrow('Offline');
    expect(services.delay.waitForRouteDelay).not.toHaveBeenCalled();
  });
});

describe('showcase request lifetime', () => {
  it.each([true, false])('does not start an already cancelled request (local=%s)', async local => {
    const services = fixture(local);
    const controller = new AbortController();
    controller.abort();
    await expect(cardLoader(services, () => 'viewer')({page:0, pageSize:10}, controller))
      .rejects.toMatchObject({name:'AbortError'});
    expect(services.request).not.toHaveBeenCalled();
    expect(services.delay.waitForRouteDelay).not.toHaveBeenCalled();
  });

  it('cancels while local data is being hydrated without reading the previous table', async () => {
    const services = fixture();
    const read = vi.spyOn(services.db, 'read');
    let ready;
    services.db.whenReady = () => new Promise(resolve => { ready = resolve; });
    const controller = new AbortController();
    const page = cardLoader(services, () => 'viewer')({page:0, pageSize:10}, controller);
    expect(services.delay.waitForRouteDelay).toHaveBeenCalledExactlyOnceWith('/showcase/cards', controller.signal);
    controller.abort();
    ready();
    await expect(page).rejects.toMatchObject({name:'AbortError'});
    expect(read).not.toHaveBeenCalled();
  });

  it('does not read stale local cards or contact the server if hydration fails', async () => {
    const services = fixture();
    const read = vi.spyOn(services.db, 'read');
    services.db.whenReady = vi.fn().mockRejectedValue(new Error('Storage unavailable'));
    await expect(cardLoader(services, () => 'viewer')({ page: 0, pageSize: 10 }))
      .rejects.toThrow('Storage unavailable');
    expect(read).not.toHaveBeenCalled();
    expect(services.request).not.toHaveBeenCalled();
  });

  it('checks the current session on local navigation and allows a new page after signing in again', async () => {
    const services = fixture();
    await showcase.seed(services);
    let account = 'first';
    const load = cardLoader(services, () => account);
    const query = { page: 0, pageSize: 10, view: 'month' };
    const pending = load(query);
    account = 'second';
    await expect(pending).rejects.toThrow('Session changed');
    const page = await load(query);
    expect(page.items).toHaveLength(4);
    expect(page).not.toHaveProperty('nextCursor');
    expect(services.request).not.toHaveBeenCalled();
  });

  it('propagates the HTTP signal and ends pagination at an empty final page', async () => {
    const services = fixture(false);
    const {signal} = new AbortController();
    services.request.mockResolvedValue({items:[],total:20});
    const result = await cardLoader(services, () => 'viewer')({page:1, pageSize:10, cursor:'20'}, {signal});
    expect(services.request).toHaveBeenCalledExactlyOnceWith('/showcase/cards', {page:2,pageSize:10}, signal);
    expect(result).toEqual({items:[],total:20,nextCursor:null});
  });
});

it('reflects a data source becoming unavailable without rebuilding the list', () => {
  const {runtime} = fixture();
  const config = listConfig(runtime);
  expect(config.headerProgress.state()).toBe('active');
  runtime.isDataSourceAvailable = () => false;
  expect(config.headerProgress.state()).toBe('inactive');
});

it('keeps server string ordering and leaves the stored index untouched when a restored index contains repeats', async () => {
  const services = fixture();
  const table = services.db.read().sampleCards;
  table.ids = ['2','2','10','1'];
  table.byId = Object.fromEntries(table.ids.map(id => [id, {id, title:'Title ' + id}]));
  const read = cardLoader(services, () => 'viewer');
  const first = await read({page:0,pageSize:2,view:'day'});
  expect(first.items.map(item => item.card.id)).toEqual(['1','10']);
  expect(table.ids).toEqual(['2','2','10','1']);
});
