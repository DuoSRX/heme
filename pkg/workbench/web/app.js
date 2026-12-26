// Heme Workbench. This one module is both the page and its worker: the pipeline runs in
// the worker, so the wipe stays smooth while Heme works. Nothing leaves the browser.
//
//   recipe (form) -> opsOf -> heme.wasm render -> { before, after, meta } -> canvas
//                                 -> heme.wasm transcode -> download

// ---------------------------------------------------------------------------
// Fixtures. Every pixel is computed, so the page needs no image assets.

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const encode = v => { v = clamp(v, 0, 1); return v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055; };
const hash = (x, y) => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const unit = v => { const l = Math.hypot(...v); return v.map(c => c / l); };

// Red cells: centre, radius, disc axis. Coordinates span y in -1..1, +y up.
const CELLS = [
  [-0.40, -0.03, 0.10, 0.70, [0.30, 0.46, 0.84]],
  [0.70, 0.40, -0.35, 0.43, [-0.62, 0.30, 0.72]],
  [0.62, -0.50, 0.25, 0.40, [0.22, 0.86, 0.46]],
  [-1.22, 0.66, -0.60, 0.27, [0.80, 0.28, 0.53]],
  [1.28, -0.10, -0.70, 0.24, [0.35, -0.55, 0.76]],
  [-1.20, -0.74, -0.45, 0.25, [-0.42, 0.70, 0.58]],
].map(([x, y, z, r, n]) => ({ x, y, z, r, n: unit(n) }));
const KEY = unit([-0.52, 0.70, 0.62]), RIM = unit([0.86, 0.10, -0.32]);
const KEY_U = unit([0.77, 0, 0.64]), KEY_V = [KEY[1] * KEY_U[2] - KEY[2] * KEY_U[1], KEY[2] * KEY_U[0] - KEY[0] * KEY_U[2], KEY[0] * KEY_U[1] - KEY[1] * KEY_U[0]];

// Evans-Fung (1972) erythrocyte half thickness, normalised to the disc radius.
// F = h² - (1-ρ²)·q(ρ²)² is smooth through the rim, so a plain march converges.
const profile = r2 => 0.1036 + r2 * (1.0013 - 0.5614 * r2);
const field = (h, r2) => { const q = profile(r2); return h * h - (1 - r2) * q * q; };

function trace(c, px, py) {
  const dx = (px - c.x) / c.r, dy = (py - c.y) / c.r, d2 = dx * dx + dy * dy;
  if (d2 >= 1) return null;
  const [nx, ny, nz] = c.n, base = dx * nx + dy * ny, s = Math.sqrt(1 - d2);
  // Clip the ray to the slab |h| <= 0.34 that contains the disc.
  let z1 = Math.min(s, (0.34 - base) / nz), z0 = Math.max(-s, (-0.34 - base) / nz);
  if (nz < 0) { z1 = Math.min(s, (-0.34 - base) / nz); z0 = Math.max(-s, (0.34 - base) / nz); }
  if (z1 <= z0) return null;
  const f = z => { const h = base + z * nz; return field(h, d2 + z * z - h * h); };
  const step = (z1 - z0) / 26;
  let z = z1;
  for (let i = 0; i < 26; i++) {
    const next = z - step;
    if (f(next) < 0) {
      let hi = z, lo = next;
      for (let k = 0; k < 7; k++) { const m = (hi + lo) / 2; if (f(m) < 0) lo = m; else hi = m; }
      const h = base + hi * nz, r2 = d2 + hi * hi - h * h, q = profile(r2);
      const g = q * q - 2 * (1 - r2) * q * (1.0013 - 1.1228 * r2);
      const n = unit([2 * h * nx + g * 2 * (dx - h * nx), 2 * h * ny + g * 2 * (dy - h * ny), 2 * h * nz + g * 2 * (hi - h * nz)]);
      return { z: c.z + hi * c.r, n, r2, thick: Math.sqrt(Math.max(0, 1 - r2)) * q };
    }
    z = next;
  }
  return null;
}

function shade(hit, cell, px, py) {
  const n = hit.n;
  // A spectrin-scale weave gives the resampling kernels real detail to keep or lose.
  const weave = Math.sin(px * 372 + py * 131) * Math.sin(py * 349 - px * 118) * 0.016;
  const nx = n[0] + weave, ny = n[1] - weave, nz = n[2];
  const ndl = nx * KEY[0] + ny * KEY[1] + nz * KEY[2];
  const wrap = clamp((ndl + 0.22) / 1.22, 0, 1);
  let light = 1;
  for (const o of CELLS) {
    if (o === cell) continue;
    const v = [o.x - px, o.y - py, o.z - hit.z], along = v[0] * KEY[0] + v[1] * KEY[1] + v[2] * KEY[2];
    if (along <= 0) continue;
    const miss = Math.sqrt(Math.max(0, v[0] ** 2 + v[1] ** 2 + v[2] ** 2 - along * along));
    light *= 0.28 + 0.72 * smooth(o.r * 0.62, o.r * 1.18, miss);
  }
  const thin = (1 - smooth(0.10, 0.29, hit.thick)) * (1 - smooth(0.30, 0.62, hit.r2));
  const fres = (1 - clamp(nz, 0, 1)) ** 3;
  const rim = fres * clamp(nx * RIM[0] + ny * RIM[1] + nz * RIM[2] + 0.55, 0, 1);
  // Mirror the view into the softbox rectangle.
  const rx = 2 * nz * (n[0] + weave * 0.25), ry = 2 * nz * (n[1] - weave * 0.25), rz = 2 * nz * nz - 1, a = rx * KEY[0] + ry * KEY[1] + rz * KEY[2];
  let box = 0;
  if (a > 0) {
    const u = Math.abs(rx * KEY_U[0] + ry * KEY_U[1] + rz * KEY_U[2]) / a, w = Math.abs(rx * KEY_V[0] + ry * KEY_V[1] + rz * KEY_V[2]) / a;
    box = (1 - smooth(0.20, 0.34, u)) * (1 - smooth(0.34, 0.52, w));
  }
  const d = wrap * wrap * light * 1.75 + 0.030, spec = (box * 0.70 + clamp(a, 0, 1) ** 9 * 0.07) * light;
  return [
    (0.46 + 0.42 * thin) * d + spec + rim * 0.95,
    (0.006 + 0.060 * thin) * d + spec * 0.80 + rim * 0.045,
    (0.012 + 0.022 * thin) * d + spec * 0.76 + rim * 0.075,
  ];
}

