import { Jobs } from "./jobs.js";
import { MODES, Viewer } from "./viewer.js";
import { deltaE, hex, pixelAt } from "./pixel.js";
import { SAMPLES, samplePair } from "./samples.js";

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];

const settings = { deltaE: 2, ignoreAlpha: false, orient: true, resize: false };
const sides = { a: null, b: null };
let serial = 0, outcome = null, wanted = "", failure = "", pointed = null;
const jobs = new Jobs();

/* Formatting */

const number = new Intl.NumberFormat("en-US");
const known = value => typeof value === "number" && Number.isFinite(value);
const dash = "–";

function bytes(n) {
  if (n < 1000) return `${n} B`;
  const unit = n < 999500 ? "KB" : n < 999.5e6 ? "MB" : "GB";
  const value = n / { KB: 1e3, MB: 1e6, GB: 1e9 }[unit];
  return `${value.toFixed(value < 10 ? 2 : value < 100 ? 1 : 0)} ${unit}`;
}
const millis = ms => `${ms < 100 ? ms.toFixed(1) : number.format(Math.round(ms))} ms`;
const label = format => ({ jpeg: "JPG", webp: "WebP" })[format] ?? format.toUpperCase();
const floor = (value, digits) => (Math.floor(value * 10 ** digits + 1e-6) / 10 ** digits).toFixed(digits);

function change(before, after) {
  const percent = (after / before - 1) * 100;
  if (after >= before * 10) return `${number.format(Math.round(after / before))}×`;
  if (Math.abs(percent) < .5) return "±0%";
  return `${percent < 0 ? "−" : "+"}${Math.abs(Math.round(percent))}%`;
}

// Neither end is rounded into a claim: one changed pixel is not 0%, and one spared pixel is not 100%.
function share(ratio) {
  if (!ratio) return "0%";
  if (ratio < .0001) return "<0.01%";
  return ratio === 1 ? "100%" : `${floor(ratio * 100, 2)}%`;
}

/** SSIM in words. */
function verdictOf({ ssim, max_channel_diff, max_delta_e }) {
  if (max_channel_diff === 0 && !max_delta_e) return ["same", "Identical pixels"];
  if (ssim >= .99) return ["close", "Hard to tell apart"];
  if (ssim >= .95) return ["near", "Slight differences"];
  if (ssim >= .8) return ["off", "Visible differences"];
  return ["off", "Different pictures"];
}

/* Images: each file keeps the decoded pixels for the settings in use */

const baseOps = () => settings.orient ? "orient" : "";
const natural = item => item?.views.get(baseOps());
const loaded = () => !!sides.a && !!sides.b && !sides.a.error && !sides.b.error;

function mismatch() {
  const a = natural(sides.a), b = natural(sides.b);
  return !!a && !!b && (a.width !== b.width || a.height !== b.height);
}

/** Ops for the pixels on screen. Only B is ever resized, to A's visible size. */
function opsFor(side) {
  if (side === "a" || !settings.resize || !mismatch()) return baseOps();
  const { width, height } = natural(sides.a);
  return [baseOps(), `resize:${width}x${height}:force`].filter(Boolean).join(",");
}

async function toImage({ width, height, buffer }) {
  const rgba = new Uint8ClampedArray(buffer);
  try {
    return { width, height, rgba, bitmap: await createImageBitmap(new ImageData(rgba, width, height)) };
  } catch {
    throw new Error("Too big for this browser to draw.");
  }
}

async function decode(item, ops) {
  if (item.views.has(ops) || item.pending === ops || item.error) return;
  item.pending = ops;
  try {
    const output = await jobs.run({ type: "render", id: item.id, file: item.file, ops }, `r${item.id}`);
    if (!output) return;
    item.format = output.format;
    const image = await toImage(output);
    if (item.gone) return image.bitmap.close();
    item.views.set(ops, image);
  } catch (error) {
    if (!item.gone && item.pending === ops) item.error = error.message;
  } finally {
    if (item.pending === ops) item.pending = null;
  }
  if (!item.gone) refresh();
}

