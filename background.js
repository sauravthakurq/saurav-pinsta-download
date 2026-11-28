importScripts("zip_builder.js");

const DEFAULT_SETTINGS = {
  enabled: true,
  masterPaused: false,
  sitesEnabled: {
    pinterest: true,
    instagram: true,
    youtube: true,
    chatgpt: true,
    google: true,
  },
  visibilityMode: "always", // "always" | "hover"
  buttonPosition: "middle-left",
  buttonSize: "large",
  buttonStyle: "icon-text",
  buttonIcon: "download",
  buttonText: "Download",
  buttonTheme: "frosted-dark", // "apple-white" | "frosted-dark" | "diamond-blue" | "glass-pink" | "custom"
  customBgColor: "#0f172a",
  customTextColor: "#ffffff",
  buttonOpacity: 88,
  buttonBlur: 12,
  savedBadgeMode: "green", // "green" | "tick-only" | "custom"
  savedCustomColor: "#10b981",
  autoSendQueue: [],
  preferOriginal: true,
  organizeByType: false,
  smartBoardFolder: true,
  skipDuplicates: true,
  carouselAllSlides: true,
  askSaveAs: false,
  maxConcurrent: 2,
  folderName: "KERN",
  convertWebpToFormat: "off", // "off" | "png" | "jpg"
  chatgptCursorDownload: false,
  chatgptAutoSaveLive: false,
  downloadCount: 0,
  recentDownloads: [],
  downloadedIds: [],
  stylePresets: [],
  viewAsDownload: false,
};

const MIME_TO_EXT = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
  "video/mp2t": "ts",
  "application/zip": "zip",
};

const queueState = {
  active: false,
  paused: false,
  cancelled: false,
  mode: "individual", // "individual" | "zip"
  total: 0,
  completed: 0,
  failed: 0,
  currentLabel: "",
  items: [],
  zipName: "",
  zipEntries: [],
  runningCount: 0,
};

let pauseWaiters = [];

function notifyPauseWaiters() {
  const waiters = pauseWaiters;
  pauseWaiters = [];
  for (const resolve of waiters) resolve();
}

async function waitIfPaused() {
  while (queueState.paused && !queueState.cancelled) {
    await new Promise((resolve) => pauseWaiters.push(resolve));
  }
}

async function publishQueueStatus() {
  try {
    await chrome.storage.local.set({
      queueStatus: {
        active: queueState.active,
        paused: queueState.paused,
        mode: queueState.mode,
        total: queueState.total,
        completed: queueState.completed,
        failed: queueState.failed,
        currentLabel: queueState.currentLabel,
      },
    });
  } catch (_) {}
}

function setupContextMenus() {
  if (!chrome.contextMenus) return;
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: "spd-download-hd",
      title: "Download HD with KERN",
      contexts: ["image", "video", "link", "page"],
      documentUrlPatterns: [
        "*://*.pinterest.com/*",
        "*://*.pinterest.in/*",
        "*://*.pinterest.co.uk/*",
        "*://*.pinterest.ca/*",
        "*://*.pinterest.de/*",
        "*://*.pinterest.fr/*",
        "*://*.pinterest.es/*",
        "*://*.pinterest.it/*",
        "*://*.pinterest.jp/*",
        "*://*.pinterest.com.au/*",
        "*://*.instagram.com/*",
        "*://*.youtube.com/*",
        "*://chatgpt.com/*",
        "*://*.chatgpt.com/*",
        "*://chat.openai.com/*",
        "*://www.google.com/*",
        "*://www.google.co.in/*",
        "*://www.google.co.uk/*",
        "*://images.google.com/*",
      ],
    });
  });
}

chrome.runtime.onInstalled.addListener(async () => {
  const existing = await chrome.storage.local.get(Object.keys(DEFAULT_SETTINGS));
  const toSet = {};
  for (const [key, val] of Object.entries(DEFAULT_SETTINGS)) {
    if (existing[key] === undefined) {
      toSet[key] = val;
    }
  }
  if (Object.keys(toSet).length > 0) {
    await chrome.storage.local.set(toSet);
  }
  await publishQueueStatus();
  setupContextMenus();
});

if (chrome.runtime.onStartup) {
  chrome.runtime.onStartup.addListener(() => {
    setupContextMenus();
  });
}

if (chrome.contextMenus?.onClicked) {
  chrome.contextMenus.onClicked.addListener(async (info, tab) => {
    if (info.menuItemId !== "spd-download-hd") return;
    try {
      if (info.srcUrl && /^https?:\/\//i.test(info.srcUrl)) {
        const isVideo = info.mediaType === "video" || /\.mp4(\?|$)/i.test(info.srcUrl);
        const candidates = [info.srcUrl];
        if (!isVideo && /i\.pinimg\.com\/\d+x/i.test(info.srcUrl)) {
          candidates.unshift(
            info.srcUrl.replace(/(\/i\.pinimg\.com\/|pinimg\.com\/)\d+x\d*(_[a-z]+)?\//i, "$1originals/")
          );
        }
        const platform = info.pageUrl?.includes("instagram.com")
          ? "instagram"
          : info.pageUrl?.includes("youtube.com")
          ? "youtube"
          : "pinterest";
        await handleSingleDownload({
          candidates,
          mediaType: isVideo ? "video" : "image",
          platform,
          title: tab?.title || "",
        });
        return;
      }

      const targetLink = info.linkUrl || info.pageUrl;
      if (targetLink) {
        await resolveUrlAndDownload(targetLink);
      }
    } catch (_) {}
  });
}

function sanitizeFilenamePart(text, maxLen = 48) {
  if (!text || typeof text !== "string") return "";
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, maxLen);
}

