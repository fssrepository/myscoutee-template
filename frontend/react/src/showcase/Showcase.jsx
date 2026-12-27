import React, { useMemo } from 'react';
import { SmartList, InfoCard, UiDateUtils } from '@fssrepository/myscoutee-components';
import { cardLoader } from './cards';
import { currentView, listConfig as calendarConfig, menu, viewMenu } from '../../../common/src/showcase/calendar';
import '../../../common/src/showcase/showcase.css';

export { viewMenu };

export function listConfig(runtime) {
  return calendarConfig(runtime, date => UiDateUtils.smartListDayLabel(date));
}

function renderCard(item) {
  return <InfoCard card={item.card} />;
}

function Showcase({ services, identity, params }) {
  const query = { view: currentView(params.view).id };
  const config = useMemo(() => listConfig(services.runtime), [services.runtime]);
  const loadPage = useMemo(() => cardLoader(services, identity), [services, identity]);
  return <section className="showcase" data-guide-surface="home">
    <div className="showcase-list" data-guide-field="activity-list">
      <SmartList config={config} loadPage={loadPage} query={query} renderItem={renderCard} />
    </div>
  </section>;
}

export const showcasePage = {
  menu,
  popup(params, open) {
    return {
      headerControls: [viewMenu(params.view)],
      onMenuSelect: ({ itemSelect }) => open('showcase', { ...params, view: itemSelect.id })
    };
  },
  component: Showcase
};
