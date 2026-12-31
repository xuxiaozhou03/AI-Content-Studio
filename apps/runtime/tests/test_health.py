import json
import threading
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from unittest.mock import patch

from runtime.__main__ import RuntimeHandler, main


class RuntimeHealthTests(unittest.TestCase):
    def setUp(self):
        self.token = "test-session-token"
        self.env = patch.dict("os.environ", {"AI_CONTENT_STUDIO_TOKEN": self.token})
        self.env.start()
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), RuntimeHandler)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.base_url = f"http://127.0.0.1:{self.server.server_port}"

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=2)
        self.env.stop()

    def request(self, path, authorized=True):
        headers = {"Authorization": f"Bearer {self.token}"} if authorized else {}
        return urllib.request.urlopen(
            urllib.request.Request(f"{self.base_url}{path}", headers=headers)
        )

    def test_health_contract_requires_session_token(self):
        with self.request("/health") as response:
            payload = json.loads(response.read())
        self.assertEqual(payload["status"], "ok")
        self.assertEqual(payload["service"], "ai-content-studio-runtime")
        self.assertEqual(payload["contractVersion"], "1.0.0")
        self.assertIsInstance(payload["processId"], int)

    def test_unauthorized_request_is_rejected(self):
        with self.assertRaises(urllib.error.HTTPError) as error:
            self.request("/health", authorized=False)
        self.assertEqual(error.exception.code, 401)

    def test_unknown_route_returns_404_after_authentication(self):
        with self.assertRaises(urllib.error.HTTPError) as error:
            self.request("/unknown")
        self.assertEqual(error.exception.code, 404)

    def test_runtime_refuses_to_start_without_session_token(self):
        with patch.dict("os.environ", {}, clear=True):
            with self.assertRaises(SystemExit):
                main()


if __name__ == "__main__":
    unittest.main()
