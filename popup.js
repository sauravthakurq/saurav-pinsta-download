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
  autoSendQueue: [],
  preferOriginal: true,
  organizeByType: false,
  smartBoardFolder: true,
  skipDuplicates: true,
  carouselAllSlides: true,
  askSaveAs: false,
  maxConcurrent: 2,
  folderName: "KERN",
  convertWebpToFormat: "off",
  chatgptCursorDownload: false,
  chatgptAutoSaveLive: false,
  chatgptSceneFolder: "",
  downloadCount: 0,
  recentDownloads: [],
  downloadedIds: [],
  stylePresets: [],
  viewAsDownload: false,
  queueStatus: { active: false, paused: false, total: 0, completed: 0, failed: 0, currentLabel: "" },
};

const state = { ...DEFAULT_SETTINGS };
let autoScrollMax = 50;
let scannedListItems = [];
let listFilter = "all";

const DOWNLOAD_SVG = `
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 3.5v11m0 0l-4.5-4.5M12 14.5l4.5-4.5" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M4.5 16.5v2a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-2" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>
`;

const DIAMOND_SVG = `
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <polygon points="6.5,3.5 17.5,3.5 22,9.5 12,21 2,9.5" fill="#38bdf8" stroke="#e0f7ff" stroke-width="1.3" stroke-linejoin="round"/>
    <polygon points="6.5,3.5 17.5,3.5 15.2,9.5 8.8,9.5" fill="#e0faff" fill-opacity="0.82"/>
    <polygon points="8.8,9.5 15.2,9.5 12,21" fill="#7dd3fc" fill-opacity="0.72"/>
  </svg>
`;

const els = {
  downloadCountPill: document.getElementById("downloadCountPill"),
  tabNav: document.getElementById("tabNav"),
  queueCard: document.getElementById("queueCard"),
  queueTitle: document.getElementById("queueTitle"),
  queueCounts: document.getElementById("queueCounts"),
  queueCurrentLabel: document.getElementById("queueCurrentLabel"),
  queueProgressFill: document.getElementById("queueProgressFill"),
  queuePauseBtn: document.getElementById("queuePauseBtn"),
  queueCancelBtn: document.getElementById("queueCancelBtn"),
  batchDownloadBtn: document.getElementById("batchDownloadBtn"),
  batchBtnLabel: document.getElementById("batchBtnLabel"),
  batchZipBtn: document.getElementById("batchZipBtn"),
  quickUrlInput: document.getElementById("quickUrlInput"),
  quickDownloadBtn: document.getElementById("quickDownloadBtn"),
  actionStatus: document.getElementById("actionStatus"),
  savedBadge: document.getElementById("savedBadge"),
  enabledToggle: document.getElementById("enabledToggle"),
  visibilityControl: document.getElementById("visibilityControl"),
  originalToggle: document.getElementById("originalToggle"),
  autoMaxControl: document.getElementById("autoMaxControl"),
  autoZipToggle: document.getElementById("autoZipToggle"),
  autoScrollStartBtn: document.getElementById("autoScrollStartBtn"),
  selectModeBtn: document.getElementById("selectModeBtn"),
  bulkStatus: document.getElementById("bulkStatus"),
  carouselToggle: document.getElementById("carouselToggle"),
  skipDupesToggle: document.getElementById("skipDupesToggle"),
  speedControl: document.getElementById("speedControl"),
  cacheCountLabel: document.getElementById("cacheCountLabel"),
  clearCacheBtn: document.getElementById("clearCacheBtn"),
  previewBtn: document.getElementById("previewBtn"),
  themeControl: document.getElementById("themeControl"),
  customColorRow: document.getElementById("customColorRow"),
  customBgInput: document.getElementById("customBgInput"),
  customTextInput: document.getElementById("customTextInput"),
  opacitySlider: document.getElementById("opacitySlider"),
  opacityVal: document.getElementById("opacityVal"),
  blurSlider: document.getElementById("blurSlider"),
  blurVal: document.getElementById("blurVal"),
  posControl: document.getElementById("posControl"),
  sizeControl: document.getElementById("sizeControl"),
  styleControl: document.getElementById("styleControl"),
  iconControl: document.getElementById("iconControl"),
  buttonTextInput: document.getElementById("buttonTextInput"),
  viewDlToggle: document.getElementById("viewDlToggle"),
  masterPowerBtn: document.getElementById("masterPowerBtn"),
  tickAllSitesBtn: document.getElementById("tickAllSitesBtn"),
  uncheckAllSitesBtn: document.getElementById("uncheckAllSitesBtn"),
  siteGrid: document.getElementById("siteGrid"),
  styleAccordionBtn: document.getElementById("styleAccordionBtn"),
  styleAccordionBody: document.getElementById("styleAccordionBody"),
  styleAccordionArrow: document.getElementById("styleAccordionArrow"),
  gptSiteToggle: document.getElementById("gptSiteToggle"),
  googleSiteToggle: document.getElementById("googleSiteToggle"),
  webpControl: document.getElementById("webpControl"),
  ytHelperStatus: document.getElementById("ytHelperStatus"),
  ytHelperRefreshBtn: document.getElementById("ytHelperRefreshBtn"),
  gptSelectImagesBtn: document.getElementById("gptSelectImagesBtn"),
  gptDownloadAllBtn: document.getElementById("gptDownloadAllBtn"),
  gptAutoScrollBtn: document.getElementById("gptAutoScrollBtn"),
  gptZipAllBtn: document.getElementById("gptZipAllBtn"),
  gptSceneInput: document.getElementById("gptSceneInput"),
  gptStatus: document.getElementById("gptStatus"),
  gptCursorDlToggle: document.getElementById("gptCursorDlToggle"),
  gptAutoSaveLiveToggle: document.getElementById("gptAutoSaveLiveToggle"),
  exportMdBtn: document.getElementById("exportMdBtn"),
  exportTxtBtn: document.getElementById("exportTxtBtn"),
  exportPdfBtn: document.getElementById("exportPdfBtn"),
  exportUserPromptsBtn: document.getElementById("exportUserPromptsBtn"),
  exportCodeZipBtn: document.getElementById("exportCodeZipBtn"),
  autoSendModeControl: document.getElementById("autoSendModeControl"),
  autoSendSingleBox: document.getElementById("autoSendSingleBox"),
  autoSendMultiBox: document.getElementById("autoSendMultiBox"),
  multiPromptTextarea: document.getElementById("multiPromptTextarea"),
  parsePromptsBtn: document.getElementById("parsePromptsBtn"),
  toggleTodoBtn: document.getElementById("toggleTodoBtn"),
  todoListContainer: document.getElementById("todoListContainer"),
  autoSendPromptInput: document.getElementById("autoSendPromptInput"),
  autoSendMaxSelect: document.getElementById("autoSendMaxSelect"),
  autoSendStartBtn: document.getElementById("autoSendStartBtn"),
  savedModeControl: document.getElementById("savedModeControl"),
  savedCustomColorRow: document.getElementById("savedCustomColorRow"),
  savedCustomColorInput: document.getElementById("savedCustomColorInput"),
  scanListBtn: document.getElementById("scanListBtn"),
  listFilterControl: document.getElementById("listFilterControl"),
  mediaListItems: document.getElementById("mediaListItems"),
  listDlBtn: document.getElementById("listDlBtn"),
  listZipBtn: document.getElementById("listZipBtn"),
  profileNameInput: document.getElementById("profileNameInput"),
  saveProfileBtn: document.getElementById("saveProfileBtn"),
  profilesList: document.getElementById("profilesList"),
  resetStyleBtn: document.getElementById("resetStyleBtn"),
  folderInput: document.getElementById("folderInput"),
  openFinderFolderBtn: document.getElementById("openFinderFolderBtn"),
  changeBrowserDirBtn: document.getElementById("changeBrowserDirBtn"),
  smartBoardToggle: document.getElementById("smartBoardToggle"),
  organizeToggle: document.getElementById("organizeToggle"),
  askSaveAsToggle: document.getElementById("askSaveAsToggle"),
  clearHistoryBtn: document.getElementById("clearHistoryBtn"),
  historyCard: document.getElementById("historyCard"),
};

