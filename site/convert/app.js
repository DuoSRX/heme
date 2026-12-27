import { CORES, GUESS, Pool } from "./pool.js";
import { FORMATS, displaySize, planFor, sourceLabel } from "./formats.js";
import { Vein } from "./vein.js";
import { compare } from "./compare.js";
import { sniff } from "./sniff.js";
import { zip } from "./zip.js";

const $ = selector => document.querySelector(selector);
const AUTO_LIMIT = 5; // up to this many files convert by themselves
const GUESS_PIXELS = { avif: 4e6, other: 13e6 }; // how much work is polite to do unasked
const THUMB = 176;

const settings = { format: "webp", preset: "balanced", quality: 80, minSsim: .985, cap: 0, orient: true, flatten: "auto", background: "#ffffff" };
let items = [], serial = 0, batch = null, wall = 0;
const busy = new Set();

const vein = new Vein($("#vein"), CORES);
const pool = new Pool((lane, on) => {
  vein.set(lane, on);
  busy[on ? "add" : "delete"](lane);
  paintSoon();
});

/* Formatting */

const number = new Intl.NumberFormat("en-US");
const plural = (n, word) => `${number.format(n)} ${word}${n === 1 ? "" : "s"}`;

function bytes(n) {
  if (n < 1000) return `${n} B`;
  const unit = n < 999500 ? "KB" : n < 999.5e6 ? "MB" : "GB";
  const value = n / { KB: 1e3, MB: 1e6, GB: 1e9 }[unit];
  return `${value.toFixed(value < 10 ? 2 : value < 100 ? 1 : 0)} ${unit}`;
}
const millis = ms => `${ms < 100 ? ms.toFixed(1) : number.format(Math.round(ms))} ms`;
function change(before, after) {
  if (after >= before * 10) return `${number.format(Math.round(after / before))}×`;
  const percent = (after / before - 1) * 100;
  if (Math.abs(percent) < .5) return "0%";
  return (percent < 0 ? "−" : "+") + number.format(Math.abs(Math.round(percent))) + "%";
}
const ssim = value => (Math.floor(value * 1000 + 1e-6) / 1000).toFixed(3); // never rounds up to the target
/** What Auto settled on. Empty for results made at a chosen quality. */
function scoreOf({ plan, auto, exact, quality, ssim: measured, onTarget }) {
  if (!plan.minSsim) return "";
  if (!auto) return `q${quality} · SSIM not measured`;
  return `${exact ? "Lossless" : `q${quality}`} · SSIM ${ssim(measured)}${onTarget === false ? " · below target" : ""}`;
}
const outputName = (item, format) => `${item.name.replace(/\.[^.]+$/, "") || item.name}.${FORMATS[format].ext}`;

const weigh = done => [done.reduce((sum, item) => sum + item.size, 0), done.reduce((sum, item) => sum + item.result.size, 0)];

/* Jobs */

const planNow = (format = settings.format) => planFor(format, settings);
// Searching for a quality is too much work to do unasked, so Auto is estimated at Balanced.
const planGuess = format => planFor(format, settings.preset === "auto" ? { ...settings, preset: "balanced" } : settings);
const keyOf = plan => Object.values(plan).join("|");
const isAuto = () => items.length <= AUTO_LIMIT;
const running = () => items.filter(item => item.want);
const pending = key => items.filter(item => !item.dead && !item.want && item.result?.key !== key && item.failedKey !== key);

function store(item, plan, output) {
  const { buffer, source, ...rest } = output;
  const spec = FORMATS[plan.format];
  item.source ??= source;
  const blob = new Blob([buffer], { type: spec.mime });
  const result = { ...rest, key: keyOf(plan), format: plan.format, plan, blob, size: blob.size, url: URL.createObjectURL(blob) };
  item.cache.set(result.key, result);
  return result;
}

// Small queues remember every variant they made, so flipping back to a format is instant.
function trim(item) {
  const limit = isAuto() ? 14 : 1;
  for (const [key, result] of item.cache) {
    if (item.cache.size <= limit) break;
    if (result === item.result) continue;
    URL.revokeObjectURL(result.url);
    item.cache.delete(key);
  }
}

