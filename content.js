(() => {
  if (window.__PDD_CONTENT_INSTALLED__) return;
  window.__PDD_CONTENT_INSTALLED__ = true;

  const HOSTNAME = window.location.hostname.toLowerCase();
  const PLATFORM = HOSTNAME.includes("instagram.com")
    ? "instagram"
    : HOSTNAME.includes("youtube.com")
    ? "youtube"
    : HOSTNAME.includes("chatgpt.com") || HOSTNAME.includes("chat.openai.com")
    ? "chatgpt"
    : HOSTNAME.includes("google.")
    ? "google"
    : "pinterest";

  const SETTINGS = {
    enabled: true,
    masterPaused: false,
    sitesEnabled: {
      pinterest: true,
      instagram: true,
      youtube: true,
      chatgpt: true,
      google: true,
    },
    visibilityMode: "always",
    buttonPosition: "middle-left",
    buttonSize: "large",
    buttonStyle: "icon-text",
    buttonIcon: "download",
    buttonText: "Download",
    buttonTheme: "frosted-dark",
    customBgColor: "#0f172a",
    customTextColor: "#ffffff",
    buttonOpacity: 88,
    buttonBlur: 12,
    savedBadgeMode: "green",
    savedCustomColor: "#10b981",
    preferOriginal: true,
    carouselAllSlides: true,
    skipDuplicates: true,
    downloadedIds: [],
    viewAsDownload: false,
    chatgptCursorDownload: false,
    chatgptAutoSaveLive: false,
    chatgptSceneFolder: "",
  };

  let scanScheduled = false;
  let requestCounter = 0;
  let selectModeActive = false;
  let autoScrollState = { active: false, stopRequested: false };
  let autoSendState = { active: false, stopRequested: false, sent: 0, max: 10 };
  let lastHoveredHost = null;
  let viewDlCount = 0;
  const viewDlSeen = new Set();
  const hoverDlTimers = new WeakMap();
  const autoSaveLiveSeen = new Set();

  const pendingBridgeRequests = new Map();
  const hostToMediaMap = new WeakMap();
  const selectedHosts = new Map(); // host -> { button, pinId }
  let downloadedIdSet = new Set();

  const DOWNLOAD_ICON_SVG = `
    <svg class="pdd-btn-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M12 3.5v11m0 0l-4.5-4.5M12 14.5l4.5-4.5" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M4.5 16.5v2a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-2" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  `;

  const DIAMOND_ICON_SVG = `
    <svg class="pdd-btn-icon pdd-diamond-glyph" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <polygon points="6.5,3.5 17.5,3.5 22,9.5 12,21 2,9.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
      <line x1="2" y1="9.5" x2="22" y2="9.5" stroke="currentColor" stroke-width="1.6"/>
      <polyline points="6.5,3.5 9.5,9.5 12,21 14.5,9.5 17.5,3.5" fill="none" stroke="currentColor" stroke-width="1.4"/>
    </svg>
  `;

  const SPINNER_ICON_SVG = `
    <svg class="pdd-btn-icon pdd-spin" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-opacity="0.28" stroke-width="2.4"/>
      <path d="M12 3.5a8.5 8.5 0 0 1 8.5 8.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>
    </svg>
  `;

  const CHECK_ICON_SVG = `
    <svg class="pdd-btn-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  `;

  const ERROR_ICON_SVG = `
    <svg class="pdd-btn-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M7 7l10 10M17 7L7 17" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>
    </svg>
  `;

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function hexToRgb(hex) {
    const clean = String(hex || "#0f172a").replace("#", "");
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) return { r: 15, g: 23, b: 42 };
    return {
      r: parseInt(clean.slice(0, 2), 16),
      g: parseInt(clean.slice(2, 4), 16),
      b: parseInt(clean.slice(4, 6), 16),
    };
  }

  function applyThemeVariables() {
    const root = document.documentElement;
    if (!root) return;

    const alpha = Math.max(0.25, Math.min(1, (Number(SETTINGS.buttonOpacity) || 88) / 100));
    const blurPx = Math.max(0, Math.min(20, Number(SETTINGS.buttonBlur) ?? 12));

    const PRESETS = {
      "apple-white": {
        rgb: { r: 255, g: 255, b: 255 },
        text: "#000000",
        icon: "#000000",
        border: "rgba(0, 0, 0, 0.16)",
      },
      "frosted-dark": {
        rgb: { r: 0, g: 0, b: 0 },
        text: "#ffffff",
        icon: "#ffffff",
        border: "rgba(255, 255, 255, 0.25)",
      },
      "diamond-blue": {
        rgb: { r: 2, g: 132, b: 199 },
        text: "#ffffff",
        icon: "#e0f7ff",
        border: "rgba(186, 230, 253, 0.55)",
      },
      "glass-pink": {
        rgb: { r: 219, g: 39, b: 119 },
        text: "#ffffff",
        icon: "#fbcfe8",
        border: "rgba(251, 207, 232, 0.55)",
      },
      custom: {
        rgb: hexToRgb(SETTINGS.customBgColor),
        text: SETTINGS.customTextColor || "#ffffff",
        icon: SETTINGS.customTextColor || "#ffffff",
        border: "rgba(255, 255, 255, 0.3)",
      },
    };

    const theme = PRESETS[SETTINGS.buttonTheme] || PRESETS["frosted-dark"];
    root.style.setProperty("--pdd-bg", `rgba(${theme.rgb.r}, ${theme.rgb.g}, ${theme.rgb.b}, ${alpha})`);
    root.style.setProperty("--pdd-text", theme.text);
    root.style.setProperty("--pdd-icon", theme.icon);
    root.style.setProperty("--pdd-border", theme.border);
    root.style.setProperty("--pdd-blur", `${blurPx}px`);

    if (SETTINGS.savedBadgeMode === "tick-only") {
      root.style.setProperty("--pdd-saved-bg", `rgba(${theme.rgb.r}, ${theme.rgb.g}, ${theme.rgb.b}, ${alpha})`);
      root.style.setProperty("--pdd-saved-text", theme.text);
      root.style.setProperty("--pdd-saved-border", "rgba(52, 199, 89, 0.85)");
    } else if (SETTINGS.savedBadgeMode === "custom") {
      const cRgb = hexToRgb(SETTINGS.savedCustomColor || "#10b981");
      root.style.setProperty("--pdd-saved-bg", `rgba(${cRgb.r}, ${cRgb.g}, ${cRgb.b}, ${alpha})`);
      root.style.setProperty("--pdd-saved-text", "#ffffff");
      root.style.setProperty("--pdd-saved-border", "rgba(255, 255, 255, 0.45)");
    } else {
      root.style.setProperty("--pdd-saved-bg", "rgba(16, 185, 129, 0.94)");
      root.style.setProperty("--pdd-saved-text", "#ffffff");
      root.style.setProperty("--pdd-saved-border", "#6ee7b7");
    }
  }

  function getConfiguredIconsHtml() {
    if (SETTINGS.buttonIcon === "diamond") return DIAMOND_ICON_SVG;
    if (SETTINGS.buttonIcon === "both") return `${DIAMOND_ICON_SVG}${DOWNLOAD_ICON_SVG}`;
    return DOWNLOAD_ICON_SVG;
  }

  function setButtonState(button, state, overrideText) {
    button.classList.remove("pdd-loading", "pdd-success", "pdd-error");
    const showIcon = SETTINGS.buttonStyle !== "text-only";
    const showText = SETTINGS.buttonStyle !== "icon-only";
    const isSavedBefore = button.dataset.pddSaved === "1";
    const baseLabel = (SETTINGS.buttonText || "Download").trim() || "Download";
    const safeCustomText = escapeHtml(isSavedBefore && state === "idle" ? `${baseLabel} ✓` : baseLabel);

    if (state === "loading") {
      button.classList.add("pdd-loading");
      button.innerHTML = `${SPINNER_ICON_SVG}${showText ? `<span class="pdd-btn-label">${escapeHtml(overrideText || "Saving...")}</span>` : ""}`;
      return;
    }
    if (state === "success") {
      button.classList.add("pdd-success");
      button.innerHTML = `${CHECK_ICON_SVG}${showText ? `<span class="pdd-btn-label">${escapeHtml(overrideText || "Saved!")}</span>` : ""}`;
      return;
    }
    if (state === "error") {
      button.classList.add("pdd-error");
      button.innerHTML = `${ERROR_ICON_SVG}${showText ? `<span class="pdd-btn-label">${escapeHtml(overrideText || "Retry")}</span>` : ""}`;
      return;
    }

    const iconPart = showIcon ? getConfiguredIconsHtml() : "";
    const textPart = showText ? `<span class="pdd-btn-label">${safeCustomText}</span>` : "";
    button.innerHTML = `${iconPart}${textPart}`;
  }

  function refreshAllButtons() {
    const buttons = document.querySelectorAll(".pdd-diamond-btn");
    for (const btn of buttons) {
      const host = btn.parentElement;
      const mediaInfo = host ? hostToMediaMap.get(host) : null;
      const pinId = extractMediaId(mediaInfo?.el || host);
      const isSaved = Boolean(pinId && downloadedIdSet.has(`${PLATFORM}:${pinId}`));
      btn.dataset.pddSaved = isSaved ? "1" : "0";
      btn.classList.toggle("pdd-already-saved", isSaved);

      if (
        !btn.classList.contains("pdd-loading") &&
        !btn.classList.contains("pdd-success") &&
        !btn.classList.contains("pdd-error")
      ) {
        setButtonState(btn, "idle");
      }
    }
  }

  window.addEventListener("message", (event) => {
    if (event.source !== window) return;
    const data = event.data;
    if (!data || data.source !== "PDD_BRIDGE" || data.type !== "PDD_RESOLVE_RESPONSE") return;
    const resolver = pendingBridgeRequests.get(data.requestId);
    if (resolver) {
      pendingBridgeRequests.delete(data.requestId);
      resolver(data);
    }
  });

  function isPlatformActive() {
    if (!SETTINGS.enabled || SETTINGS.masterPaused) return false;
    if (SETTINGS.sitesEnabled && SETTINGS.sitesEnabled[PLATFORM] === false) return false;
    return true;
  }

  function applySettingsClasses() {
    const root = document.documentElement;
    if (!root) return;

    const active = isPlatformActive();
    root.classList.toggle("pdd-disabled", !active);
    root.classList.toggle("pdd-mode-hover", active && SETTINGS.visibilityMode === "hover");
    root.classList.toggle("pdd-mode-always", active && SETTINGS.visibilityMode !== "hover");

    const posClasses = [
      "pdd-pos-middle-left",
      "pdd-pos-top-left",
      "pdd-pos-top-right",
      "pdd-pos-bottom-left",
      "pdd-pos-bottom-right",
      "pdd-pos-center",
    ];
    root.classList.remove(...posClasses);
    const activePos = `pdd-pos-${SETTINGS.buttonPosition || "middle-left"}`;
    root.classList.add(posClasses.includes(activePos) ? activePos : "pdd-pos-middle-left");

    const sizeClasses = ["pdd-size-small", "pdd-size-medium", "pdd-size-large"];
    root.classList.remove(...sizeClasses);
    const activeSize = `pdd-size-${SETTINGS.buttonSize || "large"}`;
    root.classList.add(sizeClasses.includes(activeSize) ? activeSize : "pdd-size-large");

    const styleClasses = ["pdd-style-icon-text", "pdd-style-icon-only", "pdd-style-text-only"];
    root.classList.remove(...styleClasses);
    const activeStyle = `pdd-style-${SETTINGS.buttonStyle || "icon-text"}`;
    root.classList.add(styleClasses.includes(activeStyle) ? activeStyle : "pdd-style-icon-text");

    applyThemeVariables();
  }

  async function loadSettings() {
    try {
      const stored = await chrome.storage.local.get(Object.keys(SETTINGS));
      for (const k of Object.keys(SETTINGS)) {
        if (stored[k] !== undefined) SETTINGS[k] = stored[k];
      }
      downloadedIdSet = new Set(Array.isArray(SETTINGS.downloadedIds) ? SETTINGS.downloadedIds : []);
    } catch (_) {}
    applySettingsClasses();
    refreshAllButtons();
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    let updated = false;
    for (const key of Object.keys(SETTINGS)) {
      if (changes[key]) {
        SETTINGS[key] = changes[key].newValue;
        updated = true;
      }
    }
    if (changes.downloadedIds) {
      downloadedIdSet = new Set(Array.isArray(changes.downloadedIds.newValue) ? changes.downloadedIds.newValue : []);
      updated = true;
    }
    if (updated) {
      applySettingsClasses();
      refreshAllButtons();
      if (!isPlatformActive()) {
        autoScrollState.stopRequested = true;
        autoSendState.stopRequested = true;
        if (selectModeActive) setSelectMode(false);
        syncViewAsDownload();
      } else {
        if (changes.viewAsDownload || changes.masterPaused || changes.sitesEnabled || changes.enabled) {
          syncViewAsDownload();
        }
        scheduleScan();
      }
    }
  });

  let toastTimer = null;
  function showToast(text, isError = false) {
    let toast = document.getElementById("pdd-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "pdd-toast";
      document.body.appendChild(toast);
    }
    toast.textContent = text;
    toast.classList.toggle("pdd-toast-error", isError);
    toast.classList.add("pdd-toast-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast?.classList.remove("pdd-toast-visible");
    }, 2600);
  }

  function cleanEscaped(raw) {
    if (!raw || typeof raw !== "string") return "";
    return raw
      .replace(/\\u002F/gi, "/")
      .replace(/\\u003A/gi, ":")
      .replace(/\\\//g, "/")
      .replace(/&amp;/g, "&")
      .replace(/\\/g, "");
  }

  function getSmartBoardFolder() {
    if (PLATFORM === "pinterest") {
      const url = new URL(window.location.href);
      const q = url.searchParams.get("q");
      if (q && q.trim()) return `Search_${q.trim()}`;

      const h1 = document.querySelector("h1")?.textContent?.trim();
      if (h1 && h1.length > 1 && h1.length < 60 && !/home feed/i.test(h1)) {
        return h1;
      }
      const segs = url.pathname.split("/").filter(Boolean);
      if (segs.length >= 2 && segs[0] !== "pin" && segs[0] !== "search") {
        return segs[1];
      }
      if (segs.length === 1 && !["pin", "search", "settings", "ideas"].includes(segs[0])) {
        return segs[0];
      }
      return "";
    }

    if (PLATFORM === "instagram") {
      const userHeader = document.querySelector("header h2, header h1")?.textContent?.trim();
      if (userHeader) return `IG_${userHeader}`;
      const segs = window.location.pathname.split("/").filter(Boolean);
      if (segs.length >= 1 && !["p", "reel", "reels", "explore", "direct"].includes(segs[0])) {
        return `IG_${segs[0]}`;
      }
      return "";
    }

    if (PLATFORM === "youtube") {
      const channel = document.querySelector("ytd-channel-name #text a, ytd-channel-name a")?.textContent?.trim();
      return channel ? `YT_${channel}` : "";
    }

    if (PLATFORM === "chatgpt") {
      if (SETTINGS.chatgptSceneFolder && SETTINGS.chatgptSceneFolder.trim()) {
        return `ChatGPT/${SETTINGS.chatgptSceneFolder.trim()}`;
      }
      const title = document.title.replace(/\s*[-|]\s*ChatGPT.*$/i, "").trim();
      return title && !/^chatgpt$/i.test(title) ? `ChatGPT/${title}` : "ChatGPT";
    }

    if (PLATFORM === "google") {
      const q = new URLSearchParams(window.location.search).get("q");
      return q && q.trim() ? `Google_${q.trim()}` : "Google_Images";
    }

    return "";
  }

  function simpleHash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36);
  }

  function extractMediaId(el) {
    if (!el) return "";

    if (PLATFORM === "chatgpt") {
      const img = el.tagName === "IMG" ? el : el.querySelector?.("img");
      const src = img?.currentSrc || img?.src || "";
      if (src) return `gpt_${simpleHash(src.split("?")[0])}`;
      return "";
    }

    if (PLATFORM === "google") {
      const img = el.tagName === "IMG" ? el : el.querySelector?.("img");
      const anchor = el.closest?.('a[href*="imgurl="]') || img?.closest?.('a[href*="imgurl="]');
      if (anchor) {
        try {
          const u = new URL(anchor.href, window.location.origin).searchParams.get("imgurl");
          if (u) return `ggl_${simpleHash(u)}`;
        } catch (_) {}
      }
      const src = img?.currentSrc || img?.src || "";
      if (src) return `ggl_${simpleHash(src.slice(0, 120))}`;
      return "";
    }

    if (PLATFORM === "youtube") {
      const urlV = new URLSearchParams(window.location.search).get("v");
      if (urlV) return urlV;
      const shortsMatch = window.location.pathname.match(/\/shorts\/([A-Za-z0-9_-]{6,})/);
      return shortsMatch ? shortsMatch[1] : "";
    }

    if (PLATFORM === "instagram") {
      const storyMatch = window.location.pathname.match(/\/stories\/[^/]+\/(\d+)/);
      if (storyMatch) return storyMatch[1];
      const article = el.closest("article");
      const link = article?.querySelector('a[href*="/p/"], a[href*="/reel/"], a[href*="/tv/"]');
      const href = link?.getAttribute("href") || window.location.pathname;
      const m = href.match(/\/(?:p|reel|reels|tv)\/([A-Za-z0-9_-]+)/);
      return m ? m[1] : "";
    }

    // Pinterest
    const pinAttrHolder = el.closest("[data-pin-id]");
    if (pinAttrHolder) {
      const val = pinAttrHolder.getAttribute("data-pin-id");
      if (val && /^\d{5,}$/.test(val)) return val;
    }

    const pinRoot = el.closest('[data-test-id="pin"], [data-test-id="pinWrapper"], [data-grid-item]');
    const searchScope = pinRoot || el.parentElement;
    if (searchScope) {
      const anchor = searchScope.matches('a[href*="/pin/"]')
        ? searchScope
        : searchScope.querySelector('a[href*="/pin/"]');
      if (anchor) {
        const m = anchor.getAttribute("href")?.match(/\/pin\/(\d{5,})/);
        if (m) return m[1];
      }
    }

    const closestAnchor = el.closest('a[href*="/pin/"]');
    if (closestAnchor) {
      const m = closestAnchor.getAttribute("href")?.match(/\/pin\/(\d{5,})/);
      if (m) return m[1];
    }

    const pathMatch = window.location.pathname.match(/\/pin\/(\d{5,})/);
    return pathMatch ? pathMatch[1] : "";
  }

  function extractTitle(el, host) {
    if (PLATFORM === "youtube") {
      const ytTitle =
        document.querySelector("h1.ytd-watch-metadata yt-formatted-string, #title h1")?.textContent?.trim() ||
        document.title.replace(/\s*-\s*YouTube$/i, "").trim();
      return ytTitle;
    }

    if (PLATFORM === "instagram") {
      const article = host?.closest("article");
      const img = el?.tagName === "IMG" ? el : article?.querySelector("img");
      const alt = img?.getAttribute("alt")?.trim();
      if (alt && alt.length > 3) return alt.slice(0, 60);
      return "";
    }

    if (PLATFORM === "chatgpt") {
      const img = el?.tagName === "IMG" ? el : host?.querySelector("img");
      const alt = img?.getAttribute("alt")?.trim();
      if (alt && alt.length > 2 && !/^image$/i.test(alt)) return alt.slice(0, 50);
      return document.title.replace(/\s*[-|]\s*ChatGPT.*$/i, "").trim() || "chatgpt_ref";
    }

    if (PLATFORM === "google") {
      const img = el?.tagName === "IMG" ? el : host?.querySelector("img");
      const alt = img?.getAttribute("alt")?.trim();
      if (alt && alt.length > 2) return alt.slice(0, 50);
      return new URLSearchParams(window.location.search).get("q") || "google_image";
    }

    const scope = host?.closest('[data-test-id="pin"], [data-test-id="pinWrapper"]') || host || el;
    const img = el?.tagName === "IMG" ? el : scope?.querySelector("img");
    const alt = img?.getAttribute("alt")?.trim();
    if (alt && !/^pin image$/i.test(alt) && alt.length > 2) return alt;
    const label = scope?.getAttribute("aria-label")?.trim();
    if (label) return label;
    if (window.location.pathname.includes("/pin/")) {
      return document.title.replace(/\s*[-|]\s*Pinterest.*$/i, "").trim();
    }
    return "";
  }

  function parseSrcsetUrls(srcset) {
    if (!srcset || typeof srcset !== "string") return [];
    const entries = srcset
      .split(",")
      .map((part) => {
        const tokens = part.trim().split(/\s+/);
        const url = tokens[0];
        const desc = tokens[1] || "";
        let score = 0;
        if (desc.endsWith("w")) score = parseInt(desc, 10) || 0;
        else if (desc.endsWith("x")) score = Math.round((parseFloat(desc) || 1) * 1000);
        return { url, score };
      })
      .filter((item) => item.url && /^https?:\/\//i.test(item.url));

    entries.sort((a, b) => b.score - a.score);
    return entries.map((e) => e.url);
  }

  function buildImageCandidates(img, bridgeImageUrls = []) {
    const candidates = [];

    if (PLATFORM === "google" && img) {
      const anchor = img.closest('a[href*="imgurl="]') || img.parentElement?.closest('a[href*="imgurl="]');
      if (anchor) {
        try {
          const fullUrl = new URL(anchor.href, window.location.origin).searchParams.get("imgurl");
          if (fullUrl && /^https?:\/\//i.test(fullUrl)) candidates.push(fullUrl);
        } catch (_) {}
      }
      const dataUrlAttr = img.getAttribute("data-src") || img.getAttribute("data-iurl");
      if (dataUrlAttr && /^https?:\/\//i.test(dataUrlAttr)) candidates.push(dataUrlAttr);
    }

    const rawUrls = [
      ...bridgeImageUrls,
      ...parseSrcsetUrls(img?.getAttribute("srcset") || ""),
      img?.currentSrc || "",
      img?.getAttribute("src") || "",
    ].filter((u) => typeof u === "string" && (/^https?:\/\//i.test(u) || u.startsWith("data:image/")));

    if (PLATFORM === "pinterest") {
      for (const u of rawUrls) {
        if (/i\.pinimg\.com\/\d+x\d*(_[a-z]+)?\//i.test(u)) {
          const orig = u.replace(/(\/i\.pinimg\.com\/|pinimg\.com\/)\d+x\d*(_[a-z]+)?\//i, "$1originals/");
          if (!candidates.includes(orig)) candidates.push(orig);
          if (/\.jpg(\?|$)/i.test(orig)) {
            const pngOrig = orig.replace(/\.jpg(\?.*)?$/i, ".png$1");
            if (!candidates.includes(pngOrig)) candidates.push(pngOrig);
          }
        }
      }
    }

    for (const u of rawUrls) {
      if (!candidates.includes(u)) candidates.push(u);
    }
    return candidates;
  }

  function askBridgeForMedia(targetEl, pinId, posterUrl) {
    return new Promise((resolve) => {
      const requestId = `pdd_${++requestCounter}_${Date.now()}`;
      const timer = setTimeout(() => {
        pendingBridgeRequests.delete(requestId);
        resolve({ videoUrls: [], imageUrls: [], slides: [], title: "" });
      }, 260);

      pendingBridgeRequests.set(requestId, (data) => {
        clearTimeout(timer);
        resolve(data);
      });

      const dispatchTarget = targetEl && targetEl.isConnected ? targetEl : document;
      dispatchTarget.dispatchEvent(
        new CustomEvent("pdd-resolve-request", {
          bubbles: true,
          detail: { requestId, pinId, posterUrl, platform: PLATFORM },
        })
      );
    });
  }

  function extractVideoUrlsFromPinterestData(pinData) {
    const mp4 = [];
    const hls = [];
    const slides = [];

    const pushList = (videoList) => {
      if (!videoList || typeof videoList !== "object") return { mp4: [], hls: [] };
      const order = ["V_1080P", "V_720P", "V_EXP7", "V_EXP6", "V_EXP5", "V_EXP4", "V_EXP3", "V_480P", "V_HLSV4", "V_HLSV3_WEB"];
      const lMp4 = [];
      const lHls = [];
      const add = (item) => {
        if (!item || typeof item.url !== "string") return;
        const u = cleanEscaped(item.url);
        if (/\.mp4(\?|$)/i.test(u)) {
          if (!mp4.includes(u)) mp4.push(u);
          if (!lMp4.includes(u)) lMp4.push(u);
        } else if (/\.m3u8(\?|$)/i.test(u)) {
          if (!hls.includes(u)) hls.push(u);
          if (!lHls.includes(u)) lHls.push(u);
        }
      };
      for (const k of order) add(videoList[k]);
      for (const v of Object.values(videoList)) add(v);
      return { mp4: lMp4, hls: lHls };
    };

    pushList(pinData?.videos?.video_list);

    for (const page of pinData?.story_pin_data?.pages || []) {
      for (const block of page?.blocks || []) {
        if (block?.video?.video_list) {
          const r = pushList(block.video.video_list);
          if (r.mp4.length || r.hls.length) {
            slides.push({ mediaType: "video", candidates: [...r.mp4, ...r.hls] });
          }
        } else if (block?.image?.images?.originals?.url || block?.image?.images?.orig?.url) {
          const u = cleanEscaped(block.image.images.originals?.url || block.image.images.orig?.url);
          if (u) slides.push({ mediaType: "image", candidates: [u] });
        }
      }
    }

    for (const slot of pinData?.carousel_data?.carousel_slots || []) {
      if (slot?.videos?.video_list) {
        const r = pushList(slot.videos.video_list);
        if (r.mp4.length || r.hls.length) {
          slides.push({ mediaType: "video", candidates: [...r.mp4, ...r.hls] });
        }
      } else if (slot?.images?.orig?.url || slot?.images?.["736x"]?.url) {
        const u = cleanEscaped(slot.images.orig?.url || slot.images["736x"]?.url);
        if (u) slides.push({ mediaType: "image", candidates: [u] });
      }
    }

    return { videoUrls: [...mp4, ...hls], slides };
  }

  async function fetchPinterestPinDetails(pinId) {
    if (!pinId) return { videoUrls: [], slides: [] };
    try {
      const dataParam = encodeURIComponent(
        JSON.stringify({ options: { id: pinId, field_set_key: "detailed" }, context: {} })
      );
      const apiUrl = `${window.location.origin}/resource/PinResource/get/?source_url=%2Fpin%2F${pinId}%2F&data=${dataParam}`;
      const apiRes = await fetch(apiUrl, {
        credentials: "include",
        headers: { "X-Requested-With": "XMLHttpRequest", Accept: "application/json" },
      });
      if (apiRes.ok) {
        const json = await apiRes.json();
        const pinData = json?.resource_response?.data;
        if (pinData) return extractVideoUrlsFromPinterestData(pinData);
      }
    } catch (_) {}

    try {
      const res = await fetch(`${window.location.origin}/pin/${pinId}/`, { credentials: "include" });
      if (res.ok) {
        const html = await res.text();
        const regex = /https?(?::|\\u003A)(?:\\u002F|\\\/|\/){2}[^"'\s<>]+pinimg\.com[^"'\s<>]+\.(?:mp4|m3u8)(?:\?[^"'\s<>]*)?/gi;
        const matches = html.match(regex) || [];
        const cleaned = [...new Set(matches.map(cleanEscaped))];
        const mp4s = cleaned.filter((u) => /\.mp4(\?|$)/i.test(u));
        const hls = cleaned.filter((u) => /\.m3u8(\?|$)/i.test(u));
        return { videoUrls: [...mp4s, ...hls], slides: [] };
      }
    } catch (_) {}

    return { videoUrls: [], slides: [] };
  }

  function hasDurationBadge(container) {
    if (!container) return false;
    const nodes = container.querySelectorAll("div, span");
    for (let i = 0; i < nodes.length && i < 60; i++) {
      const el = nodes[i];
      if (el.closest(".pdd-diamond-btn")) continue;
      if (el.childElementCount > 0) continue;
      const txt = el.textContent?.trim();
      if (txt && /^\d{1,2}:\d{2}$/.test(txt)) return true;
    }
    return false;
  }

  function looksLikeVideoPin(host, mediaEl) {
    if (PLATFORM === "youtube") return true;
    if (mediaEl?.tagName === "VIDEO") return true;
    if (mediaEl?.tagName === "IMG" && /\/videos\/thumbnails\//i.test(mediaEl.currentSrc || mediaEl.src || "")) {
      return true;
    }
    const pinCard =
      host?.closest('[data-test-id="pin"], [data-test-id="pinWrapper"], [data-grid-item], article') || host;
    if (!pinCard) return false;
    if (pinCard.querySelector("video")) return true;
    if (
      pinCard.querySelector(
        '[data-test-id*="video" i], [data-test-id*="story-pin" i], [aria-label*="video" i], [aria-label*="play" i]'
      )
    ) {
      return true;
    }
    if (PLATFORM === "pinterest" && hasDurationBadge(pinCard)) return true;
    return false;
  }

  function getDirectVideoUrls(videoEl) {
    if (!videoEl) return [];
    const urls = [];
    const pushIfHttp = (u) => {
      if (u && /^https?:\/\//i.test(u) && !urls.includes(u)) urls.push(u);
    };
    pushIfHttp(videoEl.currentSrc);
    pushIfHttp(videoEl.src);
    for (const source of videoEl.querySelectorAll("source")) {
      pushIfHttp(source.src);
    }
    return urls;
  }

  async function resolvePayloadsForHost(host) {
    const mediaInfo = hostToMediaMap.get(host) || {};
    const cardScope =
      host.closest('[data-test-id="pin"], [data-test-id="pinWrapper"], [data-grid-item], article') || host;

    const videoEl =
      host.querySelector("video") ||
      cardScope.querySelector("video") ||
      (mediaInfo.el?.tagName === "VIDEO" ? mediaInfo.el : null);

    const imgEl =
      (mediaInfo.el?.tagName === "IMG" && mediaInfo.el.isConnected ? mediaInfo.el : null) ||
      host.querySelector("img") ||
      cardScope.querySelector("img");

    const mediaEl = videoEl || imgEl;
    const pinId = extractMediaId(mediaEl || host);
    const boardFolder = getSmartBoardFolder();

    const posterUrl =
      videoEl?.getAttribute("poster") ||
      (imgEl && /\/videos\/thumbnails\//i.test(imgEl.currentSrc || imgEl.src || "")
        ? imgEl.currentSrc || imgEl.src
        : "");

    const bridgeData = await askBridgeForMedia(mediaEl || host, pinId, posterUrl);
    const bridgeVideos = Array.isArray(bridgeData.videoUrls) ? bridgeData.videoUrls : [];
    const resolvedId = pinId || bridgeData.pinId || "";
    const title = bridgeData.title || extractTitle(mediaEl, host);

    // Carousel / Idea Pin multi-slide handling
    if (SETTINGS.carouselAllSlides && Array.isArray(bridgeData.slides) && bridgeData.slides.length > 1) {
      return bridgeData.slides.map((slide, idx) => ({
        candidates: slide.candidates,
        mediaType: slide.mediaType,
        pinId: resolvedId,
        title,
        platform: PLATFORM,
        boardFolder,
        slideIndex: idx + 1,
      }));
    }

    if (PLATFORM === "youtube") {
      if (bridgeVideos.length === 0) {
        throw new Error("YouTube encrypted stream (signatureCipher). Direct unencrypted MP4 unavailable in browser.");
      }
      return [
        {
          candidates: bridgeVideos,
          mediaType: "video",
          pinId: resolvedId,
          title,
          platform: "youtube",
          boardFolder,
        },
      ];
    }

    const isVideo = looksLikeVideoPin(host, mediaEl) || bridgeVideos.length > 0;
    let candidates = [];
    let mediaType = isVideo ? "video" : "image";

    if (isVideo) {
      const directVideo = getDirectVideoUrls(videoEl);
      candidates.push(...directVideo, ...bridgeVideos);

      if (PLATFORM === "pinterest") {
        const hasConcreteMp4 = candidates.some((u) => /\.mp4(\?|$)/i.test(u));
        if ((!hasConcreteMp4 || candidates.length === 0) && resolvedId) {
          const details = await fetchPinterestPinDetails(resolvedId);
          if (SETTINGS.carouselAllSlides && details.slides.length > 1) {
            return details.slides.map((slide, idx) => ({
              candidates: slide.candidates,
              mediaType: slide.mediaType,
              pinId: resolvedId,
              title,
              platform: PLATFORM,
              boardFolder,
              slideIndex: idx + 1,
            }));
          }
          for (const u of details.videoUrls) {
            if (!candidates.includes(u)) candidates.unshift(u);
          }
        }
      } else if (PLATFORM === "instagram" && candidates.length === 0 && resolvedId) {
        // Fallback: fetch IG embed HTML to get video_url
        try {
          const res = await fetch(`https://www.instagram.com/p/${resolvedId}/embed/captioned/`);
          if (res.ok) {
            const html = await res.text();
            const m = html.match(/https?(?::|\\u003A)(?:\\u002F|\\\/|\/){2}[^"'\s<>]+\.mp4[^"'\s<>]*/gi) || [];
            for (const raw of m) {
              const u = cleanEscaped(raw);
              if ((u.includes("cdninstagram") || u.includes("fbcdn")) && !candidates.includes(u)) {
                candidates.push(u);
              }
            }
          }
        } catch (_) {}
      }

      if (candidates.length === 0 && imgEl && PLATFORM === "pinterest") {
        mediaType = "image";
        candidates = buildImageCandidates(imgEl, bridgeData.imageUrls || []);
      }
    } else {
      candidates = buildImageCandidates(imgEl, bridgeData.imageUrls || []);
    }

    if (candidates.length === 0) {
      throw new Error("Media URL not ready yet. Try scrolling slightly or opening the post.");
    }

    return [
      {
        candidates,
        mediaType,
        pinId: resolvedId,
        title,
        platform: PLATFORM,
        boardFolder,
      },
    ];
  }

  async function executeDownloadForHost(button, host, silent = false) {
    if (button.classList.contains("pdd-loading")) return { ok: false, skipped: true };

    setButtonState(button, "loading", "Saving...");

    try {
      const payloads = await resolvePayloadsForHost(host);

      if (payloads.length > 1) {
        const res = await chrome.runtime.sendMessage({
          type: "PDD_ENQUEUE_BATCH",
          payload: { items: payloads, asZip: false },
        });
        if (!res?.ok) throw new Error(res?.error || "Carousel download failed");
        setButtonState(button, "success", `${payloads.length} Slides`);
        if (!silent) showToast(`Downloading ${payloads.length} carousel slides!`);
      } else {
        const res = await chrome.runtime.sendMessage({
          type: "PDD_DOWNLOAD",
          payload: payloads[0],
        });
        if (!res?.ok) throw new Error(res?.error || "Download failed");
        button.dataset.pddSaved = "1";
      button.classList.add("pdd-already-saved");
      setButtonState(button, "success", "Saved!");
        if (!silent) {
          showToast(payloads[0].mediaType === "video" ? "Video downloaded!" : "HD Image downloaded!");
        }
      }

      setTimeout(() => {
        if (!button.isConnected) return;
        setButtonState(button, "idle");
      }, 1500);

      return { ok: true };
    } catch (err) {
      setButtonState(button, "error", "Retry");
      if (!silent) showToast(err?.message || "Could not download media", true);

      setTimeout(() => {
        if (!button.isConnected) return;
        setButtonState(button, "idle");
      }, 1900);

      return { ok: false, error: err?.message || "Download failed" };
    }
  }

  async function executeYoutubeAction(button, host, mode = "video") {
    if (button.classList.contains("pdd-loading")) return;
    setButtonState(button, "loading", mode === "mp3" ? "MP3..." : mode === "thumbnail" ? "Thumb..." : "Saving...");
    try {
      const videoId = extractMediaId(host);
      const videoUrl = window.location.href;
      const health = await chrome.runtime.sendMessage({ type: "PDD_CHECK_YTDLP" });

      if (health?.ok || mode === "thumbnail") {
        const res = await chrome.runtime.sendMessage({
          type: "PDD_YTDLP_DOWNLOAD",
          payload: { url: videoUrl, mode, quality: "1080", pinId: videoId },
        });
        if (!res?.ok) throw new Error(res?.error || "YouTube download failed");
        button.dataset.pddSaved = "1";
      button.classList.add("pdd-already-saved");
      setButtonState(button, "success", "Saved!");
        showToast(mode === "mp3" ? "MP3 Audio saved!" : mode === "thumbnail" ? "4K Thumbnail saved!" : "HD Video saved!");
        setTimeout(() => button.isConnected && setButtonState(button, "idle"), 1500);
        return;
      }

      if (mode === "mp3") {
        throw new Error("Start local_bridge/start_helper.command on Mac for YouTube MP3!");
      }

      // Fallback to direct browser stream if helper isn't running
      await executeDownloadForHost(button, host, false);
    } catch (err) {
      setButtonState(button, "error", "Retry");
      showToast(err?.message || "YouTube error", true);
      setTimeout(() => button.isConnected && setButtonState(button, "idle"), 2000);
    }
  }

  function handleButtonClick(event, button, host) {
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    if (!SETTINGS.enabled) return;

    if (selectModeActive) {
      toggleHostSelection(host, button);
      return;
    }

    if (PLATFORM === "youtube") {
      executeYoutubeAction(button, host, "video");
      return;
    }

    executeDownloadForHost(button, host, false);
  }

  // Select Mode (Checkboxes + Floating Dock)
  function updateSelectDock() {
    let dock = document.getElementById("pdd-select-dock");
    if (!selectModeActive) {
      dock?.remove();
      return;
    }

    if (!dock) {
      dock = document.createElement("div");
      dock.id = "pdd-select-dock";
      dock.innerHTML = `
        <span class="pdd-dock-count" id="pdd-dock-count">0 selected</span>
        <button type="button" class="pdd-dock-btn pdd-dock-primary" id="pdd-dock-dl">Download Selected</button>
        <button type="button" class="pdd-dock-btn pdd-dock-zip" id="pdd-dock-zip">Download ZIP</button>
        <button type="button" class="pdd-dock-btn pdd-dock-exit" id="pdd-dock-exit">Done</button>
      `;
      document.body.appendChild(dock);

      dock.querySelector("#pdd-dock-dl").addEventListener("click", () => downloadSelectedHosts(false));
      dock.querySelector("#pdd-dock-zip").addEventListener("click", () => downloadSelectedHosts(true));
      dock.querySelector("#pdd-dock-exit").addEventListener("click", () => setSelectMode(false));
    }

    const countEl = dock.querySelector("#pdd-dock-count");
    if (countEl) countEl.textContent = `${selectedHosts.size} selected`;
    dock.querySelector("#pdd-dock-dl").disabled = selectedHosts.size === 0;
    dock.querySelector("#pdd-dock-zip").disabled = selectedHosts.size === 0;
  }

  function toggleHostSelection(host, button) {
    const cb = host.querySelector(":scope > .pdd-select-check");
    if (selectedHosts.has(host)) {
      selectedHosts.delete(host);
      host.classList.remove("pdd-selected");
      if (cb) cb.classList.remove("checked");
    } else {
      const mediaInfo = hostToMediaMap.get(host);
      selectedHosts.set(host, { button, pinId: extractMediaId(mediaInfo?.el || host) });
      host.classList.add("pdd-selected");
      if (cb) cb.classList.add("checked");
    }
    updateSelectDock();
  }

  function setSelectMode(active) {
    selectModeActive = Boolean(active);
    document.documentElement.classList.toggle("pdd-select-mode", selectModeActive);
    if (!selectModeActive) {
      for (const host of selectedHosts.keys()) {
        host.classList.remove("pdd-selected");
        host.querySelector(":scope > .pdd-select-check")?.classList.remove("checked");
      }
      selectedHosts.clear();
    } else {
      scanMedia();
    }
    updateSelectDock();
  }

  async function downloadSelectedHosts(asZip) {
    const entries = Array.from(selectedHosts.keys());
    if (entries.length === 0) return;

    showToast(`Preparing ${entries.length} selected items...`);
    const allItems = [];
    for (const host of entries) {
      try {
        const payloads = await resolvePayloadsForHost(host);
        allItems.push(...payloads);
      } catch (_) {}
    }

    if (allItems.length === 0) {
      showToast("Could not resolve selected items.", true);
      return;
    }

    const res = await chrome.runtime.sendMessage({
      type: "PDD_ENQUEUE_BATCH",
      payload: {
        items: allItems,
        asZip,
        zipName: getSmartBoardFolder() || `${PLATFORM}_selected`,
      },
    });

    if (res?.ok) {
      if (res.skippedAll) {
        showToast("All selected items were already downloaded!");
      } else {
        showToast(asZip ? `Creating ZIP for ${res.queued} items...` : `Queued ${res.queued} items!`);
      }
      setSelectMode(false);
    } else {
      showToast(res?.error || "Batch download failed", true);
    }
  }

  // Auto-Scroll Board / Profile Collector
  function showAutoScrollHud(collectedCount) {
    let hud = document.getElementById("pdd-autoscroll-hud");
    if (!autoScrollState.active) {
      hud?.remove();
      return;
    }
    if (!hud) {
      hud = document.createElement("div");
      hud.id = "pdd-autoscroll-hud";
      hud.innerHTML = `
        <span id="pdd-hud-text">Auto-Scrolling: 0 collected</span>
        <button type="button" id="pdd-hud-stop">Stop &amp; Download</button>
      `;
      document.body.appendChild(hud);
      hud.querySelector("#pdd-hud-stop").addEventListener("click", () => {
        autoScrollState.stopRequested = true;
      });
    }
    const textEl = hud.querySelector("#pdd-hud-text");
    if (textEl) textEl.textContent = `Auto-Scrolling: ${collectedCount} collected`;
  }

  async function runAutoScrollBoard({ maxItems = 50, asZip = false }) {
    if (autoScrollState.active) return { ok: false, error: "Auto-scroll already running." };
    autoScrollState = { active: true, stopRequested: false };

    const collected = new Map(); // key -> payload
    let stagnantRounds = 0;
    let lastScrollY = -1;

    showAutoScrollHud(0);

    try {
      while (!autoScrollState.stopRequested && collected.size < maxItems) {
        scanMedia();
        if (PLATFORM === "chatgpt") {
          const rows = findChatGptImageRows(document);
          for (const { rowEl, rowImgs } of rows) {
            if (autoScrollState.stopRequested || collected.size >= maxItems) break;
            const rowKey = rowEl.dataset.pddRowId || (rowEl.dataset.pddRowId = `r_${Date.now()}_${Math.random()}`);
            if (collected.has(rowKey)) continue;
            collected.set(rowKey, { __marker: true });
            try {
              const heading = rowEl.previousElementSibling?.textContent?.trim()?.slice(0, 40) || "";
              const rowItems = await collectRowPayloads(rowEl, rowImgs, heading);
              const valid = [];
              for (const p of rowItems) {
                if (collected.size >= maxItems) break;
                const key = p.pinId ? `${p.pinId}_${p.slideIndex || 0}` : `${Date.now()}_${Math.random()}`;
                if (!collected.has(key)) {
                  collected.set(key, p);
                  valid.push(p);
                }
              }
              if (!asZip && valid.length > 0) {
                chrome.runtime.sendMessage({ type: "PDD_ENQUEUE_BATCH", payload: { items: valid, asZip: false } });
              }
              showAutoScrollHud(Array.from(collected.values()).filter((v) => !v.__marker).length);
            } catch (_) {}
          }
        }

        const buttons = Array.from(document.querySelectorAll(".pdd-diamond-btn"));
        const batchChunk = [];

        for (const btn of buttons) {
          if (autoScrollState.stopRequested || collected.size >= maxItems) break;
          const host = btn.parentElement;
          if (!host) continue;
          const mediaInfo = hostToMediaMap.get(host);
          const id = extractMediaId(mediaInfo?.el || host);
          if (id && collected.has(id)) continue;

          try {
            const payloads = await resolvePayloadsForHost(host);
            for (const p of payloads) {
              const key = p.pinId ? `${p.pinId}_${p.slideIndex || 0}` : `${Date.now()}_${Math.random()}`;
              if (!collected.has(key)) {
                collected.set(key, p);
                batchChunk.push(p);
              }
            }
            showAutoScrollHud(Array.from(collected.values()).filter((v) => !v.__marker).length);
          } catch (_) {}
        }

        if (!asZip && batchChunk.length > 0) {
          chrome.runtime.sendMessage({ type: "PDD_ENQUEUE_BATCH", payload: { items: batchChunk, asZip: false } });
        }

        if (collected.size >= maxItems || autoScrollState.stopRequested) break;

        const scrollBox =
          PLATFORM === "chatgpt"
            ? Array.from(document.querySelectorAll("main div")).find(
                (d) => d.scrollHeight > d.clientHeight + 100 && /(auto|scroll)/.test(getComputedStyle(d).overflowY)
              )
            : null;

        if (scrollBox) {
          scrollBox.scrollBy({ top: Math.round(scrollBox.clientHeight * 0.85), behavior: "smooth" });
        } else {
          window.scrollBy({ top: Math.round(window.innerHeight * 0.85), behavior: "smooth" });
        }
        await new Promise((r) => setTimeout(r, 900));

        const curScroll = scrollBox ? scrollBox.scrollTop : window.scrollY;
        if (Math.abs(curScroll - lastScrollY) < 10) {
          stagnantRounds++;
          if (stagnantRounds >= 3) break;
        } else {
          stagnantRounds = 0;
        }
        lastScrollY = curScroll;
      }
    } finally {
      autoScrollState.active = false;
      showAutoScrollHud(0);
    }

    const items = Array.from(collected.values()).filter((v) => !v.__marker).slice(0, maxItems);
    if (items.length === 0) {
      showToast("No downloadable items found while scrolling.", true);
      return { ok: false, error: "No items found." };
    }

    if (!asZip) {
      showToast(`Auto-Scroll complete: ${items.length} items queued!`);
      return { ok: true, queued: items.length };
    }

    const res = await chrome.runtime.sendMessage({
      type: "PDD_ENQUEUE_BATCH",
      payload: {
        items,
        asZip,
        zipName: getSmartBoardFolder() || `${PLATFORM}_board`,
      },
    });

    if (res?.ok) {
      showToast(
        res.skippedAll
          ? "All collected pins were already downloaded!"
          : asZip
          ? `Packing ${res.queued} items into ZIP...`
          : `Queued ${res.queued} items for download!`
      );
    }
    return res;
  }

  function shouldIgnoreMediaElement(el) {
    if (!el || !el.isConnected) return true;
    if (el.closest(".pdd-diamond-btn, #pdd-toast, #pdd-select-dock, #pdd-autoscroll-hud")) return true;
    if (el.closest('header, nav, [role="banner"], [data-test-id="header"], [data-test-id="search-box"]')) {
      return true;
    }

    const rect = el.getBoundingClientRect();

    if (PLATFORM === "youtube") {
      if (el.tagName !== "VIDEO") return true;
      if (rect.width < 180 || rect.height < 140) return true;
      return false;
    }

    if (PLATFORM === "chatgpt") {
      if (el.tagName !== "IMG") return true;
      if (rect.width < 80 || rect.height < 80) return true;
      const src = el.currentSrc || el.getAttribute("src") || "";
      if (!src || src.startsWith("data:image/svg")) return true;
      const alt = el.getAttribute("alt") || "";
      if (/^(user|avatar|profile)$/i.test(alt.trim())) return true;
      return false;
    }

    if (PLATFORM === "google") {
      if (el.tagName !== "IMG") return true;
      if (rect.width < 95 || rect.height < 95) return true;
      const src = el.currentSrc || el.getAttribute("src") || "";
      if (!src || src.startsWith("data:image/svg")) return true;
      if (el.closest('form[role="search"], [role="navigation"], #top_nav, #searchform')) return true;
      return false;
    }

    if (PLATFORM === "instagram") {
      if (rect.width < 140 || rect.height < 140) return true;
      if (el.tagName === "IMG") {
        const alt = el.getAttribute("alt") || "";
        if (/profile picture/i.test(alt)) return true;
        const src = el.currentSrc || el.getAttribute("src") || "";
        if (!src || (!src.includes("cdninstagram") && !src.includes("fbcdn"))) return true;
        const article = el.closest("article");
        if (article && article.querySelector("video") && rect.width < 300) return true;
      }
      return false;
    }

    // Pinterest
    if (
      el.closest(
        '[data-test-id="user-avatar"], [data-test-id="creator-profile-image"], [data-test-id="board-rep-avatar"]'
      )
    ) {
      return true;
    }
    if (rect.width < 95 || rect.height < 95) return true;

    if (el.tagName === "IMG") {
      const src = el.currentSrc || el.getAttribute("src") || "";
      if (!src || (!src.includes("pinimg.com") && !src.startsWith("data:image"))) return true;
      if (el.complete && el.naturalWidth > 0 && (el.naturalWidth < 110 || el.naturalHeight < 110)) return true;
      const pinVisual = el.closest('[data-test-id="pin-visual-wrapper"], [data-test-id="pin"]');
      if (pinVisual && pinVisual.querySelector("video")) {
        const vid = pinVisual.querySelector("video");
        const vRect = vid.getBoundingClientRect();
        if (vRect.width >= 95 && vRect.height >= 95) return true;
      }
    }

    return false;
  }

  function findButtonHost(mediaEl) {
    if (PLATFORM === "youtube") {
      return mediaEl.closest(".html5-video-player, ytd-reel-video-renderer") || mediaEl.parentElement;
    }

    if (PLATFORM === "instagram") {
      return mediaEl.closest('div[role="presentation"], article') || mediaEl.parentElement;
    }

    if (PLATFORM === "chatgpt") {
      let host = mediaEl.parentElement;
      while (host && host !== document.body && (host.tagName === "BUTTON" || host.tagName === "A")) {
        host = host.parentElement;
      }
      // If mediaEl is inside a div inside a button, walk past the enclosing button too
      const enclosingBtn = host?.closest("button, a");
      if (enclosingBtn && enclosingBtn.parentElement && enclosingBtn.parentElement !== document.body) {
        host = enclosingBtn.parentElement;
      }
      return host || mediaEl.parentElement;
    }

    if (PLATFORM === "google") {
      const card = mediaEl.closest('[data-tbnid], [data-ri], [jsname="dTDiAc"], [jsname="figiqf"]');
      if (card && card.tagName !== "A") return card;
      return mediaEl.parentElement?.tagName === "A" ? mediaEl.parentElement.parentElement : mediaEl.parentElement;
    }

    const mediaRect = mediaEl.getBoundingClientRect();
    const pinWrapper = mediaEl.closest('[data-test-id="pinWrapper"]');
    if (pinWrapper && pinWrapper.tagName !== "A") {
      const wRect = pinWrapper.getBoundingClientRect();
      if (wRect.height > 0 && wRect.height <= mediaRect.height + 56) {
        return pinWrapper;
      }
    }

    const preferred = mediaEl.closest(
      '[data-test-id="pin-visual-wrapper"], [data-test-id="closeup-image"], [data-test-id="pin-closeup-image"], [data-test-id="story-pin-image"], [data-test-id="pin-video"]'
    );
    if (preferred && preferred.tagName !== "A") return preferred;

    let candidate = mediaEl.parentElement;
    for (let i = 0; i < 3 && candidate && candidate !== document.body; i++) {
      if (candidate.tagName !== "A") {
        const cRect = candidate.getBoundingClientRect();
        if (
          cRect.width >= mediaRect.width - 4 &&
          cRect.height >= mediaRect.height - 4 &&
          cRect.width <= mediaRect.width + 48 &&
          cRect.height <= mediaRect.height + 48
        ) {
          return candidate;
        }
      }
      candidate = candidate.parentElement;
    }

    return mediaEl.parentElement;
  }

  function attachDownloadButton(mediaEl) {
    if (shouldIgnoreMediaElement(mediaEl)) return;
    const host = findButtonHost(mediaEl);
    if (!host || host === document.body || host === document.documentElement) return;

    const mediaType = mediaEl.tagName === "VIDEO" ? "video" : "image";
    hostToMediaMap.set(host, { type: mediaType, el: mediaEl });

    const pinId = extractMediaId(mediaEl);
    const isSaved = Boolean(pinId && downloadedIdSet.has(`${PLATFORM}:${pinId}`));

    const existingBtn = host.querySelector(":scope > .pdd-diamond-btn");
    if (existingBtn) {
      existingBtn.dataset.pddMedia = mediaType;
      existingBtn.dataset.pddSaved = isSaved ? "1" : "0";
      existingBtn.classList.toggle("pdd-already-saved", isSaved);
      return;
    }

    const computedPos = window.getComputedStyle(host).position;
    if (computedPos === "static") {
      host.style.position = "relative";
    }
    host.classList.add("pdd-host");

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "pdd-diamond-btn";
    btn.dataset.pddMedia = mediaType;
    btn.dataset.pddSaved = isSaved ? "1" : "0";
    btn.classList.toggle("pdd-already-saved", isSaved);
    btn.title = "Instant Download";
    btn.setAttribute("aria-label", "Download media");
    setButtonState(btn, "idle");

    const checkBtn = document.createElement("button");
    checkBtn.type = "button";
    checkBtn.className = "pdd-select-check";
    checkBtn.setAttribute("aria-label", "Select item for batch download");
    checkBtn.innerHTML = CHECK_ICON_SVG;

    const blockEvents = ["pointerdown", "pointerup", "mousedown", "mouseup", "touchstart", "touchend"];
    for (const target of [btn, checkBtn]) {
      for (const evtName of blockEvents) {
        target.addEventListener(
          evtName,
          (e) => {
            e.stopPropagation();
            e.stopImmediatePropagation();
            if (evtName === "pointerdown" || evtName === "mousedown") {
              e.preventDefault();
            }
          },
          { capture: true }
        );
      }
    }

    btn.addEventListener("click", (e) => handleButtonClick(e, btn, host), { capture: true });
    checkBtn.addEventListener(
      "click",
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        toggleHostSelection(host, btn);
      },
      { capture: true }
    );

    host.appendChild(btn);
    host.appendChild(checkBtn);

    if (PLATFORM === "youtube" && !host.querySelector(":scope > .pdd-yt-extras")) {
      const extras = document.createElement("div");
      extras.className = "pdd-yt-extras";

      const mp3Btn = document.createElement("button");
      mp3Btn.type = "button";
      mp3Btn.className = "pdd-yt-pill";
      mp3Btn.textContent = "MP3";
      mp3Btn.title = "Download Audio (MP3)";

      const thumbBtn = document.createElement("button");
      thumbBtn.type = "button";
      thumbBtn.className = "pdd-yt-pill";
      thumbBtn.textContent = "Thumb";
      thumbBtn.title = "Download 4K Thumbnail";

      for (const extra of [mp3Btn, thumbBtn]) {
        for (const evtName of blockEvents) {
          extra.addEventListener(
            evtName,
            (e) => {
              e.stopPropagation();
              e.stopImmediatePropagation();
            },
            { capture: true }
          );
        }
      }

      mp3Btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        executeYoutubeAction(btn, host, "mp3");
      }, { capture: true });

      thumbBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        executeYoutubeAction(btn, host, "thumbnail");
      }, { capture: true });

      extras.appendChild(mp3Btn);
      extras.appendChild(thumbBtn);
      host.appendChild(extras);
    }

    host.addEventListener("pointerenter", () => {
      lastHoveredHost = host;
      if (PLATFORM === "chatgpt" && SETTINGS.chatgptCursorDownload) {
        const mediaId = extractMediaId(mediaEl);
        const key = mediaId ? `${PLATFORM}:${mediaId}` : "";
        if (key && (downloadedIdSet.has(key) || autoSaveLiveSeen.has(key))) return;
        const t = setTimeout(() => {
          if (!host.isConnected || !host.matches(":hover")) return;
          if (key) autoSaveLiveSeen.add(key);
          executeDownloadForHost(btn, host, false);
        }, 350);
        hoverDlTimers.set(host, t);
      }
    }, { passive: true });

    host.addEventListener("pointerleave", () => {
      const t = hoverDlTimers.get(host);
      if (t) {
        clearTimeout(t);
        hoverDlTimers.delete(host);
      }
    }, { passive: true });

    if (PLATFORM === "chatgpt" && SETTINGS.chatgptAutoSaveLive) {
      const tryLiveAutoSave = () => {
        if (!SETTINGS.chatgptAutoSaveLive) return;
        const mediaId = extractMediaId(mediaEl);
        const key = mediaId ? `${PLATFORM}:${mediaId}` : "";
        if (key && (downloadedIdSet.has(key) || autoSaveLiveSeen.has(key))) return;
        if (mediaEl.tagName === "IMG" && mediaEl.complete && mediaEl.naturalWidth >= 100) {
          if (key) autoSaveLiveSeen.add(key);
          executeDownloadForHost(btn, host, true);
        }
      };
      if (mediaEl.complete) {
        setTimeout(tryLiveAutoSave, 250);
      } else {
        mediaEl.addEventListener("load", tryLiveAutoSave, { once: true });
      }
    }

    if (SETTINGS.viewAsDownload && viewDlObserver) {
      viewDlObserver.observe(host);
    }
  }

  let galleryCollectStop = false;

  function findChatGptGalleryTrigger(rowEl) {
    // Look for the card/button with a numeric count badge like "22" or last clickable card
    const btns = Array.from(rowEl.querySelectorAll('button, [role="button"]')).filter(
      (b) => !b.closest(".pdd-diamond-btn, .pdd-select-check, .pdd-row-bar")
    );
    for (const b of btns) {
      const txt = b.textContent?.trim();
      if (txt && /^\d{1,3}$/.test(txt)) {
        return { el: b, count: parseInt(txt, 10) };
      }
      const badge = Array.from(b.querySelectorAll("div, span")).find((el) => /^\d{1,3}$/.test(el.textContent?.trim() || ""));
      if (badge) {
        return { el: b, count: parseInt(badge.textContent.trim(), 10) };
      }
    }
    return null;
  }

  async function collectChatGptGalleryImages(triggerEl) {
    galleryCollectStop = false;
    triggerEl.click();

    let dialog = null;
    for (let i = 0; i < 20; i++) {
      dialog = document.querySelector('div[role="dialog"]');
      if (dialog && dialog.querySelector("img")) break;
      await new Promise((r) => setTimeout(r, 120));
    }
    if (!dialog) return [];

    const collected = [];
    const seen = new Set();

    const getDialogImgSrc = () => {
      const imgs = Array.from(dialog.querySelectorAll("img")).filter((im) => {
        const r = im.getBoundingClientRect();
        return r.width >= 150 && r.height >= 150 && !im.src.startsWith("data:image/svg");
      });
      imgs.sort((a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width);
      return imgs[0]?.currentSrc || imgs[0]?.src || "";
    };

    const getTotalFromDialog = () => {
      const m = dialog.textContent?.match(/\b\d+\s+of\s+(\d+)\b/i);
      return m ? parseInt(m[1], 10) : 0;
    };

    const findNextButton = () => {
      const btns = Array.from(dialog.querySelectorAll("button"));
      return (
        btns.find((b) => /next/i.test(b.getAttribute("aria-label") || "")) ||
        btns.find((b) => {
          const r = b.getBoundingClientRect();
          return r.left > window.innerWidth * 0.7 && r.top > window.innerHeight * 0.25 && r.top < window.innerHeight * 0.75;
        })
      );
    };

    const findCloseButton = () => {
      const btns = Array.from(dialog.querySelectorAll("button"));
      return (
        btns.find((b) => /close/i.test(b.getAttribute("aria-label") || "")) ||
        btns.find((b) => {
          const r = b.getBoundingClientRect();
          return r.right > window.innerWidth - 90 && r.top < 90;
        })
      );
    };

    const total = getTotalFromDialog() || 25;
    let consecutiveSame = 0;

    for (let step = 0; step < total + 2 && !galleryCollectStop; step++) {
      const src = getDialogImgSrc();
      if (src && !seen.has(src)) {
        seen.add(src);
        collected.push(src);
        consecutiveSame = 0;
      } else {
        consecutiveSame++;
      }

      if (collected.length >= total || consecutiveSame >= 3) break;

      const nextBtn = findNextButton();
      if (!nextBtn || nextBtn.disabled) break;
      nextBtn.click();
      await new Promise((r) => setTimeout(r, 220));
    }

    const closeBtn = findCloseButton();
    if (closeBtn) closeBtn.click();
    else document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true }));
    await new Promise((r) => setTimeout(r, 150));

    return collected;
  }

  function findChatGptImageRows(reply) {
    const imgs = Array.from(reply.querySelectorAll("img")).filter((im) => !shouldIgnoreMediaElement(im));
    const rowMap = new Map(); // rowEl -> imgs[]
    for (const im of imgs) {
      let cur = im.parentElement;
      let chosen = null;
      for (let i = 0; i < 6 && cur && cur !== reply; i++) {
        const count = Array.from(cur.querySelectorAll("img")).filter((x) => !shouldIgnoreMediaElement(x)).length;
        if (count >= 2 && count <= 8) {
          chosen = cur;
        }
        cur = cur.parentElement;
      }
      if (chosen) {
        if (!rowMap.has(chosen)) rowMap.set(chosen, []);
        rowMap.get(chosen).push(im);
      }
    }
    return Array.from(rowMap.entries()).map(([rowEl, rowImgs]) => ({ rowEl, rowImgs }));
  }

  async function collectRowPayloads(rowEl, rowImgs, rowTitle) {
    const sub = getSmartBoardFolder() || "ChatGPT";
    const gallery = findChatGptGalleryTrigger(rowEl);
    let urls = [];

    if (gallery && gallery.count > rowImgs.length) {
      showToast(`Collecting ${gallery.count} images from row...`);
      urls = await collectChatGptGalleryImages(gallery.el);
    }

    if (urls.length === 0) {
      urls = rowImgs.map((im) => im.currentSrc || im.src).filter(Boolean);
    }

    return urls.map((u, idx) => ({
      candidates: [u],
      mediaType: "image",
      pinId: `gpt_${simpleHash(u.split("?")[0])}`,
      title: rowTitle || `row_${idx + 1}`,
      platform: "chatgpt",
      boardFolder: sub,
    }));
  }

  function attachChatGptReplyButtons() {
    if (PLATFORM !== "chatgpt") return;
    let replies = Array.from(document.querySelectorAll('[data-message-author-role="assistant"]'));
    if (replies.length === 0) {
      replies = Array.from(document.querySelectorAll('main article, [data-testid^="conversation-turn-"]')).filter((art) => {
        const dt = art.getAttribute("data-turn");
        if (dt === "user") return false;
        if (art.querySelector('[data-message-author-role="user"]')) return false;
        return true;
      });
    }
    for (const reply of replies) {
      const imgs = Array.from(reply.querySelectorAll("img")).filter((im) => !shouldIgnoreMediaElement(im));

      // 1. Per-Row "Download Row (N)" & "ZIP" controls
      const rows = findChatGptImageRows(reply);
      for (const { rowEl, rowImgs } of rows) {
        let rowBar = rowEl.nextElementSibling;
        if (!rowBar || !rowBar.classList.contains("pdd-row-bar")) {
          rowBar = document.createElement("div");
          rowBar.className = "pdd-row-bar";

          const dlRowBtn = document.createElement("button");
          dlRowBtn.type = "button";
          dlRowBtn.className = "pdd-row-btn";

          const zipRowBtn = document.createElement("button");
          zipRowBtn.type = "button";
          zipRowBtn.className = "pdd-row-zip-btn";
          zipRowBtn.textContent = "Row ZIP";

          const runRow = async (asZip) => {
            dlRowBtn.disabled = true;
            zipRowBtn.disabled = true;
            try {
              const heading = rowEl.previousElementSibling?.textContent?.trim()?.slice(0, 40) || "";
              const items = await collectRowPayloads(rowEl, rowImgs, heading);
              if (items.length > 0) {
                const res = await chrome.runtime.sendMessage({
                  type: "PDD_ENQUEUE_BATCH",
                  payload: { items, asZip, zipName: heading || "chatgpt_row" },
                });
                if (res?.ok) {
                  showToast(
                    res.skippedAll
                      ? "Row images already saved!"
                      : asZip
                      ? `Packing ${res.queued} images into ZIP...`
                      : `Queued ${res.queued} images!`
                  );
                }
              }
            } finally {
              dlRowBtn.disabled = false;
              zipRowBtn.disabled = false;
            }
          };

          dlRowBtn.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); runRow(false); });
          zipRowBtn.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); runRow(true); });

          rowBar.appendChild(dlRowBtn);
          rowBar.appendChild(zipRowBtn);
          rowEl.insertAdjacentElement("afterend", rowBar);
        }

        const gallery = findChatGptGalleryTrigger(rowEl);
        const countLabel = gallery ? gallery.count : rowImgs.length;
        const dlBtn = rowBar.querySelector(".pdd-row-btn");
        if (dlBtn && !dlBtn.disabled) {
          dlBtn.textContent = `Download Row (${countLabel})`;
        }
      }

      // 2. Bottom Reply Action Bar ("Download All Cards" + "ZIP All")
      let bar = reply.querySelector(":scope > .pdd-reply-save-wrap");
      if (imgs.length === 0) {
        bar?.remove();
        continue;
      }
      if (!bar) {
        bar = document.createElement("div");
        bar.className = "pdd-reply-save-wrap";

        const rBtn = document.createElement("button");
        rBtn.type = "button";
        rBtn.className = "pdd-reply-save-btn";

        const rZipBtn = document.createElement("button");
        rZipBtn.type = "button";
        rZipBtn.className = "pdd-reply-zip-btn";
        rZipBtn.textContent = "ZIP All";

        const runAllInReply = async (asZip) => {
          rBtn.disabled = true;
          rZipBtn.disabled = true;
          try {
            const currentRows = findChatGptImageRows(reply);
            let items = [];
            if (currentRows.length > 0) {
              for (const { rowEl, rowImgs } of currentRows) {
                const heading = rowEl.previousElementSibling?.textContent?.trim()?.slice(0, 40) || "";
                const rowItems = await collectRowPayloads(rowEl, rowImgs, heading);
                items.push(...rowItems);
              }
            } else {
              const currentImgs = Array.from(reply.querySelectorAll("img")).filter((im) => !shouldIgnoreMediaElement(im));
              for (const im of currentImgs) {
                const host = findButtonHost(im);
                if (!host) continue;
                try {
                  const payloads = await resolvePayloadsForHost(host);
                  items.push(...payloads);
                } catch (_) {}
              }
            }
            if (items.length > 0) {
              const res = await chrome.runtime.sendMessage({
                type: "PDD_ENQUEUE_BATCH",
                payload: { items, asZip, zipName: getSmartBoardFolder() || "chatgpt_all_cards" },
              });
              if (res?.ok) {
                showToast(
                  res.skippedAll
                    ? "All cards already saved!"
                    : asZip
                    ? `Packing ${res.queued} cards into ZIP...`
                    : `Queued ${res.queued} cards!`
                );
              }
            }
          } finally {
            rBtn.disabled = false;
            rZipBtn.disabled = false;
          }
        };

        rBtn.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); runAllInReply(false); });
        rZipBtn.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); runAllInReply(true); });

        bar.appendChild(rBtn);
        bar.appendChild(rZipBtn);
        reply.appendChild(bar);
      }

      const btnEl = bar.querySelector(".pdd-reply-save-btn");
      if (btnEl && !btnEl.disabled) {
        const totalEst = rows.reduce((sum, r) => {
          const g = findChatGptGalleryTrigger(r.rowEl);
          return sum + (g ? g.count : r.rowImgs.length);
        }, 0);
        const count = totalEst || imgs.length;
        btnEl.textContent = `Download All Cards (${count})`;
      }
    }
  }

  function scanMedia() {
    scanScheduled = false;
    if (!isPlatformActive()) return;

    const videos = document.querySelectorAll("video");
    for (const video of videos) {
      attachDownloadButton(video);
    }

    if (PLATFORM === "pinterest") {
      const images = document.querySelectorAll('img[src*="pinimg.com"], img[srcset*="pinimg.com"]');
      for (const img of images) attachDownloadButton(img);
    } else if (PLATFORM === "instagram") {
      const images = document.querySelectorAll('article img, main img, section img, div[role="dialog"] img');
      for (const img of images) attachDownloadButton(img);
    } else if (PLATFORM === "chatgpt") {
      const images = document.querySelectorAll('main img, article img, [data-message-author-role="assistant"] img, div[role="dialog"] img');
      for (const img of images) attachDownloadButton(img);
      attachChatGptReplyButtons();
    } else if (PLATFORM === "google") {
      const images = document.querySelectorAll('img');
      for (const img of images) attachDownloadButton(img);
    }
  }

  function scheduleScan() {
    if (scanScheduled) return;
    scanScheduled = true;
    requestAnimationFrame(() => {
      setTimeout(scanMedia, 70);
    });
  }

  function getVisibleTargets() {
    const buttons = Array.from(document.querySelectorAll(".pdd-diamond-btn"));
    const targets = [];
    const seenPins = new Set();

    for (const btn of buttons) {
      const host = btn.parentElement;
      if (!host) continue;
      const rect = host.getBoundingClientRect();
      if (rect.width < 95 || rect.height < 95) continue;
      if (rect.bottom < 0 || rect.top > window.innerHeight) continue;

      const mediaInfo = hostToMediaMap.get(host);
      const pinId = extractMediaId(mediaInfo?.el || host);
      if (pinId) {
        if (seenPins.has(pinId)) continue;
        seenPins.add(pinId);
      }
      targets.push({ btn, host });
    }
    return targets;
  }

  // View-as-Download (Auto-save everything that enters screen)
  let viewDlObserver = null;
  function updateViewDlHud() {
    let hud = document.getElementById("pdd-viewdl-hud");
    if (!SETTINGS.viewAsDownload) {
      hud?.remove();
      return;
    }
    if (!hud) {
      hud = document.createElement("div");
      hud.id = "pdd-viewdl-hud";
      hud.innerHTML = `
        <span class="pdd-viewdl-dot"></span>
        <span id="pdd-viewdl-text">View-as-Download ON (0)</span>
        <button type="button" id="pdd-viewdl-stop">Stop</button>
      `;
      document.body.appendChild(hud);
      hud.querySelector("#pdd-viewdl-stop").addEventListener("click", async () => {
        SETTINGS.viewAsDownload = false;
        await chrome.storage.local.set({ viewAsDownload: false });
        syncViewAsDownload();
      });
    }
    const txt = hud.querySelector("#pdd-viewdl-text");
    if (txt) txt.textContent = `View-as-Download ON (${viewDlCount} saved)`;
  }

  function syncViewAsDownload() {
    updateViewDlHud();
    if (!SETTINGS.viewAsDownload) {
      if (viewDlObserver) {
        viewDlObserver.disconnect();
        viewDlObserver = null;
      }
      return;
    }

    if (!viewDlObserver) {
      viewDlObserver = new IntersectionObserver(
        (entries) => {
          if (!SETTINGS.viewAsDownload) return;
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            const host = entry.target;
            const btn = host.querySelector(":scope > .pdd-diamond-btn");
            if (!btn) continue;
            const mediaInfo = hostToMediaMap.get(host);
            const pinId = extractMediaId(mediaInfo?.el || host);
            const key = pinId ? `${PLATFORM}:${pinId}` : "";
            if (key && (downloadedIdSet.has(key) || viewDlSeen.has(key))) continue;
            if (key) viewDlSeen.add(key);
            viewDlObserver.unobserve(host);

            executeDownloadForHost(btn, host, true).then((r) => {
              if (r?.ok) {
                viewDlCount++;
                updateViewDlHud();
              }
            });
          }
        },
        { threshold: 0.45 }
      );
    }

    for (const btn of document.querySelectorAll(".pdd-diamond-btn")) {
      if (btn.parentElement) viewDlObserver.observe(btn.parentElement);
    }
  }

  // Hover-to-Zoom Quick Preview Lightbox (Space key)
  function closeLightbox() {
    document.getElementById("pdd-lightbox")?.remove();
  }

  async function openLightboxForHost(host) {
    if (!host) return;
    closeLightbox();

    const mediaInfo = hostToMediaMap.get(host) || {};
    const imgEl = mediaInfo.el?.tagName === "IMG" ? mediaInfo.el : host.querySelector("img");
    const vidEl = mediaInfo.el?.tagName === "VIDEO" ? mediaInfo.el : host.querySelector("video");
    const btn = host.querySelector(":scope > .pdd-diamond-btn");

    const box = document.createElement("div");
    box.id = "pdd-lightbox";
    box.innerHTML = `
      <div class="pdd-lb-card">
        <div class="pdd-lb-media" id="pdd-lb-media"></div>
        <div class="pdd-lb-bar">
          <span class="pdd-lb-title">${escapeHtml(extractTitle(imgEl || vidEl, host) || "HD Preview")}</span>
          <div class="pdd-lb-actions">
            <button type="button" class="pdd-lb-copy" id="pdd-lb-copy">Copy</button>
            <button type="button" class="pdd-lb-dl" id="pdd-lb-dl">Download HD</button>
            <button type="button" class="pdd-lb-close" id="pdd-lb-close">Esc</button>
          </div>
        </div>
      </div>
    `;

    const mediaContainer = box.querySelector("#pdd-lb-media");
    if (vidEl && vidEl.currentSrc && !vidEl.currentSrc.startsWith("blob:")) {
      const v = document.createElement("video");
      v.src = vidEl.currentSrc;
      v.controls = true;
      v.autoplay = true;
      v.loop = true;
      mediaContainer.appendChild(v);
    } else if (imgEl) {
      const candidates = buildImageCandidates(imgEl, []);
      const im = document.createElement("img");
      im.src = candidates[0] || imgEl.currentSrc || imgEl.src;
      im.onerror = () => {
        im.src = imgEl.currentSrc || imgEl.src;
      };
      mediaContainer.appendChild(im);
    } else {
      return;
    }

    box.addEventListener("click", (e) => {
      if (e.target === box) closeLightbox();
    });
    box.querySelector("#pdd-lb-close").addEventListener("click", closeLightbox);
    box.querySelector("#pdd-lb-copy").addEventListener("click", async () => {
      const im = mediaContainer.querySelector("img");
      if (!im) {
        showToast("Copy works on images!", true);
        return;
      }
      try {
        const res = await fetch(im.src);
        const blob = await res.blob();
        const bmp = await createImageBitmap(blob);
        const canvas = document.createElement("canvas");
        canvas.width = bmp.width;
        canvas.height = bmp.height;
        canvas.getContext("2d").drawImage(bmp, 0, 0);
        bmp.close?.();
        const pngBlob = await new Promise((r) => canvas.toBlob(r, "image/png"));
        await navigator.clipboard.write([new ClipboardItem({ "image/png": pngBlob })]);
        showToast("Image copied to clipboard!");
      } catch (_) {
        showToast("Could not copy image (CORS restricted).", true);
      }
    });
    box.querySelector("#pdd-lb-dl").addEventListener("click", () => {
      if (btn) executeDownloadForHost(btn, host, false);
      closeLightbox();
    });

    document.body.appendChild(box);
  }

  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Escape" && document.getElementById("pdd-lightbox")) {
        e.preventDefault();
        closeLightbox();
        return;
      }
      if (e.code === "Space" && PLATFORM !== "youtube") {
        const active = document.activeElement;
        const isTyping =
          active &&
          (active.tagName === "INPUT" ||
            active.tagName === "TEXTAREA" ||
            active.tagName === "SELECT" ||
            active.isContentEditable);
        if (isTyping) return;
        if (document.getElementById("pdd-lightbox")) {
          e.preventDefault();
          closeLightbox();
          return;
        }
        if (lastHoveredHost && lastHoveredHost.isConnected && lastHoveredHost.matches(":hover")) {
          e.preventDefault();
          openLightboxForHost(lastHoveredHost);
        }
      }
    },
    { capture: true }
  );

  // ChatGPT Conversation Export (Markdown, TXT, User Prompts Only, Code ZIP, Print PDF)
  function domNodeToMarkdown(node) {
    if (!node) return "";
    if (node.nodeType === Node.TEXT_NODE) return node.textContent || "";
    if (node.nodeType !== Node.ELEMENT_NODE) return "";
    if (node.closest(".pdd-diamond-btn, .pdd-select-check, .pdd-reply-save-wrap")) return "";

    const tag = node.tagName.toLowerCase();
    if (tag === "pre") {
      const codeEl = node.querySelector("code");
      const cls = codeEl?.className || "";
      const langMatch = cls.match(/language-([a-zA-Z0-9_+-]+)/);
      const lang = langMatch ? langMatch[1] : "";
      const codeTxt = (codeEl || node).innerText || "";
      return `\n\`\`\`${lang}\n${codeTxt.trimEnd()}\n\`\`\`\n\n`;
    }
    if (tag === "code") {
      return `\`${node.textContent || ""}\``;
    }
    if (tag === "img") {
      const src = node.currentSrc || node.getAttribute("src") || "";
      if (!src || src.startsWith("data:image/svg")) return "";
      const alt = node.getAttribute("alt") || "image";
      return `\n![${alt}](${src})\n`;
    }
    if (tag === "a") {
      const href = node.getAttribute("href") || "";
      const txt = Array.from(node.childNodes).map(domNodeToMarkdown).join("").trim();
      if (href && /^https?:\/\//i.test(href)) return `[${txt || href}](${href})`;
      return txt;
    }
    if (/^h[1-6]$/.test(tag)) {
      const level = "#".repeat(Number(tag[1]));
      const txt = Array.from(node.childNodes).map(domNodeToMarkdown).join("").trim();
      return `\n${level} ${txt}\n\n`;
    }
    if (tag === "li") {
      const txt = Array.from(node.childNodes).map(domNodeToMarkdown).join("").trim();
      return `- ${txt}\n`;
    }
    if (tag === "p" || tag === "div" || tag === "blockquote") {
      const inner = Array.from(node.childNodes).map(domNodeToMarkdown).join("");
      if (!inner.trim()) return "";
      return tag === "blockquote" ? `\n> ${inner.trim()}\n\n` : `${inner}\n\n`;
    }
    if (tag === "br") return "\n";
    return Array.from(node.childNodes).map(domNodeToMarkdown).join("");
  }

  function extractChatGptConversation() {
    const rawTitle = document.title.replace(/\s*[-|]\s*ChatGPT.*$/i, "").trim() || "ChatGPT_Conversation";
    let turns = Array.from(document.querySelectorAll("[data-message-author-role]")).map((el) => ({
      el,
      role: el.getAttribute("data-message-author-role") || "assistant",
    }));

    if (turns.length === 0) {
      const articles = Array.from(document.querySelectorAll('main article, [data-testid^="conversation-turn-"]'));
      turns = articles.map((art, idx) => {
        const innerRole =
          art.getAttribute("data-turn") ||
          art.querySelector("[data-message-author-role]")?.getAttribute("data-message-author-role") ||
          (/^you said/i.test(art.textContent?.trim() || "")
            ? "user"
            : /^chatgpt said/i.test(art.textContent?.trim() || "")
            ? "assistant"
            : idx % 2 === 0
            ? "user"
            : "assistant");
        return { el: art, role: innerRole };
      });
    }

    if (turns.length === 0) {
      const blocks = Array.from(document.querySelectorAll("main .markdown, main .prose"));
      turns = blocks.map((el) => ({ el, role: "assistant" }));
    }

    const messages = [];
    const codeBlocks = [];
    const sourceLinks = new Set();

    const EXT_MAP = {
      python: "py", py: "py", javascript: "js", js: "js", typescript: "ts", ts: "ts",
      html: "html", css: "css", json: "json", bash: "sh", sh: "sh", zsh: "sh",
      sql: "sql", yaml: "yml", yml: "yml", markdown: "md", md: "md", jsx: "jsx", tsx: "tsx",
    };

    for (const { el: turn, role } of turns) {
      if (role !== "user" && role !== "assistant") continue;

      const md = domNodeToMarkdown(turn).replace(/\n{3,}/g, "\n\n").trim();
      const imgs = Array.from(turn.querySelectorAll("img"))
        .filter((im) => !shouldIgnoreMediaElement(im))
        .map((im) => im.currentSrc || im.src)
        .filter(Boolean);

      for (const a of turn.querySelectorAll('a[href^="http"]')) {
        const href = a.getAttribute("href");
        if (href && !href.includes("chatgpt.com") && !href.includes("openai.com")) {
          sourceLinks.add(href);
        }
      }

      for (const pre of turn.querySelectorAll("pre")) {
        const codeEl = pre.querySelector("code");
        const cls = codeEl?.className || "";
        const langMatch = cls.match(/language-([a-zA-Z0-9_+-]+)/);
        const lang = langMatch ? langMatch[1].toLowerCase() : "txt";
        const ext = EXT_MAP[lang] || "txt";
        const content = (codeEl || pre).innerText || "";
        if (content.trim()) {
          codeBlocks.push({
            name: `snippet_${codeBlocks.length + 1}.${ext}`,
            content,
          });
        }
      }

      if (md || imgs.length > 0) {
        messages.push({ role, markdown: md, images: imgs, html: turn.innerHTML });
      }
    }

    return {
      title: rawTitle,
      messages,
      codeBlocks,
      sourceLinks: Array.from(sourceLinks),
    };
  }

  async function handleChatGptExport(format) {
    if (PLATFORM !== "chatgpt") {
      throw new Error("Open a ChatGPT conversation first.");
    }
    const data = extractChatGptConversation();
    if (data.messages.length === 0) {
      throw new Error("No chat messages found on this page.");
    }

    const safeBase = data.title.replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 48) || "ChatGPT_Chat";
    const sub = getSmartBoardFolder() || "ChatGPT";

    if (format === "user_only" || format === "user_md") {
      const userMsgs = data.messages.filter((m) => m.role === "user");
      if (userMsgs.length === 0) throw new Error("No user prompts found.");
      const ext = format === "user_md" ? "md" : "txt";
      const text = userMsgs
        .map((m, i) => `### Prompt ${i + 1}\n\n${m.markdown}`)
        .join("\n\n---\n\n");
      return chrome.runtime.sendMessage({
        type: "PDD_EXPORT_TEXT_FILE",
        filename: `${safeBase}_user_prompts.${ext}`,
        mimeType: ext === "md" ? "text/markdown" : "text/plain",
        subfolder: sub,
        content: `# ${data.title} — User Prompts\n\n${text}\n`,
      });
    }

    if (format === "code_zip") {
      return chrome.runtime.sendMessage({
        type: "PDD_EXPORT_ZIP_TEXTS",
        files: data.codeBlocks,
        zipName: `${safeBase}_code`,
        subfolder: sub,
      });
    }

    if (format === "md" || format === "txt") {
      const body = data.messages
        .map((m) => `## ${m.role === "user" ? "User" : "ChatGPT"}\n\n${m.markdown}`)
        .join("\n\n---\n\n");
      const refs =
        data.sourceLinks.length > 0
          ? `\n\n---\n\n## Reference Sources\n\n${data.sourceLinks.map((u) => `- ${u}`).join("\n")}\n`
          : "";
      const fullContent = `# ${data.title}\n\n${body}${refs}`;
      return chrome.runtime.sendMessage({
        type: "PDD_EXPORT_TEXT_FILE",
        filename: `${safeBase}.${format}`,
        mimeType: format === "md" ? "text/markdown" : "text/plain",
        subfolder: sub,
        content: fullContent,
      });
    }

    if (format === "pdf") {
      const blocksHtml = data.messages
        .map((m) => {
          const isUser = m.role === "user";
          const imgsHtml = m.images
            .map((src) => `<img src="${escapeHtml(src)}" style="max-width:100%; border-radius:10px; margin:10px 0;" />`)
            .join("");
          return `
            <div class="msg ${isUser ? "user" : "assistant"}">
              <div class="role">${isUser ? "User" : "ChatGPT"}</div>
              <pre class="body">${escapeHtml(m.markdown)}</pre>
              ${imgsHtml}
            </div>
          `;
        })
        .join("");

      const refsHtml =
        data.sourceLinks.length > 0
          ? `<div class="refs"><h3>Reference Sources</h3><ul>${data.sourceLinks
              .map((u) => `<li><a href="${escapeHtml(u)}">${escapeHtml(u)}</a></li>`)
              .join("")}</ul></div>`
          : "";

      const html = `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>${escapeHtml(data.title)}</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif; max-width: 820px; margin: 32px auto; padding: 0 20px; color: #1d1d1f; line-height: 1.55; }
          h1 { font-size: 22px; margin-bottom: 4px; }
          .meta { font-size: 12px; color: #6e6e73; margin-bottom: 24px; }
          .msg { padding: 14px 18px; border-radius: 14px; margin-bottom: 14px; border: 1px solid #e5e5ea; page-break-inside: avoid; }
          .msg.user { background: #f5f5f7; }
          .msg.assistant { background: #ffffff; }
          .role { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #007aff; margin-bottom: 6px; }
          .body { white-space: pre-wrap; font-family: inherit; font-size: 13.5px; margin: 0; }
          .refs { margin-top: 24px; font-size: 12px; }
          @media print { body { margin: 12mm; } }
        </style></head><body>
        <h1>${escapeHtml(data.title)}</h1>
        <div class="meta">Exported by KERN • Everything. Organized.</div>
        ${blocksHtml}${refsHtml}
        <script>window.onload = () => setTimeout(() => window.print(), 400);</script>
        </body></html>`;

      return chrome.runtime.sendMessage({ type: "PDD_OPEN_PRINT_HTML", html });
    }

    throw new Error("Unsupported export format.");
  }

  // ChatGPT Auto-Send (Storyboard Next Automation)
  function updateAutoSendHud() {
    let hud = document.getElementById("pdd-autosend-hud");
    if (!autoSendState.active) {
      hud?.remove();
      return;
    }
    if (!hud) {
      hud = document.createElement("div");
      hud.id = "pdd-autosend-hud";
      hud.innerHTML = `
        <span class="pdd-viewdl-dot"></span>
        <span id="pdd-autosend-text">Auto-Send: 0 / ${autoSendState.max}</span>
        <button type="button" id="pdd-autosend-stop">Stop</button>
      `;
      document.body.appendChild(hud);
      hud.querySelector("#pdd-autosend-stop").addEventListener("click", () => {
        autoSendState.stopRequested = true;
      });
    }
    const txt = hud.querySelector("#pdd-autosend-text");
    if (txt) {
      txt.textContent = `Auto-Send: ${autoSendState.sent} / ${autoSendState.max} (waiting for reply...)`;
    }
  }

  function isChatGptGenerating() {
    if (document.querySelector('button[data-testid="stop-button"], button[aria-label*="Stop generating" i], button[aria-label*="Stop streaming" i]')) {
      return true;
    }
    if (document.querySelector('[data-testid*="image-gen-loading"], .result-streaming')) {
      return true;
    }
    return false;
  }

  function sendChatGptPrompt(text) {
    const editor =
      document.querySelector("#prompt-textarea") ||
      document.querySelector('div[contenteditable="true"][role="textbox"]') ||
      document.querySelector("textarea");
    if (!editor) return false;

    editor.focus();
    if (editor.tagName === "TEXTAREA") {
      editor.value = text;
      editor.dispatchEvent(new Event("input", { bubbles: true }));
    } else {
      editor.textContent = text;
      editor.dispatchEvent(new InputEvent("input", { bubbles: true, data: text, inputType: "insertText" }));
    }

    setTimeout(() => {
      const sendBtn =
        document.querySelector('button[data-testid="send-button"]') ||
        document.querySelector('button[aria-label*="Send prompt" i]');
      if (sendBtn && !sendBtn.disabled) {
        sendBtn.click();
      } else {
        editor.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, bubbles: true })
        );
      }
    }, 280);
    return true;
  }

  async function runChatGptAutoSend({ promptText = "Next", maxTurns = 10, prompts = null }) {
    if (PLATFORM !== "chatgpt") return { ok: false, error: "Open ChatGPT first." };
    if (autoSendState.active) return { ok: false, error: "Auto-Send already running." };

    const useQueue = Array.isArray(prompts) && prompts.length > 0;
    const queue = useQueue
      ? prompts.map((p, idx) => ({ id: idx + 1, text: String(p), status: "pending" }))
      : Array.from({ length: maxTurns }, (_, idx) => ({ id: idx + 1, text: promptText, status: "pending" }));

    autoSendState = { active: true, stopRequested: false, sent: 0, max: queue.length };
    await chrome.storage.local.set({ autoSendQueue: queue });
    updateAutoSendHud();

    try {
      let lastAssistantCount = document.querySelectorAll('[data-message-author-role="assistant"], article').length;

      for (let i = 0; i < queue.length && !autoSendState.stopRequested; i++) {
        // Wait until ChatGPT is completely idle for 2.4s
        let idleTicks = 0;
        while (!autoSendState.stopRequested) {
          if (isChatGptGenerating()) idleTicks = 0;
          else idleTicks++;
          if (idleTicks >= 4) break;
          await new Promise((r) => setTimeout(r, 600));
        }

        if (autoSendState.stopRequested) break;

        queue[i].status = "active";
        await chrome.storage.local.set({ autoSendQueue: queue });

        const ok = sendChatGptPrompt(queue[i].text);
        if (!ok) {
          showToast("ChatGPT input box not found.", true);
          break;
        }

        autoSendState.sent++;
        updateAutoSendHud();

        // Wait for generation to start & finish
        await new Promise((r) => setTimeout(r, 2200));
        let waitStart = 0;
        while (!autoSendState.stopRequested && waitStart < 30) {
          const curCount = document.querySelectorAll('[data-message-author-role="assistant"], article').length;
          if (isChatGptGenerating() || curCount > lastAssistantCount) {
            lastAssistantCount = curCount;
            break;
          }
          waitStart++;
          await new Promise((r) => setTimeout(r, 500));
        }

        // Wait for this turn's generation to finish before marking done
        let doneTicks = 0;
        while (!autoSendState.stopRequested) {
          if (isChatGptGenerating()) doneTicks = 0;
          else doneTicks++;
          if (doneTicks >= 3) break;
          await new Promise((r) => setTimeout(r, 600));
        }

        queue[i].status = "done";
        await chrome.storage.local.set({ autoSendQueue: queue });
      }
    } finally {
      const totalSent = autoSendState.sent;
      autoSendState.active = false;
      updateAutoSendHud();
      showToast(`Auto-Send finished (${totalSent} sent).`);
    }

    return { ok: true, sent: autoSendState.sent };
  }

  // Media List Inspector cache for popup
  let lastScannedHosts = [];

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || typeof message !== "object") return false;

    if (message.type === "PDD_COUNT_VISIBLE") {
      scanMedia();
      const targets = getVisibleTargets();
      sendResponse({
        ok: true,
        count: targets.length,
        platform: PLATFORM,
        selectMode: selectModeActive,
        autoScrolling: autoScrollState.active,
        autoSending: autoSendState.active,
        viewAsDownload: Boolean(SETTINGS.viewAsDownload),
      });
      return false;
    }

    if (message.type === "PDD_CHATGPT_EXPORT") {
      handleChatGptExport(message.format)
        .then((res) => sendResponse(res))
        .catch((err) => sendResponse({ ok: false, error: err?.message || String(err) }));
      return true;
    }

    if (message.type === "PDD_CHATGPT_AUTOSEND_START") {
      runChatGptAutoSend({
        promptText: message.promptText || "Next",
        maxTurns: Number(message.maxTurns) || 10,
        prompts: Array.isArray(message.prompts) ? message.prompts : null,
      }).then((res) => sendResponse(res));
      return true;
    }

    if (message.type === "PDD_CHATGPT_AUTOSEND_STOP") {
      autoSendState.stopRequested = true;
      sendResponse({ ok: true });
      return false;
    }

    if (message.type === "PDD_LIST_MEDIA") {
      scanMedia();
      const buttons = Array.from(document.querySelectorAll(".pdd-diamond-btn"));
      lastScannedHosts = [];
      const list = [];
      const seen = new Set();

      for (const btn of buttons) {
        const host = btn.parentElement;
        if (!host) continue;
        const mediaInfo = hostToMediaMap.get(host) || {};
        const el = mediaInfo.el;
        const pinId = extractMediaId(el || host);
        if (pinId && seen.has(pinId)) continue;
        if (pinId) seen.add(pinId);

        const isVid = looksLikeVideoPin(host, el);
        const img = host.querySelector("img");
        const thumbUrl = img?.currentSrc || img?.src || "";
        const title = extractTitle(el, host) || (pinId ? `${PLATFORM}_${pinId}` : `Item ${list.length + 1}`);
        const idx = lastScannedHosts.length;
        lastScannedHosts.push(host);

        list.push({
          index: idx,
          pinId,
          mediaType: isVid ? "video" : "image",
          title: title.slice(0, 48),
          thumbUrl,
          alreadySaved: Boolean(pinId && downloadedIdSet.has(`${PLATFORM}:${pinId}`)),
        });
      }
      sendResponse({ ok: true, items: list, platform: PLATFORM });
      return false;
    }

    if (message.type === "PDD_DOWNLOAD_BY_INDICES") {
      const indices = Array.isArray(message.indices) ? message.indices : [];
      const asZip = Boolean(message.asZip);
      (async () => {
        const payloads = [];
        for (const idx of indices) {
          const host = lastScannedHosts[idx];
          if (!host || !host.isConnected) continue;
          try {
            const p = await resolvePayloadsForHost(host);
            payloads.push(...p);
          } catch (_) {}
        }
        if (payloads.length === 0) {
          sendResponse({ ok: false, error: "Could not resolve selected media items." });
          return;
        }
        const res = await chrome.runtime.sendMessage({
          type: "PDD_ENQUEUE_BATCH",
          payload: {
            items: payloads,
            asZip,
            zipName: getSmartBoardFolder() || `${PLATFORM}_list`,
          },
        });
        sendResponse(res);
      })();
      return true;
    }

    if (message.type === "PDD_TOGGLE_VIEW_DOWNLOAD") {
      const next = message.active !== undefined ? Boolean(message.active) : !SETTINGS.viewAsDownload;
      SETTINGS.viewAsDownload = next;
      chrome.storage.local.set({ viewAsDownload: next }).then(() => {
        syncViewAsDownload();
        sendResponse({ ok: true, viewAsDownload: next });
      });
      return true;
    }

    if (message.type === "PDD_BATCH_DOWNLOAD") {
      scanMedia();

      (async () => {
        const items = [];
        if (PLATFORM === "chatgpt") {
          const rows = findChatGptImageRows(document);
          if (rows.length > 0) {
            for (const { rowEl, rowImgs } of rows) {
              const heading = rowEl.previousElementSibling?.textContent?.trim()?.slice(0, 40) || "";
              const rowItems = await collectRowPayloads(rowEl, rowImgs, heading);
              items.push(...rowItems);
            }
          }
        }

        if (items.length === 0) {
          const targets = getVisibleTargets();
          if (targets.length === 0) {
            sendResponse({ ok: false, error: "No visible media found on screen." });
            return;
          }
          for (const { host } of targets) {
            try {
              const payloads = await resolvePayloadsForHost(host);
              items.push(...payloads);
            } catch (_) {}
          }
        }

        if (items.length === 0) {
          sendResponse({ ok: false, error: "Could not resolve visible items." });
          return;
        }
        const res = await chrome.runtime.sendMessage({
          type: "PDD_ENQUEUE_BATCH",
          payload: {
            items,
            asZip: Boolean(message.asZip),
            zipName: getSmartBoardFolder() || `${PLATFORM}_visible`,
          },
        });
        if (res?.ok) {
          showToast(
            res.skippedAll
              ? "All visible items were already downloaded!"
              : message.asZip
              ? `Packing ${res.queued} items into ZIP...`
              : `Queued ${res.queued} items!`
          );
        }
        sendResponse(res);
      })();
      return true;
    }

    if (message.type === "PDD_TOGGLE_SELECT_MODE") {
      setSelectMode(message.active !== undefined ? Boolean(message.active) : !selectModeActive);
      sendResponse({ ok: true, selectMode: selectModeActive });
      return false;
    }

    if (message.type === "PDD_START_AUTOSCROLL") {
      runAutoScrollBoard({
        maxItems: Number(message.maxItems) || 50,
        asZip: Boolean(message.asZip),
      }).then((res) => sendResponse(res));
      return true;
    }

    if (message.type === "PDD_STOP_AUTOSCROLL") {
      autoScrollState.stopRequested = true;
      sendResponse({ ok: true });
      return false;
    }

    return false;
  });

  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type === "childList" && m.addedNodes.length > 0) {
        scheduleScan();
        return;
      }
      if (m.type === "attributes" && (m.attributeName === "src" || m.attributeName === "srcset")) {
        scheduleScan();
        return;
      }
    }
  });

  function init() {
    loadSettings().then(() => {
      scanMedia();
      syncViewAsDownload();
    });

    if (document.body) {
      observer.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["src", "srcset"],
      });
    }

    window.addEventListener("scroll", scheduleScan, { passive: true });
    window.addEventListener("resize", scheduleScan, { passive: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