let badgeTimer = null;
function flashSaved() {
  els.savedBadge.classList.add("show");
  clearTimeout(badgeTimer);
  badgeTimer = setTimeout(() => els.savedBadge.classList.remove("show"), 1100);
}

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

// Tabs
els.tabNav.addEventListener("click", (e) => {
  const btn = e.target.closest(".tab-btn");
  if (!btn) return;
  const target = btn.dataset.tab;
  for (const b of els.tabNav.querySelectorAll(".tab-btn")) {
    b.classList.toggle("active", b.dataset.tab === target);
  }
  for (const pane of document.querySelectorAll(".tab-pane")) {
    pane.classList.toggle("active", pane.id === `tab-${target}`);
  }
});

function setSegmentedActive(container, value) {
  for (const btn of container.querySelectorAll(".seg-btn, .theme-chip")) {
    btn.classList.toggle("active", String(btn.dataset.val) === String(value));
  }
}

function bindSegmented(container, key, parseFn = (v) => v) {
  container.addEventListener("click", async (e) => {
    const btn = e.target.closest(".seg-btn, .theme-chip");
    if (!btn) return;
    const val = parseFn(btn.dataset.val);
    state[key] = val;
    setSegmentedActive(container, btn.dataset.val);
    if (key === "buttonTheme") {
      els.customColorRow.style.display = val === "custom" ? "block" : "none";
    }
    renderPreview();
    await chrome.storage.local.set({ [key]: val });
    flashSaved();
  });
}

function renderPreview() {
  const btn = els.previewBtn;
  const sizeMap = {
    small: { h: 24, px: 9, font: 10.5, icon: 12, gap: 4 },
    medium: { h: 28, px: 11, font: 11.5, icon: 13.5, gap: 5 },
    large: { h: 33, px: 13, font: 12.5, icon: 15, gap: 6 },
  };
  const sz = sizeMap[state.buttonSize] || sizeMap.large;

  const alpha = Math.max(0.25, Math.min(1, (Number(state.buttonOpacity) || 88) / 100));
  const blurPx = Math.max(0, Math.min(20, Number(state.buttonBlur) ?? 12));

  const PRESETS = {
    "apple-white": { rgb: { r: 255, g: 255, b: 255 }, text: "#000000", icon: "#000000", border: "rgba(0,0,0,0.16)" },
    "frosted-dark": { rgb: { r: 0, g: 0, b: 0 }, text: "#ffffff", icon: "#ffffff", border: "rgba(255,255,255,0.25)" },
    "diamond-blue": { rgb: { r: 2, g: 132, b: 199 }, text: "#ffffff", icon: "#e0f7ff", border: "rgba(186,230,253,0.55)" },
    "glass-pink": { rgb: { r: 219, g: 39, b: 119 }, text: "#ffffff", icon: "#fbcfe8", border: "rgba(251,207,232,0.55)" },
    custom: {
      rgb: hexToRgb(state.customBgColor),
      text: state.customTextColor || "#ffffff",
      icon: state.customTextColor || "#ffffff",
      border: "rgba(255,255,255,0.3)",
    },
  };
  const theme = PRESETS[state.buttonTheme] || PRESETS["frosted-dark"];

  const showIcon = state.buttonStyle !== "text-only";
  const showText = state.buttonStyle !== "icon-only";
  const safeText = escapeHtml((state.buttonText || "Download").trim() || "Download");

  let iconHtml = "";
  if (showIcon) {
    if (state.buttonIcon === "diamond") iconHtml = DIAMOND_SVG;
    else if (state.buttonIcon === "both") iconHtml = DIAMOND_SVG + DOWNLOAD_SVG;
    else iconHtml = DOWNLOAD_SVG;
  }

  btn.innerHTML = `${iconHtml}${showText ? `<span>${safeText}</span>` : ""}`;
  btn.style.height = `${sz.h}px`;
  btn.style.padding = showText ? `0 ${sz.px}px` : "0";
  btn.style.width = showText ? "auto" : `${sz.h}px`;
  btn.style.fontSize = `${sz.font}px`;
  btn.style.gap = `${sz.gap}px`;
  btn.style.background = `rgba(${theme.rgb.r}, ${theme.rgb.g}, ${theme.rgb.b}, ${alpha})`;
  btn.style.color = theme.text;
  btn.style.border = `1px solid ${theme.border}`;
  btn.style.backdropFilter = `blur(${blurPx}px)`;

  for (const svg of btn.querySelectorAll("svg")) {
    svg.style.width = `${sz.icon}px`;
    svg.style.height = `${sz.icon}px`;
    svg.style.color = theme.icon;
  }

  btn.style.top = "auto";
  btn.style.right = "auto";
  btn.style.bottom = "auto";
  btn.style.left = "auto";
  btn.style.transform = "none";

  switch (state.buttonPosition) {
    case "top-left":
      btn.style.top = "10px";
      btn.style.left = "10px";
      break;
    case "top-right":
      btn.style.top = "10px";
      btn.style.right = "10px";
      break;
    case "bottom-left":
      btn.style.bottom = "10px";
      btn.style.left = "10px";
      break;
    case "bottom-right":
      btn.style.bottom = "10px";
      btn.style.right = "10px";
      break;
    case "center":
      btn.style.top = "50%";
      btn.style.left = "50%";
      btn.style.transform = "translate(-50%, -50%)";
      break;
    case "middle-left":
    default:
      btn.style.top = "50%";
      btn.style.left = "10px";
      btn.style.transform = "translateY(-50%)";
      break;
  }
}