async function convert(item, plan) {
  const key = keyOf(plan);
  if (item.want === key) return;
  item.want = key;
  item.error = item.failedKey = null;
  item.since = performance.now();
  batch ??= { start: item.since, total: 0, done: 0 };
  batch.total++;
  paintRow(item);
  let output = null, failure = null;
  try {
    output = await pool.run({ type: "convert", id: item.id, file: item.file, source: item.source, plan },
      { key: `c${item.id}`, weight: item.source ? item.source.width * item.source.height : item.size });
  } catch (error) {
    failure = error;
  }
  if (item.gone) return;
  if (output) {
    const result = store(item, plan, output);
    if (item.want === key) item.result = result;
    paintAlert();
  }
  // A newer setting owns this row now, or someone pressed Stop.
  if (item.want !== key || !(output || failure)) return;
  if (failure) {
    item.error = failure.message;
    item.failedKey = key;
    item.dead = !item.source;
  }
  item.want = null;
  batch.done++;
  trim(item);
  paintRow(item);
  settle();
}

function settle() {
  paintSoon();
  if (!batch || running().length) return;
  if (batch.done) wall = performance.now() - batch.start;
  batch = null;
  announce();
  guess();
}

function announce() {
  const done = items.filter(item => item.result);
  if (!done.length) return;
  const [before, after] = weigh(done);
  $("#live").textContent = `${plural(done.length, "file")} converted, ${bytes(before)} to ${bytes(after)}.`;
}

/** Bring every row in line with the panel. Small queues convert, big ones wait for the button. */
function refresh() {
  const plan = planNow(), key = keyOf(plan);
  let flipped = false;
  pool.cancel(task => task.rank === GUESS);
  for (const item of items) {
    if (item.dead || item.want === key) continue;
    const ready = item.result?.key === key ? item.result : item.cache.get(key);
    if (item.want && (ready || !isAuto())) {
      pool.cancel(task => task.key === `c${item.id}`);
      item.want = null;
    }
    if (ready) {
      flipped ||= item.result !== ready;
      item.result = ready;
      item.error = item.failedKey = null;
    } else if (isAuto() && item.failedKey !== key) convert(item, plan);
    paintRow(item);
  }
  paintPanel();
  // Everything came from the cache, so no batch will finish and do this for us.
  const quiet = !batch && !running().length;
  settle();
  if (quiet) {
    if (flipped) announce();
    guess();
  }
}

function convertAll() {
  const plan = planNow();
  for (const item of pending(keyOf(plan))) convert(item, plan);
  paintSoon();
}

function stop() {
  pool.cancel(task => task.key.startsWith("c"));
  for (const item of running()) {
    item.want = null;
    paintRow(item);
  }
  settle();
}

// With cores to spare, find out what the other buttons would do and print it on them.
async function guess() {
  const pixels = items.reduce((sum, { source }) => sum + (source ? source.width * source.height : 0), 0);
  if (!isAuto() || !items.length || pool.size < 3 || pixels > GUESS_PIXELS.other) return;
  const cheapestFirst = ["jpg-trellis", "webp", "png", "png8", "avif"].slice(0, pixels > GUESS_PIXELS.avif ? 4 : 5);
  for (const item of items) {
    if (!item.result) continue;
    cheapestFirst.forEach((format, i) => {
      const plan = planGuess(format);
      if (item.cache.has(keyOf(plan)) || item.cache.has(keyOf(planNow(format)))) return;
      pool.run({ type: "convert", id: item.id, file: item.file, source: item.source, plan },
        { key: `g${item.id}:${format}`, rank: GUESS, weight: -i })
        .then(output => {
          if (!output || item.gone) return;
          store(item, plan, output);
          trim(item);
          paintPills();
        }, () => {});
    });
  }
  paintPills();
}

/* Files in */

function add(files) {
  if (!files.length) return;
  const fresh = files.map(file => {
    const item = { id: ++serial, file, name: file.name || "pasted.png", size: file.size, source: null, result: null, want: null, error: null, cache: new Map() };
    makeRow(item);
    return item;
  });
  items.push(...fresh);
  $("#list").append(...fresh.map(item => item.row));
  layout();
  refresh();
  for (const item of fresh) identify(item);
}

