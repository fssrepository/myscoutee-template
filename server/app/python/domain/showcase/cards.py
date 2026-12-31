from base.common.bootstrap import db, integer, strings
from base.domain.accounts.session import identify
from starlette.exceptions import HTTPException
from starlette.responses import JSONResponse
from starlette.routing import Route


def page_offset(page: int, size: int) -> int:
    if not 0 <= page <= 1000 or not 1 <= size <= 50:
        raise HTTPException(400)
    return page * size


async def cards(req):
    await identify(req)
    page = integer(req.query_params.get("page"), 0)
    size = integer(req.query_params.get("pageSize"), 12)
    offset = page_offset(page, size)
    collection = db(req).sampleCards
    items = [
        {"id": str(row["_id"]), **strings(row, "title description imageUrl palette dateIso endDateIso")}
        async for row in collection.find().sort("_id").skip(offset).limit(size)
    ]
    total = offset + len(items) if len(items) < size and (items or not offset) else await collection.count_documents({})
    return JSONResponse({"items": items, "total": total})


routes = [Route("/showcase/cards", cards)]