function renderQueueStatus(q) {
  if (!q || !q.active) {
    els.queueCard.classList.remove("show");
    return;
  }
  els.queueCard.classList.add("show");
  const done = (q.completed || 0) + (q.failed || 0);
  const total = q.total || 1;
  const pct = Math.min(100, Math.round((done / total) * 100));

  els.queueTitle.textContent = q.paused
    ? "Queue Paused"
    : q.mode === "zip"
    ? "Building ZIP Archive..."
    : "Downloading Queue...";
  els.queueCounts.textContent = `${done} / ${total}`;
  els.queueCurrentLabel.textContent = q.currentLabel || "Processing...";
  els.queueProgressFill.style.width = `${pct}%`;
  els.queuePauseBtn.textContent = q.paused ? "Resume" : "Pause";
}

function renderHistory(items) {
  if (!Array.isArray(items) || items.length === 0) {
    els.historyCard.innerHTML = '<div class="empty-history">No downloads yet</div>';
    return;
  }

  els.historyCard.innerHTML = "";
  for (const item of items) {
    const row = document.createElement("div");
    row.className = "history-item";

    const left = document.createElement("div");
    left.className = "history-left";

    const typeBadge = document.createElement("span");
    const mType =
      item.mediaType === "zip"
        ? "zip"
        : item.mediaType === "audio"
        ? "aud"
        : item.mediaType === "md" || item.mediaType === "txt"
        ? "doc"
        : item.mediaType === "video"
        ? "vid"
        : "img";
    typeBadge.className = `type-badge ${mType}`;
    typeBadge.textContent =
      mType === "aud"
        ? "MP3"
        : item.mediaType === "md"
        ? "MD"
        : item.mediaType === "txt"
        ? "TXT"
        : mType.toUpperCase();

    const platBadge = document.createElement("span");
    platBadge.className = "plat-badge";
    platBadge.textContent =
      item.platform === "instagram"
        ? "IG"
        : item.platform === "youtube"
        ? "YT"
        : item.platform === "chatgpt"
        ? "GPT"
        : item.platform === "google"
        ? "GGL"
        : item.platform === "bundle"
        ? "ZIP"
        : "PIN";

    const name = document.createElement("span");
    name.className = "history-name";
    name.textContent = item.filename || "media_file";
    name.title = item.fullPath || item.filename || "";

    left.appendChild(typeBadge);
    left.appendChild(platBadge);
    left.appendChild(name);
    row.appendChild(left);

    if (typeof item.downloadId === "number" || item.localFilePath) {
      const showBtn = document.createElement("button");
      showBtn.type = "button";
      showBtn.className = "show-btn";
      showBtn.textContent = "Finder";
      showBtn.addEventListener("click", () => {
        chrome.runtime.sendMessage({
          type: "PDD_SHOW_DOWNLOAD",
          downloadId: item.downloadId,
          localFilePath: item.localFilePath || "",
        });
      });
      row.appendChild(showBtn);
    }

    els.historyCard.appendChild(row);
  }
}

async function refreshTabState() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new Error("No active tab");
    const res = await chrome.tabs.sendMessage(tab.id, { type: "PDD_COUNT_VISIBLE" });
    if (res?.ok) {
      els.batchDownloadBtn.disabled = res.count === 0;
      els.batchZipBtn.disabled = res.count === 0;
      els.batchBtnLabel.textContent =
        res.count > 0 ? `Download All Visible (${res.count})` : "No Visible Media Found";

      els.selectModeBtn.disabled = false;
      els.selectModeBtn.textContent = res.selectMode ? "Exit Select" : "Select Mode";
      els.autoScrollStartBtn.disabled = false;
      els.autoScrollStartBtn.textContent = res.autoScrolling ? "Stop Auto-Scroll" : "Start Auto-Scroll";
      els.autoScrollStartBtn.dataset.scrolling = res.autoScrolling ? "1" : "0";
      els.autoSendStartBtn.textContent = res.autoSending ? "Stop Auto-Send" : "Start Auto-Send";
      els.autoSendStartBtn.dataset.sending = res.autoSending ? "1" : "0";
      return;
    }
  } catch (_) {}

  els.batchDownloadBtn.disabled = true;
  els.batchZipBtn.disabled = true;
  els.batchBtnLabel.textContent = "Open Supported Site";
  els.selectModeBtn.disabled = true;
  els.autoScrollStartBtn.disabled = true;
}

async function handleBatchVisible(asZip) {
  els.batchDownloadBtn.disabled = true;
  els.batchZipBtn.disabled = true;
  els.actionStatus.textContent = asZip ? "Preparing ZIP archive..." : "Queuing visible items...";
  els.actionStatus.className = "status-line";

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const res = await chrome.tabs.sendMessage(tab.id, { type: "PDD_BATCH_DOWNLOAD", asZip });
    if (!res?.ok) throw new Error(res?.error || "Batch failed");
    els.actionStatus.textContent = res.skippedAll
      ? "All visible items were already downloaded!"
      : asZip
      ? `Packing ${res.queued} items into ZIP...`
      : `Queued ${res.queued} items!`;
    els.actionStatus.className = "status-line ok";
  } catch (err) {
    els.actionStatus.textContent = err?.message || "Open Pinterest, Instagram, or YouTube first.";
    els.actionStatus.className = "status-line err";
  } finally {
    refreshTabState();
  }
}