export function studio(w, h) {
  const out = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0;
    for (let s = 0; s < 4; s++) {
      const px = (2 * (x + 0.25 + 0.5 * (s & 1)) - w) / h, py = (h - 2 * (y + 0.25 + 0.5 * (s >> 1))) / h;
      let best = null, cell = null;
      for (const c of CELLS) {
        if (Math.abs(px - c.x) > c.r || Math.abs(py - c.y) > c.r) continue;
        const hit = trace(c, px, py);
        if (hit && (!best || hit.z > best.z)) { best = hit; cell = c; }
      }
      let c;
      if (best) c = shade(best, cell, px, py);
      else {
        const glow = Math.exp(-((px - 0.25) ** 2 * 0.75 + (py - 0.12) ** 2 * 1.5)), floor = smooth(0.1, -1.1, py) * 0.010;
        c = [0.0040 + 0.135 * glow * glow + floor * 0.8, 0.0034 + 0.0016 * glow * glow + floor * 0.20, 0.0048 + 0.0110 * glow * glow + floor * 0.32];
      }
      r += c[0]; g += c[1]; b += c[2];
    }
    // Film grain dithers the backdrop, so 8-bit banding only appears if an op causes it.
    const grain = (hash(x, y) + hash(x + 7919, y) - 1) * 0.009, i = (y * w + x) * 3;
    out[i] = clamp(encode(1 - Math.exp(-r * 0.40)) + grain, 0, 1) * 255 + 0.5;
    out[i + 1] = clamp(encode(1 - Math.exp(-g * 0.40)) + grain, 0, 1) * 255 + 0.5;
    out[i + 2] = clamp(encode(1 - Math.exp(-b * 0.40)) + grain, 0, 1) * 255 + 0.5;
  }
  return out;
}

// Resolution chart: a Fresnel zone plate whose fringes reach Nyquist at the circle's
// edge, Siemens stars, and line pairs of 1 to 4 pixels. Aliasing has nowhere to hide.
export function zonePlate(w, h) {
  const out = new Uint8Array(w * h * 3), R = h * 0.42, cx = w / 2, cy = h / 2;
  const stars = [[0.115, 0.23], [0.885, 0.23], [0.115, 0.77], [0.885, 0.77]].map(([x, y]) => [x * w, y * h]), sr = h * 0.13;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy, r = Math.hypot(dx, dy), i = (y * w + x) * 3;
    let v = 0.075;
    if (r < R) v = 0.5 + 0.46 * Math.cos(Math.PI * r * r / (2 * R)) * (1 - smooth(R - 2, R, r));
    for (let k = 0; k < 4; k++) {
      const ax = x + 0.5 - stars[k][0], ay = y + 0.5 - stars[k][1], q = Math.hypot(ax, ay);
      if (q < sr) v = 0.5 + 0.46 * clamp(Math.sin(Math.atan2(ay, ax) * (24 + k * 12)) * Math.max(1, q * 0.16), -1, 1) * (1 - smooth(sr - 1.5, sr, q));
    }
    // Line pairs between the stars: columns on the left, rows on the right.
    const bx = Math.abs(x - 0.115 * w) < sr, by = Math.abs(y - cy) < h * 0.07, ex = Math.abs(x - 0.885 * w) < sr;
    if ((bx || ex) && by) {
      const u = bx ? x - (0.115 * w - sr) : x - (0.885 * w - sr), band = Math.min(3, Math.floor(u / (sr / 2)));
      v = (Math.floor((bx ? x : y) / (band + 1)) & 1) ? 0.96 : 0.04;
    }
    let c = [v, v, v];
    const gx = Math.abs(dx), gy = Math.abs(dy);
    if ((gx < 0.6 && gy > R + 4 && gy < R + 16) || (gy < 0.6 && gx > R + 4 && gx < R + 16)) c = [0.85, 0.12, 0.21];
    for (let k = 0; k < 3; k++) out[i + k] = c[k] * 255 + 0.5;
  }
  return out;
}