/** Drop pixels no current setting can show. */
function trim(item, keep) {
  for (const [ops, { bitmap }] of item.views) {
    if (keep.includes(ops)) continue;
    bitmap.close();
    item.views.delete(ops);
  }
}

/* The diff */

const diffKey = () => [sides.a.id, sides.b.id, ...Object.values(settings)].join();
const pairKey = () => [sides.a.id, sides.b.id, settings.orient, settings.resize].join();

async function diff() {
  const key = diffKey(), pair = pairKey();
  if (wanted === key) return;
  wanted = key;
  failure = "";
  const used = { delta_e_threshold: settings.deltaE, ignore_alpha: settings.ignoreAlpha, auto_orient: settings.orient };
  try {
    const source = ({ id, file }) => ({ id, file });
    const output = await jobs.run({
      type: "diff", a: source(sides.a), b: source(sides.b),
      options: { deltaE: settings.deltaE, ignoreAlpha: settings.ignoreAlpha, autoOrient: settings.orient, resizeToMatch: settings.resize },
    }, "diff");
    if (!output || wanted !== key) return;
    const { metrics, buffer } = output;
    const heat = buffer && await toImage({ width: metrics.width, height: metrics.height, buffer });
    if (wanted !== key) return heat?.bitmap.close();
    const old = outcome;
    outcome = { key, pair, used, metrics, heat };
    paint();
    old?.heat?.bitmap.close();
    announce();
  } catch (error) {
    if (wanted !== key) return;
    failure = error.message;
    paint();
  }
}

/** Metrics that compare pixels only mean something when the sizes agree. */
const comparable = ({ size_mismatch, resized_b }) => !size_mismatch || resized_b;

function announce() {
  const { metrics } = outcome;
  $("#live").textContent = comparable(metrics)
    ? `${verdictOf(metrics)[1]}. SSIM ${floor(metrics.ssim, 4)}, ${share(metrics.diff_ratio)} of pixels changed.`
    : "The images have different sizes.";
}

/** Bring decoding, the diff and the page in line with the files and settings. */
function refresh() {
  for (const side of ["a", "b"]) {
    const item = sides[side];
    if (!item) continue;
    if (!natural(item)) decode(item, baseOps());
    else decode(item, opsFor(side));
  }
  if (loaded()) diff();
  else {
    jobs.cancel("diff");
    outcome?.heat?.bitmap.close();
    [outcome, wanted, failure] = [null, "", ""];
  }
  paint();
}

/* Files in */

function put(side, file) {
  drop(side);
  sides[side] = { id: ++serial, file, name: file.name || "pasted.png", size: file.size, format: "", views: new Map(), pending: null, error: "" };
}

function drop(side) {
  const item = sides[side];
  if (!item) return;
  item.gone = true;
  sides[side] = null;
  jobs.cancel(`r${item.id}`);
  jobs.forget([item.id]);
  trim(item, []);
}

/** Two files fill both sides. One goes to `side`, or the first free one, or replaces B. */
function add(files, side) {
  if (!files.length) return;
  notify(files.length > 2 ? `Using the first two of ${files.length} files.` : "");
  if (files.length > 1) {
    put("a", files[0]);
    put("b", files[1]);
  } else put(side ?? (sides.a && !sides.b ? "b" : sides.a ? "b" : "a"), files[0]);
  refresh();
}

function swap() {
  if (!sides.a && !sides.b) return;
  [sides.a, sides.b] = [sides.b, sides.a];
  refresh();
}

function clear() {
  drop("a");
  drop("b");
  notify("");
  refresh();
  $(".slot[data-side=a] .pick").focus({ preventScroll: true });
}

