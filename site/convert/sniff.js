// Read format, size, alpha and orientation from the file header alone.
// heme.probe() decodes every pixel, which costs as much as half a conversion,
// so it only runs for the formats this returns null for (SVG, RAW, JXL, TIFF…)
// and for files that look like they carry an HDR gain map, which only it can confirm.

const text = (b, at, n) => String.fromCharCode(...b.subarray(at, at + n));

const latin = new TextDecoder("latin1");
const GAIN_MAP = /hdrgm:|hdr-gain-map|21496:-1|hdrgainmap/i;
const mentionsGainMap = bytes => GAIN_MAP.test(latin.decode(bytes));

/**
 * @param {boolean} whole False when `bytes` is only the head of the file.
 * @returns {{format, width, height, orientation, alpha, animated} | null}
 */
export function sniff(bytes, whole = true) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const info = (format, width, height, extra) =>
    width > 0 && height > 0 ? { format, width, height, orientation: 1, alpha: false, animated: false, ...extra } : null;
  try {
    if (v.getUint32(0) === 0x89504e47) return png(bytes, v, info);
    if (v.getUint16(0) === 0xffd8) return jpeg(bytes, v, info, whole);
    if (text(bytes, 0, 4) === "RIFF" && text(bytes, 8, 4) === "WEBP") return webp(bytes, v, info);
    if (text(bytes, 0, 4) === "GIF8") return gif(bytes, v, info);
    if (text(bytes, 0, 4) === "qoif") return info("qoi", v.getUint32(4), v.getUint32(8), { alpha: bytes[12] === 4 });
    if (text(bytes, 0, 4) === "8BPS") {
      const channels = v.getUint16(12), mode = v.getUint16(24);
      if (mode === 2) return null; // Indexed transparency lives in the image resources.
      const alpha = mode === 1 && channels >= 2 || mode === 3 && channels >= 4;
      if (alpha) {
        // In layered files the extra channel may instead be a saved selection.
        let at = 26;
        at += 4 + v.getUint32(at); // color mode data
        at += 4 + v.getUint32(at); // image resources
        if (v.getUint32(at) || v.getUint16(4) === 2 && v.getUint32(at + 4)) return null;
      }
      return info("psd", v.getUint32(18), v.getUint32(14), { alpha });
    }
    if (text(bytes, 0, 2) === "BM" && v.getUint32(14, true) >= 40) {
      return info("bmp", Math.abs(v.getInt32(18, true)), Math.abs(v.getInt32(22, true)), { alpha: v.getUint16(28, true) === 32 });
    }
    if (text(bytes, 4, 4) === "ftyp") return heif(bytes, v, info);
  } catch (error) {
    // A header that runs past the slice we were given. The caller falls back.
    if (!(error instanceof RangeError)) throw error;
  }
  return null;
}

function png(b, v, info) {
  let alpha = b[25] === 4 || b[25] === 6, animated = false, orientation = 1;
  for (let at = 8; ; at += 12 + v.getUint32(at)) {
    const type = text(b, at + 4, 4);
    if (type === "IDAT") break;
    if (type === "tRNS") alpha = true;
    if (type === "acTL") animated = true;
    if (type === "eXIf") orientation = exifOrientation(v, at + 8, at + 8 + v.getUint32(at));
  }
  return info("png", v.getUint32(16), v.getUint32(20), { alpha, animated, orientation });
}

function jpeg(b, v, info, whole) {
  let orientation = 1, exif = false, multi = false;
  for (let at = 2; ;) {
    if (v.getUint8(at) !== 0xff) return null;
    while (v.getUint8(at) === 0xff) at++;
    const tag = b[at++];
    if (tag === 0xda || tag === 0xd9) return null;
    if (!exif && tag === 0xe1 && text(b, at + 2, 4) === "Exif") {
      exif = true;
      orientation = exifOrientation(v, at + 8, at + v.getUint16(at));
    }
    if (tag === 0xe1 || tag === 0xe2) {
      const segment = b.subarray(at + 2, at + v.getUint16(at));
      if (mentionsGainMap(segment)) return null;
      multi ||= text(segment, 0, 4) === "MPF\0";
    }
    // Multi-picture files also hold plain previews. The label may only be on the second image.
    if (tag >= 0xc0 && multi && (!whole || mentionsGainMap(b))) return null;
    if (tag >= 0xc0 && tag <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(tag)) {
      return info("jpeg", v.getUint16(at + 5), v.getUint16(at + 3), { orientation });
    }
    at += v.getUint16(at);
  }
}