function sanitizeFolderName(folder) {
  if (!folder || typeof folder !== "string") return "";
  return folder
    .split("/")
    .map((seg) => seg.replace(/[<>:"\\|?*\x00-\x1f]/g, "").trim())
    .filter((seg) => seg && seg !== "." && seg !== "..")
    .join("/");
}

function inferExtension(url, contentType, mediaType) {
  if (contentType) {
    const cleanMime = contentType.split(";")[0].trim().toLowerCase();
    if (MIME_TO_EXT[cleanMime]) return MIME_TO_EXT[cleanMime];
  }
  try {
    const pathname = new URL(url).pathname;
    const match = pathname.match(/\.([a-zA-Z0-9]{2,5})$/);
    if (match) {
      const ext = match[1].toLowerCase();
      if (["jpg", "jpeg", "png", "webp", "gif", "avif", "mp4", "webm", "mov", "ts", "zip"].includes(ext)) {
        return ext === "jpeg" ? "jpg" : ext;
      }
    }
  } catch (_) {}
  if (mediaType === "zip") return "zip";
  return mediaType === "video" ? "mp4" : "jpg";
}

async function probeUrl(url) {
  try {
    const res = await fetch(url, { method: "HEAD" });
    if (res.ok) {
      const ct = res.headers.get("content-type") || "";
      if (/^text\//i.test(ct)) return { ok: false, status: res.status };
      return { ok: true, contentType: ct };
    }
    if (res.status === 403 || res.status === 405 || res.status === 501) {
      const rangeRes = await fetch(url, { headers: { Range: "bytes=0-1" } });
      if (rangeRes.ok) {
        const ct = rangeRes.headers.get("content-type") || "";
        if (/^text\//i.test(ct)) return { ok: false, status: rangeRes.status };
        return { ok: true, contentType: ct };
      }
    }
    return { ok: false, status: res.status };
  } catch (_) {
    return { ok: false, status: 0 };
  }
}

function uint8ArrayToBase64(bytes) {
  const CHUNK_SIZE = 0x8000;
  const parts = [];
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    const slice = bytes.subarray(i, i + CHUNK_SIZE);
    parts.push(String.fromCharCode.apply(null, slice));
  }
  return btoa(parts.join(""));
}

function resolveRelativeUrl(baseUrl, rel) {
  return new URL(rel, baseUrl).toString();
}

function pickBestHlsVariant(masterText, masterUrl) {
  const lines = masterText.split(/\r?\n/);
  let bestUrl = null;
  let bestBandwidth = -1;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line.startsWith("#EXT-X-STREAM-INF:")) continue;
    const bwMatch = line.match(/BANDWIDTH=(\d+)/i);
    const bw = bwMatch ? parseInt(bwMatch[1], 10) : 0;
    for (let j = i + 1; j < lines.length; j++) {
      const next = lines[j].trim();
      if (!next || next.startsWith("#")) continue;
      if (bw >= bestBandwidth) {
        bestBandwidth = bw;
        bestUrl = resolveRelativeUrl(masterUrl, next);
      }
      break;
    }
  }
  return bestUrl;
}

async function fetchHlsBytes(m3u8Url) {
  const masterRes = await fetch(m3u8Url);
  if (!masterRes.ok) {
    throw new Error(`Failed to fetch HLS playlist (${masterRes.status})`);
  }
  let playlistText = await masterRes.text();
  let playlistUrl = masterRes.url || m3u8Url;

  if (playlistText.includes("#EXT-X-STREAM-INF")) {
    const variantUrl = pickBestHlsVariant(playlistText, playlistUrl);
    if (!variantUrl) throw new Error("No playable HLS variant found.");
    const varRes = await fetch(variantUrl);
    if (!varRes.ok) throw new Error(`Failed to fetch HLS variant (${varRes.status})`);
    playlistText = await varRes.text();
    playlistUrl = varRes.url || variantUrl;
  }

  const segmentUrls = [];
  let isFmp4 = false;
  for (const rawLine of playlistText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith("#EXT-X-MAP:")) {
      const uriMatch = line.match(/URI="([^"]+)"/i);
      if (uriMatch) {
        isFmp4 = true;
        segmentUrls.push(resolveRelativeUrl(playlistUrl, uriMatch[1]));
      }
      continue;
    }
    if (line.startsWith("#")) continue;
    if (/\.m4s(\?|$)/i.test(line) || /\.mp4(\?|$)/i.test(line)) isFmp4 = true;
    segmentUrls.push(resolveRelativeUrl(playlistUrl, line));
  }

  if (segmentUrls.length === 0) throw new Error("Empty HLS playlist.");

  const buffers = new Array(segmentUrls.length);
  const CONCURRENCY = 6;
  for (let i = 0; i < segmentUrls.length; i += CONCURRENCY) {
    const batch = segmentUrls.slice(i, i + CONCURRENCY).map(async (segUrl, offset) => {
      const segRes = await fetch(segUrl);
      if (!segRes.ok) throw new Error(`Segment download failed (${segRes.status})`);
      buffers[i + offset] = new Uint8Array(await segRes.arrayBuffer());
    });
    await Promise.all(batch);
  }

  let totalLength = 0;
  for (const b of buffers) totalLength += b.byteLength;
  const merged = new Uint8Array(totalLength);
  let offset = 0;
  for (const b of buffers) {
    merged.set(b, offset);
    offset += b.byteLength;
  }

  const mimeType = isFmp4 ? "video/mp4" : "video/mp2t";
  return { bytes: merged, contentType: mimeType };
}