async function triggerQuickDownload() {
  const rawUrl = els.quickUrlInput.value.trim();
  if (!rawUrl) {
    els.actionStatus.textContent = "Paste a Pinterest, Instagram, or YouTube link first.";
    els.actionStatus.className = "status-line err";
    return;
  }

  els.quickDownloadBtn.disabled = true;
  els.actionStatus.textContent = "Resolving HD media...";
  els.actionStatus.className = "status-line";

  try {
    const res = await chrome.runtime.sendMessage({ type: "PDD_DOWNLOAD_BY_URL", url: rawUrl });
    if (!res?.ok) throw new Error(res?.error || "Download failed");
    els.actionStatus.textContent = `Saved: ${res.filename}`;
    els.actionStatus.className = "status-line ok";
    els.quickUrlInput.value = "";
  } catch (err) {
    els.actionStatus.textContent = err?.message || "Could not download link.";
    els.actionStatus.className = "status-line err";
  } finally {
    els.quickDownloadBtn.disabled = false;
  }
}

async function initPopup() {
  const stored = await chrome.storage.local.get(Object.keys(DEFAULT_SETTINGS));
  Object.assign(state, DEFAULT_SETTINGS, stored);

  els.downloadCountPill.textContent = `${Number(state.downloadCount) || 0} saved`;
  els.enabledToggle.checked = Boolean(state.enabled);
  els.originalToggle.checked = Boolean(state.preferOriginal);
  els.viewDlToggle.checked = Boolean(state.viewAsDownload);
  els.gptCursorDlToggle.checked = Boolean(state.chatgptCursorDownload);
  els.gptAutoSaveLiveToggle.checked = Boolean(state.chatgptAutoSaveLive);
  els.gptSceneInput.value = state.chatgptSceneFolder || "";
  els.carouselToggle.checked = Boolean(state.carouselAllSlides);
  els.skipDupesToggle.checked = Boolean(state.skipDuplicates);
  els.smartBoardToggle.checked = Boolean(state.smartBoardFolder);
  els.organizeToggle.checked = Boolean(state.organizeByType);
  els.askSaveAsToggle.checked = Boolean(state.askSaveAs);

  els.buttonTextInput.value = state.buttonText || "Download";
  els.folderInput.value = state.folderName ?? "Saurav-Pinsta";
  els.customBgInput.value = state.customBgColor || "#0f172a";
  els.customTextInput.value = state.customTextColor || "#ffffff";
  els.savedCustomColorInput.value = state.savedCustomColor || "#10b981";
  els.savedCustomColorRow.style.display = state.savedBadgeMode === "custom" ? "block" : "none";
  setSegmentedActive(els.savedModeControl, state.savedBadgeMode || "green");
  renderTodoQueue(state.autoSendQueue);
  els.opacitySlider.value = state.buttonOpacity ?? 88;
  els.opacityVal.textContent = `${els.opacitySlider.value}%`;
  els.blurSlider.value = state.buttonBlur ?? 12;
  els.blurVal.textContent = `${els.blurSlider.value}px`;
  els.customColorRow.style.display = state.buttonTheme === "custom" ? "block" : "none";

  const idCount = Array.isArray(state.downloadedIds) ? state.downloadedIds.length : 0;
  els.cacheCountLabel.textContent = `${idCount} items remembered`;

  setSegmentedActive(els.visibilityControl, state.visibilityMode);
  setSegmentedActive(els.webpControl, state.convertWebpToFormat);
  setSegmentedActive(els.speedControl, state.maxConcurrent);
  setSegmentedActive(els.themeControl, state.buttonTheme);
  setSegmentedActive(els.posControl, state.buttonPosition);
  setSegmentedActive(els.sizeControl, state.buttonSize);
  setSegmentedActive(els.styleControl, state.buttonStyle);
  setSegmentedActive(els.iconControl, state.buttonIcon);

  renderPreview();
  renderMasterAndSites();
  renderProfiles();
  renderQueueStatus(state.queueStatus);
  renderHistory(state.recentDownloads);
  refreshTabState();
  checkYtHelper();
}

function renderMasterAndSites() {
  const paused = Boolean(state.masterPaused);
  els.masterPowerBtn.className = `master-btn ${paused ? "paused" : "running"}`;
  els.masterPowerBtn.textContent = paused ? "Start Checked Sites" : "Pause All Sites";

  const sites = { ...DEFAULT_SETTINGS.sitesEnabled, ...(state.sitesEnabled || {}) };
  for (const tile of els.siteGrid.querySelectorAll(".site-tile")) {
    const key = tile.dataset.site;
    const isOn = sites[key] !== false;
    tile.classList.toggle("on", isOn);
    const cb = tile.querySelector('input[type="checkbox"]');
    if (cb) cb.checked = isOn;
  }
  els.gptSiteToggle.checked = sites.chatgpt !== false;
  els.googleSiteToggle.checked = sites.google !== false;
}

els.styleAccordionBtn?.addEventListener("click", () => {
  const isOpen = els.styleAccordionBody.style.display === "block";
  els.styleAccordionBody.style.display = isOpen ? "none" : "block";
  els.styleAccordionArrow.textContent = isOpen ? "Open ▾" : "Close ▴";
});

els.masterPowerBtn.addEventListener("click", async () => {
  state.masterPaused = !state.masterPaused;
  renderMasterAndSites();
  await chrome.storage.local.set({ masterPaused: state.masterPaused });
  if (state.masterPaused) {
    chrome.runtime.sendMessage({ type: "PDD_QUEUE_CONTROL", action: "pause" });
  } else {
    chrome.runtime.sendMessage({ type: "PDD_QUEUE_CONTROL", action: "resume" });
  }
  setTimeout(refreshTabState, 180);
  flashSaved();
});

els.siteGrid.addEventListener("change", async (e) => {
  const cb = e.target.closest('input[type="checkbox"]');
  if (!cb) return;
  const site = cb.dataset.site;
  state.sitesEnabled = { ...DEFAULT_SETTINGS.sitesEnabled, ...(state.sitesEnabled || {}), [site]: cb.checked };
  renderMasterAndSites();
  await chrome.storage.local.set({ sitesEnabled: state.sitesEnabled });
  setTimeout(refreshTabState, 180);
  flashSaved();
});

els.tickAllSitesBtn.addEventListener("click", async () => {
  state.sitesEnabled = { pinterest: true, instagram: true, youtube: true, chatgpt: true, google: true };
  state.masterPaused = false;
  renderMasterAndSites();
  await chrome.storage.local.set({ sitesEnabled: state.sitesEnabled, masterPaused: false });
  setTimeout(refreshTabState, 180);
  flashSaved();
});

els.uncheckAllSitesBtn.addEventListener("click", async () => {
  state.sitesEnabled = { pinterest: false, instagram: false, youtube: false, chatgpt: false, google: false };
  renderMasterAndSites();
  await chrome.storage.local.set({ sitesEnabled: state.sitesEnabled });
  flashSaved();
});

