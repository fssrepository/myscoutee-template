import type { SampleCardDto } from './showcase.interface';

export const menu = { id: 'showcase', icon: 'dashboard', label: 'showcase.title', palette: 'teal' } as const;

export const SHOWCASE_VIEW_OPTIONS = [
  { id: 'month', label: 'month', icon: 'calendar_month', palette: 'gold' },
  { id: 'week', label: 'week', icon: 'date_range', palette: 'green' },
  { id: 'day', label: 'day', icon: 'today', palette: 'blue' }
] as const;

export function currentView(view?: string | null) {
  return SHOWCASE_VIEW_OPTIONS.find(option => option.id === view) ?? SHOWCASE_VIEW_OPTIONS[2];
}

export function viewMenu(view?: string | null) {
  const current = currentView(view);
  return {
    id: 'view', kind: 'menu', align: 'end', panelAlign: 'end',
    trigger: { label: current.label, icon: current.icon, palette: current.palette, layout: 'pill', collapsible: true },
    items: SHOWCASE_VIEW_OPTIONS.map(option => ({ ...option, kind: 'radio', surface: 'tinted', active: option === current } as const))
  } as const;
}

export function listConfig(runtime: { isDataSourceAvailable(): boolean }, dayLabel: (date: Date) => string) {
  return {
    pageSize: { list: 10, week: 50, month: 50 }, initialPageSize: 20, defaultView: 'day',
    listLayout: 'card-grid', desktopColumns: 3, mobileColumns: 1,
    snapMode: 'mandatory', scrollPaddingTop: '2.6rem',
    headerProgress: { enabled: true, state: (): 'active' | 'inactive' => runtime.isDataSourceAvailable() ? 'active' : 'inactive' },
    cacheable: true,
    groupBy: (item: SampleCardDto) => dayLabel(new Date(item.dateIso)),
    calendar: {
      anchorRadius: 2,
      resolveDateRange: (item: SampleCardDto) => {
        const start = new Date(item.dateIso);
        const end = new Date(item.endDateIso);
        return Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) ? null : { start, end };
      },
      badgeLabel: (item: SampleCardDto) => item.title,
      badgeColors: {
        counterKey: 'blue',
        palette: {
          blue: { badgeTone: 'stage-scheduled' },
          violet: { badgeTone: 'purple' },
          orange: { badgeTone: 'orange' },
          green: { badgeTone: 'stage-finalized' }
        },
        resolveKey: (item: SampleCardDto) => item.palette
      }
    },
    trackBy: (_index: number, item: SampleCardDto) => item.id,
    emptyLabel: 'showcase.empty', emptyDescription: 'showcase.empty.description', emptyStickyLabel: 'no.items'
  } as const;
}