const PATCHES = [0x735244, 0xc29682, 0x627a9d, 0x576c43, 0x8580b1, 0x67bdaa, 0xd67e2c, 0x505ba6, 0xc15a63, 0x5e3c6c, 0x9dbc40, 0xe0a32e,
  0x383d96, 0x469449, 0xaf363c, 0xe7c71f, 0xbb5695, 0x0885a1, 0xf3f3f2, 0xc8c8c8, 0xa0a0a0, 0x7a7a79, 0x555555, 0x343434];

// The 24 classic patches in sRGB on a lightly grained matte card.
export function colorChecker(w, h) {
  const out = new Uint8Array(w * h * 3), gap = h * 0.030, pad = h * 0.062, pw = (w - 2 * pad - 5 * gap) / 6, ph = (h - 2 * pad - 3 * gap) / 4;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 3, fx = x + 0.5 - pad, fy = y + 0.5 - pad, col = Math.floor(fx / (pw + gap)), row = Math.floor(fy / (ph + gap));
    let c = 0x151217;
    if (fx >= 0 && fy >= 0 && col < 6 && row < 4 && fx - col * (pw + gap) < pw && fy - row * (ph + gap) < ph) c = PATCHES[row * 6 + col];
    const grain = Math.round((hash(x, y) - 0.5) * 5);
    out[i] = clamp((c >> 16) + grain, 0, 255); out[i + 1] = clamp((c >> 8 & 255) + grain, 0, 255); out[i + 2] = clamp((c & 255) + grain, 0, 255);
  }
  return out;
}

const FIXTURES = {
  studio: { label: "Studio Gradient", draw: studio },
  chart: { label: "High-Freq Chart", draw: zonePlate },
  checker: { label: "Color Checker", draw: colorChecker },
};
// Smaller than the native app's 1200 by 800, because Wasm runs strips on one thread.
const FIXTURE_W = 960;
const FIXTURE_H = 640;

// Wrap RGB pixels in a bottom-up 24-bit BMP, the simplest container Heme reads.
export function bmpOf(rgb, w, h) {
  const stride = (w * 3 + 3) & ~3;
  const out = new Uint8Array(54 + stride * h);
  const view = new DataView(out.buffer);
  view.setUint16(0, 0x424d);
  view.setUint32(2, out.length, true);
  view.setUint32(10, 54, true);
  view.setUint32(14, 40, true);
  view.setInt32(18, w, true);
  view.setInt32(22, h, true);
  view.setUint16(26, 1, true);
  view.setUint16(28, 24, true);
  view.setUint32(34, stride * h, true);
  for (let y = 0; y < h; y++) {
    let to = 54 + (h - 1 - y) * stride;
    for (let from = y * w * 3, end = from + w * 3; from < end; from += 3, to += 3) {
      out[to] = rgb[from + 2];
      out[to + 1] = rgb[from + 1];
      out[to + 2] = rgb[from];
    }
  }
  return out;
}

function rgbaOf(rgb) {
  const out = new Uint8ClampedArray(rgb.length / 3 * 4).fill(255);
  for (let from = 0, to = 0; from < rgb.length; from += 3, to += 4) {
    out[to] = rgb[from];
    out[to + 1] = rgb[from + 1];
    out[to + 2] = rgb[from + 2];
  }
  return out;
}

// ---------------------------------------------------------------------------
// Recipe to ops string, in the order the rack shows.

export function geometryOf(r) {
  if (!r.geometry) return [];
  return [r.turns && `rotate:${90 * r.turns}`, r.flip && "flip", r.flop && "flop"].filter(Boolean);
}

const crops = r => r.resize && (r.smartcrop === "attention" || r.smartcrop === "entropy");
const square = (side, mode) => `smartcrop:${side}x${side}:${mode}`;

// `w` by `h` is the size after geometry, which is what resize sees.
export function opsOf(r, w, h) {
  const ops = geometryOf(r);
  if (r.resize) {
    const to = n => Math.max(1, Math.floor((n * r.scale + 50) / 100));
    if (crops(r)) ops.push(`${square(to(Math.min(w, h)), r.smartcrop)}:${r.kernel}`);
    else if (r.scale !== 100) ops.push(`resize:${to(w)}x${to(h)}:force:${r.kernel}`);
  }
  if (r.blur && r.blurSigma > 0) ops.push(`blur:${r.blurSigma}`);
  if (r.sharpen && r.sharpenAmount > 0) ops.push(`sharpen:${r.sharpenSigma}:${r.sharpenAmount}`);
  if (r.tone) {
    if (r.brightness !== 1 || r.saturation !== 1 || r.hue !== 0) ops.push(`modulate:${r.brightness},${r.saturation},${r.hue}`);
    if (r.gamma !== 1) ops.push(`gamma:${r.gamma}`);
    if (r.grayscale) ops.push("grayscale");
    if (r.negate) ops.push("negate");
  }
  return ops;
}

// ---------------------------------------------------------------------------
// PSNR and mean SSIM over 8x8 windows, as heme.wasm computes them. Its own numbers
// compare the output with whatever it was given, so a rotation scores as an error and an
// aliased nearest-neighbor resize as a perfect match. Here the reference is turned with
// the image, and a resized output is first enlarged back over it, as the wipe shows it.

