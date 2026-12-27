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

test("compiled heme.wasm loads with zero host imports and runs probe/render/transcode E2E", async () => {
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
});
