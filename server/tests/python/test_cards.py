import unittest

from starlette.exceptions import HTTPException

from app.python.domain.showcase.cards import page_offset


class CardTests(unittest.TestCase):
    def test_card_query_bounds(self):
        for page, size in [(-1, 12), (1001, 12), (0, 0), (0, 51)]:
            with self.assertRaises(HTTPException) as error:
                page_offset(page, size)
            self.assertEqual(error.exception.status_code, 400)
        self.assertEqual(page_offset(0, 1), 0)
        self.assertEqual(page_offset(1000, 50), 50000)