els.gptSiteToggle.addEventListener("change", async () => {
  state.sitesEnabled = {
    ...DEFAULT_SETTINGS.sitesEnabled,
    ...(state.sitesEnabled || {}),
    chatgpt: els.gptSiteToggle.checked,
  };
  renderMasterAndSites();
  await chrome.storage.local.set({ sitesEnabled: state.sitesEnabled });
  flashSaved();
});

els.googleSiteToggle.addEventListener("change", async () => {
  state.sitesEnabled = {
    ...DEFAULT_SETTINGS.sitesEnabled,
    ...(state.sitesEnabled || {}),
    google: els.googleSiteToggle.checked,
  };
  renderMasterAndSites();
  await chrome.storage.local.set({ sitesEnabled: state.sitesEnabled });
  flashSaved();
});

// Bindings
bindSegmented(els.visibilityControl, "visibilityMode");
bindSegmented(els.webpControl, "convertWebpToFormat");
bindSegmented(els.speedControl, "maxConcurrent", Number);
bindSegmented(els.themeControl, "buttonTheme");
bindSegmented(els.savedModeControl, "savedBadgeMode");
els.savedModeControl.addEventListener("click", (e) => {
  const btn = e.target.closest(".seg-btn");
  if (!btn) return;
  els.savedCustomColorRow.style.display = btn.dataset.val === "custom" ? "block" : "none";
});
els.savedCustomColorInput.addEventListener("input", () => {
  state.savedCustomColor = els.savedCustomColorInput.value;
  scheduleSaveStyle("savedCustomColor", state.savedCustomColor);
});
bindSegmented(els.posControl, "buttonPosition");
bindSegmented(els.sizeControl, "buttonSize");
bindSegmented(els.styleControl, "buttonStyle");
bindSegmented(els.iconControl, "buttonIcon");

els.autoMaxControl.addEventListener("click", (e) => {
  const btn = e.target.closest(".seg-btn");
  if (!btn) return;
  autoScrollMax = Number(btn.dataset.val) || 50;
  setSegmentedActive(els.autoMaxControl, btn.dataset.val);
});

els.batchDownloadBtn.addEventListener("click", () => handleBatchVisible(false));
els.batchZipBtn.addEventListener("click", () => handleBatchVisible(true));
els.quickDownloadBtn.addEventListener("click", triggerQuickDownload);
els.quickUrlInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") triggerQuickDownload();
});

els.queuePauseBtn.addEventListener("click", () => {
  const action = state.queueStatus?.paused ? "resume" : "pause";
  chrome.runtime.sendMessage({ type: "PDD_QUEUE_CONTROL", action });
});

els.queueCancelBtn.addEventListener("click", () => {
  chrome.runtime.sendMessage({ type: "PDD_QUEUE_CONTROL", action: "cancel" });
});

els.selectModeBtn.addEventListener("click", async () => {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const res = await chrome.tabs.sendMessage(tab.id, { type: "PDD_TOGGLE_SELECT_MODE" });
    if (res?.ok) {
      els.selectModeBtn.textContent = res.selectMode ? "Exit Select" : "Select Mode";
      els.bulkStatus.textContent = res.selectMode
        ? "Select Mode ON — tap checkboxes on the page!"
        : "Select Mode OFF";
      els.bulkStatus.className = "status-line ok";
    }
  } catch (_) {}
});

els.autoScrollStartBtn.addEventListener("click", async () => {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (els.autoScrollStartBtn.dataset.scrolling === "1") {
      await chrome.tabs.sendMessage(tab.id, { type: "PDD_STOP_AUTOSCROLL" });
      els.bulkStatus.textContent = "Stopping auto-scroll and starting downloads...";
      els.bulkStatus.className = "status-line";
      return;
    }

    els.autoScrollStartBtn.textContent = "Stop Auto-Scroll";
    els.autoScrollStartBtn.dataset.scrolling = "1";
    els.bulkStatus.textContent = `Scrolling & collecting up to ${autoScrollMax} items...`;
    els.bulkStatus.className = "status-line";

    const res = await chrome.tabs.sendMessage(tab.id, {
      type: "PDD_START_AUTOSCROLL",
      maxItems: autoScrollMax,
      asZip: els.autoZipToggle.checked,
    });
    if (res?.ok) {
      els.bulkStatus.textContent = res.skippedAll
        ? "All collected items were already saved!"
        : `Queued ${res.queued} items!`;
      els.bulkStatus.className = "status-line ok";
    }
  } catch (err) {
    els.bulkStatus.textContent = err?.message || "Open a Pinterest or Instagram page first.";
    els.bulkStatus.className = "status-line err";
  } finally {
    refreshTabState();
  }
});

// Toggles
const toggleBindings = [
  ["enabledToggle", "enabled"],
  ["originalToggle", "preferOriginal"],
  ["gptCursorDlToggle", "chatgptCursorDownload"],
  ["gptAutoSaveLiveToggle", "chatgptAutoSaveLive"],
  ["carouselToggle", "carouselAllSlides"],
  ["skipDupesToggle", "skipDuplicates"],
  ["smartBoardToggle", "smartBoardFolder"],
  ["organizeToggle", "organizeByType"],
  ["askSaveAsToggle", "askSaveAs"],
];

// ChatGPT Tab Handlers
async function sendChatGptTabMessage(msg) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) throw new Error("No active tab");
  return chrome.tabs.sendMessage(tab.id, msg);
}

els.gptSelectImagesBtn.addEventListener("click", async () => {
  try {
    const res = await sendChatGptTabMessage({ type: "PDD_TOGGLE_SELECT_MODE" });
    if (res?.ok) {
      els.gptStatus.textContent = res.selectMode
        ? "Select Mode ON — check images in ChatGPT!"
        : "Select Mode OFF";
      els.gptStatus.className = "status-line ok";
    }
  } catch (_) {
    els.gptStatus.textContent = "Open a ChatGPT tab first.";
    els.gptStatus.className = "status-line err";
  }
});

els.gptDownloadAllBtn.addEventListener("click", async () => {
  try {
    const res = await sendChatGptTabMessage({ type: "PDD_BATCH_DOWNLOAD", asZip: false });
    if (!res?.ok) throw new Error(res?.error || "No images found");
    els.gptStatus.textContent = res.skippedAll ? "All images already saved!" : `Queued ${res.queued} images!`;
    els.gptStatus.className = "status-line ok";
  } catch (err) {
    els.gptStatus.textContent = err?.message || "Open a ChatGPT tab first.";
    els.gptStatus.className = "status-line err";
  }
});

