from __future__ import annotations

import os
import unittest
from unittest.mock import patch

from app import main


def request_scope(headers: list[tuple[bytes, bytes]]) -> dict:
    return {
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": "POST",
        "scheme": "http",
        "path": "/analyze",
        "raw_path": b"/analyze",
        "query_string": b"",
        "root_path": "",
        "headers": headers,
        "client": ("127.0.0.1", 12345),
        "server": ("127.0.0.1", 8000),
    }


class AnalysisRequestGuardTests(unittest.IsolatedAsyncioTestCase):
    async def test_rejects_requests_without_the_service_key_before_reading_upload(self) -> None:
        response_messages = []
        receive_called = False

        async def receive() -> dict:
            nonlocal receive_called
            receive_called = True
            return {"type": "http.request", "body": b"", "more_body": False}

        async def send(message: dict) -> None:
            response_messages.append(message)

        async def app(scope: dict, receive, send) -> None:
            self.fail("Unauthenticated request reached the analysis application.")

        expected_key = "s" * 32
        with patch.dict(os.environ, {"AI_SERVICE_API_KEY": expected_key}):
            guard = main.AnalysisRequestGuard(app)
            await guard(
                request_scope([(b"x-service-key", b"wrong-secret")]),
                receive,
                send,
            )

        self.assertEqual(response_messages[0]["status"], 401)
        self.assertFalse(receive_called)

    async def test_rejects_a_short_configured_service_key(self) -> None:
        response_messages = []
        receive_called = False

        async def receive() -> dict:
            nonlocal receive_called
            receive_called = True
            return {"type": "http.request", "body": b"", "more_body": False}

        async def send(message: dict) -> None:
            response_messages.append(message)

        async def app(scope: dict, receive, send) -> None:
            self.fail("An analysis service with a weak key should fail closed.")

        with patch.dict(os.environ, {"AI_SERVICE_API_KEY": "weak-secret"}):
            guard = main.AnalysisRequestGuard(app)
            await guard(
                request_scope([(b"x-service-key", b"weak-secret")]),
                receive,
                send,
            )

        self.assertEqual(response_messages[0]["status"], 503)
        self.assertFalse(receive_called)

    async def test_limits_analysis_concurrency(self) -> None:
        acquired = []
        try:
            for _ in range(main.max_concurrent_analyses):
                slot_acquired = await main._try_acquire_analysis_slot()
                acquired.append(slot_acquired)
            self.assertTrue(all(acquired))
            self.assertFalse(await main._try_acquire_analysis_slot())
        finally:
            for slot_acquired in acquired:
                if slot_acquired:
                    main.analysis_slots.release()

    async def test_limits_chunked_request_bodies(self) -> None:
        response_messages = []
        original_limit = main.max_request_body_bytes
        main.max_request_body_bytes = 5

        async def receive() -> dict:
            return {"type": "http.request", "body": b"123456", "more_body": False}

        async def send(message: dict) -> None:
            response_messages.append(message)

        async def app(_scope: dict, receive, _send) -> None:
            await receive()

        try:
            expected_key = "s" * 32
            with patch.dict(os.environ, {"AI_SERVICE_API_KEY": expected_key}):
                guard = main.AnalysisRequestGuard(app)
                await guard(
                    request_scope([(b"x-service-key", expected_key.encode())]),
                    receive,
                    send,
                )
        finally:
            main.max_request_body_bytes = original_limit

        self.assertEqual(response_messages[0]["status"], 413)


if __name__ == "__main__":
    unittest.main()