async function resolveBestCandidate(candidates, platform = "pinterest") {
  const validUrls = [];
  const hlsUrls = [];
  const seen = new Set();

  for (const raw of candidates) {
    if (typeof raw !== "string" || !raw) continue;
    if (raw.startsWith("data:image/")) {
      const mime = raw.slice(5, raw.indexOf(";")) || "image/jpeg";
      return { url: raw, contentType: mime, isHls: false, isDataUrl: true };
    }
    if (!/^https?:\/\//i.test(raw)) continue;
    if (seen.has(raw)) continue;
    seen.add(raw);
    if (/\.m3u8(\?|$)/i.test(raw)) hlsUrls.push(raw);
    else validUrls.push(raw);
  }

  for (const url of validUrls) {
    const probe = await probeUrl(url);
    if (probe.ok) {
      return { url, contentType: probe.contentType || null, isHls: false };
    }
  }

  if (hlsUrls.length > 0) {
    return { url: hlsUrls[0], contentType: "video/mp4", isHls: true };
  }

  // Never blindly download unverified YouTube googlevideo URLs (prevents broken videoplayback.txt)
  if (platform === "youtube") {
    return { url: null, contentType: null, isHls: false };
  }

  if (validUrls.length > 0) {
    return { url: validUrls[validUrls.length - 1], contentType: null, isHls: false };
  }

  return { url: null, contentType: null, isHls: false };
}

function buildFilename({
  url,
  contentType,
  mediaType,
  pinId,
  title,
  folderName,
  organizeByType,
  smartBoardFolder,
  boardFolder,
  platform,
  slideIndex,
}) {
  const ext = inferExtension(url, contentType, mediaType);
  const parts = [];

  const titleSlug = sanitizeFilenamePart(title, 42);
  parts.push(titleSlug || platform || "pinsta");

  if (pinId && /^[a-zA-Z0-9_-]+$/.test(pinId)) {
    parts.push(pinId);
  } else {
    parts.push(String(Date.now()));
  }

  if (typeof slideIndex === "number" && slideIndex > 0) {
    parts.push(`s${slideIndex}`);
  }

  const baseName = `${parts.join("_")}.${ext}`;
  const cleanFolder = sanitizeFolderName(folderName);
  const cleanBoard = smartBoardFolder ? sanitizeFolderName(sanitizeFilenamePart(boardFolder, 40)) : "";
  const typeSubfolder = organizeByType
    ? mediaType === "video"
      ? "Videos"
      : mediaType === "zip"
      ? "Archives"
      : "Images"
    : "";

  const folderParts = [cleanFolder, cleanBoard, typeSubfolder].filter(Boolean);
  return folderParts.length > 0 ? `${folderParts.join("/")}/${baseName}` : baseName;
}

function triggerChromeDownload(url, filename, saveAs = false) {
  return new Promise((resolve, reject) => {
    chrome.downloads.download(
      {
        url,
        filename,
        saveAs: Boolean(saveAs),
        conflictAction: "uniquify",
      },
      (downloadId) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
        } else if (!downloadId) {
          reject(new Error("Download failed to start"));
        } else {
          resolve(downloadId);
        }
      }
    );
  });
}

async function recordSuccessfulDownload({ downloadId, filename, mediaType, pinId, platform, localFilePath = "" }) {
  const stored = await chrome.storage.local.get(["downloadCount", "recentDownloads", "downloadedIds"]);
  const nextCount = (Number(stored.downloadCount) || 0) + 1;
  const history = Array.isArray(stored.recentDownloads) ? stored.recentDownloads : [];
  const nextHistory = [
    {
      downloadId: downloadId ?? null,
      localFilePath,
      filename: filename.split("/").pop() || filename,
      fullPath: filename,
      mediaType,
      platform: platform || "pinterest",
      pinId: pinId || "",
      timestamp: Date.now(),
    },
    ...history,
  ].slice(0, 30);

  let nextIds = Array.isArray(stored.downloadedIds) ? stored.downloadedIds : [];
  if (pinId) {
    const idKey = `${platform || "pinterest"}:${pinId}`;
    if (!nextIds.includes(idKey)) {
      nextIds = [idKey, ...nextIds].slice(0, 3000);
    }
  }

  await chrome.storage.local.set({
    downloadCount: nextCount,
    recentDownloads: nextHistory,
    downloadedIds: nextIds,
  });

  return nextCount;
}