els.gptZipAllBtn.addEventListener("click", async () => {
  try {
    const res = await sendChatGptTabMessage({ type: "PDD_BATCH_DOWNLOAD", asZip: true });
    if (!res?.ok) throw new Error(res?.error || "No images found");
    els.gptStatus.textContent = res.skippedAll ? "All images already saved!" : `Packing ${res.queued} images into ZIP...`;
    els.gptStatus.className = "status-line ok";
  } catch (err) {
    els.gptStatus.textContent = err?.message || "Open a ChatGPT tab first.";
    els.gptStatus.className = "status-line err";
  }
});

els.gptAutoScrollBtn.addEventListener("click", async () => {
  try {
    els.gptStatus.textContent = "Auto-scrolling ChatGPT & saving images...";
    els.gptStatus.className = "status-line";
    const res = await sendChatGptTabMessage({ type: "PDD_START_AUTOSCROLL", maxItems: 100, asZip: false });
    if (res?.ok) {
      els.gptStatus.textContent = res.skippedAll ? "All images already saved!" : `Queued ${res.queued} images!`;
      els.gptStatus.className = "status-line ok";
    }
  } catch (err) {
    els.gptStatus.textContent = err?.message || "Open a ChatGPT tab first.";
    els.gptStatus.className = "status-line err";
  }
});

let sceneDebounce = null;
els.gptSceneInput.addEventListener("input", () => {
  clearTimeout(sceneDebounce);
  sceneDebounce = setTimeout(async () => {
    const clean = els.gptSceneInput.value.replace(/[<>:"\\|?*\x00-\x1f]/g, "").trim();
    state.chatgptSceneFolder = clean;
    await chrome.storage.local.set({ chatgptSceneFolder: clean });
    flashSaved();
  }, 260);
});

async function runGptExport(format, label) {
  els.gptStatus.textContent = `Exporting ${label}...`;
  els.gptStatus.className = "status-line";
  try {
    const res = await sendChatGptTabMessage({ type: "PDD_CHATGPT_EXPORT", format });
    if (!res?.ok) throw new Error(res?.error || "Export failed");
    els.gptStatus.textContent = format === "pdf" ? "Opened print-ready PDF view!" : `Saved: ${res.filename}`;
    els.gptStatus.className = "status-line ok";
  } catch (err) {
    els.gptStatus.textContent = err?.message || "Open a ChatGPT conversation first.";
    els.gptStatus.className = "status-line err";
  }
}

els.exportMdBtn.addEventListener("click", () => runGptExport("md", "Markdown"));
els.exportTxtBtn.addEventListener("click", () => runGptExport("txt", "TXT"));
els.exportPdfBtn.addEventListener("click", () => runGptExport("pdf", "PDF"));
els.exportUserPromptsBtn.addEventListener("click", () => runGptExport("user_only", "User Prompts"));
els.exportCodeZipBtn.addEventListener("click", () => runGptExport("code_zip", "Code Blocks ZIP"));

let autoSendMode = "single";

function parsePromptBlocks(rawText) {
  const text = String(rawText || "").replace(/\r\n/g, "\n").trim();
  if (!text) return [];

  // 1. Split by explicit numbered/labeled prefixes like "1.", "1)", "Prompt 1:", "Frame 2:", "Shot 3:"
  const numberedSplit = text.split(/(?=^(?:\d{1,3}[\.\)]\s+|(?:prompt|frame|shot|scene)\s*\d+\s*[:\-\.]\s*))/im);
  const cleanedNumbered = numberedSplit
    .map((s) => s.replace(/^(?:\d{1,3}[\.\)]\s+|(?:prompt|frame|shot|scene)\s*\d+\s*[:\-\.]\s*)/i, "").trim())
    .filter(Boolean);
  if (cleanedNumbered.length > 1) return cleanedNumbered;

  // 2. Split by "---" dividers or double blank lines
  const byDividers = text.split(/\n\s*---+\s*\n|\n{2,}/).map((s) => s.trim()).filter(Boolean);
  if (byDividers.length > 1) return byDividers;

  // 3. Fallback: line-by-line
  return text.split("\n").map((s) => s.trim()).filter(Boolean);
}

function renderTodoQueue(queue) {
  const items = Array.isArray(queue) ? queue : [];
  els.toggleTodoBtn.textContent = `Show To-Do (${items.length})`;
  if (items.length === 0) {
    els.todoListContainer.innerHTML = '<div class="empty-history">No prompts queued yet</div>';
    return;
  }
  els.todoListContainer.innerHTML = "";
  for (const item of items) {
    const row = document.createElement("div");
    row.style.cssText =
      "display:flex; align-items:flex-start; gap:7px; padding:7px 9px; border-bottom:1px solid rgba(0,0,0,0.06); font-size:11.5px; line-height:1.35;" +
      (item.status === "active" ? "background:#e8f2ff;" : "");

    const icon = document.createElement("span");
    icon.style.cssText = "flex-shrink:0; font-weight:700;";
    if (item.status === "done") {
      icon.textContent = "✓";
      icon.style.color = "#16a34a";
    } else if (item.status === "active") {
      icon.textContent = "⏳";
      icon.style.color = "#007aff";
    } else {
      icon.textContent = "○";
      icon.style.color = "#94a3b8";
    }

    const txt = document.createElement("span");
    txt.textContent = `${item.id}. ${item.text}`;
    if (item.status === "done") {
      txt.style.cssText = "text-decoration:line-through; opacity:0.55; color:#6e6e73;";
    } else if (item.status === "active") {
      txt.style.cssText = "font-weight:600; color:#007aff;";
    }

    row.appendChild(icon);
    row.appendChild(txt);
    els.todoListContainer.appendChild(row);
  }
}

els.autoSendModeControl.addEventListener("click", (e) => {
  const btn = e.target.closest(".seg-btn");
  if (!btn) return;
  autoSendMode = btn.dataset.val;
  setSegmentedActive(els.autoSendModeControl, autoSendMode);
  els.autoSendSingleBox.style.display = autoSendMode === "single" ? "block" : "none";
  els.autoSendMultiBox.style.display = autoSendMode === "multi" ? "block" : "none";
});

