#!/usr/bin/env python3
"""
Lightweight local yt-dlp bridge for Saurav Pinsta Download.
Listens strictly on 127.0.0.1:48921 for 1080p/4K YouTube video & MP3 downloads.
"""
import json
import os
import re
import shutil
import subprocess
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

HOST = "127.0.0.1"
PORT = 48921
DOWNLOADS_ROOT = (Path.home() / "Downloads").resolve()


def find_bin(name: str) -> str:
    for candidate in (
        shutil.which(name),
        f"/opt/homebrew/bin/{name}",
        f"/usr/local/bin/{name}",
    ):
        if candidate and os.path.isfile(candidate):
            return candidate
    return ""


YTDLP_BIN = find_bin("yt-dlp")
FFMPEG_BIN = find_bin("ffmpeg")


def safe_output_dir(subfolder: str) -> Path:
    parts = []
    for seg in str(subfolder or "Saurav-Pinsta").split("/"):
        clean = re.sub(r'[<>:"\\|?*\x00-\x1f]', "", seg).strip()
        if clean and clean not in (".", ".."):
            parts.append(clean)
    target = DOWNLOADS_ROOT.joinpath(*parts) if parts else DOWNLOADS_ROOT
    resolved = target.resolve()
    if resolved != DOWNLOADS_ROOT and DOWNLOADS_ROOT not in resolved.parents:
        return DOWNLOADS_ROOT
    resolved.mkdir(parents=True, exist_ok=True)
    return resolved


class BridgeHandler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        pass

    def _send_json(self, status: int, payload: dict):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self._send_json(200, {"ok": True})

    def do_GET(self):
        if self.path == "/health":
            self._send_json(
                200,
                {
                    "ok": bool(YTDLP_BIN),
                    "ytdlp": bool(YTDLP_BIN),
                    "ffmpeg": bool(FFMPEG_BIN),
                    "downloadsDir": str(DOWNLOADS_ROOT),
                },
            )
            return
        self._send_json(404, {"ok": False, "error": "Not found"})

    def do_POST(self):
        length = int(self.headers.get("Content-Length", "0") or "0")
        raw = self.rfile.read(min(length, 1024 * 64))
        try:
            body = json.loads(raw.decode("utf-8") or "{}")
        except Exception:
            self._send_json(400, {"ok": False, "error": "Invalid JSON"})
            return

        if self.path == "/reveal":
            fp = Path(str(body.get("filepath", ""))).resolve()
            if fp.exists() and (fp == DOWNLOADS_ROOT or DOWNLOADS_ROOT in fp.parents):
                subprocess.Popen(["open", "-R", str(fp)])
                self._send_json(200, {"ok": True})
            else:
                subprocess.Popen(["open", str(DOWNLOADS_ROOT)])
                self._send_json(200, {"ok": True})
            return

        if self.path != "/download":
            self._send_json(404, {"ok": False, "error": "Not found"})
            return

        if not YTDLP_BIN:
            self._send_json(500, {"ok": False, "error": "yt-dlp not found on this Mac."})
            return

        url = str(body.get("url", "")).strip()
        parsed = urlparse(url)
        if parsed.scheme not in ("http", "https") or not parsed.netloc:
            self._send_json(400, {"ok": False, "error": "Invalid URL"})
            return

        mode = str(body.get("mode", "video")).lower()
        quality = str(body.get("quality", "best")).lower()
        out_dir = safe_output_dir(body.get("subfolder", "Saurav-Pinsta"))
        out_tmpl = str(out_dir / "%(title).70s_%(id)s.%(ext)s")

        cmd = [YTDLP_BIN, "--no-playlist", "--restrict-filenames", "--print", "after_move:filepath"]
        if FFMPEG_BIN:
            cmd.extend(["--ffmpeg-location", os.path.dirname(FFMPEG_BIN)])

        if mode == "mp3":
            cmd.extend(["-x", "--audio-format", "mp3", "--audio-quality", "0"])
        elif mode == "thumbnail":
            cmd.extend(["--write-thumbnail", "--skip-download", "--convert-thumbnails", "jpg"])
        else:
            if quality == "1080":
                fmt = "bestvideo[height<=1080][ext=mp4]+bestaudio[ext=m4a]/bestvideo[height<=1080]+bestaudio/best[height<=1080]/best"
            elif quality == "720":
                fmt = "bestvideo[height<=720][ext=mp4]+bestaudio[ext=m4a]/bestvideo[height<=720]+bestaudio/best[height<=720]/best"
            else:
                fmt = "bestvideo[ext=mp4]+bestaudio[ext=m4a]/bestvideo+bestaudio/best"
            cmd.extend(["-f", fmt, "--merge-output-format", "mp4"])

        cmd.extend(["-o", out_tmpl, url])

        try:
            proc = subprocess.run(cmd, capture_output=True, text=True, timeout=300)
            if proc.returncode != 0:
                err_msg = (proc.stderr or proc.stdout or "yt-dlp failed").strip().splitlines()[-1]
                self._send_json(500, {"ok": False, "error": err_msg[:220]})
                return

            lines = [ln.strip() for ln in proc.stdout.splitlines() if ln.strip()]
            filepath = lines[-1] if lines else ""
            filename = os.path.basename(filepath) if filepath else "youtube_download"
            self._send_json(200, {"ok": True, "filename": filename, "filepath": filepath})
        except subprocess.TimeoutExpired:
            self._send_json(504, {"ok": False, "error": "Download timed out"})
        except Exception as exc:
            self._send_json(500, {"ok": False, "error": str(exc)})


if __name__ == "__main__":
    print(f"Saurav Pinsta yt-dlp Bridge listening on http://{HOST}:{PORT}")
    server = ThreadingHTTPServer((HOST, PORT), BridgeHandler)
    server.serve_forever()