// Most headers can be read right here in microseconds. The rest need a worker to decode them,
// which a small queue is already doing.
async function identify(item) {
  const head = await item.file.slice(0, 256 * 1024).arrayBuffer().catch(() => null);
  item.source ??= head && sniff(new Uint8Array(head), head.byteLength === item.size);
  if (!item.source && !item.want && !item.dead && !item.gone) {
    try {
      const found = await pool.run({ type: "probe", id: item.id, file: item.file }, { key: `p${item.id}` });
      item.source ??= found?.source;
    } catch (error) {
      item.error = error.message;
      item.dead = true;
    }
  }
  if (item.gone) return;
  paintRow(item);
  paintAlert();
  paintSoon();
}

function remove(gone) {
  const ids = new Set(gone.map(item => item.id));
  for (const item of gone) {
    item.gone = true;
    item.row.remove();
    URL.revokeObjectURL(item.url);
    for (const { url } of item.cache.values()) URL.revokeObjectURL(url);
  }
  items = items.filter(item => !item.gone);
  pool.cancel(task => ids.has(task.job.id));
  pool.forget(ids);
  layout();
  paintPills();
  settle();
}

function layout() {
  document.body.classList.toggle("loaded", items.length > 0);
  $("#results").hidden = !items.length;
  $("#choose span").textContent = items.length ? "Add images" : "Choose images";
  if (!items.length) wall = 0;
  paintSoon();
}

// Folders arrive as entries, and only the images inside are wanted.
const IMAGE = /\.(jpe?g|jpe|png|apng|webp|avif|hei[cf]|jxl|gif|tiff?|svg|ps[db]|ico|cur|bmp|tga|qoi|dng|cr2|nef|arw|orf|rw2)$/i;
async function dropped(transfer) {
  const entries = [...transfer.items].map(item => item.webkitGetAsEntry?.()).filter(Boolean);
  if (!entries.some(entry => entry.isDirectory)) return [...transfer.files];
  const files = [];
  const walk = async (entry, inside) => {
    if (entry.isFile) {
      if (inside && !IMAGE.test(entry.name)) return;
      files.push(await new Promise((resolve, reject) => entry.file(resolve, reject)));
      return;
    }
    const reader = entry.createReader();
    for (;;) {
      const chunk = await new Promise((resolve, reject) => reader.readEntries(resolve, reject));
      if (!chunk.length) return;
      for (const child of chunk) await walk(child, true);
    }
  };
  for (const entry of entries) await walk(entry, false);
  return files;
}

/* Rows */

function makeRow(item) {
  const row = $("#row").content.firstElementChild.cloneNode(true);
  const find = selector => row.querySelector(selector);
  item.row = row;
  item.view = {
    thumb: find(".thumb"), meta: find(".who p"), score: find(".score"), weight: find(".weight p"), drain: find(".drain i"),
    delta: find(".delta"), ms: find(".ms"), get: find(".get"),
  };
  find("h3").textContent = find("h3").title = item.name;
  find(".cut").setAttribute("aria-label", `Remove ${item.name}`);
  find(".cut").addEventListener("click", () => remove([item]));
  item.view.thumb.setAttribute("aria-label", `Compare ${item.name}`);
  item.view.thumb.addEventListener("click", () => openCompare(item));

  item.url = URL.createObjectURL(item.file);
  const image = new Image();
  image.alt = "";
  image.decoding = "async";
  image.loading = "lazy";
  image.addEventListener("error", async () => {
    image.remove();
    // HEIC, PSD, RAW and friends: Heme can draw what the browser can't.
    const canvas = await draw(item.file, item.id, THUMB, `t${item.id}`).catch(() => null);
    if (canvas) item.view.thumb.prepend(canvas);
  });
  image.src = item.url;
  item.view.thumb.prepend(image);
  paintRow(item);
}

async function draw(file, id, side, key) {
  const pixels = await pool.run({ type: "render", id, file, side }, { key, rank: 1 });
  if (!pixels) return null;
  const canvas = document.createElement("canvas");
  canvas.width = pixels.width;
  canvas.height = pixels.height;
  canvas.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer), pixels.width, pixels.height), 0, 0);
  return canvas;
}

