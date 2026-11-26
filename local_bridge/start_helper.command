#!/bin/zsh
cd "$(dirname "$0")"
echo "Starting Saurav Pinsta yt-dlp Bridge on http://127.0.0.1:48921 ..."
exec /opt/homebrew/bin/python3 server.py
