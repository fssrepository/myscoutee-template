from base.common.bootstrap import db, integer, text
from base.domain.accounts.session import identify
from bson.errors import InvalidBSON
from pymongo.errors import PyMongoError
from starlette.exceptions import HTTPException
from starlette.responses import JSONResponse
from starlette.routing import Route


def page_offset(page: int, size: int) -> int:
    if not 0 <= page <= 1000 or not 1 <= size <= 50:
        raise HTTPException(400)
    return page * size


def card(row):
    result = {"id": str(row["_id"])}
    for field in ("title", "description", "imageUrl", "palette", "dateIso", "endDateIso"):
        value = row.get(field)
        if value is not None and not isinstance(value, str):
            raise HTTPException(503)
        result[field] = value
    return result


async def cards(req):
    if not text(await identify(req), "userId"):
        raise HTTPException(401)
    page = integer(next(iter(req.query_params.getlist("page")), None), 0)
    size = integer(next(iter(req.query_params.getlist("pageSize")), None), 12)
    offset = page_offset(page, size)
    collection = db(req).sampleCards
    try:
        items = [card(row) async for row in collection.find().sort("_id").skip(offset).limit(size)]
        total = offset + len(items) if len(items) < size and (items or not offset) else await collection.count_documents({})
    except (PyMongoError, InvalidBSON) as error:
        raise HTTPException(503) from error
    return JSONResponse({"items": items, "total": total})


routes = [Route("/showcase/cards", cards)]