// Bilinear with pixel centers aligned. Only enlarges.
function enlarge(src, w, h, W, H) {
  const out = new Uint8ClampedArray(W * H * 4);
  const axis = (size, target) => Array.from({ length: target }, (_, i) => {
    const c = Math.max(0, (i + 0.5) * size / target - 0.5), at = Math.min(Math.floor(c), size - 1);
    return [at, Math.min(at + 1, size - 1), c - at];
  });
  const xs = axis(w, W);
  axis(h, H).forEach(([y0, y1, v], y) => {
    for (let x = 0; x < W; x++) {
      const [x0, x1, u] = xs[x];
      const a = (y0 * w + x0) * 4, b = (y0 * w + x1) * 4, c = (y1 * w + x0) * 4, d = (y1 * w + x1) * 4, to = (y * W + x) * 4;
      for (let k = 0; k < 4; k++) {
        out[to + k] = (src[a + k] * (1 - u) + src[b + k] * u) * (1 - v) + (src[c + k] * (1 - u) + src[d + k] * u) * v;
      }
    }
  });
  return out;
}

export function quality(before, after) {
  const { width: w, height: h, rgba: p } = before;
  const q = after.width === w && after.height === h ? after.rgba : enlarge(after.rgba, after.width, after.height, w, h);
  let error = 0, similarity = 0;
  for (let y0 = 0; y0 < h; y0 += 8) for (let x0 = 0; x0 < w; x0 += 8) {
    const x1 = Math.min(x0 + 8, w), y1 = Math.min(y0 + 8, h), n = (x1 - x0) * (y1 - y0);
    for (let c = 0; c < 3; c++) {
      let a = 0, b = 0, aa = 0, ab = 0, bb = 0;
      for (let y = y0; y < y1; y++) for (let i = (y * w + x0) * 4 + c, end = (y * w + x1) * 4; i < end; i += 4) {
        const s = p[i], t = q[i];
        a += s; b += t; aa += s * s; ab += s * t; bb += t * t;
      }
      error += aa - 2 * ab + bb;
      const c1 = 6.5025 * n * n, c2 = 58.5225 * n * n;
      similarity += n * (2 * a * b + c1) / (a * a + b * b + c1)
        * (2 * (n * ab - a * b) + c2) / (n * aa - a * a + n * bb - b * b + c2);
    }
  }
  if (error === 0) return { psnr: Infinity, ssim: 1 };
  const count = w * h * 3;
  return { psnr: 10 * Math.log10(65025 * count / error), ssim: Math.min(1, Math.max(0, similarity / count)) };
}

// ---------------------------------------------------------------------------
// Worker. Jobs arrive faster than they finish while a slider moves, so only the newest
// waiting job is kept, and encoding waits until no newer job is queued.

const GLUES = ["./heme-wasm.js", "../../wasm/web/heme-wasm.js"];
const BINARIES = ["./heme.wasm", "../../wasm/web/heme.wasm"];

class MissingBinary extends Error {}

async function loadHeme() {
  let HemeWasm = null;
  for (const path of GLUES) {
    try {
      const mod = await import(new URL(path, import.meta.url));
      if (mod?.HemeWasm) {
        HemeWasm = mod.HemeWasm;
        break;
      }
    } catch {}
  }
  if (!HemeWasm) throw new MissingBinary();
  for (const path of BINARIES) {
    const url = new URL(path, import.meta.url);
    const found = await fetch(url, { method: "HEAD" });
    if (found.ok) return HemeWasm.load(url);
  }
  throw new MissingBinary();
}