function pill(kind, label, title) {
  const tag = document.createElement("span");
  tag.className = `pill ${kind}`;
  tag.textContent = label;
  tag.title = title;
  return tag;
}

function paintRow(item) {
  const { result, view, source } = item;
  const failed = !!item.error && !item.want;
  const stale = !!result && !item.want && !failed && result.key !== keyOf(planNow());
  item.row.className = "file" + (item.want ? " running" : "") + (failed ? " failed" : "") + (stale ? " stale" : "") + (result && !failed ? " done" : "");

  const target = FORMATS[item.want ? settings.format : result?.format ?? settings.format];
  const settled = !!result && !item.want;
  const route = [`→ ${target.label}${result?.exact && settled ? " lossless" : ""}`];
  if (source) route.unshift(sourceLabel(source.format) + " ");
  if (source?.hdr) {
    const stops = source.headroom >= .05 ? ` +${source.headroom.toFixed(1)} stops` : "";
    route.splice(1, 0, pill("hdr", `HDR${stops}`, "This photo has an Ultra HDR gain map"), " ");
    if (settled) {
      route.push(" ", result.hdr ? pill("kept", "HDR preserved", "The gain map was written to the new file")
        : pill("sdr", "SDR", "The gain map isn’t in the new file"));
    }
  }
  const parts = [];
  if (source) {
    const from = displaySize(source, settings.orient);
    const size = `${from.width}×${from.height}`;
    const resized = result && !item.want && (result.width !== from.width || result.height !== from.height);
    parts.push(resized ? `${size} → ${result.width}×${result.height}` : size);
    if (source.animated) parts.push("first frame only");
    if (result?.flattened) parts.push("alpha filled");
  }
  view.meta.replaceChildren(...failed ? [item.error] : [...route, ...parts.map((part, i) => (i || !(source?.hdr && settled) ? " · " : " ") + part)]);
  view.score.textContent = settled && !failed ? scoreOf(result) : "";
  view.score.title = result?.hdr && result.auto ? "Measured on the standard-range image" : "";

  view.weight.innerHTML = "";
  view.weight.append(bytes(item.size));
  if (result && !failed) {
    const after = document.createElement("b");
    after.textContent = bytes(result.size);
    view.weight.append(" → ", after);
  }
  view.drain.style.width = result && !failed ? `${Math.min(100, result.size / item.size * 100)}%` : "100%";
  view.delta.textContent = result && !failed ? change(item.size, result.size) : "";
  view.delta.classList.toggle("grew", !!result && result.size > item.size);
  if (!item.want) view.ms.textContent = result && !failed ? millis(result.ms) : "";

  view.thumb.disabled = !result || failed;
  view.get.hidden = !result || failed;
  if (result) {
    view.get.href = result.url;
    view.get.download = outputName(item, result.format);
    view.get.setAttribute("aria-label", `Download ${view.get.download}, ${bytes(result.size)}`);
  }
}

function openCompare(item) {
  const { result, source } = item;
  if (!result) return;
  const { label } = FORMATS[result.format];
  const how = FORMATS[result.format].quality === false ? "" : scoreOf(result) ? ` ${scoreOf(result)}`
    : result.plan.lossless || result.exact ? " lossless" : ` q${result.quality}`;
  const id = `out${++serial}`;
  compare(
    { name: item.name, download: outputName(item, result.format), width: result.width, height: result.height },
    { url: item.url, label: `${sourceLabel(source.format)} · ${bytes(item.size)}`, draw: side => draw(item.file, item.id, side, `v${item.id}`) },
    { url: result.url, label: `${label}${how} · ${bytes(result.size)}`, draw: side => draw(result.blob, id, side, `v${id}`).finally(() => pool.forget([id])) },
  );
}

/* Totals, buttons and status */

// Once per frame, or on a slow timer in a background tab where frames never come.
let frame = 0, fallback = 0;
function paintSoon() {
  if (frame) return;
  const run = () => {
    cancelAnimationFrame(frame);
    clearTimeout(fallback);
    frame = 0;
    paint();
  };
  frame = requestAnimationFrame(run);
  fallback = setTimeout(run, 250);
}

