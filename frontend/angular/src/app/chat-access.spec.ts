import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { UserProfileStore } from '@fssrepository/myscoutee-base/app/shared/ui/context/stores/profile/user-profile.store';
import { ACTIVE_PROFILE } from '@fssrepository/myscoutee-base/app/shared/core/base/application-services';
import { LocalMemoryDb } from '@fssrepository/myscoutee-base/app/shared/core/common/app.db';
import { UserDto } from '@fssrepository/myscoutee-base/app/shared/core/contracts/accounts/user.interface';
import type { AppMemorySchema } from '@fssrepository/myscoutee-base/app/shared/core/local/common/memory.schema';
import { RouteDelayService } from '@fssrepository/myscoutee-base/app/shared/core/base/services/platform/route-delay.service';
import { SessionService } from '@fssrepository/myscoutee-base/app/shared/core/base/services/accounts/session.service';
import { TRANSPORT_ADAPTERS, HTTP_ADAPTER, LOCAL_ADAPTER } from '@fssrepository/myscoutee-base/app/shared/core/base/adapter-loaders';

describe('Template chat requests from the Base package', () => {
  let actor: string;
  let state: AppMemorySchema;
  const flushToIndexedDb = vi.fn().mockResolvedValue(undefined);

  beforeEach(() => {
    actor = 'requester';
    flushToIndexedDb.mockClear();
    const ids = ['requester', 'recipient'];
    state = {
      users: { ids, byId: Object.fromEntries(ids.map(id => [id, { ...new UserDto(), id, name: id }])) },
      contacts: { chatAccessById: {} },
      chats: { byId: {}, ids: [] },
      chatMessages: { byId: {}, ids: [], idsByChatKey: {} },
      notifications: { byId: {}, ids: [], idsByRecipientUserId: {}, mutedByUserId: {}, seededUserIds: [] }
    } as unknown as AppMemorySchema;
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(), provideHttpClientTesting(),
      { provide: UserProfileStore, useValue: { activeUserId: () => actor } },
      { provide: ACTIVE_PROFILE, useExisting: UserProfileStore },
      { provide: SessionService, useValue: { activeUserId: () => actor } },
      { provide: RouteDelayService, useValue: { waitForRouteDelay: () => Promise.resolve() } },
      { provide: LocalMemoryDb, useValue: {
        read: () => state,
        write: (update: (value: AppMemorySchema) => AppMemorySchema) => { state = update(state); },
        flushToIndexedDb
      } }
    ] });
  });

  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
    TestBed.resetTestingModule();
  });

  it('prevents a request in either direction when the recipient blocked the requester', async () => {
    const service = await TestBed.inject(TRANSPORT_ADAPTERS).get(LOCAL_ADAPTER.CONTACTS);
    state.users.byId['recipient'].blockedUserIds = ['requester'];
    await expect(service.changeChatAccess('recipient', 'request')).rejects.toThrow();
    actor = 'recipient';
    await expect(service.changeChatAccess('requester', 'request')).rejects.toThrow();
    expect(state.chats.ids).toEqual([]);
    expect(flushToIndexedDb).not.toHaveBeenCalled();
  });

  it('joins the requester’s room with the opening message and no saved contacts', async () => {
    const service = await TestBed.inject(TRANSPORT_ADAPTERS).get(LOCAL_ADAPTER.CONTACTS);
    const pending = await service.changeChatAccess('recipient', 'request', undefined, { message: 'Hi' });
    expect(pending.chat?.memberIds).toEqual(['requester']);
    expect(state.chats.ids).toHaveLength(1);
    actor = 'recipient';
    const result = await service.changeChatAccess('requester', 'approve', pending.records[0].version);
    expect(result.chat).toMatchObject({ id: pending.chat!.id, lastMessage: 'Hi' });
    expect(state.chatMessages.ids).toHaveLength(2);
    expect(result.contacts).toEqual([]);
    expect(result.pendingCount).toBe(0);
    const rows = Object.values(state.chats.byId);
    expect(rows.map(row => row.ownerUserId).sort()).toEqual(['recipient', 'requester']);
    expect(rows[0].id).toBe(rows[1].id);
    for (const row of rows) {
      expect(row).toMatchObject({ createdBy: 'requester', createdAtIso: pending.records[0].requestedAtIso });
    }
    expect(rows.find(row => row.ownerUserId === 'recipient')).toMatchObject({
      invitedByUserId: 'requester', invitedAtIso: pending.records[0].requestedAtIso
    });
    expect(flushToIndexedDb).toHaveBeenCalledTimes(2);
    const alerts = () => state.users.byId['recipient'].activities.notifications;
    expect(alerts()).toBe(1);
    const blocked = await service.changeChatAccess('requester', 'block');
    expect(alerts()).toBe(0);
    expect(blocked).toMatchObject({ blockedCount: 1, records: [] });
    const chats = await TestBed.inject(TRANSPORT_ADAPTERS).get(LOCAL_ADAPTER.CHATS);
    const archived = await chats.queryChatMessagesPage(result.chat!, { page: 0, pageSize: 10 });
    expect(archived.readReceipt).toBeNull();
    expect(archived.items[0]).toMatchObject({ sender: '', text: 'Hi' });
    const page = await service.blockedPage({ page: 0, pageSize: 1 });
    expect(page.items[0]).toMatchObject({ id: 'requester', name: 'requester' });
    expect(Object.keys(page.items[0]).sort()).toEqual(['avatarUrl', 'city', 'id', 'initials', 'name']);
    actor = 'requester';
    expect((await service.blockedPage({ page: 0, pageSize: 1 })).items).toEqual([]);
    actor = 'recipient';
    expect((await service.changeChatAccess('requester', 'unblock')).blockedCount).toBe(0);
    expect((await service.loadChatAccess()).records).toEqual([]);
    expect(alerts()).toBe(1);
    expect(flushToIndexedDb).toHaveBeenCalledTimes(4);
    const fresh = await service.changeChatAccess('requester', 'request');
    expect(fresh.chat?.id).not.toBe(pending.chat!.id);
    expect(fresh.chat?.lastMessage).toBe('');
  });

  it('leaves a pending private chat through Base with one delay and no event lookup', async () => {
    const adapters = TestBed.inject(TRANSPORT_ADAPTERS);
    const access = await adapters.get(LOCAL_ADAPTER.CONTACTS);
    const chats = await adapters.get(LOCAL_ADAPTER.CHATS);
    const pending = await access.changeChatAccess('recipient', 'request');
    const wait = vi.spyOn(TestBed.inject(RouteDelayService), 'waitForRouteDelay');
    await chats.leaveChat(pending.chat!.id);
    expect(wait).toHaveBeenCalledOnce();
    expect(state.chats.byId[state.chats.ids[0]].archivedAtIso).toBeTruthy();
    expect(state.users.byId['recipient'].activities.contactRequestsPending).toBe(0);
    expect(await chats.queryChatById(pending.chat!.id)).toBeNull();
  });

  it('sends one HTTP leave request and reuses the returned unread counts', async () => {
    const chats = await TestBed.inject(TRANSPORT_ADAPTERS).get(HTTP_ADAPTER.CHATS);
    const response = chats.leaveChat('room');
    const req = TestBed.inject(HttpTestingController).expectOne(request =>
      request.method === 'POST' && request.url.endsWith('/activities/chats/room/leave'));
    req.flush({ chats: 3, chatCounters: { contacts: 2, all: 3 } });
    expect(await response).toMatchObject({ chats: 3, chatCounters: { contacts: 2, all: 3 } });
  });

  it('uses the registered local adapter without a product address book or HTTP', async () => {
    const service = await TestBed.inject(TRANSPORT_ADAPTERS).get(LOCAL_ADAPTER.CONTACTS);
    await service.changeChatAccess('recipient', 'request');
    actor = 'recipient';
    const requests = await service.loadChatAccess();
    expect(requests.pendingCount).toBe(1);
    expect(requests.contacts).toEqual([]);
    const decision = await service.changeChatAccess('requester', 'reject', requests.records[0].version);
    expect(decision.pendingCount).toBe(0);
    expect(decision.records[0].status).toBe('rejected');
    expect(flushToIndexedDb).toHaveBeenCalledTimes(2);
    actor = 'requester';
    expect((await service.loadChatAccess()).records[0].status).toBe('rejected');
  });

  it('loads one private blocked page without an account id or count request', async () => {
    const service = await TestBed.inject(TRANSPORT_ADAPTERS).get(HTTP_ADAPTER.CONTACTS);
    const page = service.blockedPage({ page: 1, pageSize: 8, cursor: '8' });
    const request = TestBed.inject(HttpTestingController).expectOne(req =>
      req.url.endsWith('/navigator/contacts/blocked'));
    expect(request.request.params.toString()).toBe('limit=8&cursor=8');
    request.flush({ items: [{ id: 'peer' }], total: 9, nextCursor: null });
    expect((await page).items).toEqual([{ id: 'peer' }]);
  });

  it('uses the registered HTTP adapter to submit one versioned decision', async () => {
    const service = await TestBed.inject(TRANSPORT_ADAPTERS).get(HTTP_ADAPTER.CONTACTS);
    const result = service.changeChatAccess('peer', 'approve', 3);
    const request = TestBed.inject(HttpTestingController).expectOne(req =>
      req.url.endsWith('/navigator/contacts/peer/chat-access'));
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ action: 'approve', version: 3 });
    request.flush({ pendingCount: 0, contacts: [], records: [] });
    expect((await result).pendingCount).toBe(0);
    expect(flushToIndexedDb).not.toHaveBeenCalled();
  });
});
