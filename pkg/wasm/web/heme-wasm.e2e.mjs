import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { HemeWasm } from "./heme-wasm.js";

const wasmPath = process.env.HEME_WASM_PATH || new URL("./heme.wasm", import.meta.url);

// Minimal valid 2x2 red/green/blue/white SVG for zero-fixture self-contained E2E testing.
const SAMPLE_SVG = new TextEncoder().encode(
  '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32">' +
    '<rect width="16" height="16" fill="#ff0000"/>' +
    '<rect x="16" width="16" height="16" fill="#00ff00"/>' +
    '<rect y="16" width="16" height="16" fill="#0000ff"/>' +
    '<rect x="16" y="16" width="16" height="16" fill="#ffffff"/>' +
    "</svg>"
);

// Combine two real JPEG encodings using an XMP gain map directory.
function ultraHdrJpeg(heme) {
  function jpeg(ops, description) {
    const { bytes } = heme.transcode(SAMPLE_SVG, ops, "jpg");
    const xmp = Buffer.from("http://ns.adobe.com/xap/1.0/\0" +
      '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">' +
      '<rdf:Description xmlns:hdrgm="http://ns.adobe.com/hdr-gain-map/1.0/" hdrgm:Version="1.0" ' +
      description + "</rdf:Description></rdf:RDF>");
    const app1 = Buffer.from([0xff, 0xe1, 0, 0]);
    app1.writeUInt16BE(xmp.length + 2, 2);
    return Buffer.concat([bytes.subarray(0, 2), app1, xmp, bytes.subarray(2)]);
  }
  const map = jpeg("resize:16x16,grayscale", 'hdrgm:GainMapMax="2.5" hdrgm:HDRCapacityMax="2.5">');
  const base = jpeg("", 'xmlns:Container="http://ns.google.com/photos/1.0/container/" ' +
    'xmlns:Item="http://ns.google.com/photos/1.0/container/item/"><Container:Directory>' +
    '<Container:Item Item:Semantic="Primary" Item:Mime="image/jpeg"/>' +
    `<Container:Item Item:Semantic="GainMap" Item:Mime="image/jpeg" Item:Length="${map.length}"/>` +
    "</Container:Directory>");
  return Buffer.concat([base, map]);
}

test("compiled heme.wasm runs ABI v1, HDR transcoding and optimization with zero host imports", async () => {
  const bytes = await readFile(wasmPath);
  const mod = await WebAssembly.compile(bytes);
  assert.deepEqual(WebAssembly.Module.imports(mod), [], "heme.wasm must have zero host imports");

  const instance = await WebAssembly.instantiate(mod, {});
  const heme = new HemeWasm(instance);

  // Gray 128 with an identity ICC transfer curve and alpha 77.
  const gray = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAOWlDQ1BJQ0MAAHicY2BgmMMABCwMEOAe5BgZERmlwIAEEpOLCxhoBxizQ4KcgfQEIOZJLi0qg0kAAKIOCFepEuo+AAAAC0lEQVR4nGNo8AUAAVAAzgnQ7vQAAAAASUVORK5CYII=",
    "base64"
  );
  const strict = { strictColor: true };
  for (const fmt of ["webp", "png8"]) {
    const encoded = heme.transcode(gray, "", fmt, 100, true, strict);
    assert.deepEqual([...heme.render(encoded.bytes, "", 1, strict).rgba], [188, 188, 188, 77]);
  }

  // 1. Probe SVG
  const svgInfo = heme.probe(SAMPLE_SVG);
  assert.equal(svgInfo.format, "svg");
  assert.equal(svgInfo.width, 32);
  assert.equal(svgInfo.height, 32);
  assert.equal(svgInfo.hdr_gain_map, false);
  assert.equal(svgInfo.hdr_headroom, 0);

  // 2. Render SVG -> RGBA pixels
  const rendered = heme.render(SAMPLE_SVG, "resize:16x16");
  assert.equal(rendered.width, 16);
  assert.equal(rendered.height, 16);
  assert.equal(rendered.rgba.length, 16 * 16 * 4);
  // Top-left pixel should be red
  assert.ok(rendered.rgba[0] > 220 && rendered.rgba[1] < 30 && rendered.rgba[2] < 30 && rendered.rgba[3] === 255);

  // 3. Transcode SVG -> PNG, JPEG, WebP, JXL, AVIF and re-probe each output
  for (const [fmt, mime] of [
    ["png", "image/png"],
    ["jpg", "image/jpeg"],
    ["webp", "image/webp"],
    ["jxl", "image/jxl"],
    ["avif", "image/avif"],
  ]) {
    const out = heme.transcode(SAMPLE_SVG, "resize:24x24,blur:1.0", fmt, 85);
    assert.equal(out.mime, mime);
    assert.ok(out.bytes.length > 32, `${fmt} output should be non-empty`);
    const probed = heme.probe(out.bytes);
    assert.equal(probed.width, 24, `${fmt} width`);
    assert.equal(probed.height, 24, `${fmt} height`);
  }

  const hdr = ultraHdrJpeg(heme);
  const avif = heme.transcode(hdr, "smartcrop:16x8", "avif", 90, true);
  for (const input of [hdr, avif.bytes, heme.transcode(avif.bytes, "rotate:90", "jpg").bytes]) {
    const info = heme.probe(input);
    assert.equal(info.hdr_gain_map, true);
    assert.equal(info.hdr_headroom, 2.5);
  }
  assert.equal(heme.probe(heme.transcode(hdr, "blur:1", "jpg").bytes).hdr_gain_map, false);

  const winner = heme.optimize(SAMPLE_SVG, { ops: "resize:16x16", formats: ["webp", "avif", "jpg"] });
  assert.deepEqual(winner.candidates.map(c => c.format), ["webp", "avif", "jpeg"]);
  assert.equal(winner.mime, `image/${winner.format}`);
  assert.equal(winner.format, heme.probe(winner.bytes).format);
  assert.equal(winner.width, 16);
  assert.equal(winner.height, 16);
  assert.ok(winner.meets_target && winner.ssim >= 0.985);
  assert.ok(Number.isFinite(winner.psnr) && winner.mean_delta_e >= 0 && winner.elapsed_us >= 0);
  assert.equal(winner.bytes.length, Math.min(...winner.candidates.filter(c => c.meets_target).map(c => c.bytes)));
  const over = heme.optimize(SAMPLE_SVG, { formats: "jpg", minQuality: 60, maxBytes: 1 });
  assert.equal(over.mime, "image/jpeg");
  assert.equal(over.quality, 60);
  assert.equal(over.meets_target, false);
  assert.equal(heme.optimize(SAMPLE_SVG).candidates.length, 3);
});

