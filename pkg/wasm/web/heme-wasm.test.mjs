import assert from "node:assert/strict";
import test from "node:test";
import HemeWasm from "./heme-wasm.js";

test("probe snapshots a view of Wasm memory before growing it", () => {
  const memory = new WebAssembly.Memory({ initial: 1 });
  const input = new Uint8Array(memory.buffer, 37, 3);
  input.set([7, 8, 9]);
  const released = [];
  const hdr = { format: "jpeg", hdr_gain_map: true, hdr_headroom: 2.3 };
  const heme = new HemeWasm({ exports: {
    memory,
    heme_version: () => 1,
    blood_alloc: () => memory.grow(1) * 65536,
    blood_free: ptr => released.push(ptr),
    heme_probe_json(ptr, size, out) {
      assert.deepEqual([...new Uint8Array(memory.buffer, ptr, size)], [7, 8, 9]);
      const json = new TextEncoder().encode(JSON.stringify(hdr));
      new Uint8Array(memory.buffer, out, json.length).set(json);
      return json.length;
    },
  } });
  assert.deepEqual(heme.probe(input), hdr);
  assert.equal(input.byteLength, 0);
  assert.deepEqual(released, [131072, 65536]);
});

test("optimize packs thresholds, retries both buffers and returns owned bytes", () => {
  const memory = new WebAssembly.Memory({ initial: 1 });
  const allocations = new Set();
  const calls = [];
  const candidate = { format: "webp", quality: 74, lossless: false, palette: false, bytes: 65537,
    ssim: 0.9885, psnr: 41.2, mean_delta_e: 0.82, meets_target: true };
  const meta = { ...candidate, width: 800, height: 600, candidates: [candidate] };
  const json = new TextEncoder().encode(JSON.stringify(meta) + "\0");
  const read = (ptr, len) => new TextDecoder().decode(new Uint8Array(memory.buffer, ptr, len));
  const heme = new HemeWasm({ exports: {
    memory, heme_version: () => 1,
    blood_alloc(size) {
      const ptr = memory.grow(Math.ceil(size / 65536)) * 65536;
      allocations.add(ptr);
      return ptr;
    },
    blood_free: ptr => assert.ok(allocations.delete(ptr)),
    heme_optimize(input, len, ops, opsLen, fmts, fmtLen, ssim, delta, cap, lo, hi, strip,
      out, size, metadata, capacity) {
      assert.deepEqual([...new Uint8Array(memory.buffer, input, len)], [7, 8]);
      calls.push([read(ops, opsLen), read(fmts, fmtLen), ssim, delta, cap, lo, hi, strip]);
      memory.grow(1);
      if (size < candidate.bytes) {
        assert.deepEqual([size, capacity], [65536, 8192]);
        const view = new DataView(memory.buffer);
        view.setUint32(out, candidate.bytes, true);
        view.setUint32(metadata, json.length, true);
        return -2;
      }
      assert.deepEqual([size, capacity], [candidate.bytes, json.length]);
      new Uint8Array(memory.buffer, out, size).fill(42);
      new Uint8Array(memory.buffer, metadata, capacity).set(json);
      return size;
    },
  } });
  const input = Uint8Array.of(7, 8);
  const result = heme.optimize(input, { ops: "orient", formats: ["webp", "jpg"],
    minSsim: 0.9789, maxDeltaE: 1.23, maxBytes: 70000, minQuality: 45, maxQuality: 85, strip: true });
  const args = ["orient", "webp,jpg", 9789, 123, 70000, 45, 85, 1];
  assert.deepEqual(calls, [args, args]);
  heme.optimize(input.buffer, { formats: "webp,avif" });
  assert.deepEqual(calls.at(-1), ["", "webp,avif", 9850, 0, 0, 30, 95, 0]);
  heme.optimize(input, { maxBytes: 50000 });
  assert.deepEqual(calls.at(-1), ["", "", 0, 0, 50000, 10, 95, 0]);
  heme.optimize(input, { maxBytes: 50000, maxQuality: 8 });
  assert.deepEqual(calls.at(-1), ["", "", 0, 0, 50000, 8, 8, 0]);
  heme.optimize(input);
  assert.deepEqual(calls.at(-1), ["", "", 9850, 0, 0, 30, 95, 0]);
  assert.equal(allocations.size, 0);
  const { bytes, mime, elapsed_us, ...scores } = result;
  assert.equal(mime, "image/webp");
  assert.ok(Number.isFinite(elapsed_us) && elapsed_us >= 0);
  assert.deepEqual(bytes, new Uint8Array(candidate.bytes).fill(42));
  assert.deepEqual({ ...scores, bytes: bytes.length }, meta);
});

