from __future__ import annotations

import json
import os
import platform
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from .agent import AgentError, list_providers, run_agent
from .media_understanding import run_media_understanding
from .online_assets import download_online_video_asset, search_online_video_assets
from .speech import generate_speech

VERSION = "0.1.0"
CONTRACT_VERSION = "1.0.0"
MAX_REQUEST_BYTES = 5 * 1024 * 1024


class RuntimeHandler(BaseHTTPRequestHandler):
    server_version = "AIContentStudioRuntime/0.1"

    def _authorized(self) -> bool:
        expected = os.environ.get("AI_CONTENT_STUDIO_TOKEN")
        if expected and self.headers.get("Authorization") == f"Bearer {expected}":
            return True
        self.send_error(401, "Unauthorized")
        return False

    def _send_json(self, status: int, payload: dict[str, object]) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:
        if not self._authorized():
            return
        if self.path == "/health":
            self._send_json(
                200,
                {
                    "status": "ok",
                    "service": "ai-content-studio-runtime",
                    "version": VERSION,
                    "contractVersion": CONTRACT_VERSION,
                    "platform": platform.system().lower(),
                    "architecture": platform.machine().lower(),
                    "processId": os.getpid(),
                },
            )
            return
        if self.path == "/v1/agent/providers":
            self._send_json(200, {"providers": list_providers()})
            return
        self._send_json(404, {"error": {"code": "not_found", "message": "接口不存在。"}})

    def do_POST(self) -> None:
        if not self._authorized():
            return
        if self.path not in {"/v1/agent/run", "/v1/media/understand", "/v1/assets/search", "/v1/assets/download", "/v1/speech/generate"}:
            self._send_json(404, {"error": {"code": "not_found", "message": "接口不存在。"}})
            return

        try:
            content_length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            self._send_json(400, {"error": {"code": "invalid_length", "message": "请求长度无效。"}})
            return
        if content_length <= 0 or content_length > MAX_REQUEST_BYTES:
            self._send_json(
                413, {"error": {"code": "request_too_large", "message": "请求内容为空或过大。"}}
            )
            return

        try:
            payload = json.loads(self.rfile.read(content_length).decode("utf-8"))
            result = (
                run_media_understanding(payload)
                if self.path == "/v1/media/understand"
                else generate_speech(payload)
                if self.path == "/v1/speech/generate"
                else search_online_video_assets(payload)
                if self.path == "/v1/assets/search"
                else download_online_video_asset(payload)
                if self.path == "/v1/assets/download"
                else run_agent(payload)
            )
        except (UnicodeDecodeError, json.JSONDecodeError):
            self._send_json(
                400, {"error": {"code": "invalid_json", "message": "请求不是有效 JSON。"}}
            )
            return
        except AgentError as error:
            self._send_json(
                error.status,
                {"error": {"code": error.code, "message": error.message}},
            )
            return
        except Exception:
            self._send_json(
                500,
                {
                    "error": {
                        "code": "runtime_error",
                        "message": "本地 Agent Runtime 发生内部错误。",
                    }
                },
            )
            return

        self._send_json(200, result)

    def log_message(self, _format: str, *_args: object) -> None:
        return


def main() -> None:
    if not os.environ.get("AI_CONTENT_STUDIO_TOKEN"):
        raise SystemExit(
            "AI_CONTENT_STUDIO_TOKEN is required; launch Runtime through the desktop "
            "host or provide a development session token."
        )
    port = int(os.environ.get("AI_CONTENT_STUDIO_PORT", "8765"))
    ThreadingHTTPServer(("127.0.0.1", port), RuntimeHandler).serve_forever(poll_interval=0.25)


if __name__ == "__main__":
    main()
