from __future__ import annotations
import json, os, platform
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

VERSION = "0.1.0"
CONTRACT_VERSION = "1.0.0"


class RuntimeHandler(BaseHTTPRequestHandler):
    server_version = "AIContentStudioRuntime/0.1"

    def do_GET(self) -> None:
        expected = os.environ.get("AI_CONTENT_STUDIO_TOKEN")
        if not expected or self.headers.get("Authorization") != f"Bearer {expected}":
            self.send_error(401, "Unauthorized")
            return
        if self.path != "/health":
            self.send_error(404, "Not Found")
            return
        payload = {
            "status": "ok",
            "service": "ai-content-studio-runtime",
            "version": VERSION,
            "contractVersion": CONTRACT_VERSION,
            "platform": platform.system().lower(),
            "architecture": platform.machine().lower(),
            "processId": os.getpid(),
        }
        body = json.dumps(payload).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, _format: str, *_args: object) -> None:
        return


def main() -> None:
    if not os.environ.get("AI_CONTENT_STUDIO_TOKEN"):
        raise SystemExit(
            "AI_CONTENT_STUDIO_TOKEN is required; launch Runtime through the desktop host or provide a development session token."
        )
    port = int(os.environ.get("AI_CONTENT_STUDIO_PORT", "8765"))
    ThreadingHTTPServer(("127.0.0.1", port), RuntimeHandler).serve_forever(
        poll_interval=0.25
    )


if __name__ == "__main__":
    main()