function startWorker() {
  let heme = null, source = null, waiting = null, running = false;
  const yieldToMessages = () => new Promise(done => setTimeout(done));

  function openFixture(name) {
    const rgb = FIXTURES[name].draw(FIXTURE_W, FIXTURE_H);
    return {
      name, orient: [], bytes: bmpOf(rgb, FIXTURE_W, FIXTURE_H), format: "bmp",
      upright: { rgba: rgbaOf(rgb), width: FIXTURE_W, height: FIXTURE_H },
    };
  }

  function openFile(bytes, name) {
    const info = heme.probe(bytes);
    return { name, orient: ["orient"], bytes, format: info.format, upright: heme.render(bytes, "orient", 64) };
  }

  // Align the reference at full resolution. A quarter turn keeps the shorter edge.
  function align(recipe) {
    const framing = geometryOf(recipe);
    const { width, height } = source.upright;
    if (crops(recipe)) framing.push(square(Math.min(width, height), recipe.smartcrop));
    const key = framing.join();
    if (source.aligned?.key === key) return false;
    source.aligned = { key, ...(key ? heme.render(source.bytes, [...source.orient, key].join(), 64) : source.upright) };
    return true;
  }

  // postMessage copies these pixels. Leave cached strip traces in the worker.
  const pixelsOf = ({ width, height, rgba }) => ({ width, height, rgba });

  async function preview({ id, open, recipe }) {
    if (open?.fixture) source = openFixture(open.fixture);
    // A fixture needs no Wasm to draw, so show it while the module loads.
    if (open?.fixture) postMessage({ type: "before", before: pixelsOf(source.upright) });
    heme ??= await loadHeme();
    if (open?.bytes) source = openFile(open.bytes, open.name);
    const turned = align(recipe) || open, before = source.aligned;
    const ops = [...source.orient, ...opsOf(recipe, before.width, before.height)].join();
    const after = heme.render(source.bytes, ops, recipe.strip);
    const input = { format: source.format, bytes: source.bytes.length, width: source.upright.width, height: source.upright.height };
    const scores = quality(before, after);
    // Keep the worker's pixels for the export comparison until the next edit.
    postMessage({ type: "after", id, after, ops, input, scores, before: turned ? pixelsOf(before) : null });
    return { ops, after };
  }

  function encode(id, { ops, after }, { format, quality: q }) {
    const lossless = format === "webp-lossless";
    const start = performance.now();
    const { bytes, mime } = heme.transcode(source.bytes, ops, lossless ? "webp" : format, q, lossless);
    const ms = performance.now() - start;
    // An optional comparison must not prevent downloading a successful encode.
    let scores = null;
    try {
      scores = quality(after, heme.render(bytes));
    } catch (error) {
      if (error instanceof WebAssembly.RuntimeError) heme = null;
    }
    postMessage({ type: "file", id, bytes, mime, format, ms, scores }, [bytes.buffer]);
  }

  async function drain() {
    running = true;
    while (waiting) {
      const job = waiting, previous = source;
      waiting = null;
      let step = job.open ? "open" : "render";
      try {
        const result = await preview(job);
        step = "encode";
        await yieldToMessages();
        if (!waiting) encode(job.id, result, job.recipe);
      } catch (error) {
        // A trap leaves the instance unusable, so the next job starts a fresh one.
        if (error instanceof WebAssembly.RuntimeError) heme = null;
        if (error instanceof MissingBinary) step = "load";
        else if (step === "open") source = previous;
        postMessage({ type: "error", id: job.id, step, text: String(error.message) });
      }
      await yieldToMessages();
    }
    running = false;
  }

  onmessage = ({ data }) => {
    // A newer recipe must not drop a source that is still waiting to open.
    waiting = { ...data, open: data.open ?? waiting?.open };
    if (!running) drain();
  };
}

// ---------------------------------------------------------------------------
// Page.

const EXTENSIONS = { jpeg: "jpg", tiff: "tif" };
const containerOf = file => file.type.slice("image/".length);
const FORMATS = {
  png: "PNG", png8: "PNG-8", avif: "AVIF", jpeg: "JPEG", "jpeg-trellis": "JPEG Trellis", "jpeg-444": "JPEG 4:4:4",
  webp: "WebP", "webp-lossless": "WebP Lossless", qoi: "QOI", gif: "GIF", tiff: "TIFF", bmp: "BMP",
};
const HINT = "Drag the picture or press ← → to move the wipe, with Shift for 10 % steps. T toggles the overlay. Files stay in this browser.";

export function byteSize(n) {
  if (n < 1024) return [String(n), "B"];
  const k = n / 1024;
  if (k < 1000) return [k.toFixed(k < 100 ? 1 : 0), "KiB"];
  return [(k / 1024).toFixed(k < 102400 ? 1 : 0), "MiB"];
}

