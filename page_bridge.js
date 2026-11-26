(() => {
  if (window.__PDD_BRIDGE_INSTALLED__) return;
  window.__PDD_BRIDGE_INSTALLED__ = true;

  const pinIndex = new Map(); // id -> { videoUrls, hlsUrls, imageUrls, slides: [], title }
  const thumbHashToVideo = new Map();
  const igIndex = new Map(); // shortcode/pk -> { videoUrls, imageUrls, slides: [], title }

  const MEDIA_URL_REGEX = /https?(?::|\\u003A)(?:\\u002F|\\\/|\/){2}[^"'\s<>]+pinimg\.com[^"'\s<>]+\.(?:mp4|m3u8)(?:\?[^"'\s<>]*)?/gi;
  const VIDEO_PATH_KEY_REGEX = /\/([a-f0-9]{2}\/[a-f0-9]{2}\/[a-f0-9]{2}\/[a-f0-9]{12,64})\./i;

  function cleanEscapedUrl(raw) {
    if (!raw || typeof raw !== "string") return "";
    return raw
      .replace(/\\u002F/gi, "/")
      .replace(/\\u003A/gi, ":")
      .replace(/\\\//g, "/")
      .replace(/&amp;/g, "&")
      .replace(/\\/g, "");
  }

  function ensurePinEntry(pinId) {
    const id = String(pinId);
    let entry = pinIndex.get(id);
    if (!entry) {
      entry = { videoUrls: new Set(), hlsUrls: new Set(), imageUrls: new Set(), slides: [], title: "" };
      pinIndex.set(id, entry);
      if (pinIndex.size > 5000) {
        pinIndex.delete(pinIndex.keys().next().value);
      }
    }
    return entry;
  }

  function ensureIgEntry(key) {
    const id = String(key);
    let entry = igIndex.get(id);
    if (!entry) {
      entry = { videoUrls: new Set(), imageUrls: new Set(), slides: [], title: "" };
      igIndex.set(id, entry);
      if (igIndex.size > 2000) {
        igIndex.delete(igIndex.keys().next().value);
      }
    }
    return entry;
  }

  function deriveMp4FromHash(key) {
    return [
      `https://v1.pinimg.com/videos/mc/720p/${key}.mp4`,
      `https://v1.pinimg.com/videos/mc/expMp4/${key}.mp4`,
      `https://v1.pinimg.com/videos/iht/expmp4/${key}.mp4`,
      `https://v1.pinimg.com/videos/iht/720p/${key}.mp4`,
    ];
  }

  function indexVideoUrl(rawUrl, pinId) {
    const url = cleanEscapedUrl(rawUrl);
    if (!url || !/^https?:\/\//i.test(url)) return;

    const isMp4 = /\.mp4(\?|$)/i.test(url);
    const isHls = /\.m3u8(\?|$)/i.test(url);
    if (!isMp4 && !isHls) return;

    if (pinId) {
      const entry = ensurePinEntry(pinId);
      if (isMp4) entry.videoUrls.add(url);
      else entry.hlsUrls.add(url);
    }

    const hashMatch = url.match(VIDEO_PATH_KEY_REGEX);
    if (hashMatch) {
      const key = hashMatch[1].toLowerCase();
      let set = thumbHashToVideo.get(key);
      if (!set) {
        set = new Set();
        thumbHashToVideo.set(key, set);
      }
      set.add(url);
    }
  }

  function extractFromVideoList(videoList, pinId) {
    if (!videoList || typeof videoList !== "object") return { mp4: [], hls: [] };
    const preferredOrder = [
      "V_1080P",
      "V_720P",
      "V_EXP7",
      "V_EXP6",
      "V_EXP5",
      "V_EXP4",
      "V_EXP3",
      "V_480P",
      "V_360P",
      "V_HLSV4",
      "V_HLSV3_WEB",
      "V_HLSV3_MOBILE",
    ];
    const mp4 = [];
    const hls = [];

    const addItem = (item) => {
      if (!item || typeof item.url !== "string") return;
      const u = cleanEscapedUrl(item.url);
      if (/\.mp4(\?|$)/i.test(u)) {
        if (!mp4.includes(u)) mp4.push(u);
        indexVideoUrl(u, pinId);
      } else if (/\.m3u8(\?|$)/i.test(u)) {
        if (!hls.includes(u)) hls.push(u);
        indexVideoUrl(u, pinId);
      }
    };

    for (const key of preferredOrder) {
      if (videoList[key]) addItem(videoList[key]);
    }
    for (const item of Object.values(videoList)) {
      addItem(item);
    }
    return { mp4, hls };
  }

  function extractPinterestSlides(node, entry) {
    const slides = [];
    if (Array.isArray(node.story_pin_data?.pages)) {
      for (const page of node.story_pin_data.pages) {
        for (const block of page?.blocks || []) {
          if (block?.video?.video_list) {
            const res = extractFromVideoList(block.video.video_list, null);
            const cands = [...res.mp4, ...res.hls];
            if (cands.length > 0) slides.push({ mediaType: "video", candidates: cands });
          } else if (block?.image?.images?.originals?.url || block?.image?.images?.orig?.url) {
            const u = cleanEscapedUrl(block.image.images.originals?.url || block.image.images.orig?.url);
            if (u) slides.push({ mediaType: "image", candidates: [u] });
          }
        }
      }
    }
    if (Array.isArray(node.carousel_data?.carousel_slots)) {
      for (const slot of node.carousel_data.carousel_slots) {
        if (slot?.videos?.video_list) {
          const res = extractFromVideoList(slot.videos.video_list, null);
          const cands = [...res.mp4, ...res.hls];
          if (cands.length > 0) slides.push({ mediaType: "video", candidates: cands });
        } else if (slot?.images?.orig?.url || slot?.images?.["736x"]?.url) {
          const u = cleanEscapedUrl(slot.images.orig?.url || slot.images["736x"]?.url);
          if (u) slides.push({ mediaType: "image", candidates: [u] });
        }
      }
    }
    if (slides.length > 0 && entry) {
      entry.slides = slides;
    }
    return slides;
  }

  function indexInstagramMediaObject(node) {
    if (!node || typeof node !== "object") return;
    const keys = [];
    if (typeof node.code === "string" && node.code) keys.push(node.code);
    if (typeof node.shortcode === "string" && node.shortcode) keys.push(node.shortcode);
    if (typeof node.pk === "string" || typeof node.pk === "number") keys.push(String(node.pk));
    if (typeof node.id === "string" && /^\d{8,}/.test(node.id)) keys.push(node.id.split("_")[0]);

    const hasIgMedia =
      Array.isArray(node.video_versions) ||
      node.image_versions2?.candidates ||
      Array.isArray(node.carousel_media) ||
      node.video_url ||
      node.display_url ||
      node.edge_sidecar_to_children;

    if (!hasIgMedia || keys.length === 0) return;

    const extractSingle = (item) => {
      const vids = [];
      const imgs = [];
      if (Array.isArray(item.video_versions)) {
        const sorted = [...item.video_versions].sort((a, b) => (b.width || 0) - (a.width || 0));
        for (const v of sorted) {
          if (v?.url) vids.push(cleanEscapedUrl(v.url));
        }
      }
      if (typeof item.video_url === "string") vids.push(cleanEscapedUrl(item.video_url));

      if (Array.isArray(item.image_versions2?.candidates)) {
        const sorted = [...item.image_versions2.candidates].sort((a, b) => (b.width || 0) - (a.width || 0));
        for (const im of sorted) {
          if (im?.url) imgs.push(cleanEscapedUrl(im.url));
        }
      }
      if (typeof item.display_url === "string") imgs.push(cleanEscapedUrl(item.display_url));
      return { vids, imgs };
    };

    const slides = [];
    if (Array.isArray(node.carousel_media)) {
      for (const child of node.carousel_media) {
        const { vids, imgs } = extractSingle(child);
        if (vids.length > 0) slides.push({ mediaType: "video", candidates: vids });
        else if (imgs.length > 0) slides.push({ mediaType: "image", candidates: imgs });
      }
    } else if (Array.isArray(node.edge_sidecar_to_children?.edges)) {
      for (const edge of node.edge_sidecar_to_children.edges) {
        if (!edge?.node) continue;
        const { vids, imgs } = extractSingle(edge.node);
        if (vids.length > 0) slides.push({ mediaType: "video", candidates: vids });
        else if (imgs.length > 0) slides.push({ mediaType: "image", candidates: imgs });
      }
    }

    const { vids, imgs } = extractSingle(node);
    const title = node.caption?.text || node.edge_media_to_caption?.edges?.[0]?.node?.text || "";

    for (const key of keys) {
      const entry = ensureIgEntry(key);
      vids.forEach((u) => entry.videoUrls.add(u));
      imgs.forEach((u) => entry.imageUrls.add(u));
      if (slides.length > 0) entry.slides = slides;
      if (!entry.title && typeof title === "string" && title.trim()) {
        entry.title = title.trim().slice(0, 80);
      }
    }
  }

  function indexObject(node) {
    if (!node || typeof node !== "object") return;
    const host = window.location.hostname;

    if (host.includes("instagram.com")) {
      indexInstagramMediaObject(node);
      return;
    }

    const maybePinId =
      typeof node.id === "string" && /^\d{6,24}$/.test(node.id)
        ? node.id
        : typeof node.pin_id === "string" && /^\d{6,24}$/.test(node.pin_id)
        ? node.pin_id
        : typeof node.entityId === "string" && /^\d{6,24}$/.test(node.entityId)
        ? node.entityId
        : null;

    if (maybePinId) {
      const entry = ensurePinEntry(maybePinId);
      if (!entry.title) {
        const t = node.title || node.grid_title || node.seo_title || node.description;
        if (typeof t === "string" && t.trim()) entry.title = t.trim().slice(0, 100);
      }
      if (node.images && typeof node.images === "object") {
        const origUrl = node.images.orig?.url || node.images.originals?.url || node.images["736x"]?.url;
        if (typeof origUrl === "string") entry.imageUrls.add(cleanEscapedUrl(origUrl));
      }
      if (node.videos?.video_list) {
        extractFromVideoList(node.videos.video_list, maybePinId);
      }
      extractPinterestSlides(node, entry);
    }

    if (node.video_list && typeof node.video_list === "object") {
      extractFromVideoList(node.video_list, maybePinId);
    }
  }

  function walkObject(root, maxNodes = 4500) {
    if (!root || typeof root !== "object") return;
    const queue = [root];
    const visited = new Set();
    let count = 0;

    while (queue.length > 0 && count < maxNodes) {
      const node = queue.shift();
      if (!node || typeof node !== "object" || visited.has(node)) continue;
      visited.add(node);
      count++;

      indexObject(node);

      if (Array.isArray(node)) {
        for (let i = 0; i < node.length; i++) {
          if (node[i] && typeof node[i] === "object") queue.push(node[i]);
        }
      } else {
        for (const key of Object.keys(node)) {
          if (key.startsWith("_") && key !== "__typename") continue;
          const val = node[key];
          if (val && typeof val === "object") queue.push(val);
        }
      }
    }
  }

  function scanTextPayload(text) {
    if (!text || typeof text !== "string") return;
    const isRelevant =
      text.includes("pinimg.com") ||
      text.includes("video_list") ||
      text.includes("video_versions") ||
      text.includes("image_versions2");
    if (!isRelevant) return;

    const matches = text.match(MEDIA_URL_REGEX);
    if (matches) {
      for (const rawUrl of matches) {
        indexVideoUrl(rawUrl, null);
      }
    }

    const trimmed = text.trim();
    if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
      try {
        walkObject(JSON.parse(trimmed));
      } catch (_) {}
    }
  }

  function scanDocumentScripts() {
    try {
      const scripts = document.querySelectorAll("script");
      for (const script of scripts) {
        if (script.src) continue;
        const txt = script.textContent;
        if (txt) scanTextPayload(txt);
      }
    } catch (_) {}
  }

  const originalFetch = window.fetch;
  if (typeof originalFetch === "function") {
    window.fetch = function (...args) {
      const promise = originalFetch.apply(this, args);
      promise
        .then((res) => {
          try {
            const ct = res.headers?.get("content-type") || "";
            if (!ct.includes("json") && !ct.includes("javascript") && !ct.includes("text")) return;
            res
              .clone()
              .text()
              .then((text) => scanTextPayload(text))
              .catch(() => {});
          } catch (_) {}
        })
        .catch(() => {});
      return promise;
    };
  }

  const origOpen = XMLHttpRequest.prototype.open;
  const origSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    this.__pddUrl = typeof url === "string" ? url : "";
    return origOpen.call(this, method, url, ...rest);
  };
  XMLHttpRequest.prototype.send = function (...args) {
    this.addEventListener("load", function () {
      try {
        const ct = this.getResponseHeader("content-type") || "";
        if (!ct.includes("json") && !ct.includes("text")) return;
        if (typeof this.responseText === "string") {
          scanTextPayload(this.responseText);
        }
      } catch (_) {}
    });
    return origSend.apply(this, args);
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", scanDocumentScripts, { once: true });
  } else {
    scanDocumentScripts();
  }

  function inspectReactFiberOnElement(el) {
    const out = { mp4Urls: [], hlsUrls: [], imageUrls: [], slides: [], title: "", pinId: "" };
    if (!el || typeof el !== "object") return out;

    let current = el;
    for (let hop = 0; hop < 16 && current; hop++) {
      const keys = Object.keys(current);
      const fiberKey = keys.find(
        (k) =>
          k.startsWith("__reactFiber$") ||
          k.startsWith("__reactInternalInstance$") ||
          k.startsWith("__reactProps$")
      );
      if (fiberKey) {
        let fiber = current[fiberKey];
        for (let up = 0; up < 20 && fiber; up++) {
          const props = fiber.memoizedProps || fiber;
          if (props && typeof props === "object") {
            const candidates = [
              props.pin,
              props.pinData,
              props.data?.pin,
              props.data,
              props.node,
              props.item,
              props.storyPin,
              props.post,
              props.media,
            ];
            for (const cand of candidates) {
              if (!cand || typeof cand !== "object") continue;

              // Instagram fiber
              if (Array.isArray(cand.video_versions) || cand.image_versions2 || cand.carousel_media) {
                indexInstagramMediaObject(cand);
                const code = cand.code || cand.shortcode;
                if (code && igIndex.has(code)) {
                  const ig = igIndex.get(code);
                  ig.videoUrls.forEach((u) => out.mp4Urls.push(u));
                  ig.imageUrls.forEach((u) => out.imageUrls.push(u));
                  if (ig.slides.length) out.slides = ig.slides;
                  if (ig.title) out.title = ig.title;
                }
              }

              // Pinterest fiber
              if (typeof cand.id === "string" && /^\d{6,24}$/.test(cand.id)) {
                out.pinId = out.pinId || cand.id;
              }
              if (!out.title) {
                const t = cand.title || cand.grid_title || cand.seo_title || cand.description;
                if (typeof t === "string" && t.trim()) out.title = t.trim().slice(0, 100);
              }
              if (cand.images?.orig?.url) out.imageUrls.push(cleanEscapedUrl(cand.images.orig.url));
              if (cand.videos?.video_list) {
                const res = extractFromVideoList(cand.videos.video_list, out.pinId);
                out.mp4Urls.push(...res.mp4);
                out.hlsUrls.push(...res.hls);
              }
              const slides = extractPinterestSlides(cand, null);
              if (slides.length > 0 && out.slides.length === 0) {
                out.slides = slides;
              }
            }
          }
          fiber = fiber.return;
        }
        if (out.mp4Urls.length > 0 || out.hlsUrls.length > 0 || out.imageUrls.length > 0 || out.slides.length > 0) {
          break;
        }
      }
      current = current.parentElement;
    }
    return out;
  }

  function resolveYoutubePlayer() {
    const out = { videoUrls: [], title: "", videoId: "" };
    try {
      const moviePlayer = document.querySelector("#movie_player");
      const player =
        (typeof moviePlayer?.getPlayerResponse === "function" ? moviePlayer.getPlayerResponse() : null) ||
        document.querySelector("ytd-watch-flexy")?.playerData ||
        window.ytInitialPlayerResponse;

      if (player && typeof player === "object") {
        out.title = player.videoDetails?.title || "";
        out.videoId = player.videoDetails?.videoId || "";
        const formats = player.streamingData?.formats || [];
        const direct = formats
          .filter((f) => typeof f.url === "string" && /video\/mp4/i.test(f.mimeType || ""))
          .sort((a, b) => (b.height || 0) - (a.height || 0))
          .map((f) => f.url);
        out.videoUrls.push(...direct);
      }
    } catch (_) {}
    return out;
  }

  document.addEventListener("pdd-resolve-request", (event) => {
    const detail = event.detail || {};
    const requestId = detail.requestId;
    const platform = detail.platform || "pinterest";
    const pinId = detail.pinId ? String(detail.pinId) : "";
    const posterUrl = detail.posterUrl ? String(detail.posterUrl) : "";

    if (platform === "youtube") {
      const yt = resolveYoutubePlayer();
      window.postMessage(
        {
          source: "PDD_BRIDGE",
          type: "PDD_RESOLVE_RESPONSE",
          requestId,
          videoUrls: yt.videoUrls,
          imageUrls: [],
          slides: [],
          title: yt.title,
          pinId: yt.videoId,
        },
        "*"
      );
      return;
    }

    const mp4Urls = new Set();
    const hlsUrls = new Set();
    const imageUrls = new Set();
    let slides = [];
    let title = "";

    if (platform === "instagram") {
      if (pinId && igIndex.has(pinId)) {
        const entry = igIndex.get(pinId);
        entry.videoUrls.forEach((u) => mp4Urls.add(u));
        entry.imageUrls.forEach((u) => imageUrls.add(u));
        if (entry.slides.length) slides = entry.slides;
        if (entry.title) title = entry.title;
      }
      if (event.target instanceof Element) {
        const fiberInfo = inspectReactFiberOnElement(event.target);
        fiberInfo.mp4Urls.forEach((u) => mp4Urls.add(u));
        fiberInfo.imageUrls.forEach((u) => imageUrls.add(u));
        if (slides.length === 0 && fiberInfo.slides.length) slides = fiberInfo.slides;
        if (!title && fiberInfo.title) title = fiberInfo.title;
      }
      window.postMessage(
        {
          source: "PDD_BRIDGE",
          type: "PDD_RESOLVE_RESPONSE",
          requestId,
          videoUrls: Array.from(mp4Urls),
          imageUrls: Array.from(imageUrls),
          slides,
          title,
        },
        "*"
      );
      return;
    }

    // Pinterest
    const addFromEntry = (entry) => {
      if (!entry) return;
      entry.videoUrls.forEach((u) => mp4Urls.add(u));
      entry.hlsUrls.forEach((u) => hlsUrls.add(u));
      entry.imageUrls.forEach((u) => imageUrls.add(u));
      if (slides.length === 0 && entry.slides?.length) slides = entry.slides;
      if (!title && entry.title) title = entry.title;
    };

    if (pinId && pinIndex.has(pinId)) {
      addFromEntry(pinIndex.get(pinId));
    }

    if (posterUrl) {
      const hashMatch = posterUrl.match(VIDEO_PATH_KEY_REGEX);
      if (hashMatch) {
        const key = hashMatch[1].toLowerCase();
        const mapped = thumbHashToVideo.get(key);
        if (mapped) {
          mapped.forEach((u) => {
            if (/\.mp4(\?|$)/i.test(u)) mp4Urls.add(u);
            else if (/\.m3u8(\?|$)/i.test(u)) hlsUrls.add(u);
          });
        }
        for (const derived of deriveMp4FromHash(key)) {
          mp4Urls.add(derived);
        }
      }
    }

    if (event.target instanceof Element) {
      const fiberInfo = inspectReactFiberOnElement(event.target);
      fiberInfo.mp4Urls.forEach((u) => mp4Urls.add(u));
      fiberInfo.hlsUrls.forEach((u) => hlsUrls.add(u));
      fiberInfo.imageUrls.forEach((u) => imageUrls.add(u));
      if (slides.length === 0 && fiberInfo.slides.length) slides = fiberInfo.slides;
      if (!title && fiberInfo.title) title = fiberInfo.title;
      if (!pinId && fiberInfo.pinId && pinIndex.has(fiberInfo.pinId)) {
        addFromEntry(pinIndex.get(fiberInfo.pinId));
      }
    }

    for (const hls of hlsUrls) {
      const hashMatch = hls.match(VIDEO_PATH_KEY_REGEX);
      if (hashMatch) {
        for (const derived of deriveMp4FromHash(hashMatch[1].toLowerCase())) {
          mp4Urls.add(derived);
        }
      }
    }

    window.postMessage(
      {
        source: "PDD_BRIDGE",
        type: "PDD_RESOLVE_RESPONSE",
        requestId,
        videoUrls: [...mp4Urls, ...hlsUrls],
        imageUrls: Array.from(imageUrls),
        slides,
        title,
      },
      "*"
    );
  });
})();
