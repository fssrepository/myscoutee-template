import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { environment } from '@common/environments/environment';
import { RouteDelayService } from '@fssrepository/myscoutee-base/app/shared/core/base/services/platform/route-delay.service';
import { SessionService } from '@fssrepository/myscoutee-base/app/shared/core/base/services/accounts/session.service';
import { HttpShowcaseService } from '../../../http/services/showcase/showcase.service';
import { LocalShowcaseRepository } from '../../../local/source/repositories/showcase/showcase.repository';
import { ShowcaseService } from './showcase.service';

describe('Template showcase adapters', () => {
  const query = {page:0, pageSize:10};
  const page = {items:[{id:'one', title:'Title', dateIso:'2026-03-15'}], total:1};
  const queryPage = vi.fn();
  const waitForRouteDelay = vi.fn();
  const withRequestTimeout = vi.fn((_route, request) => request);
  let viewer: string;

  beforeEach(() => {
    viewer = 'first';
    vi.clearAllMocks();
    queryPage.mockResolvedValue(page);
    waitForRouteDelay.mockResolvedValue(undefined);
    TestBed.configureTestingModule({providers:[
      provideHttpClient(), provideHttpClientTesting(),
      {provide:SessionService, useValue:{identity:() => viewer}},
      {provide:LocalShowcaseRepository, useValue:{queryPage}},
      {provide:RouteDelayService, useValue:{waitForRouteDelay, withRequestTimeout}}
    ]});
  });
  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
    TestBed.resetTestingModule();
  });
  function read(signal?: AbortSignal) {
    return firstValueFrom(TestBed.inject(ShowcaseService).loadPage(query, {signal}));
  }

  it('requests a local page and the route delay concurrently and waits for both', async () => {
    let finish!: () => void;
    waitForRouteDelay.mockReturnValueOnce(new Promise<void>(resolve => { finish = resolve; }));
    const done = vi.fn();
    const result = read().then(done);
    expect(queryPage).toHaveBeenCalledExactlyOnceWith(0, 10);
    expect(waitForRouteDelay).toHaveBeenCalledExactlyOnceWith('/showcase/cards');
    await Promise.resolve();
    expect(done).not.toHaveBeenCalled();
    finish();
    await result;
    expect(done).toHaveBeenCalledWith(expect.objectContaining({total:1, nextCursor:null}));
  });

  it('discards the previous viewer’s cards after an account switch', async () => {
    const pending = read();
    viewer = 'second';
    await expect(pending).rejects.toThrow('Session changed');
  });

  it('does not query the repository for a cancelled page', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(read(controller.signal)).rejects.toMatchObject({name:'AbortError'});
    expect(queryPage).not.toHaveBeenCalled();
    expect(waitForRouteDelay).not.toHaveBeenCalled();
  });

  it('discards an in-flight reply cancelled during loading', async () => {
    const controller = new AbortController();
    const pending = read(controller.signal);
    controller.abort();
    await expect(pending).rejects.toMatchObject({name:'AbortError'});
    expect(queryPage).toHaveBeenCalledOnce();
  });

  it('sends paging parameters to the HTTP endpoint using its request timeout', async () => {
    const pending = TestBed.inject(HttpShowcaseService).queryPage(2, 10);
    const request = TestBed.inject(HttpTestingController).expectOne(req => req.url === environment.apiBaseUrl + '/showcase/cards');
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.get('pageSize')).toBe('10');
    expect(withRequestTimeout).toHaveBeenCalledExactlyOnceWith('/showcase/cards', expect.any(Promise), 'Unable to load cards.');
    request.flush(page);
    await expect(pending).resolves.toEqual(page);
    expect(waitForRouteDelay).not.toHaveBeenCalled();
  });

  it('resolves the HTTP adapter for hosted pages and converts the server cursor to the next day page', async () => {
    class HostedShowcase extends ShowcaseService {
      protected override isLocalRouteEnabled(path: string) { return path !== '/showcase/cards'; }
    }
    const hosted = TestBed.runInInjectionContext(() => new HostedShowcase());
    const pending = firstValueFrom(hosted.loadPage({...query, page:1, view:'day', cursor:'20'}));
    const request = TestBed.inject(HttpTestingController).expectOne(req => req.url.endsWith('/showcase/cards'));
    expect(request.request.params.get('page')).toBe('2');
    request.flush({...page, total:24});
    await expect(pending).resolves.toMatchObject({items:[{card:{title:'Title'}}], nextCursor:'21'});
    expect(queryPage).not.toHaveBeenCalled();
  });

  it('surfaces an HTTP failure without reading demo cards', async () => {
    const pending = TestBed.inject(HttpShowcaseService).queryPage(0, 20);
    TestBed.inject(HttpTestingController).expectOne(req => req.url.endsWith('/showcase/cards'))
      .flush(null, {status:503, statusText:'Unavailable'});
    await expect(pending).rejects.toMatchObject({status:503});
    expect(queryPage).not.toHaveBeenCalled();
  });
});