test("optimize rejects invalid options before allocating and keeps older ABI v1 builds usable", () => {
  const heme = new HemeWasm({ exports: { heme_version: () => 1 } });
  const input = Uint8Array.of(1);
  for (const options of [null, { ops: 1 }, { strip: "false" }, { formats: 1 },
    { formats: ["webp", null] }, { formats: "jpg,,png" }, { formats: ["bmp"] }]) {
    assert.throws(() => heme.optimize(input, options), TypeError);
  }
  for (const options of [{ minSsim: 0 }, { minSsim: 0.5 }, { minSsim: NaN }, { minSsim: 1.01 },
    { maxDeltaE: -1 }, { maxDeltaE: Infinity }, { maxDeltaE: 0.001 }, { maxDeltaE: 1e9 },
    { maxBytes: 2 ** 32 }, { maxBytes: 1.5 }, { minQuality: 0 }, { maxQuality: 101 },
    { minQuality: 75, maxQuality: 60 }]) {
    assert.throws(() => heme.optimize(input, options), RangeError);
  }
  assert.equal(heme.version(), 1);
  assert.throws(() => heme.optimize(input), /does not support optimize/);
});

test("phash retries counted JSON and diff snapshots both inputs, retries and owns its heatmap", () => {
  const memory = new WebAssembly.Memory({ initial: 1 });
  const allocations = new Set();
  const calls = [];
  const hashes = { format: "png", width: 1025, height: 1024, dhash: "0000000000000001", phash: "ffffffffffffffff" };
  const json = new TextEncoder().encode(JSON.stringify(hashes).padEnd(300));
  const meta = new TextEncoder().encode(JSON.stringify({ ...hashes, size_mismatch: false }).padEnd(2050) + "\0");
  const size = hashes.width * hashes.height * 4;
  const heme = new HemeWasm({ exports: {
    memory, heme_version: () => 1,
    blood_alloc(len) {
      const ptr = memory.grow(Math.ceil(len / 65536)) * 65536;
      allocations.add(ptr);
      return ptr;
    },
    blood_free: ptr => assert.ok(allocations.delete(ptr)),
    heme_phash(ptr, len, out, capacity) {
      assert.deepEqual([...new Uint8Array(memory.buffer, ptr, len)], [1, 2]);
      if (capacity < json.length) {
        new DataView(memory.buffer).setUint32(out, json.length, true);
        return -2;
      }
      new Uint8Array(memory.buffer, out, capacity).set(json);
      return json.length;
    },
    heme_diff(a, alen, b, blen, delta, flags, out, capacity, info, infoLen) {
      assert.deepEqual([...new Uint8Array(memory.buffer, a, alen)], [1, 2]);
      assert.deepEqual([...new Uint8Array(memory.buffer, b, blen)], [3, 4]);
      calls.push([delta, flags]);
      memory.grow(1);
      const n = flags & 1 ? size : 0;
      if (capacity < n || infoLen < meta.length) {
        const view = new DataView(memory.buffer);
        view.setUint32(out, n, true);
        view.setUint32(info, meta.length, true);
        return -2;
      }
      assert.deepEqual([capacity, infoLen], [n, meta.length]);
      new Uint8Array(memory.buffer, out, n).fill(255);
      new Uint8Array(memory.buffer, info, infoLen).set(meta);
      return n;
    },
  } });
  const input = new Uint8Array(memory.buffer, 40, 4);
  input.set([1, 2, 3, 4]);
  const result = heme.diff(input.subarray(0, 2), input.subarray(2));
  const a = Uint8Array.of(1, 2);
  const b = Uint8Array.of(3, 4);
  assert.deepEqual(heme.phash(a.buffer), hashes);
  assert.equal(heme.diff(a, b, { heatmap: false, ignoreAlpha: true, autoOrient: false,
    resizeToMatch: true, deltaE: 0 }).heatmap, null);
  heme.diff(a, b, { heatmap: false, deltaE: 1.236 });
  assert.deepEqual(calls, [[200, 5], [200, 5], [0, 10], [0, 10], [124, 4], [124, 4]]);
  assert.equal(allocations.size, 0);
  assert.ok(result.heatmap instanceof Uint8ClampedArray);
  assert.equal(result.heatmap.length, size);
  assert.equal(result.heatmap.at(-1), 255);
  assert.ok(Number.isFinite(result.elapsed_ms) && result.elapsed_ms >= 0);
});

test("diff validates options before allocation and reports missing ABI v1 exports", () => {
  const old = new HemeWasm({ exports: { heme_version: () => 1 } });
  const input = Uint8Array.of(1);
  assert.throws(() => old.diff(input, input), { message: "heme.wasm does not export heme_diff" });
  assert.throws(() => old.phash(input), { message: "heme.wasm does not export heme_phash" });
  const heme = new HemeWasm({ exports: { heme_version: () => 1, heme_diff() {} } });
  for (const deltaE of [-1, 100.01, Infinity, NaN, "0"]) {
    assert.throws(() => heme.diff(input, input, { deltaE }), RangeError);
  }
  for (const options of [null, [], { heatmap: 1 }, { ignoreAlpha: "false" }, { autoOrient: 0 }, { resizeToMatch: null }]) {
    assert.throws(() => heme.diff(input, input, options), TypeError);
  }
});