async function sample(id, button) {
  for (const other of $$("[data-sample]")) other.disabled = true;
  const text = button.textContent;
  button.textContent = "Encoding…";
  try {
    const pair = await samplePair(id, (file, recipe) => jobs.run({ type: "encode", id: `s${++serial}`, file, recipe }, "sample"));
    if (pair) add(pair);
  } catch (error) {
    notify(`That sample didn’t load: ${error.message}`);
  } finally {
    button.textContent = text;
    for (const other of $$("[data-sample]")) other.disabled = false;
  }
}

function notify(message) {
  $("#notice").hidden = !message;
  $("#notice").textContent = message;
}

/* Painting */

const viewer = new Viewer($("#stage"), {
  pixel(at) {
    pointed = at;
    paintPixel();
  },
  change: () => paintTools(),
});

const shown = side => sides[side]?.views.get(opsFor(side));

function paint() {
  const ready = loaded(), arrived = ready && $("#work").hidden;
  document.body.classList.toggle("loaded", ready);
  $("#work").hidden = !ready;
  // The button that loaded the pair is done, so hand the keyboard to the viewer.
  if (arrived) $("#stage").focus({ preventScroll: true });
  $("#swap").disabled = !sides.a && !sides.b;
  paintSlot("a");
  paintSlot("b");
  paintStatus();
  if (!ready) {
    $("#mismatch").hidden = true;
    viewer.show(null, null, null);
    return;
  }

  // Until B's resized pixels arrive, keep the last complete picture.
  const a = shown("a"), b = shown("b");
  const heat = outcome?.pair === pairKey() ? outcome.heat : null;
  if (a && b) {
    viewer.show(a, b, heat);
    trim(sides.a, [baseOps(), opsFor("a")]);
    trim(sides.b, [baseOps(), opsFor("b")]);
  } else if (!natural(sides.a) || !natural(sides.b)) viewer.show(null, null, null);
  $("#wait").hidden = !!a && !!b;
  paintMismatch();
  paintScores();
  paintPanel();
  paintTools();
  paintPixel();
}