function paint() {
  const now = performance.now();
  const active = running();
  for (const item of active) item.view.ms.textContent = millis(now - item.since);
  const done = items.filter(item => item.result && !item.error);
  const [before, after] = weigh(done);

  $("#saved").textContent = done.length ? change(before, after) : "0%";
  $("#saved").classList.toggle("grew", after > before);
  $("#weights").textContent = done.length ? `${bytes(before)} → ${bytes(after)}` : "ready to convert";
  $("#files").textContent = active.length && batch.total > 1 ? `${batch.done}/${batch.total}` : number.format(items.length);
  $("#files-label").textContent = active.length && batch.total > 1 ? "converted" : items.length === 1 ? "file" : "files";
  $("#wall").textContent = millis(active.length ? now - batch.start : wall);
  $("#cores").textContent = busy.size ? `${busy.size}/${pool.size}` : pool.size;
  $("#cores-label").textContent = busy.size ? "cores working" : pool.size === 1 ? "core" : "cores";
  $("#telemetry").style.setProperty("--progress", active.length ? batch.done / batch.total : 0);

  const waiting = pending(keyOf(planNow()));
  const go = $("#go");
  go.hidden = !active.length && !waiting.length || active.length > 0 && isAuto();
  go.classList.toggle("secondary", active.length > 0);
  go.textContent = active.length ? `Stop · ${batch.done}/${batch.total}`
    : waiting.length === items.filter(item => !item.dead).length && waiting.every(item => item.result) ? "Re-convert all"
    : `Convert ${plural(waiting.length, "file")}`;
  const save = $("#save");
  save.hidden = !done.length;
  save.disabled = active.length > 0;
  save.classList.toggle("secondary", !go.hidden);
  save.querySelector("span").textContent = done.length === 1
    ? `Download ${FORMATS[done[0].result.format].label}` : `Download all ${number.format(done.length)} (.zip)`;
  $("#actions").hidden = go.hidden && save.hidden;

  paintStatus();
  if (active.length) paintSoon();
}

let engine = "boot", engineError = "";
function paintStatus() {
  const status = $("#status");
  const working = running().length > 0;
  status.dataset.state = engine === "ready" && busy.size && items.length ? "busy" : engine;
  status.textContent = engine === "boot" ? "Loading Wasm…"
    : engine === "failed" ? engineError
    : !busy.size || !items.length ? pool.mode === "main" ? "Ready · 1 thread · 0 B uploaded" : `${plural(pool.size, "core")} ready · 0 B uploaded`
    : working ? `${busy.size}/${pool.size} cores converting` : "Estimating other formats…";
}

function paintAlert() {
  const spec = FORMATS[settings.format];
  const clear = items.filter(item => item.source?.alpha).length;
  $("#alert").hidden = !spec.opaque || !clear || settings.flatten === true;
  const who = `${plural(clear, "image")} ${clear === 1 ? "has" : "have"} transparency.`;
  const swatch = document.createElement("i");
  swatch.style.background = settings.background;
  const text = $("#alert span");
  if (settings.flatten === "auto") text.replaceChildren(`${who} ${settings.format === "bmp" ? "Many apps ignore it in BMP" : "JPG can’t keep it"}, so it gets filled with `, swatch);
  else text.textContent = `${who} ${settings.format === "bmp" ? "Many apps will ignore it in BMP." : "Unfilled, it turns black in JPG."}`;
}

/* Settings panel */

function formatChoice([id, { label, blurb }]) {
  const choice = document.createElement("label");
  choice.className = "format";
  choice.innerHTML = `<input type="radio" name="format" value="${id}"><b>${label}</b><small>${blurb}</small>`;
  return choice;
}
const entries = Object.entries(FORMATS);
$("#formats").append(...entries.filter(([, spec]) => spec.primary).map(formatChoice));
$("#more").append(...entries.filter(([, spec]) => !spec.primary).map(formatChoice));
const more = document.createElement("button");
more.type = "button";
more.className = "format";
more.setAttribute("aria-controls", "more");
more.innerHTML = "<b></b><small></small>";
$("#formats").append(more);
more.addEventListener("click", () => {
  $("#more").hidden = !$("#more").hidden;
  paintPanel();
});

