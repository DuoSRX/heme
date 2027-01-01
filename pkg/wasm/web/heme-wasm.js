// ABI v1. All returned arrays own their bytes and survive later calls and memory.grow.
const utf8 = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });

function asBytes(input) {
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  if (ArrayBuffer.isView(input)) {
    return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  }
  throw new TypeError("Expected an ArrayBuffer or typed array");
}

function readMetadata(json) {
  const end = json.indexOf(0);
  if (end < 0) throw new Error("Unterminated Heme metadata");
  return { meta: JSON.parse(decoder.decode(json.subarray(0, end))), end };
}

export class HemeWasm {
  #e;
  // Remember sizes, never views, to avoid re-rendering large previews on every edit.
  #previewSizes = [4 * 1024 * 1024, 16384];
  #heatmapSize = 4 * 1024 * 1024;

  static async load(wasmUrl) {
    const response = await fetch(wasmUrl);
    if (!response.ok) throw new Error(`Fetching Heme failed (HTTP ${response.status})`);
    const { instance } = response.headers.get("content-type") === "application/wasm"
      ? await WebAssembly.instantiateStreaming(response)
      : await WebAssembly.instantiate(await response.arrayBuffer());
    return new HemeWasm(instance);
  }

  constructor(instance) {
    this.#e = instance.exports;
    this.#e.__wasm_call_ctors?.();
    if (this.version() !== 1) throw new Error("Unsupported Heme Wasm ABI");
  }

  version() {
    return this.#e.heme_version() >>> 0;
  }