async function maybeConvertWebp(url, contentType, targetFormat) {
  if (!targetFormat || targetFormat === "off") return null;
  const isWebp =
    (contentType && contentType.toLowerCase().includes("webp")) ||
    /\.webp(\?|$)/i.test(url) ||
    url.startsWith("data:image/webp");
  if (!isWebp) return null;
  if (typeof createImageBitmap !== "function" || typeof OffscreenCanvas === "undefined") return null;

  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    const bmp = await createImageBitmap(blob);
    const canvas = new OffscreenCanvas(bmp.width, bmp.height);
    const ctx = canvas.getContext("2d");
    if (targetFormat === "jpg") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, bmp.width, bmp.height);
    }
    ctx.drawImage(bmp, 0, 0);
    bmp.close?.();
    const outMime = targetFormat === "jpg" ? "image/jpeg" : "image/png";
    const outBlob = await canvas.convertToBlob({ type: outMime, quality: 0.94 });
    const bytes = new Uint8Array(await outBlob.arrayBuffer());
    return {
      dataUrl: `data:${outMime};base64,${uint8ArrayToBase64(bytes)}`,
      contentType: outMime,
    };
  } catch (_) {
    return null;
  }
}

async function handleSingleDownload(payload, overrideSaveAs = null) {
  const settings = await chrome.storage.local.get(Object.keys(DEFAULT_SETTINGS));
  const merged = { ...DEFAULT_SETTINGS, ...settings };

  const candidates = Array.isArray(payload?.candidates) ? payload.candidates : [];
  const mediaType = payload?.mediaType === "video" ? "video" : "image";
  const pinId = payload?.pinId ? String(payload.pinId) : "";
  const title = payload?.title ? String(payload.title) : "";
  const platform = payload?.platform ? String(payload.platform) : "pinterest";
  const boardFolder = payload?.boardFolder ? String(payload.boardFolder) : "";
  const slideIndex = typeof payload?.slideIndex === "number" ? payload.slideIndex : 0;

  const orderedCandidates =
    mediaType === "image" && !merged.preferOriginal ? [...candidates].reverse() : candidates;

  const resolved = await resolveBestCandidate(orderedCandidates, platform);
  if (!resolved.url) {
    throw new Error(
      platform === "youtube"
        ? "YouTube protected this stream (PO-Token / cipher). Direct browser download unavailable for this video."
        : "No downloadable media URL found."
    );
  }

  let downloadUrl = resolved.url;
  let contentType = resolved.contentType;

  if (resolved.isHls) {
    const hlsData = await fetchHlsBytes(resolved.url);
    downloadUrl = `data:${hlsData.contentType};base64,${uint8ArrayToBase64(hlsData.bytes)}`;
    contentType = hlsData.contentType;
  } else if (mediaType === "image" && merged.convertWebpToFormat && merged.convertWebpToFormat !== "off") {
    const converted = await maybeConvertWebp(downloadUrl, contentType, merged.convertWebpToFormat);
    if (converted) {
      downloadUrl = converted.dataUrl;
      contentType = converted.contentType;
    }
  }

  const filename = buildFilename({
    url: resolved.url,
    contentType,
    mediaType,
    pinId,
    title,
    folderName: merged.folderName,
    organizeByType: Boolean(merged.organizeByType),
    smartBoardFolder: Boolean(merged.smartBoardFolder),
    boardFolder,
    platform,
    slideIndex,
  });

  const useSaveAs = overrideSaveAs !== null ? overrideSaveAs : Boolean(merged.askSaveAs);
  const downloadId = await triggerChromeDownload(downloadUrl, filename, useSaveAs);
  const downloadCount = await recordSuccessfulDownload({
    downloadId,
    filename,
    mediaType,
    pinId,
    platform,
  });

  return {
    ok: true,
    downloadId,
    url: resolved.url,
    filename,
    downloadCount,
  };
}

