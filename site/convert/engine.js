// One Heme instance plus the jobs it runs. Workers and the no-Worker fallback share this file.
import { sniff } from "./sniff.js";
import { crc32 } from "./zip.js";
import { FORMATS, HDR_FORMATS, compile, displaySize } from "./formats.js";

const KEEP_BYTES = 96 * 1024 * 1024; // sources held per worker, so slider drags skip the re-read
const RECYCLE_AT = 384 * 1024 * 1024; // Wasm memory never shrinks, so drop bloated instances

export class Engine {
  #module; #HemeWasm; #instance; #heme;
  #sources = new Map();

  static async create(module, glueUrl) {
    const engine = new Engine();
    engine.#module = module;
    engine.#HemeWasm = (await import(glueUrl)).HemeWasm;
    await engine.#boot();
    return engine;
  }

  async #boot() {
    this.#instance = await WebAssembly.instantiate(this.#module, {});
    this.#heme = new this.#HemeWasm(this.#instance);
  }

  forget(ids) {
    for (const id of ids) this.#sources.delete(id);
  }

  async run(job) {
    let trapped = false;
    try {
      return await this[job.type](job);
    } catch (error) {
      trapped = error instanceof WebAssembly.RuntimeError;
      throw trapped ? new Error("Wasm memory limit reached on this file. Try setting a max size.") : error;
    } finally {
      if (trapped || this.#instance.exports.memory.buffer.byteLength > RECYCLE_AT) await this.#boot();
    }
  }

  async #load({ id, file }) {
    let bytes = this.#sources.get(id);
    if (bytes) this.#sources.delete(id);
    else {
      try {
        bytes = new Uint8Array(await file.arrayBuffer());
      } catch {
        throw new Error("Couldn’t read this file. It may have moved.");
      }
      if (!bytes.length) throw new Error("This file is empty");
    }
    this.#sources.set(id, bytes);
    let held = 0;
    for (const [key, { length }] of [...this.#sources].reverse()) {
      held += length;
      if (held > KEEP_BYTES && key !== id) this.#sources.delete(key);
    }
    return bytes;
  }

  #identify(bytes) {
    const known = sniff(bytes);
    if (known) return known;
    try {
      const { format, width, height, channels, color_space, orientation, hdr_gain_map, hdr_headroom } = this.#heme.probe(bytes);
      const alpha = channels === 2 || (channels === 4 && color_space !== "ColorSpace.Cmyk");
      return { format, width, height, orientation, alpha, animated: false, hdr: Boolean(hdr_gain_map), headroom: hdr_headroom || 0 };
    } catch (error) {
      if (error instanceof WebAssembly.RuntimeError) throw error;
      const pdf = bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
      throw new Error(pdf ? "PDF is output-only (not supported as input)." : "Unsupported or corrupted image file.");
    }
  }

  /** For files whose header alone doesn't say enough. Costs a full decode. */
  async probe({ id, file }) {
    return { source: this.#identify(await this.#load({ id, file })) };
  }

  /**
   * Browsers start Wasm in a slow tier and recompile whatever runs hot. Push a small texture
   * through the usual codecs before anyone drops a file. The faster code is shared by all workers.
   */
  async warm() {
    const side = 192;
    const bmp = new DataView(new ArrayBuffer(54 + side * side * 4));
    bmp.setUint16(0, 0x424d);
    for (const [at, value] of [[2, bmp.byteLength], [10, 54], [14, 40], [18, side], [22, side], [26, 1 | 32 << 16]]) {
      bmp.setUint32(at, value, true);
    }
    for (let i = 0; i < side * side; i++) {
      const x = i % side, y = i / side | 0;
      const wave = 128 + 60 * Math.sin(x / 9) * Math.cos(y / 7);
      bmp.setUint32(54 + i * 4, x ^ y | (x * y >> 5 & 255) << 8 | wave << 16, true);
    }
    const encode = (input, format) => this.#heme.transcode(input, "orient", format, 80).bytes;
    for (let round = 0; round < 3; round++) {
      const jpg = encode(bmp, "jpg-trellis");
      const webp = encode(encode(jpg, "png"), "webp");
      encode(webp, "webp");
      encode(jpg, "webp");
    }
    return {};
  }

  /** Search for the smallest encoding that meets the target. Null means use a fixed quality instead. */
  #optimize(input, ops, plan) {
    if (typeof this.#heme.optimize !== "function") return null;
    try {
      // Its JPEG search always uses trellis, so it takes container names and not encoder presets.
      const formats = [FORMATS[plan.format].ext];
      return this.#heme.optimize(input, { ops, formats, minSsim: plan.minSsim, strip: false });
    } catch (error) {
      if (error instanceof WebAssembly.RuntimeError || error instanceof RangeError) throw error;
      // An older heme.wasm behind newer glue, or a file transcode() will explain better.
      return null;
    }
  }

  // Ask the finished file, so the badge never claims more than was written.
  #hasGainMap(bytes) {
    try {
      return Boolean(this.#heme.probe(bytes).hdr_gain_map);
    } catch (error) {
      if (error instanceof WebAssembly.RuntimeError) throw error;
      return false;
    }
  }

  async convert({ id, file, source, plan }) {
    const input = await this.#load({ id, file });
    source ??= this.#identify(input);
    const { ops, width, height, flattened } = compile(plan, source);
    const start = performance.now();
    const mayKeepHdr = Boolean(source.hdr) && HDR_FORMATS.has(plan.format) && !flattened;
    let out, found = null, hdr = false;
    try {
      found = plan.minSsim ? this.#optimize(input, ops, plan) : null;
      out = found ?? this.#heme.transcode(input, ops, plan.format, plan.quality, plan.lossless);
      hdr = mayKeepHdr && this.#hasGainMap(out.bytes);
      if (found && mayKeepHdr && !hdr) {
        // The search scores the SDR image. Write its pick again with the gain map attached.
        const kept = this.#heme.transcode(input, ops, plan.format, found.quality, found.lossless);
        if (this.#hasGainMap(kept.bytes)) [out, hdr] = [kept, true];
      }
    } catch (error) {
      if (error instanceof WebAssembly.RuntimeError) throw error;
      if (error instanceof RangeError) throw new Error("Too big for browser memory. Try a max size.");
      if (plan.format === "webp" && Math.max(width, height) > 16383) {
        throw new Error("WebP stops at 16,383 px. Set a max size.");
      }
      throw new Error(`Couldn’t decode this ${source.format.toUpperCase()}. It may be damaged.`);
    }
    // Flat graphics can occasionally beat lossy WebP in lossless mode; keep whichever is smaller.
    let exact = Boolean(found?.lossless);
    if (plan.format === "webp" && !found && !plan.lossless && out.bytes.length > width * height) {
      const lossless = this.#heme.transcode(input, ops, "webp", plan.quality, true);
      if (lossless.bytes.length < out.bytes.length) [out, exact] = [lossless, true];
    }
    const ms = performance.now() - start;
    const score = found
      ? { auto: true, quality: found.quality, ssim: found.ssim, meanDeltaE: found.mean_delta_e, onTarget: found.meets_target }
      : { auto: false, quality: plan.quality };
    return { source, width, height, flattened, exact, hdr, ...score, ms, crc: crc32(out.bytes), buffer: out.bytes.buffer };
  }

  /** Pixels for formats the browser can't show itself. */
  async render({ id, file, side }) {
    const input = await this.#load({ id, file });
    const source = this.#identify(input);
    const { width, height } = displaySize(source);
    const resize = Math.max(width, height) > side ? `,resize:${side}x${side}:fit:bilinear` : "";
    const { rgba, ...size } = this.#heme.render(input, "orient" + resize);
    return { source, width: size.width, height: size.height, buffer: rgba.buffer };
  }
}