els.parsePromptsBtn.addEventListener("click", async () => {
  const blocks = parsePromptBlocks(els.multiPromptTextarea.value);
  const queue = blocks.map((text, i) => ({ id: i + 1, text, status: "pending" }));
  state.autoSendQueue = queue;
  await chrome.storage.local.set({ autoSendQueue: queue });
  renderTodoQueue(queue);
  els.todoListContainer.style.display = "block";
  els.gptStatus.textContent = `Built To-Do list with ${queue.length} prompts!`;
  els.gptStatus.className = "status-line ok";
});

els.toggleTodoBtn.addEventListener("click", () => {
  const open = els.todoListContainer.style.display === "block";
  els.todoListContainer.style.display = open ? "none" : "block";
});

els.autoSendStartBtn.addEventListener("click", async () => {
  try {
    if (els.autoSendStartBtn.dataset.sending === "1") {
      await sendChatGptTabMessage({ type: "PDD_CHATGPT_AUTOSEND_STOP" });
      els.autoSendStartBtn.textContent = "Start Auto-Send";
      els.autoSendStartBtn.dataset.sending = "0";
      els.gptStatus.textContent = "Stopping Auto-Send...";
      els.gptStatus.className = "status-line";
      return;
    }

    let prompts = null;
    if (autoSendMode === "multi") {
      const blocks = parsePromptBlocks(els.multiPromptTextarea.value);
      if (blocks.length > 0) {
        prompts = blocks;
      } else if (Array.isArray(state.autoSendQueue) && state.autoSendQueue.length > 0) {
        prompts = state.autoSendQueue.map((q) => q.text);
      } else {
        throw new Error("Paste your prompts first and click Build To-Do List.");
      }
      els.todoListContainer.style.display = "block";
    }

    const promptText = els.autoSendPromptInput.value.trim() || "Next";
    const maxTurns = Number(els.autoSendMaxSelect.value) || 10;
    els.autoSendStartBtn.textContent = "Stop Auto-Send";
    els.autoSendStartBtn.dataset.sending = "1";
    els.gptStatus.textContent = prompts
      ? `Sending ${prompts.length} queued prompts...`
      : `Auto-Send running (${maxTurns}x "${promptText}")...`;
    els.gptStatus.className = "status-line ok";
    await sendChatGptTabMessage({ type: "PDD_CHATGPT_AUTOSEND_START", promptText, maxTurns, prompts });
  } catch (err) {
    els.gptStatus.textContent = err?.message || "Open a ChatGPT tab first.";
    els.gptStatus.className = "status-line err";
  } finally {
    refreshTabState();
  }
});

for (const [elKey, settingKey] of toggleBindings) {
  els[elKey].addEventListener("change", async () => {
    state[settingKey] = els[elKey].checked;
    await chrome.storage.local.set({ [settingKey]: els[elKey].checked });
    flashSaved();
  });
}

// Style sliders & custom colors
let sliderTimer = null;
function scheduleSaveStyle(key, val) {
  clearTimeout(sliderTimer);
  sliderTimer = setTimeout(async () => {
    await chrome.storage.local.set({ [key]: val });
    flashSaved();
  }, 150);
}

els.opacitySlider.addEventListener("input", () => {
  state.buttonOpacity = Number(els.opacitySlider.value);
  els.opacityVal.textContent = `${state.buttonOpacity}%`;
  renderPreview();
  scheduleSaveStyle("buttonOpacity", state.buttonOpacity);
});

els.blurSlider.addEventListener("input", () => {
  state.buttonBlur = Number(els.blurSlider.value);
  els.blurVal.textContent = `${state.buttonBlur}px`;
  renderPreview();
  scheduleSaveStyle("buttonBlur", state.buttonBlur);
});

els.customBgInput.addEventListener("input", () => {
  state.customBgColor = els.customBgInput.value;
  renderPreview();
  scheduleSaveStyle("customBgColor", state.customBgColor);
});

els.customTextInput.addEventListener("input", () => {
  state.customTextColor = els.customTextInput.value;
  renderPreview();
  scheduleSaveStyle("customTextColor", state.customTextColor);
});

let textDebounce = null;
els.buttonTextInput.addEventListener("input", () => {
  state.buttonText = els.buttonTextInput.value;
  renderPreview();
  clearTimeout(textDebounce);
  textDebounce = setTimeout(async () => {
    const clean = els.buttonTextInput.value.trim() || "Download";
    await chrome.storage.local.set({ buttonText: clean });
    flashSaved();
  }, 220);
});

let folderDebounce = null;
els.folderInput.addEventListener("input", () => {
  clearTimeout(folderDebounce);
  folderDebounce = setTimeout(async () => {
    const clean = els.folderInput.value.replace(/[<>:"\\|?*\x00-\x1f]/g, "").trim();
    await chrome.storage.local.set({ folderName: clean });
    flashSaved();
  }, 300);
});

els.openFinderFolderBtn.addEventListener("click", () => {
  chrome.runtime.sendMessage({ type: "PDD_SHOW_DEFAULT_FOLDER" });
});

els.changeBrowserDirBtn.addEventListener("click", () => {
  chrome.runtime.sendMessage({ type: "PDD_OPEN_DOWNLOAD_SETTINGS" });
});

els.clearCacheBtn.addEventListener("click", async () => {
  await chrome.storage.local.set({ downloadedIds: [] });
  els.cacheCountLabel.textContent = "0 items remembered";
  flashSaved();
});

els.clearHistoryBtn.addEventListener("click", async () => {
  await chrome.storage.local.set({ recentDownloads: [] });
  renderHistory([]);
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes.downloadCount) {
    els.downloadCountPill.textContent = `${Number(changes.downloadCount.newValue) || 0} saved`;
  }
  if (changes.recentDownloads) {
    renderHistory(changes.recentDownloads.newValue);
  }
  if (changes.queueStatus) {
    state.queueStatus = changes.queueStatus.newValue;
    renderQueueStatus(state.queueStatus);
  }
  if (changes.autoSendQueue) {
    state.autoSendQueue = changes.autoSendQueue.newValue;
    renderTodoQueue(state.autoSendQueue);
  }
  if (changes.downloadedIds) {
    const len = Array.isArray(changes.downloadedIds.newValue) ? changes.downloadedIds.newValue.length : 0;
    els.cacheCountLabel.textContent = `${len} items remembered`;
  }
});

async function checkYtHelper() {
  try {
    const res = await chrome.runtime.sendMessage({ type: "PDD_CHECK_YTDLP" });
    if (res?.ok) {
      els.ytHelperStatus.textContent = "Connected (1080p/4K & MP3 ready)";
      els.ytHelperStatus.style.color = "#16a34a";
      return;
    }
  } catch (_) {}
  els.ytHelperStatus.textContent = "Offline — run local_bridge/start_helper.command";
  els.ytHelperStatus.style.color = "#6e6e73";
}

els.ytHelperRefreshBtn.addEventListener("click", checkYtHelper);

els.viewDlToggle.addEventListener("change", async () => {
  const active = els.viewDlToggle.checked;
  state.viewAsDownload = active;
  await chrome.storage.local.set({ viewAsDownload: active });
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id) {
      await chrome.tabs.sendMessage(tab.id, { type: "PDD_TOGGLE_VIEW_DOWNLOAD", active });
    }
  } catch (_) {}
  flashSaved();
});

