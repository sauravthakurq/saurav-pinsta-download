/**
 * Zero-dependency ZIP archive builder (Store method 0, UTF-8 filenames).
 * Works in MV3 Service Workers without DOM or external libraries.
 */
(() => {
  const CRC_TABLE = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    CRC_TABLE[i] = c >>> 0;
  }

  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  function dosDateTime(date = new Date()) {
    const year = Math.max(1980, date.getFullYear());
    const dosTime =
      ((date.getHours() & 0x1f) << 11) |
      ((date.getMinutes() & 0x3f) << 5) |
      ((date.getSeconds() >> 1) & 0x1f);
    const dosDate =
      (((year - 1980) & 0x7f) << 9) |
      (((date.getMonth() + 1) & 0x0f) << 5) |
      (date.getDate() & 0x1f);
    return { dosTime, dosDate };
  }

  function buildZipArchive(entries) {
    const encoder = new TextEncoder();
    const { dosTime, dosDate } = dosDateTime();
    const localChunks = [];
    const centralChunks = [];
    let offset = 0;

    const usedNames = new Set();

    for (const entry of entries) {
      let cleanName = String(entry.name || "file.bin").replace(/^\/+/, "");
      if (usedNames.has(cleanName)) {
        const dot = cleanName.lastIndexOf(".");
        let n = 2;
        while (true) {
          const candidate =
            dot > 0
              ? `${cleanName.slice(0, dot)}_${n}${cleanName.slice(dot)}`
              : `${cleanName}_${n}`;
          if (!usedNames.has(candidate)) {
            cleanName = candidate;
            break;
          }
          n++;
        }
      }
      usedNames.add(cleanName);

      const nameBytes = encoder.encode(cleanName);
      const dataBytes = entry.data instanceof Uint8Array ? entry.data : new Uint8Array(entry.data);
      const crc = crc32(dataBytes);
      const size = dataBytes.length;

      // Local file header (30 bytes + filename)
      const localHeader = new ArrayBuffer(30);
      const lv = new DataView(localHeader);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true); // version needed
      lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
      lv.setUint16(8, 0, true); // compression: store
      lv.setUint16(10, dosTime, true);
      lv.setUint16(12, dosDate, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, size, true);
      lv.setUint32(22, size, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);

      localChunks.push(new Uint8Array(localHeader), nameBytes, dataBytes);

      // Central directory header (46 bytes + filename)
      const centralHeader = new ArrayBuffer(46);
      const cv = new DataView(centralHeader);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, dosTime, true);
      cv.setUint16(14, dosDate, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);

      centralChunks.push(new Uint8Array(centralHeader), nameBytes);
      offset += 30 + nameBytes.length + size;
    }

    let centralSize = 0;
    for (const c of centralChunks) centralSize += c.length;

    // End of central directory (22 bytes)
    const eocd = new ArrayBuffer(22);
    const ev = new DataView(eocd);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    const totalBytes = offset + centralSize + 22;
    const out = new Uint8Array(totalBytes);
    let ptr = 0;
    for (const c of localChunks) {
      out.set(c, ptr);
      ptr += c.length;
    }
    for (const c of centralChunks) {
      out.set(c, ptr);
      ptr += c.length;
    }
    out.set(new Uint8Array(eocd), ptr);
    return out;
  }

  self.SauravZipBuilder = { buildZipArchive };
})();