function paintSlot(side) {
  const item = sides[side], slot = $(`.slot[data-side=${side}]`), view = natural(item);
  const role = side === "a" ? "Reference" : "Candidate";
  slot.classList.toggle("filled", !!item);
  slot.classList.toggle("failed", !!item?.error);
  slot.querySelector(".cut").hidden = !item;
  slot.querySelector("strong").textContent = item?.name ?? role;
  slot.querySelector("strong").title = item?.name ?? "";
  const facts = item && [item.format && label(item.format), view && `${view.width}×${view.height}`, bytes(item.size)].filter(Boolean);
  const small = slot.querySelector("small");
  small.textContent = !item ? "Choose, drop or paste" : item.error || facts.join(" · ");
  if (side === "b" && loaded()) {
    const delta = document.createElement("b");
    delta.textContent = change(sides.a.size, sides.b.size);
    small.append(" ", delta);
  }
  slot.querySelector(".pick").setAttribute("aria-label", item ? `Replace image ${side.toUpperCase()}: ${item.name}, ${small.textContent}` : `Choose image ${side.toUpperCase()}, the ${role.toLowerCase()}`);

  const thumb = slot.querySelector(".thumb"), key = view ? `${item.id}|${baseOps()}` : "";
  if (thumb.dataset.key === key) return;
  thumb.dataset.key = key;
  thumb.replaceChildren();
  if (!view) return;
  const scale = Math.min(1, 900 / Math.max(view.width, view.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, view.width * scale);
  canvas.height = Math.max(1, view.height * scale);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(view.bitmap, 0, 0, canvas.width, canvas.height);
  thumb.append(canvas);
}

let engine = "boot", engineError = "";
function paintStatus() {
  $("#status").dataset.state = engine;
  $("#status").textContent = engine === "boot" ? "Loading Wasm…" : engine === "failed" ? engineError : "Ready · 0 B uploaded";
}

function paintMismatch() {
  const differ = mismatch();
  $("#mismatch").hidden = !differ;
  $("#resize-option").classList.toggle("called", differ && !settings.resize);
  if (!differ) return;
  const a = natural(sides.a), b = natural(sides.b), m = outcome?.pair === pairKey() ? outcome.metrics : null;
  $("#sizes").textContent = `A is ${a.width}×${a.height}, B is ${b.width}×${b.height}.`;
  const alike = distance => `${Math.round((1 - distance / 64) * 100)}%`;
  $("#likeness").textContent = settings.resize ? "B is resized to A’s size before comparing."
    : m && known(m.phash_distance) ? `Content match: pHash ${alike(m.phash_distance)}, dHash ${alike(m.dhash_distance)}. Resize B to measure pixels.`
    : "Resize B to measure pixels.";
  $("#match").textContent = settings.resize ? "Use original sizes" : "Resize B to match A";
  $("#match").classList.toggle("secondary", settings.resize);
}

function paintScores() {
  const m = outcome?.metrics;
  const fits = !!m && comparable(m);
  const busy = !failure && outcome?.key !== wanted;
  $("#telemetry").classList.toggle("busy", busy);
  const [cue, words] = failure ? ["failed", failure] : !m ? ["", "Measuring…"] : fits ? verdictOf(m) : ["", "Sizes differ"];
  $("#verdict").dataset.cue = cue;
  const tail = fits && known(m.p01_ssim) && known(m.min_ssim) && m.min_ssim < m.ssim - 0.02
    ? ` · p01 ${floor(m.p01_ssim, 3)} · min ${floor(m.min_ssim, 3)}` : "";
  $("#verdict").textContent = words + tail;
  const put = (id, value) => { $(id).textContent = value; };
  put("#ssim", fits && known(m.ssim) ? floor(m.ssim, 4) : dash);
  put("#changed", fits ? share(m.diff_ratio) : dash);
  put("#changed-px", fits ? `${number.format(m.diff_pixels)} px over ΔE ${outcome.used.delta_e_threshold.toFixed(1)}` : "changed pixels");
  put("#mean-de", fits && known(m.mean_delta_e) ? m.mean_delta_e.toFixed(2) : dash);
  put("#max-de", fits && known(m.max_delta_e) ? `mean ΔE, max ${m.max_delta_e.toFixed(1)}` : "mean ΔE");
  // Heme reports a perfect match as 100 dB so the number stays finite in JSON.
  put("#psnr", !fits ? dash : !known(m.psnr_rgb) || m.psnr_rgb >= 100 ? "∞" : `${m.psnr_rgb.toFixed(1)} dB`);
  put("#peak", fits && known(m.max_channel_diff) ? `PSNR, peak ${m.max_channel_diff}/255` : "PSNR");
  put("#wall", m ? millis(m.elapsed_ms) : dash);
  for (const kind of ["phash", "dhash"]) {
    const distance = m?.[`${kind}_distance`];
    put(`#${kind}`, known(distance) ? "" : dash);
    if (!known(distance)) continue;
    const match = document.createElement("b");
    match.textContent = `${floor((1 - distance / 64) * 100, 1)}% match`;
    $(`#${kind}`).append(match, ` ${distance}/64 bits apart `, code(m[`${kind}_a`]), " → ", code(m[`${kind}_b`]));
  }
}

function code(text) {
  const element = document.createElement("code");
  element.textContent = text;
  return element;
}

function paintPanel() {
  const range = $("#threshold");
  range.value = settings.deltaE;
  range.style.setProperty("--fill", settings.deltaE / 20 * 100 + "%");
  $("#level").textContent = settings.deltaE.toFixed(1);
  $("#note").textContent = settings.deltaE === 0 ? "Counts every pixel that differs at all."
    : settings.deltaE < 2 ? "Finer than most people can see."
    : settings.deltaE === 2 ? "About the smallest change people notice."
    : settings.deltaE <= 6 ? "Skips compression noise."
    : "Only counts obvious changes.";
  $("#alpha").checked = settings.ignoreAlpha;
  $("#orient").checked = settings.orient;
  $("#resize").checked = settings.resize;
  $("#save").disabled = !outcome?.heat;
  $("#copy-json").disabled = !outcome;
}

function paintTools() {
  const { mode, zoom, scale } = viewer;
  for (const button of $("#modes").children) button.setAttribute("aria-pressed", button.dataset.mode === mode);
  for (const button of $("#zoom").children) {
    const level = Number(button.dataset.zoom);
    button.setAttribute("aria-pressed", level ? Math.abs(zoom - level) < .001 : !zoom);
  }
  $("#zoom").title = `${Math.round(scale * 100)}%`;
  for (const tools of $$(".tools")) tools.hidden = tools.dataset.for !== mode;
  $("#stage").classList.toggle("bare", mode === "heat" && !outcome?.heat);

  for (const [id, value] of [["#heat-opacity", viewer.heatOpacity], ["#onion", viewer.onion]]) {
    $(id).value = value * 100;
    $(id).style.setProperty("--fill", value * 100 + "%");
  }
  $("#pause").textContent = viewer.paused ? "Play" : "Pause";
  for (const button of $("#flip").children) button.setAttribute("aria-pressed", (button.dataset.show === "b") === viewer.blinkB);

  // The heatmap spaces colors by the square root of ΔE, and grays out everything under the threshold.
  const cut = Math.sqrt(settings.deltaE / 100) * 100;
  $("#ramp").style.setProperty("--cut", cut + "%");
  $("#ramp .low").hidden = cut < 18;
  $("#ramp .cut-at").textContent = settings.deltaE.toFixed(1);
  $("#ramp").setAttribute("aria-label", `Gray under ΔE ${settings.deltaE}, then amber to crimson to magenta at ΔE 100`);
}

const signed = n => (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n);

function paintPixel() {
  const p = pointed && pixelAt(shown("a"), pointed.x, pointed.y), q = pointed && pixelAt(shown("b"), pointed.x, pointed.y);
  paintLoupe("a", p);
  paintLoupe("b", q);
  const readout = $("#readout");
  if (!p && !q) {
    readout.innerHTML = '<span class="tip">Point at a pixel to read it</span>';
    return;
  }
  const part = (className, text) => {
    const span = document.createElement("span");
    span.className = className;
    span.textContent = text;
    return span;
  };
  // Alpha is only worth the space when something is see-through.
  const channels = p?.[3] < 255 || q?.[3] < 255 ? 4 : 3;
  const color = (name, value) => {
    const span = part("rgba", "");
    const chip = document.createElement("i");
    if (value) chip.style.background = hex(value);
    span.append(chip, `${name} `, value ? value.slice(0, channels).map(v => String(v).padStart(3)).join(" ") : "outside");
    return span;
  };
  const parts = [part("at", `${pointed.x}, ${pointed.y}`), color("A", p), color("B", q)];
  if (p && q) {
    const delta = deltaE(p, q, settings.ignoreAlpha);
    const over = part("delta" + (delta > settings.deltaE ? " over" : ""), `ΔE ${delta.toFixed(1)}`);
    over.prepend(part("steps", `${q.slice(0, channels).map((v, i) => signed(v - p[i]).padStart(4)).join(" ")}  `));
    parts.push(over);
  }
  readout.replaceChildren(...parts);
}

/** The 11×11 pixels around the pointer, enlarged by CSS. Rests on the middle of A. */
function paintLoupe(side, center) {
  const canvas = $(`#loupe-${side}`), ctx = canvas.getContext("2d"), image = shown(side), a = shown("a");
  const span = canvas.width, reach = span >> 1;
  const at = pointed ?? (a && { x: a.width >> 1, y: a.height >> 1 });
  ctx.clearRect(0, 0, span, span);
  canvas.parentElement.classList.toggle("on", !!center);
  canvas.nextElementSibling.textContent = center ? `${side.toUpperCase()} ${hex(center)}` : side.toUpperCase();
  if (!at || !image) return;
  const cells = ctx.createImageData(span, span);
  for (let y = 0; y < span; y++) {
    for (let x = 0; x < span; x++) {
      const value = pixelAt(image, at.x + x - reach, at.y + y - reach);
      if (value) cells.data.set(value, (y * span + x) * 4);
    }
  }
  ctx.putImageData(cells, 0, 0);
}

/* Settings */

let settle;
$("#threshold").addEventListener("input", ({ target }) => {
  settings.deltaE = Number(target.value);
  paintPanel();
  paintTools();
  clearTimeout(settle);
  settle = setTimeout(refresh, 70);
});
$("#panel").addEventListener("submit", event => event.preventDefault());
$("#panel").addEventListener("change", ({ target }) => {
  const name = { alpha: "ignoreAlpha", orient: "orient", resize: "resize" }[target.id];
  if (!name) return;
  settings[name] = target.checked;
  refresh();
});
$("#match").addEventListener("click", () => {
  settings.resize = !settings.resize;
  refresh();
});

$("#modes").addEventListener("click", ({ target }) => {
  const button = target.closest("[data-mode]");
  if (button) viewer.setMode(button.dataset.mode);
});
$("#zoom").addEventListener("click", ({ target }) => { if (target.dataset.zoom) viewer.zoomTo(Number(target.dataset.zoom)); });
$("#heat-opacity").addEventListener("input", ({ target }) => viewer.set({ heatOpacity: target.value / 100 }));
$("#onion").addEventListener("input", ({ target }) => viewer.set({ onion: target.value / 100 }));
$("#pause").addEventListener("click", () => viewer.set({ paused: !viewer.paused }));
$("#flip").addEventListener("click", ({ target }) => {
  if (target.dataset.show) viewer.set({ paused: true, blinkB: target.dataset.show === "b" });
});

addEventListener("keydown", event => {
  const { key, target } = event;
  if (event.metaKey || event.ctrlKey || event.altKey || !loaded()) return;
  const inViewer = target === document.body || target.closest("#stage, #modes, #zoom");
  const act = () => {
    if (MODES[key - 1]) return viewer.setMode(MODES[key - 1]);
    if (key === "0") return viewer.zoomTo(0);
    if (key === "+" || key === "=") return viewer.zoomBy(2);
    if (key === "-") return viewer.zoomBy(.5);
    if (key === "x" || key === "X") return swap();
    if (key === " " && viewer.mode === "blink" && (inViewer || !target.closest("button, a, [type=checkbox]"))) {
      // Leave the button first, or releasing the key would press it as well.
      $("#stage").focus({ preventScroll: true });
      return viewer.set({ paused: !viewer.paused });
    }
    if (!inViewer) return false;
    const step = event.shiftKey ? .1 : .01;
    if (viewer.mode === "split" && !(target.id === "stage" && viewer.zoom)) {
      const split = { ArrowLeft: viewer.split - step, ArrowRight: viewer.split + step,
        ...target.id === "handle" && { Home: 0, End: 1 } }[key];
      return split === undefined ? false : viewer.set({ split: Math.max(0, Math.min(1, split)) });
    }
    const pan = target.id === "stage" && viewer.zoom && { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[key];
    return pan ? viewer.panBy(...pan) : false;
  };
  if (act() !== false) event.preventDefault();
});

/* Exports */

const stem = name => name.replace(/\.[^.]+$/, "") || name;

$("#save").addEventListener("click", async () => {
  if (!outcome?.heat) return;
  const { width, height, rgba } = outcome.heat;
  const name = `${stem(sides.a.name)}-vs-${stem(sides.b.name)}-heatmap.png`;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d").putImageData(new ImageData(rgba, width, height), 0, 0);
  const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
  if (!blob) return notify("This browser can’t save a heatmap that big. The CLI can.");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
});

/** Quote a file name for a POSIX shell. */
function quoted(name) {
  const safe = name.startsWith("-") ? `./${name}` : name;
  return /^[\w./-]+$/.test(safe) ? safe : `'${safe.replaceAll("'", "'\\''")}'`;
}

/** The CLI has no resize flag for diff, so a resized B is written out first. */
function command() {
  const a = quoted(sides.a.name);
  let b = quoted(sides.b.name), first = "";
  if (settings.resize && mismatch()) {
    const resized = quoted(`${stem(sides.b.name)}-resized.png`);
    first = `heme pipeline ${b} ${resized} --ops '${opsFor("b")}' && `;
    b = resized;
  }
  return `${first}heme diff ${a} ${b} --out diff.png --delta-e ${settings.deltaE.toFixed(1)}${settings.ignoreAlpha ? " --ignore-alpha" : ""} --json`;
}

async function copy(button, text) {
  let copied = true;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // No clipboard permission, or an insecure page.
    const area = document.createElement("textarea");
    area.value = text;
    area.className = "sr";
    document.body.append(area);
    area.select();
    copied = document.execCommand("copy");
    area.remove();
    button.focus({ preventScroll: true });
  }
  button.dataset.label ??= button.textContent;
  button.textContent = copied ? "Copied" : "Copy failed";
  $("#live").textContent = button.textContent;
  clearTimeout(button.timer);
  button.timer = setTimeout(() => { button.textContent = button.dataset.label; }, 1400);
}
$("#copy-json").addEventListener("click", ({ currentTarget }) => {
  if (outcome) copy(currentTarget, JSON.stringify({ a: sides.a.name, b: sides.b.name, ...outcome.used, ...outcome.metrics }, null, 2));
});
$("#copy-cli").addEventListener("click", ({ currentTarget }) => copy(currentTarget, command()));

/* Drop, paste, pick, sample */

const picker = $("#picker");
let picking;
for (const slot of $$(".slot")) {
  const { side } = slot.dataset;
  slot.querySelector(".pick").addEventListener("click", () => {
    picking = side;
    picker.click();
  });
  slot.querySelector(".cut").addEventListener("click", () => {
    drop(side);
    refresh();
    slot.querySelector(".pick").focus({ preventScroll: true });
  });
}
picker.addEventListener("change", () => {
  add([...picker.files], picking);
  picker.value = "";
});
$("#swap").addEventListener("click", swap);
$("#clear").addEventListener("click", clear);
addEventListener("paste", event => {
  if (!event.clipboardData?.files.length) return;
  event.preventDefault();
  add([...event.clipboardData.files], document.activeElement?.closest(".slot")?.dataset.side);
});

let depth = 0;
const halfAt = event => event.clientX < innerWidth / 2 ? "a" : "b";
const hasFiles = event => event.dataTransfer?.types.includes("Files");
const curtain = on => {
  if (!on) depth = 0;
  document.body.classList.toggle("dragging", on);
};
addEventListener("dragenter", event => {
  if (!hasFiles(event)) return;
  event.preventDefault();
  if (++depth === 1) curtain(true);
});
addEventListener("dragover", event => {
  if (!hasFiles(event)) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = "copy";
  // Two files light up both halves. One lights up the half it would land in.
  $("#curtain").dataset.over = event.dataTransfer.items.length > 1 ? "both" : halfAt(event);
});
addEventListener("dragleave", event => { if (hasFiles(event) && --depth <= 0) curtain(false); });
addEventListener("drop", event => {
  if (!hasFiles(event)) return;
  event.preventDefault();
  curtain(false);
  add([...event.dataTransfer.files], halfAt(event));
});

for (const button of $$("[data-sample]")) {
  if (SAMPLES[button.dataset.sample]) button.addEventListener("click", () => sample(button.dataset.sample, button));
}

/* Go */

paint();
jobs.start().then(() => {
  engine = "ready";
  jobs.run({ type: "warm" }, "warm").catch(() => {});
}, error => {
  engine = "failed";
  engineError = `${error.message}. Reload to retry.`;
}).finally(paintStatus);