// Page Media List
function renderMediaList() {
  const filtered = scannedListItems.filter((item) => listFilter === "all" || item.mediaType === listFilter);
  if (filtered.length === 0) {
    els.mediaListItems.innerHTML = '<div class="empty-history">No matching media found on page</div>';
    els.listDlBtn.disabled = true;
    els.listZipBtn.disabled = true;
    return;
  }

  els.mediaListItems.innerHTML = "";
  for (const item of filtered) {
    const row = document.createElement("label");
    row.className = "history-item";
    row.style.cursor = "pointer";

    const left = document.createElement("div");
    left.className = "history-left";

    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = true;
    cb.dataset.idx = String(item.index);
    cb.className = "pdd-list-cb";

    const badge = document.createElement("span");
    badge.className = `type-badge ${item.mediaType === "video" ? "vid" : "img"}`;
    badge.textContent = item.mediaType === "video" ? "VID" : "IMG";

    const title = document.createElement("span");
    title.className = "history-name";
    title.textContent = item.title || `Item ${item.index + 1}`;

    left.appendChild(cb);
    left.appendChild(badge);
    left.appendChild(title);
    row.appendChild(left);

    if (item.alreadySaved) {
      const savedTag = document.createElement("span");
      savedTag.style.cssText = "font-size:10px; color:#16a34a; font-weight:600;";
      savedTag.textContent = "Saved ✓";
      row.appendChild(savedTag);
    }

    els.mediaListItems.appendChild(row);
  }

  els.listDlBtn.disabled = false;
  els.listZipBtn.disabled = false;
}

els.listFilterControl.addEventListener("click", (e) => {
  const btn = e.target.closest(".seg-btn");
  if (!btn) return;
  listFilter = btn.dataset.val;
  setSegmentedActive(els.listFilterControl, listFilter);
  renderMediaList();
});

els.scanListBtn.addEventListener("click", async () => {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const res = await chrome.tabs.sendMessage(tab.id, { type: "PDD_LIST_MEDIA" });
    if (res?.ok) {
      scannedListItems = res.items || [];
      renderMediaList();
    }
  } catch (_) {
    els.mediaListItems.innerHTML = '<div class="empty-history">Open Pinterest or Instagram tab first</div>';
  }
});

async function downloadCheckedList(asZip) {
  const indices = Array.from(els.mediaListItems.querySelectorAll(".pdd-list-cb:checked")).map((cb) =>
    Number(cb.dataset.idx)
  );
  if (indices.length === 0) return;

  els.listDlBtn.disabled = true;
  els.listZipBtn.disabled = true;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const res = await chrome.tabs.sendMessage(tab.id, {
      type: "PDD_DOWNLOAD_BY_INDICES",
      indices,
      asZip,
    });
    if (res?.ok) {
      els.bulkStatus.textContent = res.skippedAll
        ? "All checked items were already saved!"
        : asZip
        ? `Packing ${res.queued} items into ZIP...`
        : `Queued ${res.queued} items!`;
      els.bulkStatus.className = "status-line ok";
    }
  } catch (err) {
    els.bulkStatus.textContent = err?.message || "Failed to queue items.";
    els.bulkStatus.className = "status-line err";
  } finally {
    els.listDlBtn.disabled = false;
    els.listZipBtn.disabled = false;
  }
}

els.listDlBtn.addEventListener("click", () => downloadCheckedList(false));
els.listZipBtn.addEventListener("click", () => downloadCheckedList(true));

// Style Profiles Save / Apply / Reset
const STYLE_KEYS = [
  "buttonTheme",
  "customBgColor",
  "customTextColor",
  "buttonOpacity",
  "buttonBlur",
  "buttonPosition",
  "buttonSize",
  "buttonStyle",
  "buttonIcon",
  "buttonText",
  "folderName",
];

function renderProfiles() {
  const presets = Array.isArray(state.stylePresets) ? state.stylePresets : [];
  els.profilesList.innerHTML = "";
  for (let i = 0; i < presets.length; i++) {
    const p = presets[i];
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "mini-btn blue";
    chip.textContent = p.name;
    chip.title = "Click to apply profile";
    chip.addEventListener("click", async () => {
      Object.assign(state, p.config);
      await chrome.storage.local.set(p.config);
      initPopup();
      flashSaved();
    });

    const del = document.createElement("button");
    del.type = "button";
    del.className = "mini-btn gray";
    del.textContent = "×";
    del.style.padding = "4px 6px";
    del.title = "Delete profile";
    del.addEventListener("click", async () => {
      const next = state.stylePresets.filter((_, idx) => idx !== i);
      state.stylePresets = next;
      await chrome.storage.local.set({ stylePresets: next });
      renderProfiles();
    });

    const wrap = document.createElement("div");
    wrap.style.cssText = "display:inline-flex; gap:2px;";
    wrap.appendChild(chip);
    wrap.appendChild(del);
    els.profilesList.appendChild(wrap);
  }
}

els.saveProfileBtn.addEventListener("click", async () => {
  const name = els.profileNameInput.value.trim();
  if (!name) return;
  const config = {};
  for (const k of STYLE_KEYS) config[k] = state[k];
  const next = [{ name, config }, ...(state.stylePresets || []).filter((p) => p.name !== name)].slice(0, 8);
  state.stylePresets = next;
  els.profileNameInput.value = "";
  await chrome.storage.local.set({ stylePresets: next });
  renderProfiles();
  flashSaved();
});

els.resetStyleBtn.addEventListener("click", async () => {
  const resetObj = {};
  for (const k of STYLE_KEYS) resetObj[k] = DEFAULT_SETTINGS[k];
  Object.assign(state, resetObj);
  await chrome.storage.local.set(resetObj);
  initPopup();
  flashSaved();
});

initPopup();
