from __future__ import annotations

import json
import threading
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from unittest.mock import patch

from runtime.__main__ import RuntimeHandler


class RuntimeHttpTests(unittest.TestCase):
    def setUp(self) -> None:
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), RuntimeHandler)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.base_url = f"http://127.0.0.1:{self.server.server_port}"
        self.headers = {"Authorization": "Bearer test-runtime-token"}

    def tearDown(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=2)

    def test_rejects_requests_without_runtime_token(self) -> None:
        with patch.dict("os.environ", {"AI_CONTENT_STUDIO_TOKEN": "test-runtime-token"}):
            request = urllib.request.Request(f"{self.base_url}/v1/agent/providers")
            with self.assertRaises(urllib.error.HTTPError) as raised:
                urllib.request.urlopen(request, timeout=2)

        self.assertEqual(raised.exception.code, 401)

    def test_lists_providers_only_for_authenticated_local_client(self) -> None:
        with patch.dict("os.environ", {"AI_CONTENT_STUDIO_TOKEN": "test-runtime-token"}):
            with patch(
                "runtime.__main__.list_providers",
                return_value=[{"id": "openai", "executable": True}],
            ):
                request = urllib.request.Request(
                    f"{self.base_url}/v1/agent/providers",
                    headers=self.headers,
                )
                with urllib.request.urlopen(request, timeout=2) as response:
                    payload = json.loads(response.read().decode("utf-8"))

        self.assertEqual(payload["providers"][0]["id"], "openai")

    def test_runs_agent_only_through_authenticated_post_endpoint(self) -> None:
        expected = {
            "requestId": "test-request",
            "status": "completed",
            "provider": "openai",
            "model": "test-model",
            "assistantMessage": "建议从问题场景开始。",
            "applied": False,
        }
        body = json.dumps({"provider": "openai", "prompt": "写一个 Hook"}).encode("utf-8")
        with patch.dict("os.environ", {"AI_CONTENT_STUDIO_TOKEN": "test-runtime-token"}):
            with patch("runtime.__main__.run_agent", return_value=expected) as run_agent:
                request = urllib.request.Request(
                    f"{self.base_url}/v1/agent/run",
                    data=body,
                    headers={**self.headers, "Content-Type": "application/json"},
                    method="POST",
                )
                with urllib.request.urlopen(request, timeout=2) as response:
                    payload = json.loads(response.read().decode("utf-8"))

        run_agent.assert_called_once_with({"provider": "openai", "prompt": "写一个 Hook"})
        self.assertEqual(payload, expected)
        self.assertFalse(payload["applied"])


if __name__ == "__main__":
    unittest.main()
