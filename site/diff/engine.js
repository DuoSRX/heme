// One Heme instance plus the jobs it runs. Workers and the no-Worker fallback share this file.
const KEEP_BYTES = 128 * 1024 * 1024; // sources held per worker, so threshold drags skip the re-read
const RECYCLE_AT = 512 * 1024 * 1024; // Wasm memory never shrinks, so drop bloated instances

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
      throw trapped || error instanceof RangeError ? new Error("Too big for browser memory. Try the CLI for this one.") : error;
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
      if (!bytes.length) throw new Error("This file is empty.");
    }
    this.#sources.set(id, bytes);
    let held = 0;
    for (const [key, { length }] of [...this.#sources].reverse()) {
      held += length;
      if (held > KEEP_BYTES && key !== id) this.#sources.delete(key);
    }
    return bytes;
  }

  /** Decode any input to RGBA, through the same pipeline the diff uses. */
  async render({ id, file, ops }) {
    const input = await this.#load({ id, file });
    try {
      const { rgba, width, height, meta } = await this.#heme.render(input, ops);
      return { width, height, format: meta.input_format, buffer: rgba.buffer };
    } catch (error) {
      if (error instanceof WebAssembly.RuntimeError || error instanceof RangeError) throw error;
      const pdf = input[0] === 0x25 && input[1] === 0x50 && input[2] === 0x44 && input[3] === 0x46;
      throw new Error(pdf ? "Heme writes PDF but can’t read it." : "Unsupported or damaged image.");
    }
  }

  /** `buffer` is the RGBA heatmap, or null when the sizes don't match. */
  async diff({ a, b, options }) {
    if (typeof this.#heme.diff !== "function") throw new Error("This Heme build has no diff yet. Reload to get the latest.");
    const first = await this.#load(a), second = await this.#load(b);
    const start = performance.now();
    const { heatmap, ...metrics } = await this.#heme.diff(first, second, { ...options, heatmap: true });
    // The freestanding runtime may have no clock of its own.
    metrics.elapsed_ms ||= performance.now() - start;
    const whole = heatmap && heatmap.byteLength === heatmap.buffer.byteLength;
    return { metrics, buffer: heatmap ? (whole ? heatmap : heatmap.slice()).buffer : null };
  }

  /** Encode the B side of a sample pair. */
  async encode({ id, file, recipe }) {
    const { ops, format, quality } = recipe;
    const { bytes, mime } = await this.#heme.transcode(await this.#load({ id, file }), ops, format, quality, false);
    return { mime, buffer: bytes.buffer };
  }

  /**
   * Browsers start Wasm in a slow tier and recompile whatever runs hot. Push a small texture
   * through decode and diff before anyone drops a file. All workers share the faster code.
   */
  async warm() {
    const side = 160;
    const bmp = new DataView(new ArrayBuffer(54 + side * side * 4));
    bmp.setUint16(0, 0x424d);
    for (const [at, value] of [[2, bmp.byteLength], [10, 54], [14, 40], [18, side], [22, side], [26, 1 | 32 << 16]]) {
      bmp.setUint32(at, value, true);
    }
    for (let i = 0; i < side * side; i++) bmp.setUint32(54 + i * 4, i % side ^ i / side | (i >> 5 & 255) << 8, true);
    for (let round = 0; round < 3; round++) {
      const png = this.#heme.transcode(bmp, "", "png").bytes, jpg = this.#heme.transcode(bmp, "", "jpeg", 60).bytes;
      this.#heme.render(jpg, "orient");
      await this.#heme.diff?.(png, jpg, { deltaE: 2, heatmap: true, ignoreAlpha: false, autoOrient: true, resizeToMatch: false });
    }
    return {};
  }
}
