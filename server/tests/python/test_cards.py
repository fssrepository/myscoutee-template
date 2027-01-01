import json
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

from pymongo.errors import OperationFailure
from starlette.requests import Request

from starlette.exceptions import HTTPException

from app.python.domain.showcase.cards import cards, page_offset


class CardTests(unittest.TestCase):
    def test_card_query_bounds(self):
        for page, size in [(-1, 12), (1001, 12), (0, 0), (0, 51)]:
            with self.assertRaises(HTTPException) as error:
                page_offset(page, size)
            self.assertEqual(error.exception.status_code, 400)
        self.assertEqual(page_offset(0, 1), 0)
        self.assertEqual(page_offset(1000, 50), 50000)


class CardRequestTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.collection = MagicMock()
        self.collection.count_documents = AsyncMock()
        self.cursor = self.collection.find.return_value
        self.cursor.sort.return_value = self.cursor.skip.return_value = self.cursor.limit.return_value = self.cursor
        self.app = SimpleNamespace(state=SimpleNamespace(real=SimpleNamespace(sampleCards=self.collection)))

    async def read(self, query="", user="member"):
        req = Request({
            "type": "http", "method": "GET", "path": "/showcase/cards",
            "app": self.app, "query_string": query.encode(), "headers": [],
            "state": {"delegated": {"userId": user}},
        })
        result = await cards(req)
        self.assertEqual(result.status_code, 200)
        return json.loads(result.body)

    async def test_invalid_requests_never_read_cards(self):
        with self.assertRaises(HTTPException) as error:
            await self.read("page=bad", " ")
        self.assertEqual(error.exception.status_code, 401)
        for query in ("page=-1", "page=1.5", "pageSize=4294967297", "pageSize=0"):
            with self.assertRaises(HTTPException) as error:
                await self.read(query)
            self.assertEqual(error.exception.status_code, 400)
        self.collection.find.assert_not_called()
        self.collection.count_documents.assert_not_called()

    async def test_reads_only_the_requested_page(self):
        row = {"_id": "a", "title": " Third ", "private": True, "description": None}
        card = {"id": "a", "title": " Third ", "description": None, "imageUrl": None,
                "palette": None, "dateIso": None, "endDateIso": None}
        for query, skip, limit, rows, total, count in (
            ("", 0, 12, [], 0, False),
            ("page=%20&pageSize=%20", 0, 12, [], 0, False),
            ("page=1&page=4&pageSize=2", 2, 2, [row], 3, False),
            ("page=1&pageSize=1", 1, 1, [row], 10, True),
            ("page=1000&pageSize=50", 50000, 50, [], 7, True),
        ):
            with self.subTest(query=query):
                self.collection.reset_mock()
                self.cursor.__aiter__.return_value = rows
                self.collection.count_documents.return_value = total
                self.assertEqual(await self.read(query), {"items": [card] if rows else [], "total": total})
                self.collection.find.assert_called_once_with()
                self.cursor.sort.assert_called_once_with("_id")
                self.cursor.skip.assert_called_once_with(skip)
                self.cursor.limit.assert_called_once_with(limit)
                if count:
                    self.collection.count_documents.assert_awaited_once_with({})
                else:
                    self.collection.count_documents.assert_not_called()

    async def test_read_failures_never_return_partial_results(self):
        for failure, rows in ((None, [{"_id": "a", "title": {}}]), ("find", []), ("count", [{"_id": "a"}])):
            self.collection.find.side_effect = OperationFailure("read") if failure == "find" else None
            self.collection.count_documents.side_effect = OperationFailure("count") if failure == "count" else None
            self.cursor.__aiter__.return_value = rows
            with self.assertRaises(HTTPException) as error:
                await self.read("pageSize=1")
            self.assertEqual(error.exception.status_code, 503)
