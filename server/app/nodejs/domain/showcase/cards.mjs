import { fail, integer, strings } from '../../../../base/common/bootstrap.mjs';
import { identify } from '../../../../base/domain/accounts/session.mjs';

export function pageOffset(page, size) {
  if (page < 0 || page > 1000 || size < 1 || size > 50) fail(400);
  return page * size;
}

export function cards(app) {
  app.get('/showcase/cards', async (req) => {
    await identify(req);
    const page = integer(req.query.page, 0),
      size = integer(req.query.pageSize, 12);
    const offset = pageOffset(page, size),
      collection = req.db.collection('sampleCards');
    const items = await collection
      .find({}, { sort: { _id: 1 }, skip: offset, limit: size })
      .map((row) => ({ id: String(row._id), ...strings(row, 'title description imageUrl palette dateIso endDateIso') }))
      .toArray();
    const total =
      items.length < size && (items.length || !offset) ? offset + items.length : await collection.countDocuments({});
    return { items, total };
  });
}
