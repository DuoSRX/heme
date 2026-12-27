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