function paintPanel() {
  const { format, preset } = settings;
  const spec = FORMATS[format], plan = planNow();
  const open = !$("#more").hidden;
  for (const input of document.querySelectorAll("input[name=format]")) {
    input.checked = input.value === format;
    input.parentElement.classList.toggle("on", input.checked);
  }
  more.classList.toggle("on", !spec.primary && !open);
  more.setAttribute("aria-expanded", open);
  more.querySelector("b").textContent = spec.primary || open ? "More" : spec.label;
  more.querySelector("small").textContent = open ? "Show fewer" : spec.primary ? "8 formats" : "Change";

  // PNG and PNG-8 are one family: the presets choose between them instead of a quality.
  const png = format === "png" || format === "png8";
  const fixed = spec.quality === false;
  const pressed = format === "png" ? "lossless" : format === "png8" ? "small" : preset;
  $("#quality").classList.toggle("fixed", fixed);
  $("#presets").hidden = fixed && !png;
  for (const button of $("#presets").children) {
    button.setAttribute("aria-pressed", button.dataset.preset === pressed);
    button.disabled = png && ["balanced", "auto"].includes(button.dataset.preset);
    if (button.dataset.preset === "lossless") button.textContent = spec.max ? "Max" : "Lossless";
  }
  const slider = $("#slider");
  slider.hidden = fixed;
  const auto = plan.minSsim > 0;
  $("#measure").textContent = auto ? "Target SSIM" : "Quality";
  Object.assign(slider, auto ? { min: .95, max: .995, step: .005 } : { min: 1, max: 100, step: 1 });
  if (!fixed) slider.value = auto ? plan.minSsim : plan.lossless ? 100 : plan.quality;
  slider.style.setProperty("--fill", (auto ? (plan.minSsim - .95) / .045 * 100 : slider.value) + "%");
  $("#level").textContent = png && format === "png8" ? "256 colors" : fixed ? format === "gif" ? "256 colors" : "Lossless" : plan.lossless ? "Lossless" : auto ? plan.minSsim.toFixed(3) : plan.quality;
  $("#note").textContent = auto ? "Smallest at this score. Takes longer." : spec.note ?? (plan.lossless ? "Every pixel kept exactly." : "");

  $("#flatten").checked = settings.flatten === "auto" ? !!spec.opaque : settings.flatten;
  $("#background").disabled = !$("#flatten").checked;
  $("#custom").hidden = $("#cap").value !== "custom";
  $("#chosen").textContent = [settings.cap ? `${settings.cap} px max` : "Original size",
    settings.orient && "upright", settings.flatten === true && "flattened"].filter(Boolean).join(", ");
  paintAlert();
  paintPills();
}

/** Once a format has been tried on every file, its button shows the total. */
function paintPills() {
  const totals = new Map(), rough = new Set();
  for (const [format, { primary }] of entries) {
    if (!primary || !items.length) continue;
    const key = keyOf(planNow(format)), guessKey = keyOf(planGuess(format));
    const made = items.filter(item => !item.dead).map(item => item.cache.get(key) ?? (format === settings.format ? null : item.cache.get(guessKey)));
    if (!made.length || !made.every(Boolean)) continue;
    totals.set(format, made.reduce((sum, { size }) => sum + size, 0));
    if (made.some(result => result.key !== key)) rough.add(format);
  }
  const least = totals.size > 1 ? Math.min(...totals.values()) : 0;
  for (const input of document.querySelectorAll("#formats input")) {
    const total = totals.get(input.value);
    const small = input.parentElement.querySelector("small");
    small.textContent = total ? (rough.has(input.value) ? "~" : "") + bytes(total) : FORMATS[input.value].blurb;
    input.parentElement.classList.toggle("least", total === least);
    if (total === least) small.insertAdjacentHTML("afterbegin", '<svg aria-hidden="true"><use href="#drop"/></svg><span class="sr">Smallest, </span>');
  }
}

function set(patch) {
  Object.assign(settings, patch);
  refresh();
}

let settleSlider;
function setSoon(patch, wait = 140) {
  Object.assign(settings, patch);
  paintPanel();
  clearTimeout(settleSlider);
  settleSlider = setTimeout(refresh, wait);
}