async function fetchBytesForZipItem(payload, merged) {
  const candidates = Array.isArray(payload?.candidates) ? payload.candidates : [];
  const mediaType = payload?.mediaType === "video" ? "video" : "image";
  const ordered = mediaType === "image" && !merged.preferOriginal ? [...candidates].reverse() : candidates;

  const resolved = await resolveBestCandidate(ordered, payload?.platform || "pinterest");
  if (!resolved.url) throw new Error("No URL");

  let bytes;
  let contentType = resolved.contentType;
  if (resolved.isHls) {
    const hlsData = await fetchHlsBytes(resolved.url);
    bytes = hlsData.bytes;
    contentType = hlsData.contentType;
  } else {
    const res = await fetch(resolved.url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    contentType = res.headers.get("content-type") || contentType;
    bytes = new Uint8Array(await res.arrayBuffer());
  }

  const ext = inferExtension(resolved.url, contentType, mediaType);
  const titleSlug = sanitizeFilenamePart(payload?.title || "", 36) || payload?.platform || "pinsta";
  const idPart = payload?.pinId || Date.now();
  const slidePart = payload?.slideIndex ? `_s${payload.slideIndex}` : "";
  return {
    name: `${titleSlug}_${idPart}${slidePart}.${ext}`,
    data: bytes,
    pinId: payload?.pinId || "",
    platform: payload?.platform || "pinterest",
  };
}

async function processQueue() {
  const settings = await chrome.storage.local.get(Object.keys(DEFAULT_SETTINGS));
  const merged = { ...DEFAULT_SETTINGS, ...settings };
  const concurrency = Math.max(1, Math.min(4, Number(merged.maxConcurrent) || 2));

  queueState.active = true;
  await publishQueueStatus();

  const workers = Array.from({ length: concurrency }, async () => {
    while (true) {
      if (queueState.cancelled) break;
      await waitIfPaused();
      if (queueState.cancelled) break;

      const item = queueState.items.shift();
      if (!item) break;

      queueState.currentLabel = item.title || item.pinId || "Media";
      await publishQueueStatus();

      try {
        if (queueState.mode === "zip") {
          const entry = await fetchBytesForZipItem(item, merged);
          queueState.zipEntries.push(entry);
        } else {
          await handleSingleDownload(item, false);
        }
        queueState.completed++;
      } catch (_) {
        queueState.failed++;
      }
      await publishQueueStatus();
    }
  });

  await Promise.all(workers);

  if (!queueState.cancelled && queueState.mode === "zip" && queueState.zipEntries.length > 0) {
    queueState.currentLabel = "Creating ZIP archive...";
    await publishQueueStatus();
    try {
      const zipBytes = self.SauravZipBuilder.buildZipArchive(
        queueState.zipEntries.map((e) => ({ name: e.name, data: e.data }))
      );
      const dataUrl = `data:application/zip;base64,${uint8ArrayToBase64(zipBytes)}`;
      const cleanFolder = sanitizeFolderName(merged.folderName);
      const zipBase = `${sanitizeFilenamePart(queueState.zipName || "Saurav_Pinsta_Bundle", 40) || "Saurav_Pinsta_Bundle"}_${Date.now()}.zip`;
      const fullZipName = cleanFolder ? `${cleanFolder}/${zipBase}` : zipBase;
      const downloadId = await triggerChromeDownload(dataUrl, fullZipName, Boolean(merged.askSaveAs));
      await recordSuccessfulDownload({
        downloadId,
        filename: fullZipName,
        mediaType: "zip",
        pinId: "",
        platform: "bundle",
      });
    } catch (_) {
      queueState.failed++;
    }
  }

  queueState.active = false;
  queueState.paused = false;
  queueState.items = [];
  queueState.zipEntries = [];
  queueState.currentLabel = "";
  await publishQueueStatus();
}

async function enqueueBatch({ items, asZip = false, zipName = "" }) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("No items to download.");
  }

  const stored = await chrome.storage.local.get(["skipDuplicates", "downloadedIds"]);
  const skipDupes = stored.skipDuplicates !== false;
  const knownIds = new Set(Array.isArray(stored.downloadedIds) ? stored.downloadedIds : []);

  const filtered = [];
  for (const item of items) {
    if (skipDupes && item.pinId && !item.slideIndex) {
      const key = `${item.platform || "pinterest"}:${item.pinId}`;
      if (knownIds.has(key)) continue;
    }
    filtered.push(item);
  }

  if (filtered.length === 0) {
    return { ok: true, queued: 0, skippedAll: true };
  }

  if (queueState.active) {
    // Append to running individual queue
    if (queueState.mode === "individual" && !asZip) {
      queueState.items.push(...filtered);
      queueState.total += filtered.length;
      await publishQueueStatus();
      return { ok: true, queued: filtered.length };
    }
    throw new Error("A download batch is already running. Pause or cancel it first.");
  }

  queueState.cancelled = false;
  queueState.paused = false;
  queueState.mode = asZip ? "zip" : "individual";
  queueState.total = filtered.length;
  queueState.completed = 0;
  queueState.failed = 0;
  queueState.items = [...filtered];
  queueState.zipName = zipName;
  queueState.zipEntries = [];

  processQueue(); // runs in background while SW stays alive during async fetches
  return { ok: true, queued: filtered.length };
}

