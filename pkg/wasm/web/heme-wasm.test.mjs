import assert from "node:assert/strict";
import test from "node:test";
import HemeWasm from "./heme-wasm.js";

test("probe snapshots a view of Wasm memory before growing it", () => {
  const memory = new WebAssembly.Memory({ initial: 1 });
  const input = new Uint8Array(memory.buffer, 37, 3);
  input.set([7, 8, 9]);
  const released = [];
  const heme = new HemeWasm({ exports: {
    memory,
    heme_version: () => 1,
    blood_alloc: () => memory.grow(1) * 65536,
    blood_free: ptr => released.push(ptr),
    heme_probe_json(ptr, size, out) {
      assert.deepEqual([...new Uint8Array(memory.buffer, ptr, size)], [7, 8, 9]);
      new Uint8Array(memory.buffer, out, 2).set([123, 125]);
      return 2;
    },
  } });
  assert.deepEqual(heme.probe(input), {});
  assert.equal(input.byteLength, 0);
  assert.deepEqual(released, [131072, 65536]);
});
