// Store-only ZIP. Images are already compressed, so deflating them again only burns time.
// Payloads stay as Blob references: building a 500 MB archive copies nothing but headers.

const TABLES = Array.from({ length: 8 }, () => new Uint32Array(256));
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ c >>> 1 : c >>> 1;
  TABLES[0][n] = c;
}
for (let n = 0; n < 256; n++) {
  for (let t = 1; t < 8; t++) TABLES[t][n] = TABLES[t - 1][n] >>> 8 ^ TABLES[0][TABLES[t - 1][n] & 255];
}

/** CRC-32 (IEEE), eight bytes per step. */
export function crc32(bytes) {
  const [t0, t1, t2, t3, t4, t5, t6, t7] = TABLES;
  let c = -1, i = 0;
  for (const end = bytes.length - 7; i < end; i += 8) {
    c ^= bytes[i] | bytes[i + 1] << 8 | bytes[i + 2] << 16 | bytes[i + 3] << 24;
    c = t7[c & 255] ^ t6[c >>> 8 & 255] ^ t5[c >>> 16 & 255] ^ t4[c >>> 24]
      ^ t3[bytes[i + 4]] ^ t2[bytes[i + 5]] ^ t1[bytes[i + 6]] ^ t0[bytes[i + 7]];
  }
  for (; i < bytes.length; i++) c = t0[(c ^ bytes[i]) & 255] ^ c >>> 8;
  return ~c >>> 0;
}

/** Strip path tricks and make names unique, ignoring case as macOS and Windows do. */
export function uniqueNames(names) {
  const taken = new Set();
  return names.map(raw => {
    const name = raw.replace(/[\u0000-\u001f\\/:*?"<>|]/g, "_").replace(/^\.+/, "_") || "image";
    const dot = name.lastIndexOf(".") > 0 ? name.lastIndexOf(".") : name.length;
    let unique = name;
    for (let n = 2; taken.has(unique.toLowerCase()); n++) unique = `${name.slice(0, dot)}-${n}${name.slice(dot)}`;
    taken.add(unique.toLowerCase());
    return unique;
  });
}

/**
 * @param {{name: string, data: Blob | Uint8Array, crc?: number}[]} files Blobs must carry their crc.
 * @returns {Blob}
 */
export function zip(files, when = new Date()) {
  const names = uniqueNames(files.map(file => file.name));
  const time = when.getHours() << 11 | when.getMinutes() << 5 | when.getSeconds() >> 1;
  const date = Math.max(0, when.getFullYear() - 1980) << 9 | when.getMonth() + 1 << 5 | when.getDate();
  const parts = [], directory = [];
  let offset = 0, directorySize = 0;

  files.forEach(({ data, crc }, i) => {
    if (crc === undefined) {
      if (data instanceof Blob) throw new TypeError("A Blob entry needs its crc");
      crc = crc32(data);
    }
    const name = new TextEncoder().encode(names[i]);
    const size = data.size ?? data.byteLength;
    // Local and central records share these 26 bytes.
    const shared = new DataView(new ArrayBuffer(26));
    shared.setUint16(0, 20, true); // version needed: 2.0
    shared.setUint16(2, 0x0800, true); // names are UTF-8
    shared.setUint16(4, 0, true); // stored
    shared.setUint16(6, time, true);
    shared.setUint16(8, date, true);
    shared.setUint32(10, crc, true);
    shared.setUint32(14, size, true);
    shared.setUint32(18, size, true);
    shared.setUint16(22, name.length, true);

    const local = Uint8Array.of(0x50, 0x4b, 3, 4);
    parts.push(local, shared.buffer, name, data);

    const tail = new DataView(new ArrayBuffer(14));
    tail.setUint32(10, offset, true);
    directory.push(Uint8Array.of(0x50, 0x4b, 1, 2, 20, 0), shared.buffer, tail.buffer, name);
    directorySize += 46 + name.length;
    offset += 30 + name.length + size;
  });

  // Past these limits the format needs ZIP64, which older unzip tools reject.
  if (files.length > 0xffff || offset + directorySize > 0xffffffff) {
    throw new RangeError("A ZIP holds up to 4 GB. Download these in smaller batches.");
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x504b0506);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, directorySize, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...directory, end], { type: "application/zip" });
}