$("#panel").addEventListener("submit", event => event.preventDefault());
$("#panel").addEventListener("change", ({ target }) => {
  if (target.name === "format") set({ format: target.value });
  if (target.id === "orient") set({ orient: target.checked });
  // Choosing what "auto" would do anyway hands control back to it.
  if (target.id === "flatten") set({ flatten: target.checked === !!FORMATS[settings.format].opaque ? "auto" : target.checked });
  if (target.id === "cap" || target.id === "custom") {
    const custom = Math.min(16383, Math.max(1, Math.round(Number($("#custom").value)) || 1600));
    $("#custom").value = custom;
    set({ cap: $("#cap").value === "custom" ? custom : Number($("#cap").value) });
  }
});
$("#slider").addEventListener("input", ({ target }) => {
  // Each Auto step is a whole search, so wait for the drag to settle.
  if (planNow().minSsim) setSoon({ minSsim: Number(target.value) }, 350);
  else setSoon({ quality: Number(target.value), preset: null });
});
$("#background").addEventListener("input", event => setSoon({ background: event.target.value }));
$("#presets").addEventListener("click", ({ target }) => {
  const { preset } = target.dataset;
  if (!preset) return;
  const png = { png: true, png8: true }[settings.format];
  set({ preset, format: png ? { small: "png8", lossless: "png" }[preset] : settings.format });
});
$("#alert button").addEventListener("click", () => {
  $("#options").open = true;
  $("#flatten").focus();
});
$("#go").addEventListener("click", () => running().length ? stop() : convertAll());

function saveAs(blob, name) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
$("#save").addEventListener("click", () => {
  const done = items.filter(item => item.result && !item.error);
  if (done.length === 1) return saveAs(done[0].result.blob, outputName(done[0], done[0].result.format));
  try {
    saveAs(zip(done.map(item => ({ name: outputName(item, item.result.format), data: item.result.blob, crc: item.result.crc }))),
      `heme-${done.length}-images.zip`);
  } catch (error) {
    $("#live").textContent = error.message;
    $("#save span").textContent = error.message;
  }
});

/* Drop, paste, pick, sample */

const picker = $("#picker");
$("#choose").addEventListener("click", () => picker.click());
$("#clear").addEventListener("click", () => remove(items));
$("#intake").addEventListener("click", event => {
  if (!event.target.closest("button, a, input, .samples")) picker.click();
});
picker.addEventListener("change", () => {
  add([...picker.files]);
  picker.value = "";
});
addEventListener("paste", event => {
  if (!event.clipboardData?.files.length) return;
  event.preventDefault();
  add([...event.clipboardData.files]);
});

let depth = 0;
const curtain = on => {
  if (!on) depth = 0;
  if (on) $("#curtain p").textContent = `Convert to ${FORMATS[settings.format].label} · 0 B uploaded`;
  document.body.classList.toggle("dragging", on);
};
const hasFiles = event => event.dataTransfer?.types.includes("Files");
addEventListener("dragenter", event => {
  if (!hasFiles(event)) return;
  event.preventDefault();
  if (++depth === 1) curtain(true);
});
addEventListener("dragover", event => {
  if (!hasFiles(event)) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = "copy";
});
addEventListener("dragleave", event => { if (hasFiles(event) && --depth <= 0) curtain(false); });
addEventListener("drop", async event => {
  if (!hasFiles(event)) return;
  event.preventDefault();
  curtain(false);
  if ($("#compare").open) $("#compare").close();
  add(await dropped(event.dataTransfer));
});

for (const button of document.querySelectorAll("[data-sample]")) {
  button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      add(await Promise.all(button.dataset.sample.split(" ").map(async name => {
        const response = await fetch(`../assets/samples/${name}`);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const blob = await response.blob();
        return new File([blob], name, { type: blob.type });
      })));
    } catch (error) {
      $("#live").textContent = `Failed to load sample: ${error.message}`;
      button.textContent = "Load failed";
    } finally {
      button.disabled = false;
    }
  });
}

/* Go */

paintPanel();
pool.start().then(() => {
  engine = "ready";
  pool.run({ type: "warm" }, { key: "warm", rank: GUESS }).catch(() => {});
}, error => {
  engine = "failed";
  engineError = `${error.message}. Reload to retry.`;
}).finally(paintSoon);
