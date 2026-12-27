import type { MemberPage } from '@fssrepository/myscoutee-base';
import { Component, computed, inject, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { SmartListComponent, InfoCardComponent, UiDateUtils,
  type SmartListConfig
} from '@fssrepository/myscoutee-components';
import { ShowcaseService } from '../../../shared/core/base/services/showcase/showcase.service';
import { AppRuntimeStore } from '@fssrepository/myscoutee-base/app/shared/ui/context/stores/app/app-runtime.store';
import type { SampleCardDto } from '@common/showcase/showcase.interface';
import { currentView, listConfig, menu, viewMenu } from '@common/showcase/calendar';

@Component({
  selector: 'app-showcase', standalone: true,
  imports: [SmartListComponent, InfoCardComponent],
  templateUrl: './showcase.component.html', changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./showcase.component.scss', '../../../../../../common/src/showcase/showcase.css']
})
export class ShowcaseComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly query = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  private readonly runtime = inject(AppRuntimeStore);
  protected readonly service = inject(ShowcaseService);
  protected readonly listQuery = computed(() => ({ view: currentView(this.query().get('view')).id }));
  protected readonly config: SmartListConfig<SampleCardDto> =
    listConfig(this.runtime, date => UiDateUtils.smartListDayLabel(date));
}

export const showcasePage: MemberPage = {
  menu,
  component: ShowcaseComponent,
  popup(params, router, route) {
    return {
      title: 'showcase.title',
      size: 'wide', height: 'full', bodyLayout: 'fill', headerTone: 'accent',
      headerControls: [viewMenu(params.get('view'))],
      onMenuSelect: event => { void router.navigate([], { relativeTo: route,
        queryParams: { view: event.itemSelect.id }, queryParamsHandling: 'merge' }); }
    };
  }
};