function cleanEscaped(raw) {
  return String(raw || "")
    .replace(/\\u002F/gi, "/")
    .replace(/\\u003A/gi, ":")
    .replace(/\\\//g, "/")
    .replace(/&amp;/gi, "&")
    .replace(/\\/g, "");
}

function extractVideoUrlsFromPinterestJson(pinObj) {
  const mp4 = [];
  const hls = [];
  const pushList = (videoList) => {
    if (!videoList || typeof videoList !== "object") return;
    const order = ["V_1080P", "V_720P", "V_EXP7", "V_EXP6", "V_EXP5", "V_EXP4", "V_EXP3", "V_480P", "V_HLSV4", "V_HLSV3_WEB"];
    const add = (item) => {
      if (!item || typeof item.url !== "string") return;
      const u = cleanEscaped(item.url);
      if (/\.mp4(\?|$)/i.test(u) && !mp4.includes(u)) mp4.push(u);
      else if (/\.m3u8(\?|$)/i.test(u) && !hls.includes(u)) hls.push(u);
    };
    for (const k of order) add(videoList[k]);
    for (const v of Object.values(videoList)) add(v);
  };
  pushList(pinObj?.videos?.video_list);
  for (const page of pinObj?.story_pin_data?.pages || []) {
    for (const block of page?.blocks || []) {
      pushList(block?.video?.video_list);
    }
  }
  return [...mp4, ...hls];
}

async function resolvePinterestUrl(rawUrl) {
  let targetUrl = rawUrl;
  const parsed = new URL(rawUrl);
  if (parsed.hostname.includes("pin.it")) {
    const redir = await fetch(rawUrl, { redirect: "follow" });
    targetUrl = redir.url || rawUrl;
  }

  const pinMatch = targetUrl.match(/\/pin\/(\d{5,})/);
  if (!pinMatch) throw new Error("Could not find a Pinterest Pin ID in that link.");
  const pinId = pinMatch[1];
  const origin = new URL(targetUrl).origin;

  let candidates = [];
  let mediaType = "image";
  let title = "";

  try {
    const dataParam = encodeURIComponent(
      JSON.stringify({ options: { id: pinId, field_set_key: "detailed" }, context: {} })
    );
    const apiUrl = `${origin}/resource/PinResource/get/?source_url=%2Fpin%2F${pinId}%2F&data=${dataParam}`;
    const apiRes = await fetch(apiUrl, {
      headers: { "X-Requested-With": "XMLHttpRequest", Accept: "application/json" },
    });
    if (apiRes.ok) {
      const json = await apiRes.json();
      const pinData = json?.resource_response?.data;
      if (pinData) {
        title = pinData.title || pinData.grid_title || pinData.seo_title || pinData.description || "";
        const vids = extractVideoUrlsFromPinterestJson(pinData);
        if (vids.length > 0) {
          mediaType = "video";
          candidates.push(...vids);
        }
        const origImg = pinData.images?.orig?.url || pinData.images?.["736x"]?.url;
        if (origImg && mediaType !== "video") {
          candidates.push(cleanEscaped(origImg));
        }
      }
    }
  } catch (_) {}

  if (candidates.length === 0) {
    const htmlRes = await fetch(`${origin}/pin/${pinId}/`);
    if (htmlRes.ok) {
      const html = await htmlRes.text();
      const vidMatches = html.match(/https?(?::|\\u003A)(?:\\\/|\/){2}[^"'\s<>]+pinimg\.com[^"'\s<>]+\.(?:mp4|m3u8)(?:\?[^"'\s<>]*)?/gi) || [];
      const cleanVids = [...new Set(vidMatches.map(cleanEscaped))];
      const mp4s = cleanVids.filter((u) => /\.mp4(\?|$)/i.test(u));
      const hls = cleanVids.filter((u) => /\.m3u8(\?|$)/i.test(u));
      if (mp4s.length > 0 || hls.length > 0) {
        mediaType = "video";
        candidates.push(...mp4s, ...hls);
      } else {
        const imgMatches = html.match(/https?(?::|\\u003A)(?:\\\/|\/){2}[^"'\s<>]+pinimg\.com[^"'\s<>]+\/originals\/[^"'\s<>]+\.(?:jpg|jpeg|png|webp|gif)/gi) || [];
        candidates.push(...[...new Set(imgMatches.map(cleanEscaped))]);
      }
    }
  }

  if (candidates.length === 0) throw new Error("Could not extract media from Pinterest link.");
  return handleSingleDownload({ candidates, mediaType, pinId, title, platform: "pinterest" });
}

async function resolveInstagramUrl(rawUrl) {
  const match = rawUrl.match(/instagram\.com\/(?:p|reel|reels|tv)\/([A-Za-z0-9_-]+)/i);
  if (!match) throw new Error("Paste an Instagram Post or Reel link (e.g. instagram.com/reel/...).");
  const shortcode = match[1];

  const embedUrl = `https://www.instagram.com/p/${shortcode}/embed/captioned/`;
  const res = await fetch(embedUrl);
  if (!res.ok) throw new Error("Could not load Instagram post metadata.");
  const html = await res.text();

  const vidMatches = html.match(/https?(?::|\\u003A)(?:\\\/|\/){2}[^"'\s<>]+\.mp4[^"'\s<>]*/gi) || [];
  const cleanVids = [...new Set(vidMatches.map(cleanEscaped))].filter(
    (u) => u.includes("cdninstagram") || u.includes("fbcdn")
  );

  if (cleanVids.length > 0) {
    return handleSingleDownload({
      candidates: cleanVids,
      mediaType: "video",
      pinId: shortcode,
      title: `ig_reel_${shortcode}`,
      platform: "instagram",
    });
  }

  const imgMatches =
    html.match(/https?(?::|\\u003A)(?:\\\/|\/){2}[^"'\s<>]+(?:cdninstagram|fbcdn)[^"'\s<>]+\.(?:jpg|jpeg|webp|png)[^"'\s<>]*/gi) || [];
  const cleanImgs = [...new Set(imgMatches.map(cleanEscaped))].filter(
    (u) => !u.includes("s150x150") && !u.includes("s320x320")
  );

  if (cleanImgs.length > 0) {
    return handleSingleDownload({
      candidates: cleanImgs,
      mediaType: "image",
      pinId: shortcode,
      title: `ig_post_${shortcode}`,
      platform: "instagram",
    });
  }

  throw new Error("Private or login-gated Instagram post — open it in your browser tab and tap the Download button directly on the post!");
}

function extractYoutubeVideoId(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (u.hostname.includes("youtu.be")) {
      return u.pathname.replace(/^\//, "").split("/")[0];
    }
    const v = u.searchParams.get("v");
    if (v) return v;
    const shortsMatch = u.pathname.match(/\/shorts\/([A-Za-z0-9_-]{6,})/);
    if (shortsMatch) return shortsMatch[1];
  } catch (_) {}
  return "";
}

const YTDLP_BRIDGE_URL = "http://127.0.0.1:48921";

async function checkYtdlpBridge() {
  const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), 900) : null;
  try {
    const res = await fetch(`${YTDLP_BRIDGE_URL}/health`, ctrl ? { signal: ctrl.signal } : {});
    if (timer) clearTimeout(timer);
    if (!res.ok) return { ok: false };
    return await res.json();
  } catch (_) {
    if (timer) clearTimeout(timer);
    return { ok: false };
  }
}

