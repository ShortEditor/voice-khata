#!/usr/bin/env python3
"""Voice Khata - zero-dependency static + small JSON server.

Serves the single-page app. No frameworks and no database. Voice input runs in
the browser (Web Speech API). The container starts with plain `docker compose
up` and NO keys. Optional: set SARVAM_API_KEY to enable /api/tts (cloud voice);
without it that route answers 503 and the app uses the device voice.
"""
import base64
import json
import os
import time
import unicodedata
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

BASE = Path(__file__).resolve().parent
STATIC = BASE  # flat layout: html/js/css live beside server.py
PORT = int(os.environ.get("PORT", "3000"))

LANG = {"te": "te-IN", "en": "en-IN", "hi": "hi-IN"}
MAX_CHARS = 200
PER_IP_PER_MIN = 12
DAILY_CHAR_CAP = int(os.environ.get("TTS_DAILY_CHAR_CAP", "15000"))
_hits = {}
_quota = {"day": time.strftime("%Y-%m-%d"), "used": 0}


def validate_tts(body):
    """Return (clean_text, language_code) or an error string."""
    if not isinstance(body, dict) or not isinstance(body.get("text"), str):
        return "bad_request"
    text = unicodedata.normalize("NFC", body["text"]).strip()
    if not text or len(text) > MAX_CHARS:
        return "bad_length"
    if any((ord(c) < 32 and c not in "\t\n\r") or ord(c) == 127 for c in text):
        return "bad_chars"
    lang = body.get("lang")
    if not isinstance(lang, str) or lang not in LANG:
        return "bad_lang"
    return (text, LANG[lang])


def rate_limited(ip):
    now = time.time()
    arr = [t for t in _hits.get(ip, []) if now - t < 60]
    arr.append(now)
    _hits[ip] = arr
    if len(_hits) > 5000:
        _hits.clear()
    return len(arr) > PER_IP_PER_MIN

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

    def _json(self, status, obj):
        body = json.dumps(obj).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        route = self.path.split("?", 1)[0]
        if route != "/api/tts":
            self.send_error(404, "Not found")
            return
        origin = self.headers.get("Origin", "")
        host = self.headers.get("Host", "")
        if not origin or origin.split("://", 1)[-1] != host:
            self._json(403, {"error": "forbidden"})
            return
        key = os.environ.get("SARVAM_API_KEY")
        if not key or os.environ.get("TTS_DISABLED") == "1":
            self._json(503, {"error": "tts_not_configured"})
            return
        if rate_limited(self.client_address[0]):
            self._json(429, {"error": "rate_limited"})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length > 2048:
                raise ValueError("too large")
            body = json.loads(self.rfile.read(length) or b"{}")
        except (ValueError, json.JSONDecodeError):
            self._json(400, {"error": "bad_request"})
            return
        v = validate_tts(body)
        if isinstance(v, str):
            self._json(400, {"error": v})
            return
        text, code = v
        today = time.strftime("%Y-%m-%d")
        if today != _quota["day"]:
            _quota.update(day=today, used=0)
        if _quota["used"] + len(text) > DAILY_CHAR_CAP:
            self._json(429, {"error": "daily_cap"})
            return
        _quota["used"] += len(text)
        req = urllib.request.Request(
            "https://api.sarvam.ai/text-to-speech",
            data=json.dumps({"text": text, "language_code": code, "model": "bulbul:v3", "speaker": "priya"}).encode(),
            headers={"Content-Type": "application/json", "api-subscription-key": key},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=10) as r:
                j = json.loads(r.read())
            audio = (j.get("audios") or [None])[0]
            if not audio:
                raise ValueError("no audio")
            self._json(200, {"audio": audio, "mime": "audio/wav"})
        except urllib.error.HTTPError as e:
            self._json(402 if e.code == 402 else 502, {"error": "upstream_%d" % e.code})
        except Exception:
            self._json(502, {"error": "network"})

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