test("compiled diff and phash share hashes, preserve B's original size and return optional RGBA", async () => {
  const { instance } = await WebAssembly.instantiate(await readFile(wasmPath), {});
  const heme = new HemeWasm(instance);
  const a = heme.phash(SAMPLE_SVG);
  assert.deepEqual([a.format, a.width, a.height], ["svg", 32, 32]);
  assert.match(a.dhash, /^[0-9a-f]{16}$/);
  assert.match(a.phash, /^[0-9a-f]{16}$/);
  const same = heme.diff(SAMPLE_SVG, SAMPLE_SVG, { deltaE: 0, heatmap: false });
  assert.equal(same.heatmap, null);
  assert.deepEqual([same.diff_pixels, same.ssim, same.psnr_rgb, same.psnr_luma], [0, 1, 100, 100]);
  assert.deepEqual([same.dhash_similarity, same.phash_similarity], [1, 1]);
  const jpg = heme.transcode(SAMPLE_SVG, "blur:2", "jpg", 50).bytes;
  const changed = heme.diff(SAMPLE_SVG, jpg);
  assert.equal(changed.format_b, "jpeg");
  assert.ok(changed.diff_pixels > 0 && changed.mean_delta_e > 0 && changed.ssim < 1);
  assert.ok(Number.isFinite(changed.elapsed_ms) && changed.elapsed_ms >= 0);
  assert.ok(changed.heatmap instanceof Uint8ClampedArray);
  assert.equal(changed.heatmap.length, 32 * 32 * 4);
  for (let i = 3; i < changed.heatmap.length; i += 4) assert.equal(changed.heatmap[i], 255);

  const png = heme.transcode(SAMPLE_SVG, "resize:16x8:force,negate", "png").bytes;
  const b = heme.phash(png);
  const mismatch = heme.diff(SAMPLE_SVG, png);
  assert.deepEqual([mismatch.size_mismatch, mismatch.resized_b, mismatch.heatmap], [true, false, null]);
  for (const key of ["total_pixels", "diff_pixels", "diff_ratio", "max_channel_diff", "mae", "rmse",
    "psnr_rgb", "psnr_luma", "ssim", "max_delta_e", "mean_delta_e"]) assert.equal(mismatch[key], 0, key);
  const resized = heme.diff(SAMPLE_SVG, png, { resizeToMatch: true });
  assert.deepEqual([resized.size_mismatch, resized.resized_b, resized.total_pixels], [false, true, 1024]);
  assert.equal(resized.heatmap.length, 4096);
  for (const result of [mismatch, resized]) {
    assert.deepEqual([result.width, result.height, result.width_a, result.height_a, result.width_b, result.height_b],
      [32, 32, 32, 32, 16, 8]);
    assert.deepEqual([result.format_a, result.bytes_a, result.format_b, result.bytes_b],
      ["svg", SAMPLE_SVG.length, "png", png.length]);
    for (const name of ["dhash", "phash"]) {
      const bits = (BigInt("0x" + a[name]) ^ BigInt("0x" + b[name])).toString(2);
      const distance = bits.replaceAll("0", "").length;
      assert.equal(result[name + "_a"], a[name]);
      assert.equal(result[name + "_b"], b[name]);
      assert.equal(result[name + "_distance"], distance);
      assert.equal(result[name + "_similarity"], 1 - distance / 64);
    }
  }
  assert.throws(() => heme.diff(SAMPLE_SVG, Uint8Array.of(0)), /rejected/);
  assert.throws(() => heme.phash(Uint8Array.of(0)), /rejected/);
});

test("large heatmaps retry once and reuse the learned size on threshold edits", async () => {
  const { instance } = await WebAssembly.instantiate(await readFile(wasmPath), {});
  const counts = [];
  const heme = new HemeWasm({ exports: {
    ...instance.exports,
    heme_diff(...args) {
      const count = instance.exports.heme_diff(...args);
      counts.push(count);
      return count;
    },
  } });
  const svg = new TextEncoder().encode(
    '<svg xmlns="http://www.w3.org/2000/svg" width="1025" height="1024">' +
      '<rect width="1025" height="1024" fill="#ffaa00"/></svg>'
  );
  const size = 1025 * 1024 * 4;
  for (const deltaE of [0, 1]) {
    const { heatmap, diff_pixels } = heme.diff(svg, svg, { deltaE });
    assert.equal(heatmap.length, size);
    assert.equal(heatmap.at(-1), 255);
    assert.equal(diff_pixels, 0);
  }
  assert.deepEqual(counts, [-2, size, size]);
});