async function downloadViaYtdlpBridge({ url, mode = "video", quality = "best", pinId = "" }) {
  const settings = await chrome.storage.local.get(["folderName"]);
  const subfolder = sanitizeFolderName(settings.folderName || "Saurav-Pinsta") || "Saurav-Pinsta";

  if (mode === "thumbnail" && pinId) {
    // Try bridge first, else direct maxresdefault/hqdefault thumbnail
    const health = await checkYtdlpBridge();
    if (!health.ok) {
      return handleSingleDownload({
        candidates: [
          `https://i.ytimg.com/vi/${pinId}/maxresdefault.jpg`,
          `https://i.ytimg.com/vi/${pinId}/sddefault.jpg`,
          `https://i.ytimg.com/vi/${pinId}/hqdefault.jpg`,
        ],
        mediaType: "image",
        pinId,
        title: `yt_thumb_${pinId}`,
        platform: "youtube",
      });
    }
  }

  const res = await fetch(`${YTDLP_BRIDGE_URL}/download`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url, mode, quality, subfolder }),
  });

  const data = await res.json().catch(() => ({ ok: false, error: "Invalid helper response" }));
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `Local helper error (${res.status})`);
  }

  const mType = mode === "mp3" ? "audio" : mode === "thumbnail" ? "image" : "video";
  const downloadCount = await recordSuccessfulDownload({
    downloadId: null,
    localFilePath: data.filepath || "",
    filename: data.filename || `youtube_${pinId}`,
    mediaType: mType,
    pinId,
    platform: "youtube",
  });

  return {
    ok: true,
    filename: data.filename,
    filepath: data.filepath,
    downloadCount,
    viaBridge: true,
  };
}

async function resolveYoutubeUrl(rawUrl) {
  const videoId = extractYoutubeVideoId(rawUrl);
  if (!videoId) throw new Error("Could not find a YouTube Video ID in that link.");

  // Prefer local yt-dlp bridge if running
  const health = await checkYtdlpBridge();
  if (health.ok) {
    return downloadViaYtdlpBridge({ url: rawUrl, mode: "video", quality: "1080", pinId: videoId });
  }

  const watchRes = await fetch(`https://www.youtube.com/watch?v=${videoId}`);
  let title = `yt_${videoId}`;
  const candidates = [];

  if (watchRes.ok) {
    const html = await watchRes.text();
    const playerMatch = html.match(/ytInitialPlayerResponse\s*=\s*(\{.+?\});\s*(?:var\s|<\/script>)/s);
    if (playerMatch) {
      try {
        const player = JSON.parse(playerMatch[1]);
        title = player?.videoDetails?.title || title;
        const formats = player?.streamingData?.formats || [];
        const directMp4s = formats
          .filter((f) => typeof f.url === "string" && /video\/mp4/i.test(f.mimeType || ""))
          .sort((a, b) => (b.height || 0) - (a.height || 0))
          .map((f) => f.url);
        candidates.push(...directMp4s);
      } catch (_) {}
    }
  }

  if (candidates.length > 0) {
    return handleSingleDownload({
      candidates,
      mediaType: "video",
      pinId: videoId,
      title,
      platform: "youtube",
    });
  }

  throw new Error(
    "YouTube encrypted this stream (signatureCipher). Open the video on YouTube or use a desktop yt-dlp helper for ciphered HD streams."
  );
}

