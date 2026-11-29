#!/usr/bin/env python3
"""Voice Khata - zero-dependency static + JSON server.

Serves the single-page app. No frameworks, no
databases, no API keys: everything voice-related happens in the browser
through the Web Speech API, so the container starts with plain
`docker compose up` and nothing else.
"""
import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

BASE = Path(__file__).resolve().parent
STATIC = BASE  # flat layout: html/js/css live beside server.py
PORT = int(os.environ.get("PORT", "3000"))

CONTENT_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".ico": "image/x-icon",
}


class Handler(BaseHTTPRequestHandler):
    server_version = "VoiceKhata/1.0"

    def log_message(self, fmt, *args):  # keep container logs one line per hit
        print("%s - %s" % (self.address_string(), fmt % args))

    def _send_file(self, path: Path):
        try:
            data = path.read_bytes()
        except OSError:
            self.send_error(404, "Not found")
            return
        ctype = CONTENT_TYPES.get(path.suffix.lower(), "application/octet-stream")
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        route = self.path.split("?", 1)[0].split("#", 1)[0]
        if route in ("/", "/index.html"):
            self._send_file(STATIC / "index.html")
        elif route == "/healthz":
            body = b'{"status":"ok"}'
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        else:
            safe = Path(route.lstrip("/"))
            # serve only known flat assets; never server.py itself or dotfiles
            allowed = {"index.html", "app.js", "style.css"}
            if safe.name not in allowed or safe.name != route.lstrip("/"):
                self.send_error(404, "Not found")
                return
            self._send_file(STATIC / safe.name)


def main():
    server = ThreadingHTTPServer(("0.0.0.0", PORT), Handler)
    print(f"Voice Khata listening on http://0.0.0.0:{PORT}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
