import { cardPage, loadFailure, localCards, route } from '../../../common/src/showcase/cards';

export function cardLoader(services, identity) {
  const { db, delay } = services;
  return (query, { signal } = {}) => cardPage(query, identity, async (page, pageSize) => {
    if (!services.isLocalRouteEnabled(route)) {
      return delay.withRequestTimeout(route, services.request(route, { page, pageSize }, signal), loadFailure);
    }
    await Promise.all([db.whenReady(), delay.waitForRouteDelay(route, signal)]);
    signal?.throwIfAborted();
    return localCards(db.read().sampleCards, page, pageSize);
  }, signal);
}
