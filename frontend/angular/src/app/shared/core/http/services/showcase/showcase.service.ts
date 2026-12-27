import { loadFailure, route } from '@common/showcase/cards';
import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import type { PageResult } from '@fssrepository/myscoutee-components';
import type { SampleCardDto } from '@common/showcase/showcase.interface';
import { RouteDelayService } from '@fssrepository/myscoutee-base/app/shared/core/base/services/platform/route-delay.service';
import { environment } from '@common/environments/environment';
@Injectable({ providedIn: 'root' })
export class HttpShowcaseService {
  private readonly http = inject(HttpClient);
  private readonly delay = inject(RouteDelayService);
  queryPage(page: number, pageSize: number): Promise<PageResult<SampleCardDto>> {
    return this.delay.withRequestTimeout(route, firstValueFrom(this.http.get<PageResult<SampleCardDto>>(
      `${environment.apiBaseUrl}${route}`, { params: { page, pageSize } }
    )), loadFailure);
  }
}