function startPage() {
  const $ = id => document.getElementById(id);
  const rack = $("rack"), stage = $("stage"), frame = $("frame"), blade = $("blade"), status = $("status");
  const picture = $("picture"), ticks = $("ticks"), pen = picture.getContext("2d"), tickPen = ticks.getContext("2d");
  const css = getComputedStyle(document.documentElement);
  const ink = Object.fromEntries(["numerals", "alabaster", "crimson", "arterial", "track"].map(name => [name, css.getPropertyValue(`--${name}`)]));

  const worker = new Worker(import.meta.url, { type: "module" });
  const view = { wipe: 0.5, before: null, after: null, rects: [], rawBytes: 0, w: 0, h: 0, x: 0 };
  let newest = 0, file = null, wantsDownload = false, shownSource = "studio", pickedSource = "studio", request = 0, paint = 0;

  const say = (text = HINT, tone = "") => {
    status.textContent = text;
    status.className = `status ${tone}`;
  };

  // --- Rack ---------------------------------------------------------------

  function readRecipe() {
    const recipe = {};
    for (const el of rack.elements) {
      if (el.type === "checkbox") recipe[el.name] = el.checked;
      else if (el.type === "range") recipe[el.name] = Number(el.value);
      else if (el.type === "radio" && el.checked) recipe[el.name] = Number.isNaN(Number(el.value)) ? el.value : Number(el.value);
    }
    return recipe;
  }

  function showSlider(el) {
    const { min, max, step, value } = el, at = v => (v - min) / (max - min);
    const zero = at(el.dataset.neutral ?? min), now = at(value);
    el.style.setProperty("--a", `${100 * Math.min(zero, now)}%`);
    el.style.setProperty("--b", `${100 * Math.max(zero, now)}%`);
    el.style.setProperty("--zf", zero);
    el.nextElementSibling.value = Number(value).toFixed((step.split(".")[1] ?? "").length);
  }

  function showRack(recipe) {
    const r = recipe, d = view.after;
    const tone = [r.brightness !== 1, r.saturation !== 1, r.hue !== 0, r.gamma !== 1, r.grayscale, r.negate].filter(Boolean).length;
    const notes = {
      geometry: geometryOf({ ...r, geometry: true }).join(", ").replace(/rotate:(\d+)/, "$1°"),
      resize: r.scale === 100 && !crops(r) ? "" : d ? `${d.width} × ${d.height}` : `${r.scale} %`,
      blur: r.blurSigma > 0 ? `±${Math.ceil(3 * r.blurSigma)} px halo` : "",
      sharpen: r.sharpenAmount > 0 ? `±${Math.ceil(3 * r.sharpenSigma)} px halo` : "",
      tone: tone ? `${tone} of 6 active` : "",
    };
    for (const [name, note] of Object.entries(notes)) {
      const module = rack.querySelector(`[data-stage="${name}"]`);
      module.classList.toggle("on", r[name] && note !== "");
      module.querySelector("output").value = !r[name] ? "Bypassed" : note || "Off";
    }
    rack.querySelectorAll("input[type=range]").forEach(showSlider);
    $("quality").firstElementChild.disabled = !["avif", "jpeg", "jpeg-trellis", "jpeg-444", "webp"].includes(r.format);
    $("download").textContent = `Download ${FORMATS[r.format]}`;
  }

  function submit(open) {
    const recipe = readRecipe();
    showRack(recipe);
    file = null;
    $("export-score").value = "";
    rack.querySelector('[data-stage="export"] output').value = "Working…";
    tell("output", "…", "");
    document.body.classList.add("busy");
    worker.postMessage({ id: ++newest, open, recipe });
  }

  // One job per frame is plenty: a drag can fire several input events in between.
  function edit() {
    if (request) return;
    request = requestAnimationFrame(() => {
      request = 0;
      say();
      submit();
    });
  }

  rack.addEventListener("submit", event => event.preventDefault());
  rack.addEventListener("input", event => {
    // Touching a control in a bypassed module brings the module back.
    const module = event.target.closest(".module"), own = module?.querySelector(".head input");
    if (own && own !== event.target) own.checked = true;
    edit();
  });
  rack.addEventListener("dblclick", event => {
    if (event.target.dataset.neutral === undefined || event.target.type !== "range") return;
    event.target.value = event.target.dataset.neutral;
    edit();
  });
  $("reset").addEventListener("click", () => {
    for (const el of rack.elements) {
      if (el.type === "range" && el.dataset.neutral) el.value = el.dataset.neutral;
      else if (el.type === "radio" && "neutral" in el.dataset) el.checked = true;
      else if (el.type === "checkbox") el.checked = Boolean(el.closest(".head"));
    }
    edit();
  });

  // --- Sources ------------------------------------------------------------

  function markSource(name) {
    pickedSource = name;
    document.querySelectorAll("[data-source]").forEach(tab => tab.setAttribute("aria-pressed", tab.dataset.source === name));
  }

  async function openFiles(files) {
    const [picked] = files;
    if (!picked) return;
    markSource("file");
    say(`Opening ${picked.name}…`);
    submit({ bytes: new Uint8Array(await picked.arrayBuffer()), name: picked.name });
  }

  document.querySelector(".tabs").addEventListener("click", ({ target }) => {
    const name = target.dataset?.source;
    if (name === "file") $("file").click();
    else if (name) {
      markSource(name);
      say();
      submit({ fixture: name });
    }
  });
  $("file").addEventListener("change", ({ target }) => {
    openFiles(target.files);
    // Clear it so picking the same file again still fires.
    target.value = "";
  });

  const carriesFile = event => event.dataTransfer?.types.includes("Files");
  addEventListener("dragover", event => {
    if (!carriesFile(event)) return;
    event.preventDefault();
    $("drop").hidden = false;
  });
  addEventListener("dragleave", event => { if (!event.relatedTarget) $("drop").hidden = true; });
  addEventListener("drop", event => {
    $("drop").hidden = true;
    if (!carriesFile(event)) return;
    event.preventDefault();
    openFiles(event.dataTransfer.files);
  });
  addEventListener("paste", event => openFiles(event.clipboardData.files));

  // --- Worker results -----------------------------------------------------

  function canvasOf({ width, height, rgba }) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    canvas.getContext("2d").putImageData(new ImageData(rgba, width, height), 0, 0);
    return canvas;
  }

  function tell(cell, value, unit, verdict, label) {
    const el = document.querySelector(`[data-cell="${cell}"]`);
    el.querySelector("b").textContent = value;
    if (unit !== undefined) el.querySelector("i").textContent = unit;
    if (verdict !== undefined) el.dataset.verdict = verdict ? "good" : "watch";
    if (label) el.querySelector("dt").textContent = label;
  }

  const receive = {
    before({ before }) {
      view.before = canvasOf(before);
      view.after = null;
      layout();
    },
    after({ id, after, before, ops, input, scores: { psnr, ssim } }) {
      const { width, height, meta } = after;
      if (before) view.before = canvasOf(before);
      view.after = canvasOf(after);
      view.rects = meta.tile_rects;
      const rows = Math.max(...view.rects.map(rect => rect.h));
      view.rawBytes = meta.peak_chunk_bytes / rows * height;
      shownSource = pickedSource;
      const ms = meta.elapsed_us / 1000, peak = byteSize(meta.peak_chunk_bytes);
      tell("latency", ms.toFixed(ms < 100 ? 1 : 0), "ms", ms <= 1000);
      tell("psnr", Number.isFinite(psnr) ? psnr.toFixed(2) : "∞", "dB", psnr >= 25);
      tell("ssim", ssim.toFixed(4), undefined, ssim >= 0.9);
      tell("chunks", meta.chunks_rendered);
      tell("peak", ...peak);
      const size = byteSize(input.bytes);
      tell("input", size[0], `${size[1]}  ${FORMATS[input.format] ?? input.format}`, undefined, `Input, ${input.width} × ${input.height}`);
      $("source-note").value = `${input.width} × ${input.height}`;
      $("ops").textContent = ops || "(no operations)";
      const share = 100 * rows / height;
      rack.querySelector('[data-stage="execution"] output').value = `one strip is ${share < 10 ? share.toFixed(1) : Math.round(share)} % of the output`;
      showRack(readRecipe());
      layout();
      if (id === newest && status.textContent.startsWith("Opening")) say();
      if (status.textContent.startsWith("Starting")) say();
    },
    file({ id, bytes, mime, ms, scores }) {
      if (id !== newest) return;
      file = new Blob([bytes], { type: mime });
      const size = byteSize(bytes.length);
      tell("output", size[0], `${size[1]}  ${FORMATS[containerOf(file)]}`, undefined, `Output, ${view.after.width} × ${view.after.height}`);
      rack.querySelector('[data-stage="export"] output').value = `${(view.rawBytes / bytes.length).toFixed(1)}:1 against raw, ${Math.round(ms)} ms`;
      $("export-score").value = scores
        ? `PSNR ${Number.isFinite(scores.psnr) ? scores.psnr.toFixed(2) : "∞"} dB · SSIM ${scores.ssim.toFixed(4)}`
        : "Export quality unavailable";
      $("download").disabled = false;
      document.body.classList.remove("busy");
      if (wantsDownload) save();
    },
    error({ id, step, text }) {
      if (id === newest) {
        document.body.classList.remove("busy");
        rack.querySelector('[data-stage="export"] output').value = "";
        $("download").disabled = true;
      }
      wantsDownload = false;
      if (step === "load") {
        $("setup").hidden = false;
        say("The controls need heme.wasm.", "bad");
      } else if (step === "open") {
        if (pickedSource === "file") markSource(shownSource);
        say("Heme could not open that file. It reads AVIF, PNG, JPEG, WebP, GIF, TIFF, QOI and BMP.", "bad");
        // The previous picture is still open. Render it with whatever the rack says now.
        if (id === newest && view.after) submit();
      } else if (step === "encode") {
        say(`Heme could not write this picture as ${FORMATS[readRecipe().format]}. ${text}`, "bad");
      } else {
        say(`That run failed, so the last result is still shown. ${text}`, "bad");
      }
    },
  };
  worker.onmessage = ({ data }) => receive[data.type](data);
  worker.onerror = event => say(`The worker stopped: ${event.message || "the browser blocked it"}. Reload the page to restart it.`, "bad");

  // --- Download and copy --------------------------------------------------

  function save() {
    wantsDownload = false;
    const format = containerOf(file), url = URL.createObjectURL(file), link = document.createElement("a");
    link.href = url;
    link.download = `heme-export.${EXTENSIONS[format] ?? format}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    say(`Saved ${link.download} (${byteSize(file.size).join(" ")})`, "good");
  }

  $("download").addEventListener("click", () => {
    if (file) save();
    else wantsDownload = true;
  });
  document.querySelectorAll("[data-copy]").forEach(button => button.addEventListener("click", async () => {
    const label = button.textContent;
    try {
      await navigator.clipboard.writeText($(button.dataset.copy).textContent);
      button.textContent = "Copied";
    } catch {
      getSelection().selectAllChildren($(button.dataset.copy));
      button.textContent = "Selected";
    }
    setTimeout(() => { button.textContent = label; }, 1400);
  }));

  // --- Split wipe ---------------------------------------------------------

  function layout() {
    const image = view.after ?? view.before;
    if (!image) return;
    const room = stage.getBoundingClientRect(), dpr = devicePixelRatio || 1;
    const margin = room.width < 600 ? 16 : 28, k = Math.min((room.width - 2 * margin) / image.width, (room.height - 40) / image.height);
    const w = Math.max(1, Math.floor(image.width * k)), h = Math.max(1, Math.floor(image.height * k));
    const x = Math.floor((room.width - w) / 2), y = Math.floor((room.height - h) / 2);
    Object.assign(view, { w, h, x });
    Object.assign(frame.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
    picture.width = Math.round(w * dpr);
    picture.height = Math.round(h * dpr);
    ticks.width = Math.round((w + 12) * dpr);
    ticks.height = Math.round(18 * dpr);
    Object.assign(ticks.style, { left: `${x - 6}px`, width: `${w + 12}px`, height: "18px" });
    document.querySelectorAll("[data-wipe]").forEach(mark => { mark.style.left = `${x + Math.round(w * mark.dataset.wipe)}px`; });
    if (view.before) $("before-size").textContent = `${view.before.width} × ${view.before.height}`;
    if (view.after) $("after-size").textContent = `${view.after.width} × ${view.after.height}`;
    schedulePaint();
  }

  function schedulePaint() {
    paint ||= requestAnimationFrame(() => {
      paint = 0;
      drawPicture();
      drawRuler();
    });
  }

  function drawHalf(image, from, to) {
    if (to <= from) return;
    pen.save();
    pen.beginPath();
    pen.rect(from, 0, to - from, picture.height);
    pen.clip();
    pen.drawImage(image, 0, 0, picture.width, picture.height);
    pen.restore();
  }

  // Strip boundaries from the scheduler, numbered in execution order. Wasm reports no
  // per-strip clock, so unlike the native app there is no heat to show.
  function drawStrips(from) {
    const dpr = devicePixelRatio || 1, k = picture.height / view.after.height, right = picture.width - 12 * dpr;
    pen.save();
    pen.beginPath();
    pen.rect(from, 0, picture.width - from, picture.height);
    pen.clip();
    pen.font = `${11 * dpr}px ${ink.numerals}`;
    pen.textAlign = "right";
    view.rects.forEach(({ y, h }, i) => {
      const top = Math.round(y * k), bottom = Math.round((y + h) * k);
      if (i % 2) {
        pen.fillStyle = "rgb(217 30 54 / 0.06)";
        pen.fillRect(0, top, picture.width, bottom - top);
      }
      pen.fillStyle = "rgb(242 236 235 / 0.24)";
      if (bottom < picture.height) pen.fillRect(0, bottom - dpr, picture.width, dpr);
      if (bottom - top < 16 * dpr) return;
      const label = String(i + 1), wide = pen.measureText(label).width;
      pen.fillStyle = "rgb(11 10 13 / 0.72)";
      pen.fillRect(right - wide - 5 * dpr, bottom - 16 * dpr, wide + 10 * dpr, 13 * dpr);
      pen.fillStyle = ink.alabaster;
      pen.fillText(label, right, bottom - 6 * dpr);
    });
    pen.restore();
  }

  function drawPicture() {
    pen.clearRect(0, 0, picture.width, picture.height);
    pen.imageSmoothingQuality = "high";
    const cut = view.after ? Math.round(view.wipe * picture.width) : picture.width;
    if (view.before) drawHalf(view.before, 0, cut);
    if (view.after) {
      drawHalf(view.after, cut, picture.width);
      if ($("overlay").checked) drawStrips(cut);
    }
    const x = view.wipe * view.w;
    document.querySelector(".badge.before").hidden = x < 176;
    document.querySelector(".badge.after").hidden = !view.after || view.w - x < 176;
  }

  function drawRuler() {
    const dpr = devicePixelRatio || 1, x = Math.round(view.wipe * view.w);
    tickPen.setTransform(dpr, 0, 0, dpr, 0, 0);
    tickPen.clearRect(0, 0, view.w + 12, 18);
    for (let i = 0; i <= 100; i++) {
      const at = Math.round(view.w * i / 100);
      tickPen.fillStyle = at <= x ? ink.crimson : ink.track;
      tickPen.fillRect(5.5 + at, 1, 1, i % 25 === 0 ? 10 : i % 5 === 0 ? 6 : 3);
    }
    tickPen.fillStyle = ink.arterial;
    tickPen.beginPath();
    tickPen.moveTo(6 + x, 7);
    tickPen.lineTo(11.5 + x, 16);
    tickPen.lineTo(0.5 + x, 16);
    tickPen.fill();
  }

  function setWipe(at) {
    view.wipe = Math.min(1, Math.max(0, at));
    const percent = (100 * view.wipe).toFixed(1);
    frame.style.setProperty("--x", `${percent}%`);
    $("wipe-value").value = percent;
    blade.setAttribute("aria-valuenow", percent);
    document.querySelectorAll("[data-wipe]").forEach(mark => mark.setAttribute("aria-pressed", Number(mark.dataset.wipe) === view.wipe));
    schedulePaint();
  }

  for (const surface of [stage, $("ruler")]) {
    const follow = event => setWipe((event.clientX - surface.getBoundingClientRect().left - view.x) / view.w);
    surface.addEventListener("pointerdown", event => {
      if (event.button !== 0 || event.target.closest("button, .setup")) return;
      surface.setPointerCapture(event.pointerId);
      blade.focus({ preventScroll: true, focusVisible: false });
      event.preventDefault();
      follow(event);
    });
    surface.addEventListener("pointermove", event => { if (surface.hasPointerCapture(event.pointerId)) follow(event); });
  }
  $("ruler").addEventListener("click", ({ target }) => { if (target.dataset.wipe) setWipe(Number(target.dataset.wipe)); });
  $("overlay").addEventListener("change", schedulePaint);

  addEventListener("keydown", event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    // Sliders and radio groups own the arrow keys while they have focus.
    if (event.target.closest?.("input, code") && event.key !== "t") return;
    const nudge = by => setWipe(Math.round((view.wipe + by) * 1000) / 1000), step = event.shiftKey ? 0.1 : 0.01;
    const act = {
      ArrowLeft: () => nudge(-step), ArrowRight: () => nudge(step), Home: () => setWipe(0), End: () => setWipe(1),
      t: () => { $("overlay").click(); },
    }[event.key];
    if (!act) return;
    event.preventDefault();
    act();
  });

  new ResizeObserver(layout).observe(stage);
  setWipe(0.5);
  submit({ fixture: "studio" });
}

if (typeof document !== "undefined") startPage();
else if (typeof WorkerGlobalScope !== "undefined") startWorker();
