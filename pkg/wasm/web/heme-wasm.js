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

export class HemeWasm {
  #e;
  // Remember sizes, never views, to avoid re-rendering large previews on every edit.
  #previewSizes = [4 * 1024 * 1024, 16384];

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
  #call(fn, args, sizes, read) {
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
      const params = args.flatMap(arg => {
        if (typeof arg === "number") return [arg];
        let bytes = typeof arg === "string" ? utf8.encode(arg) : asBytes(arg);
        if (bytes.buffer === e.memory.buffer) bytes = bytes.slice();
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
        if (n <= 0) throw new Error("Heme rejected the image, operations or format");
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

  // Example ops string "orient,smartcrop:800x600:attention:lanczos3,sharpen:1:0.5".
  render(input, ops = "", stripHeight = 64) {
    if (!Number.isInteger(stripHeight) || stripHeight < 1 || stripHeight > 0xffffffff) {
      throw new RangeError("Invalid strip height");
    }
    return this.#call(this.#e.heme_render_rgba, [asBytes(input), String(ops), stripHeight],
      this.#previewSizes, ([pixels, json], elapsed) => {
        const end = json.indexOf(0);
        if (end < 0) throw new Error("Unterminated Heme metadata");
        const meta = JSON.parse(decoder.decode(json.subarray(0, end)));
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
  transcode(input, ops = "", format = "png", quality = 85, lossless = false) {
    if (!Number.isInteger(quality) || quality < 0 || quality > 100) {
      throw new RangeError("Quality must be an integer from 0 to 100");
    }
    const ext = format.trim().toLowerCase().replace(/^\./, "");
    const name = ext === "jpg" || ext === "jpe" ? "jpeg" : ext === "tif" ? "tiff" : ext;
    const container = /^(png8|png-palette)$/.test(name) ? "png"
      : /^jpe?g-(trellis|444)$/.test(name) ? "jpeg" : name;
    const data = asBytes(input);
    return this.#call(this.#e.heme_transcode, [data, String(ops), name, quality, lossless ? 1 : 0],
      [Math.max(65536, data.length)], ([out]) => ({ bytes: out.slice(), mime: `image/${container}` }));
  }
}

export default HemeWasm;