async function resolveUrlAndDownload(rawUrl) {
  const input = String(rawUrl || "").trim();
  if (!/^https?:\/\//i.test(input)) {
    throw new Error("Please enter a valid Pinterest, Instagram, or YouTube URL.");
  }

  const host = new URL(input).hostname.toLowerCase();
  if (host.includes("instagram.com")) {
    return resolveInstagramUrl(input);
  }
  if (host.includes("youtube.com") || host.includes("youtu.be")) {
    return resolveYoutubeUrl(input);
  }
  return resolvePinterestUrl(input);
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message !== "object") return false;

  if (message.type === "PDD_DOWNLOAD") {
    handleSingleDownload(message.payload)
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: err?.message || String(err) }));
    return true;
  }

  if (message.type === "PDD_ENQUEUE_BATCH") {
    enqueueBatch(message.payload || {})
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: err?.message || String(err) }));
    return true;
  }

  if (message.type === "PDD_QUEUE_CONTROL") {
    const action = message.action;
    if (action === "pause") {
      queueState.paused = true;
    } else if (action === "resume") {
      queueState.paused = false;
      notifyPauseWaiters();
    } else if (action === "cancel") {
      queueState.cancelled = true;
      queueState.paused = false;
      queueState.items = [];
      notifyPauseWaiters();
    }
    publishQueueStatus().then(() => sendResponse({ ok: true, queueStatus: queueState }));
    return true;
  }

  if (message.type === "PDD_DOWNLOAD_BY_URL") {
    resolveUrlAndDownload(message.url)
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: err?.message || String(err) }));
    return true;
  }

  if (message.type === "PDD_CHECK_YTDLP") {
    checkYtdlpBridge().then((res) => sendResponse(res));
    return true;
  }

  if (message.type === "PDD_YTDLP_DOWNLOAD") {
    downloadViaYtdlpBridge(message.payload || {})
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: err?.message || String(err) }));
    return true;
  }

  if (message.type === "PDD_SHOW_DOWNLOAD") {
    if (message.localFilePath) {
      fetch(`${YTDLP_BRIDGE_URL}/reveal`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filepath: message.localFilePath }),
      })
        .then(() => sendResponse({ ok: true }))
        .catch(() => sendResponse({ ok: false }));
      return true;
    }
    if (typeof message.downloadId === "number" && chrome.downloads?.show) {
      chrome.downloads.show(message.downloadId);
      sendResponse({ ok: true });
    } else {
      sendResponse({ ok: false });
    }
    return false;
  }

  if (message.type === "PDD_SHOW_DEFAULT_FOLDER") {
    if (chrome.downloads?.showDefaultFolder) {
      chrome.downloads.showDefaultFolder();
      sendResponse({ ok: true });
    } else {
      sendResponse({ ok: false });
    }
    return false;
  }

  if (message.type === "PDD_EXPORT_TEXT_FILE") {
    (async () => {
      const settings = await chrome.storage.local.get(["folderName", "askSaveAs"]);
      const cleanFolder = sanitizeFolderName(settings.folderName || "KERN");
      const sub = sanitizeFolderName(message.subfolder || "ChatGPT");
      const baseName = String(message.filename || `kern_export_${Date.now()}.txt`).replace(/[<>:"\\|?*\x00-\x1f]/g, "_");
      const fullPath = [cleanFolder, sub, baseName].filter(Boolean).join("/");
      const bytes = new TextEncoder().encode(String(message.content || ""));
      const mime = message.mimeType || "text/plain";
      const dataUrl = `data:${mime};charset=utf-8;base64,${uint8ArrayToBase64(bytes)}`;
      const downloadId = await triggerChromeDownload(dataUrl, fullPath, Boolean(settings.askSaveAs));
      await recordSuccessfulDownload({
        downloadId,
        filename: fullPath,
        mediaType: baseName.endsWith(".md") ? "md" : "txt",
        pinId: "",
        platform: "chatgpt",
      });
      return { ok: true, downloadId, filename: fullPath };
    })()
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: err?.message || String(err) }));
    return true;
  }

  if (message.type === "PDD_EXPORT_ZIP_TEXTS") {
    (async () => {
      const files = Array.isArray(message.files) ? message.files : [];
      if (files.length === 0) throw new Error("No code blocks found to export.");
      const settings = await chrome.storage.local.get(["folderName", "askSaveAs"]);
      const cleanFolder = sanitizeFolderName(settings.folderName || "KERN");
      const sub = sanitizeFolderName(message.subfolder || "ChatGPT");
      const enc = new TextEncoder();
      const zipBytes = self.SauravZipBuilder.buildZipArchive(
        files.map((f) => ({ name: f.name, data: enc.encode(f.content || "") }))
      );
      const dataUrl = `data:application/zip;base64,${uint8ArrayToBase64(zipBytes)}`;
      const baseName = `${sanitizeFilenamePart(message.zipName || "chatgpt_code", 40) || "chatgpt_code"}_${Date.now()}.zip`;
      const fullPath = [cleanFolder, sub, baseName].filter(Boolean).join("/");
      const downloadId = await triggerChromeDownload(dataUrl, fullPath, Boolean(settings.askSaveAs));
      await recordSuccessfulDownload({
        downloadId,
        filename: fullPath,
        mediaType: "zip",
        pinId: "",
        platform: "chatgpt",
      });
      return { ok: true, downloadId, filename: fullPath };
    })()
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: err?.message || String(err) }));
    return true;
  }

  if (message.type === "PDD_OPEN_PRINT_HTML") {
    const html = String(message.html || "");
    const bytes = new TextEncoder().encode(html);
    const dataUrl = `data:text/html;charset=utf-8;base64,${uint8ArrayToBase64(bytes)}`;
    chrome.tabs?.create({ url: dataUrl });
    sendResponse({ ok: true });
    return false;
  }

  if (message.type === "PDD_OPEN_DOWNLOAD_SETTINGS") {
    chrome.tabs?.create({ url: "chrome://settings/downloads" });
    sendResponse({ ok: true });
    return false;
  }

  return false;
});
