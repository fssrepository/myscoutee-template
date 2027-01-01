import { MongoError } from 'mongodb';
import { fail, integer, text } from '../../../../base/common/bootstrap.mjs';
import { identify } from '../../../../base/domain/accounts/session.mjs';

export function pageOffset(page, size) {
  if (page < 0 || page > 1000 || size < 1 || size > 50) fail(400);
  return page * size;
}

function number(value, fallback) {
  const first = Array.isArray(value) ? value[0] : value;
  return integer(typeof first === 'string' ? first.trim() : first, fallback);
}

function card(row) {
  const result = { id: String(row._id) };
  for (const field of ['title', 'description', 'imageUrl', 'palette', 'dateIso', 'endDateIso']) {
    const value = row[field] ?? null;
    if (value !== null && typeof value !== 'string') fail(503);
    result[field] = value;
  }
  return result;
}

export function cards(app) {
  app.get('/showcase/cards', async (req) => {
    if (!text(await identify(req), 'userId')) fail(401);
    const page = number(req.query.page, 0),
      size = number(req.query.pageSize, 12);
    const offset = pageOffset(page, size),
      collection = req.db.collection('sampleCards');
    try {
      const items = await collection
        .find({}, { sort: { _id: 1 }, skip: offset, limit: size })
        .map(card)
        .toArray();
      const total =
        items.length < size && (items.length || !offset) ? offset + items.length : await collection.countDocuments({});
      return { items, total };
    } catch (error) {
      if (error instanceof MongoError) fail(503);
      throw error;
    }
  });
}
