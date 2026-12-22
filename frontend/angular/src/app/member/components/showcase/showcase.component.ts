import type { MemberPage } from '@fssrepository/myscoutee-base';
import { Component, computed, inject, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { SmartListComponent, InfoCardComponent, UiDateUtils,
  type SmartListConfig
} from '@fssrepository/myscoutee-components';
import { ShowcaseService } from '../../../shared/core/base/services/showcase/showcase.service';
import { AppRuntimeStore } from '@fssrepository/myscoutee-base/app/shared/ui/context/stores/app/app-runtime.store';
import type { SampleCardDto } from '../../../shared/core/contracts/showcase/showcase.interface';

// The retained Activity / Events views use the shared SmartList calendar.
export const SHOWCASE_VIEW_OPTIONS = [
  { id: 'month', label: "month", icon: 'calendar_month', palette: 'gold' as const },
  { id: 'week', label: "week", icon: 'date_range', palette: 'green' as const },
  { id: 'day', label: "day", icon: 'today', palette: 'blue' as const }
];
@Component({
  selector: 'app-showcase', standalone: true,
  imports: [SmartListComponent, InfoCardComponent],
  templateUrl: './showcase.component.html', changeDetection: ChangeDetectionStrategy.Eager,
 styleUrl: './showcase.component.scss'
})
export class ShowcaseComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly query = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  private readonly runtime = inject(AppRuntimeStore);
  protected readonly service = inject(ShowcaseService);
  protected readonly listQuery = computed(() => {
    const view = this.query().get('view');
    return { view: view === 'week' || view === 'month' ? view : 'day' } as const;
  });
  protected readonly config: SmartListConfig<SampleCardDto> = {
    pageSize: { list: 10, week: 50, month: 50 }, initialPageSize: 20, defaultView: 'day',
    listLayout: 'card-grid', desktopColumns: 3, mobileColumns: 1,
    snapMode: 'mandatory', scrollPaddingTop: '2.6rem',
    headerProgress: { enabled: true, state: () => this.runtime.isDataSourceAvailable() ? 'active' : 'inactive' },
    cacheable: true,
    groupBy: item => UiDateUtils.smartListDayLabel(new Date(item.dateIso)),
    calendar: {
      anchorRadius: 2,
      resolveDateRange: item => {
        const date = new Date(item.dateIso);
        const end = new Date(item.endDateIso);
        return Number.isNaN(date.getTime()) || Number.isNaN(end.getTime()) ? null : { start: date, end };
      },
      badgeLabel: item => item.title,
      // Opt in when the loader provides complete cell data or server aggregates:
      // density: {monthMaxBadges: 5, weekMaxBadgesPerHour: 1},
      badgeColors: {
        counterKey: 'blue',
        palette: {
          blue: { badgeTone: 'stage-scheduled' },
          violet: { badgeTone: 'purple' },
          orange: { badgeTone: 'orange' },
          green: { badgeTone: 'stage-finalized' }
        },
        resolveKey: item => item.palette
      }
    },
    trackBy: (_index, item) => item.id,
    emptyLabel: 'showcase.empty', emptyDescription: 'showcase.empty.description', emptyStickyLabel: "no.items"
  };
}

export const showcasePage: MemberPage = {
  menu: { id: 'showcase', icon: 'dashboard', label: 'showcase.title', palette: 'teal' },
  component: ShowcaseComponent,
  popup(params, router, route) {
    const options = SHOWCASE_VIEW_OPTIONS;
    const current = options.find(option => option.id === params.get('view')) ?? options[2];
    return {
      title: 'showcase.title',
      size: 'wide', height: 'full', bodyLayout: 'fill', headerTone: 'accent',
      headerControls: [{
        kind: 'menu', id: 'view', align: 'end', panelAlign: 'end',
        trigger: { label: current.label, icon: current.icon, palette: current.palette, layout: 'pill', collapsible: true },
        items: options.map(option => ({ ...option, kind: 'radio', surface: 'tinted', active: option.id === current.id }))
      }],
      onMenuSelect: event => { void router.navigate([], { relativeTo: route,
        queryParams: { view: event.itemSelect.id }, queryParamsHandling: 'merge' }); }
    };
  }
};
