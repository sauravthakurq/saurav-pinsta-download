# Saurav Pinsta Download

<p align="center">
  <img src="icons/icon128.png" alt="Saurav Pinsta Download" width="96" />
</p>

**Saurav Pinsta Download** is an Apple-style Chrome / Chromium (Manifest V3) extension for **one-tap HD downloading** across **Pinterest**, **Instagram**, and **YouTube** — featuring bulk board auto-scroll, ZIP archive export, Select Mode checkboxes, View-as-Download, custom button themes, and a lightweight macOS `yt-dlp` helper for 1080p/4K YouTube & MP3 downloads.

---

## Features

### Pinterest
- **One-Tap HD Images & Videos**: Downloads `/originals/` images, `.mp4` videos, and merges HLS (`.m3u8`) streams automatically right from the home feed or pin pages.
- **Carousel & Idea Pin All-Slides**: Automatically grabs every image and video slide in multi-page pins.
- **Full Board / Profile Auto-Scroll**: Smoothly scrolls boards or search pages (`25 / 50 / 100 / 200` max) and queues everything automatically.
- **Smart Folder Naming**: Auto-organizes downloads into subfolders matching the board, search query, or profile name.

### Instagram
- **Posts, Reels, Carousels, Stories & Highlights**: Direct download buttons on feed posts, reels, carousel slides, and story/highlight viewers.
- **Quick Link Downloader**: Paste `instagram.com/p/...` or `instagram.com/reel/...` directly into the extension popup.

### YouTube (Watch & Shorts)
- **Video (1080p / 4K), MP3 Audio & 4K Thumbnail**: One-tap `Download`, `MP3`, and `Thumb` pills directly on YouTube players.
- **macOS `yt-dlp` Local Bridge**: Included lightweight Python server (`local_bridge/server.py`) for reliable 1080p/4K MP4 merging and MP3 extraction. *(4K Thumbnails work even without the helper.)*

### Productivity & Customization
- **Apple-Style White 4-Tab Popup**: Clean `Quick`, `Bulk`, `Style`, and `History` tabs.
- **View-as-Download**: Automatically saves new images and videos as you scroll past them.
- **Select Mode (Checkboxes)**: Pick specific pins on the page and download them individually or as a single `.zip` archive.
- **Page Media List**: Scan the current page to filter (`All` / `Videos` / `Images`) and batch download checked items.
- **Hover-to-Zoom Lightbox**: Hover over any Pinterest/Instagram card and press `Space` for an instant HD preview (`Esc` to close).
- **Custom Button Themes & Profiles**: Choose from `White`, `Dark`, `Blue`, `Pink`, or `Custom` color pickers with Opacity & Blur sliders, 6 positions, 3 sizes, custom label text, and saved style profiles.
- **Download Queue & History**: Pause/Resume/Cancel queue with `1x–4x` concurrency, duplicate skipping (`✓` badge), Finder reveal button per file, and customizable download subfolder.

---

## Installation (Chrome / Brave / Edge)

1. Clone or download this repository:
   ```bash
   git clone https://github.com/sauravxthakur/saurav-pinsta-download.git
   ```
2. Open `chrome://extensions` in your browser.
3. Enable **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the cloned `saurav-pinsta-download` folder.

---

## Optional: macOS YouTube 1080p/4K & MP3 Helper Setup

To enable full 1080p/4K YouTube video & MP3 downloads:

1. Ensure `yt-dlp` and `ffmpeg` are installed (via Homebrew):
   ```bash
   brew install yt-dlp ffmpeg
   ```
2. Start the local bridge by double-clicking:
   ```
   local_bridge/start_helper.command
   ```
   Or run in Terminal:
   ```bash
   python3 local_bridge/server.py
   ```
3. Open the extension popup — **YouTube 4K/MP3 Mac Helper** will show **Connected**.

---

## Project Structure

```text
├── manifest.json                 # Chrome Extension Manifest V3
├── background.js                 # Service worker: queue, ZIP, resolvers, context menu, yt-dlp bridge
├── content.js                    # Page overlay buttons, Select Mode, Auto-Scroll, Lightbox, View-as-Download
├── page_bridge.js                # MAIN-world JSON/React fiber media resolver
├── styles.css                    # Dynamic theme variables, animations, Lightbox & HUD styles
├── zip_builder.js                # Zero-dependency pure-JS ZIP archive builder
├── popup.html / popup.js         # Apple-style 4-tab popup UI & live preview
├── icons/                        # Extension icons (16x16, 48x48, 128x128)
└── local_bridge/
    ├── server.py                 # Local 127.0.0.1:48921 yt-dlp HTTP bridge
    └── start_helper.command      # macOS double-click launcher
```