function exifOrientation(v, start, end) {
  const little = v.getUint16(start) === 0x4949;
  const dir = start + v.getUint32(start + 4, little);
  if (dir + 2 > end) return 1;
  for (let i = 0, n = v.getUint16(dir, little); i < n; i++) {
    const at = dir + 2 + i * 12;
    if (at + 12 > end) break;
    if (v.getUint16(at, little) === 0x0112) {
      const value = v.getUint16(at + 8, little);
      return value >= 1 && value <= 8 ? value : 1;
    }
  }
  return 1;
}

function webp(b, v, info) {
  const kind = text(b, 12, 4);
  if (kind === "VP8X") {
    const u24 = at => v.getUint16(at, true) | v.getUint8(at + 2) << 16;
    let orientation = 1;
    if (b[20] & 8) {
      // EXIF trails the pixels. Hop over chunks to it, or throw when only the head was read.
      let at = 30;
      while (v.getUint32(at) !== 0x45584946) at += 8 + v.getUint32(at + 4, true) + (b[at + 4] & 1);
      const start = at + 8 + (text(b, at + 8, 4) === "Exif" ? 6 : 0);
      orientation = exifOrientation(v, start, at + 8 + v.getUint32(at + 4, true));
    }
    return info("webp", u24(24) + 1, u24(27) + 1, { orientation, alpha: !!(b[20] & 16), animated: !!(b[20] & 2) });
  }
  if (kind === "VP8L") {
    const bits = v.getUint32(21, true);
    return info("webp", (bits & 0x3fff) + 1, (bits >>> 14 & 0x3fff) + 1, { alpha: !!(bits >>> 28 & 1) });
  }
  if (kind === "VP8 ") return info("webp", v.getUint16(26, true) & 0x3fff, v.getUint16(28, true) & 0x3fff);
  return null;
}

function gif(b, v, info) {
  const table = flags => flags & 128 ? 3 << (flags & 7) + 1 : 0;
  let at = 13 + table(b[10]), alpha = false, frames = 0;
  const skipBlocks = () => { while (v.getUint8(at)) at += b[at] + 1; at++; };
  // Two frames settle it. A truncated slice after the first still says enough.
  while (frames < 2 && at < b.length) {
    if (b[at] === 0x21) {
      if (b[at + 1] === 0xf9 && b[at + 3] & 1) alpha = true;
      at += 2;
      if (at < b.length) skipBlocks();
    } else if (b[at] === 0x2c) {
      frames++;
      if (frames === 2) break;
      at += 10 + table(v.getUint8(at + 9)) + 1;
      try { skipBlocks(); } catch { return null; }
    } else break;
  }
  return info("gif", v.getUint16(6, true), v.getUint16(8, true), { alpha, animated: frames > 1 });
}

// AVIF and HEIC. The biggest ispe is the primary image: tiles and thumbnails are smaller.
function heif(b, v, info) {
  const brands = text(b, 8, Math.min(v.getUint32(0), 64) - 8);
  const format = /avi[fs]/.test(brands) ? "avif" : /hei|hev|mif1|msf1/.test(brands) ? "heic" : null;
  if (!format) return null;
  let width = 0, height = 0, alpha = false, gainMap = false, done = false;
  const walk = (at, end) => {
    while (at + 8 <= end) {
      const size = v.getUint32(at) || end - at;
      const type = text(b, at + 4, 4);
      if (size < 8) return;
      if (type === "meta") { v.getUint8(at + size - 1); walk(at + 12, at + size); done = true; return; }
      if (type === "iprp" || type === "ipco") walk(at + 8, at + size);
      // Rotation, mirroring and cropping change the visible size. Let the decoder settle those.
      if (type === "irot" && b[at + 8] & 3 || type === "clap") width = NaN;
      if (type === "iinf" && text(b, at + 8, size - 8).includes("tmap")) gainMap = true;
      if (type === "auxC") {
        const kind = text(b, at + 12, size - 12);
        if (kind.includes("alpha")) alpha = true;
        if (kind.includes("hdrgainmap")) gainMap = true;
      }
      if (type === "ispe" && v.getUint32(at + 12) * v.getUint32(at + 16) > width * height) {
        width = v.getUint32(at + 12);
        height = v.getUint32(at + 16);
      }
      at += size;
    }
  };
  walk(0, b.length);
  return done && !gainMap ? info(format, width, height, { alpha, animated: /avis|msf1|hevc/.test(brands.slice(0, 4)) }) : null;
}