  // Scope scratch buffers to one synchronous call. Any allocation or export
  // can grow Wasm memory, so only pointers and lengths survive across calls.
  #call(fn, args, sizes, read, allowEmpty = false) {
    const e = this.#e;
    const allocations = [];
    const alloc = size => {
      if (!size) return [0, 0];
      if (size > 0x7fffffff) throw new RangeError("Heme buffer too large");
      const ptr = e.blood_alloc(size, 16) >>> 0;
      if (!ptr) throw new RangeError("Heme Wasm allocation failed");
      allocations.push([ptr, size]);
      return [ptr, size];
    };
    const release = mark => {
      while (allocations.length > mark) e.blood_free(...allocations.pop());
    };
    try {
      // Snapshot both diff inputs before the first allocation can detach either.
      const inputs = args.map(arg => {
        if (typeof arg === "number") return arg;
        const bytes = typeof arg === "string" ? utf8.encode(arg) : asBytes(arg);
        return bytes.buffer === e.memory.buffer ? bytes.slice() : bytes;
      });
      const params = inputs.flatMap(bytes => {
        if (typeof bytes === "number") return [bytes];
        const slice = alloc(bytes.length);
        new Uint8Array(e.memory.buffer, ...slice).set(bytes);
        return slice;
      });
      const mark = allocations.length;
      for (let attempt = 0; attempt < 2; attempt++) {
        const outputs = sizes.map(alloc);
        const start = performance.now();
        const n = fn(...params, ...outputs.flat());
        const elapsed = Math.round((performance.now() - start) * 1000);
        if (n === -2) {
          // Each short-output response supplies all required capacities.
          const view = new DataView(e.memory.buffer);
          sizes = outputs.map(([ptr]) => view.getUint32(ptr, true));
          release(mark);
          continue;
        }
        if (n < 0 || (!allowEmpty && n === 0)) throw new Error("Heme rejected the image, operations or format");
        const views = outputs.map(([ptr, size], i) =>
          new Uint8Array(e.memory.buffer, ptr, i === 0 ? n : size));
        return read(views, elapsed);
      }
      throw new RangeError("Heme output size changed during retry");
    } finally {
      release(0);
    }
  }

  probe(input) {
    return this.#call(this.#e.heme_probe_json, [asBytes(input)], [512],
      ([json]) => JSON.parse(decoder.decode(json)));
  }

  phash(bytes) {
    if (!this.#e.heme_phash) throw new Error("heme.wasm does not export heme_phash");
    return this.#call(this.#e.heme_phash, [asBytes(bytes)], [256],
      ([json]) => JSON.parse(decoder.decode(json)));
  }

  diff(bytesA, bytesB, options = {}) {
    if (!this.#e.heme_diff) throw new Error("heme.wasm does not export heme_diff");
    if (!options || typeof options !== "object" || Array.isArray(options)) {
      throw new TypeError("Expected diff options");
    }
    const { deltaE = 2, heatmap = true, ignoreAlpha = false, autoOrient = true, resizeToMatch = false } = options;
    if (!Number.isFinite(deltaE) || deltaE < 0 || deltaE > 100) {
      throw new RangeError("deltaE must be between 0 and 100");
    }
    if (![heatmap, ignoreAlpha, autoOrient, resizeToMatch].every(value => typeof value === "boolean")) {
      throw new TypeError("Expected boolean diff flags");
    }
    const flags = (heatmap ? 1 : 0) | (ignoreAlpha ? 2 : 0) | (autoOrient ? 4 : 0) | (resizeToMatch ? 8 : 0);
    const start = performance.now();
    return this.#call(this.#e.heme_diff, [asBytes(bytesA), asBytes(bytesB), Math.round(deltaE * 100), flags],
      [heatmap ? this.#heatmapSize : 4, 2048], ([pixels, json]) => {
        const { meta } = readMetadata(json);
        const expected = heatmap && !meta.size_mismatch ? meta.width * meta.height * 4 : 0;
        if (pixels.length !== expected) throw new Error("Invalid Heme heatmap size");
        if (pixels.length) this.#heatmapSize = Math.max(65536, pixels.length);
        return { ...meta, heatmap: pixels.length ? new Uint8ClampedArray(pixels) : null,
          elapsed_ms: performance.now() - start };
      }, true);
  }

  // Example ops string "orient,smartcrop:800x600:attention:lanczos3,sharpen:1:0.5".
  render(input, ops = "", stripHeight = 64, options = {}) {
    if (!Number.isInteger(stripHeight) || stripHeight < 1 || stripHeight > 0xffffffff) {
      throw new RangeError("Invalid strip height");
    }
    const strictColor = Boolean(options && options.strictColor);
    const fn = strictColor ? this.#e.heme_render_rgba_flags : this.#e.heme_render_rgba;
    if (strictColor && !fn) throw new Error("This Heme Wasm build does not support strictColor");
    const args = strictColor
      ? [asBytes(input), String(ops), stripHeight, 64]
      : [asBytes(input), String(ops), stripHeight];
    return this.#call(fn, args,
      this.#previewSizes, ([pixels, json], elapsed) => {
        const { meta, end } = readMetadata(json);
        // The freestanding runtime may have no monotonic clock.
        if (meta.elapsed_us === 0) meta.elapsed_us = elapsed;
        const { width, height } = meta;
        if (pixels.length !== width * height * 4) throw new Error("Invalid Heme raster size");
        this.#previewSizes = [Math.max(65536, pixels.length), Math.max(16384, end + 128)];
        return { rgba: new Uint8ClampedArray(pixels), width, height, meta };
      });
  }

  // AVIF takes quality like JPEG. Preset names select encoder options while
  // the returned MIME type describes the actual PNG or JPEG container.
  transcode(input, ops = "", format = "png", quality = 85, lossless = false, options = {}) {
    if (!Number.isInteger(quality) || quality < 0 || quality > 100) {
      throw new RangeError("Quality must be an integer from 0 to 100");
    }
    const ext = format.trim().toLowerCase().replace(/^\./, "");
    const name = ext === "jpg" || ext === "jpe" ? "jpeg" : ext === "tif" ? "tiff" : ext;
    const container = /^(png8|png-palette)$/.test(name) ? "png"
      : /^jpe?g-(trellis|444)$/.test(name) ? "jpeg" : name;
    const data = asBytes(input);
    const stripMetadata = Boolean(options && options.stripMetadata);
    const strictColor = Boolean(options && options.strictColor);
    const useFlags = stripMetadata || strictColor;
    const fn = useFlags ? this.#e.heme_transcode_flags : this.#e.heme_transcode;
    if (useFlags && !fn) throw new Error("This Heme Wasm build does not support transcode flags");
    const flags = (lossless ? 1 : 0) | (stripMetadata ? 32 : 0) | (strictColor ? 64 : 0);
    const args = useFlags
      ? [data, String(ops), name, quality, flags]
      : [data, String(ops), name, quality, lossless ? 1 : 0];
    return this.#call(fn, args,
      [Math.max(65536, data.length)], ([out]) => ({ bytes: out.slice(), mime: `image/${container}` }));
  }

  // With no formats specified, the optimizer chooses candidates based on transparency.
  optimize(input, options = {}) {
    if (!options || typeof options !== "object" || Array.isArray(options)) {
      throw new TypeError("Expected optimizer options");
    }
    const { ops = "", formats = [], maxDeltaE = 0, maxBytes = 0,
      maxQuality = 95, strip = false } = options;
    if (typeof ops !== "string" || typeof strip !== "boolean") {
      throw new TypeError("Expected a string for ops and a boolean for strip");
    }
    const names = typeof formats === "string" ? (formats.trim() ? formats.split(",") : []) : formats;
    if (!Array.isArray(names)) throw new TypeError("Expected an array or comma-separated formats");
    for (const name of names) {
      if (typeof name !== "string" || !/^\.?(jpe?g|jpe|webp|avif|jxl|png|gif|qoi)$/i.test(name.trim())) {
        throw new TypeError("Invalid optimization format");
      }
    }
    if (!Number.isInteger(maxBytes) || maxBytes < 0 || maxBytes > 0xffffffff) {
      throw new RangeError("maxBytes must be an unsigned 32-bit integer");
    }
    if (!Number.isInteger(maxQuality) || maxQuality < 1 || maxQuality > 100) {
      throw new RangeError("Expected integer qualities with 1 <= minQuality <= maxQuality <= 100");
    }
    const minSsim = options.minSsim === undefined ? (maxBytes > 0 ? 0 : 0.985) : options.minSsim;
    const minQuality = options.minQuality === undefined
      ? (maxBytes > 0 ? Math.min(10, maxQuality) : 30) : options.minQuality;
    if (!Number.isFinite(minSsim) || ((minSsim !== 0 || maxBytes === 0) && (minSsim < 0.5001 || minSsim > 1))) {
      throw new RangeError("minSsim must be between 0.5001 and 1 (or 0 with maxBytes)");
    }
    if (!Number.isFinite(maxDeltaE) || maxDeltaE < 0 || maxDeltaE > 0xffffffff / 100 ||
        (maxDeltaE > 0 && Math.round(maxDeltaE * 100) === 0)) {
      throw new RangeError("maxDeltaE must be zero or representable in hundredths");
    }
    if (!Number.isInteger(minQuality) || minQuality < 1 || minQuality > maxQuality) {
      throw new RangeError("Expected integer qualities with 1 <= minQuality <= maxQuality <= 100");
    }
    if (!this.#e.heme_optimize) throw new Error("This Heme Wasm build does not support optimize");
    const data = asBytes(input);
    return this.#call(this.#e.heme_optimize, [data, ops, names.join(","),
      Math.round(minSsim * 10000), Math.round(maxDeltaE * 100), maxBytes,
      minQuality, maxQuality, strip ? 1 : 0], [Math.max(65536, data.length), 8192],
      ([out, json], elapsed) => {
        const { meta } = readMetadata(json);
        return { ...meta, bytes: out.slice(), mime: `image/${meta.format}`, elapsed_us: elapsed };
      });
  }
}

export default HemeWasm;
