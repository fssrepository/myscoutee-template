import os
import runpy
import sys
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

from starlette.exceptions import HTTPException
from starlette.requests import Request
from starlette.routing import Match


class TemplateStartupTests(unittest.IsolatedAsyncioTestCase):
    def start(self):
        directory = Path(__file__).resolve().parents[2] / "app" / "python"
        with (
            patch.object(sys, "path", [str(directory), *sys.path]),
            patch.dict(os.environ, {"SERVER_ADDRESS": "127.0.0.1", "SERVER_PORT": "9001"}),
            patch("base.common.bootstrap.concurrency", return_value=2),
            patch("uvicorn.run") as run,
        ):
            result = runpy.run_path(str(directory / "main.py"), run_name="__main__")
            run.assert_called_once_with("main:app", host="127.0.0.1", port=9001, workers=2, access_log=False, server_header=False)
            return result["app"]

    def test_worker_import_does_not_start_another_listener(self):
        directory = Path(__file__).resolve().parents[2] / "app" / "python"
        with patch.object(sys, "path", [str(directory), *sys.path]), patch("uvicorn.run") as run:
            module = runpy.run_path(str(directory / "main.py"), run_name="main")
            self.assertTrue(callable(module["app"]))
            run.assert_not_called()

    async def test_indexes_precede_jobs_and_failed_startup_closes_both_clients(self):
        for separate, fail in ((False, False), (True, False), (True, True)):
            app = self.start()
            stores = [MagicMock() for _ in range(2 if separate else 1)]
            for db in stores:
                db.client.close = AsyncMock()
                db.notificationRuleConfigs = AsyncMock()
                db.notificationRuleConfigs.index_information.return_value = {}
                db.chatMessages = AsyncMock()
            if fail:
                stores[-1].chatMessages.create_indexes.side_effect = RuntimeError("index failure")
            with (
                patch.dict(os.environ, {"MONGODB_DATABASE": "real", "MONGODB_DEMO_DATABASE": "demo" if separate else "real"}, clear=True),
                patch("base.common.bootstrap.database", side_effect=stores),
                patch("base.common.bootstrap.Redis", return_value=AsyncMock()) as redis,
                patch("base.common.runtime.start", return_value=None) as start,
                patch("base.domain.notifications.jobs.schedule", new_callable=AsyncMock) as jobs,
            ):
                if fail:
                    with self.assertRaisesRegex(RuntimeError, "index failure"):
                        async with app.router.lifespan_context(app):
                            self.fail("Failed index creation must abort startup")
                    start.assert_not_called()
                    jobs.assert_not_called()
                else:
                    async with app.router.lifespan_context(app):
                        start.assert_called_once()
                        jobs.assert_called_once()
                for db in stores:
                    db.notificationRuleConfigs.create_index.assert_awaited_once()
                    db.chatMessages.create_indexes.assert_awaited_once()
                    db.client.close.assert_awaited_once()
                redis.return_value.aclose.assert_awaited_once()

    async def test_routes_and_jobs(self):
        app = self.start()
        self.assertEqual(set(app.state.jobs), {
            "account-purge", "notification-outbox", "integration-webhooks", "account-deletion-warning", "media-deletion",
        })
        self.assertTrue(callable(app.state.release_check))
        db, catalog = MagicMock(), MagicMock()
        app.state.real = db
        app.state.catalogs = {db: catalog}
        for method, path in (
            ("GET", "/showcase/cards"), ("GET", "/navigator/chat-access"), ("PUT", "/navigator/chat-access/peer"),
            ("POST", "/auth/me/realtime/long-poll"), ("GET", "/operator/updates"),
            ("GET", "/navigator/contacts"), ("GET", "/payment-methods"),
        ):
            scope = {"type": "http", "method": method, "path": path, "headers": [], "query_string": b"", "app": app}
            matches = [child for route in app.routes for match, child in [route.matches(scope)] if match == Match.FULL]
            if path in ("/navigator/contacts", "/payment-methods"):
                self.assertEqual(matches, [], path)
                continue
            self.assertEqual(len(matches), 1, path)
            request = Request(scope | matches[0])
            with self.assertRaises(HTTPException) as error:
                await matches[0]["endpoint"](request)
            self.assertEqual(error.exception.status_code, 401, path)
        self.assertEqual(db.method_calls, [])

    async def test_warning_job_uses_the_selected_catalog(self):
        with patch("base.domain.accounts.warning.warnings", new_callable=AsyncMock) as warn:
            app = self.start()
            db, catalog = MagicMock(), MagicMock()
            app.state.catalogs = {db: catalog}
            await app.state.jobs["account-deletion-warning"](db, True, "now")
            warn.assert_awaited_once_with(db, True, "now", catalog)
