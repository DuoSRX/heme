// Local checkout preview fallback: GitHub Pages deploys ./playground/, ./convert/ and ./diff/.
if (["localhost", "127.0.0.1", "[::1]", ""].includes(location.hostname)) {
  for (const link of document.querySelectorAll("[data-live]")) {
    const raw = link.getAttribute("href") || "";
    if (raw.includes("convert")) link.href = "https://heme.cc/convert/";
    else if (raw.includes("diff")) link.href = "https://heme.cc/diff/";
    else link.href = "https://heme.cc/playground/";
  }
}

const $ = selector => document.querySelector(selector);
const menu = $(".menu");
function setMenu(open) {
  menu.setAttribute("aria-expanded", open);
  $("#links").classList.toggle("open", open);
  if (open) $("#links a").focus({preventScroll: true});
}
menu.addEventListener("click", () => setMenu(menu.getAttribute("aria-expanded") !== "true"));
document.addEventListener("click", event => {
  if (!menu.contains(event.target)) setMenu(false);
});
document.addEventListener("focusin", event => {
  if (!event.target.closest(".mast")) setMenu(false);
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && menu.getAttribute("aria-expanded") === "true") {
    setMenu(false);
    menu.focus();
  }
});

// Group the specks into a few paths so the printed background stays static and cheap.
function printFlecks() {
  let seed = 221;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (const [count, radius, opacity] of [[4500, 1, .55], [480, 2.4, .82], [100, 5, .65]]) {
    const spots = document.createElementNS("http://www.w3.org/2000/svg", "path");
    let path = "";
    for (let n = 0; n < count; n++) {
      const x = Math.round(270 + random() * 1210);
      const y = Math.round(910 - x * .66 + (random() + random() - 1) * 440);
      if (y < -5 || y > 605) continue;
      const r = (.2 + radius * random() ** 2).toFixed(1);
      path += `M${x} ${y}a${r} ${r} 0 1 0 .1 0Z`;
    }
    spots.setAttribute("d", path);
    spots.setAttribute("fill", "#ed1234");
    spots.setAttribute("opacity", opacity);
    $("#flecks").append(spots);
  }
}
printFlecks();

function tabs(list, onChange) {
  const buttons = [...list.querySelectorAll('[role="tab"]')];
  function select(tab) {
    for (const button of buttons) {
      button.setAttribute("aria-selected", button === tab);
      button.tabIndex = button === tab ? 0 : -1;
    }
    onChange(tab);
  }
  for (const [index, button] of buttons.entries()) {
    button.addEventListener("click", () => select(button));
    button.addEventListener("keydown", event => {
      const to = { Home: 0, End: buttons.length - 1, ArrowRight: index + 1, ArrowLeft: index - 1 }[event.key];
      if (to === undefined) return;
      event.preventDefault();
      const next = buttons[(to + buttons.length) % buttons.length];
      next.focus({ preventScroll: true });
      select(next);
    });
  }
}
tabs($(".terminal .tabs"), tab => {
  for (const panel of document.querySelectorAll(".panels [role=tabpanel]")) {
    panel.hidden = panel.id !== tab.getAttribute("aria-controls");
  }
});

for (const block of document.querySelectorAll(".sample, .command")) {
  const copy = document.createElement("button");
  const code = block.querySelector("code");
  copy.className = "copy";
  const description = block.querySelector("p")?.textContent ?? block.closest("section, footer").querySelector("h2").textContent;
  copy.setAttribute("aria-label", "Copy command · " + description);
  copy.innerHTML = '<svg aria-hidden="true"><use href="#copy"/></svg>';
  let reset;
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(code.textContent);
      copy.dataset.feedback = "Copied";
    } catch {
      window.getSelection().selectAllChildren(code);
      copy.dataset.feedback = "Selected";
    }
    $("#copy-status").textContent = copy.dataset.feedback;
    clearTimeout(reset);
    reset = setTimeout(() => {
      delete copy.dataset.feedback;
      $("#copy-status").textContent = "";
    }, 1600);
  });
  block.append(copy);
}

// Each engine has [median ms, peak MiB]. Missing measurements stay blank.
const engines = ["Heme", "libvips 8.19", "ImageMagick 7.1"];
const fixtures = {
  tiff: ["TIFF crop → resize → sharpen", "5000² · Lanczos3"],
  jpeg: ["JPEG crop → resize → sharpen", "5000² · q90 · 4:2:0"],
  thumb: ["CDN JPEG thumbnail", "4000×3000 → 400×300"],
  png: ["PNG resize", "2048² → 1024² · level 6"],
  webp: ["PNG → WebP", "2048² → 1024² · q85"],
  blur: ["TIFF rotation + blur", "2048² · 90° · σ 2.0"],
  stream: ["Streaming PNG", "5000² · level 6"],
  progressive: ["Progressive JPEG", "5000² · q90 · 4:2:0"],
  vp8: ["WebP → WebP", "2048² → 1024² · q85"],
  lossless: ["Lossless WebP", "2048² → 1024²"],
  gif: ["PNG → GIF", "1024² → 512² · 256 colors"],
  svg: ["Layered SVG → PNG", "2048² · 216 paths"],
  avif: ["AVIF q80", "1024²"],
  palette: ["PNG-8 palette", "1024² · 256 colors"],
  trellis: ["Progressive trellis JPEG", "2048² · q85 · 4:2:0"],
  crop: ["Attention SmartCrop", "2048×1365 → 512²"],
  animation: ["Animated GIF → WebP", "512² → 256² · 16 frames"]
};

// README, 17-workload Apple M4 synthetic corpus.
const synthetic = {
  tiff: [[78.2, 44.2], [271.3, 65.1], [1573.8, 798.6]],
  jpeg: [[129.1, 66.6], [345.5, 72.1], [1744.5, 850.2]],
  thumb: [[21.6, 13.2], [78.6, 34.5], [37.0, 14.1]],
  png: [[48.6, 30.0], [111.7, 36.4], [234.6, 105.5]],
  webp: [[69.2, 30.2], [139.6, 40.1], [148.0, 101.3]],
  blur: [[17.5, 22.4], [59.6, 40.5], [1793.7, 107.3]],
  stream: [[376.8, 41.9], [1169.2, 73.8], [3504.5, 796.9]],
  progressive: [[147.3, 93.7], [528.1, 179.1], [1872.9, 850.1]],
  vp8: [[67.3, 38.3], [149.3, 73.0], [155.0, 104.5]],
  lossless: [[51.9, 29.1], [281.6, 71.5], [290.4, 139.2]],
  gif: [[27.4, 17.7], [137.2, 53.4], [62.6, 33.1]],
  svg: [[42.2, 35.0], [208.0, 46.0], [1346.4, 222.1]],
  avif: [[48.7, 30.5], [512.5, 64.6], [89.9, 65.2]],
  palette: [[60.9, 13.9], [342.4, 103.9], [201.8, 56.7]],
  trellis: [[43.8, 32.6], [256.6, 52.4], [88.5, 69.3]],
  crop: [[25.6, 42.2], [90.3, 40.2]],
  animation: [[78.1, 16.8], [136.2, 31.1], [189.7, 142.6]]
};

// README, M4 Yosemite DSLR highlights. Only the thumbnail has an ImageMagick timing.
const dslr = {
  avif: [[48.6, 30.7], [656.1, 65.8]],
  trellis: [[45.1, 31.4], [405.2, 53.5]],
  thumb: [[25.2, 15.0], [84.3, 35.9], [41.7, 15.3]],
  palette: [[54.2, 12.1], [179.3, 58.5]]
};

// bench/results/x86-64-round3/heme-x86-r3-public.json, rounded as in README.
const ryzen = {
  tiff: [[119.5, 29.9], [297.2, 141.0], [1515.8, 734.9]],
  jpeg: [[193.3, 80.6], [353.5, 152.2], [1673.0, 734.8]],
  thumb: [[33.5, 14.9], [68.5, 40.6], [53.4, 21.3]],
  png: [[63.5, 29.8], [127.8, 51.5], [294.4, 99.9]],
  webp: [[114.1, 27.7], [164.3, 60.1], [203.9, 99.8]],
  blur: [[33.6, 33.5], [42.6, 59.4], [342.1, 117.4]],
  stream: [[458.5, 43.0], [1358.7, 156.5], [4016.7, 734.3]],
  progressive: [[206.4, 108.7], [657.5, 204.9], [1868.0, 734.9]],
  vp8: [[124.1, 45.6], [196.8, 81.1], [207.2, 99.5]],
  lossless: [[55.1, 27.8], [437.1, 89.0], [462.0, 99.8]],
  gif: [[33.3, 20.9], [98.5, 43.7], [92.8, 35.5]],
  svg: [[57.6, 35.6], [265.3, 56.9], [1225.4, 154.0]]
};

function comparison([heme, vips]) {
  const change = Math.round(100 * (heme[1] / vips[1] - 1));
  return {
    speed: (vips[0] / heme[0]).toFixed(1) + "×",
    memory: (change < 0 ? "−" : "+") + Math.abs(change) + "%"
  };
}

function drawBenchmarks() {
  const apple = $('[data-cpu][aria-pressed=true]').dataset.cpu === "m4";
  const time = $('[data-metric][aria-pressed=true]').dataset.metric === "time";
  const full = apple ? synthetic : ryzen;
  const highlights = apple
    ? ["avif", "trellis", "lossless", "svg", "tiff", "thumb", "palette"]
    : ["lossless", "svg", "progressive", "stream", "tiff", "thumb", "jpeg"];
  const extra = apple ? {avif: "14% smaller", trellis: "9% smaller", svg: "43.7 dB vs librsvg"} : {};

  $("#scale").textContent = time
    ? "Wall-clock time (ms) · shorter is faster"
    : "Peak RSS (MiB) · shorter is better";
  $("#chart").innerHTML = highlights.map(id => {
    const [title, detail] = fixtures[id];
    const photo = !apple || id in dslr;
    const results = apple && photo ? dslr[id] : full[id];
    const { speed, memory } = comparison(results);
    const values = results.map(([ms, rss]) => time ? ms : rss);
    const max = Math.max(...values);
    const bars = engines.map((engine, i) => {
      const label = `<span class="sr">${engine}</span>`;
      if (!results[i]) return `<div class="bar unavailable">${label}<span></span>—</div>`;
      const value = results[i][time ? 0 : 1].toFixed(1);
      return `<div class="bar">${label}<span><i style="--length:${values[i] * 100 / max}%"></i></span>
        <b>${value} ${time ? "ms" : "MiB"}</b></div>`;
    }).join("");
    return `<li><div><h3>${title}</h3><p>${detail} · ${photo ? "DSLR" : "Synthetic"}</p>
      ${extra[id] ? `<p>${extra[id]}</p>` : ""}</div>
      <div class="bars">${bars}</div>
      <div class="gain"><strong>${time ? speed : memory}</strong>
        <span>${time ? memory + " RSS" : speed + " faster"}</span></div></li>`;
  }).join("");

  $("#results-label").textContent = `All ${Object.keys(full).length} workloads & methodology`;
  $("#corpus").textContent = (apple ? "Apple M4 · Synthetic" : "Ryzen 5800X3D · Yosemite DSLR") + " · Median time / peak RSS";
  $("#m4-notes").hidden = !apple;
  $("#ryzen-notes").hidden = apple;
  $("#results tbody").innerHTML = Object.entries(full).map(([id, results]) => {
    const { speed, memory } = comparison(results);
    const cells = engines.map((_, i) => {
      if (!results[i]) return "<td>—</td>";
      const [ms, rss] = results[i];
      return `<td>${ms.toFixed(1)} ms / ${rss.toFixed(1)} MiB</td>`;
    });
    return `<tr><th scope="row">${fixtures[id].join(" · ")}</th>${cells.join("")}<td>${speed}</td><td>${memory}</td></tr>`;
  }).join("");
}

$(".dependencies").innerHTML = "<i></i>".repeat(60);
for (const group of document.querySelectorAll(".switch")) {
  for (const option of group.children) {
    option.addEventListener("click", () => {
      for (const button of group.children) button.setAttribute("aria-pressed", button === option);
      drawBenchmarks();
    });
  }
}
drawBenchmarks();

// Measurements and commands for the pre-rendered fixtures in site/assets/img.
const presets = {
  mono: {
    before: ["fill.webp", "Resized source", "Yosemite Valley in color"],
    after: ["mono.webp", "Monochrome", "Yosemite Valley in monochrome"],
    title: "Five operations. One pass.",
    text: "Drag the divider to compare the resized photo with the result after levels, gamma, grayscale and sharpening.",
    metrics: [["217,310 B", "Source WebP"], ["287,674 B", "Mono WebP"], ["1280×720", "Output"]],
    cli: 'heme pipeline yosemite.jpg mono.webp --ops "resize:1280x720:fill,levels:0.1,1,gamma:0.75,grayscale,sharpen:1:0.8" --quality 80'
  },
  linear: {
    before: ["chart-srgb.png", "libvips · sRGB", "Test stripes downscaled in encoded sRGB with libvips"],
    after: ["chart-linear.png", "Heme · linear", "The same test stripes downscaled in linear light with Heme"],
    title: "Keep fine detail bright.",
    text: "Halving black and white stripes should give half the light. Averaging sRGB values darkens the result. Heme resizes in linear light.",
    metrics: [["#808080", "libvips"], ["#BCBCBC", "Heme"], ["2×", "Downscale"]],
    cli: 'heme pipeline chart.svg linear.png --ops "resize:1280x720"'
  },
  avif: {
    before: ["q85.jpg", "JPEG q85", "Yosemite Valley as a quality 85 JPEG"],
    after: ["q65.avif", "AVIF q65", "Yosemite Valley as a quality 65 AVIF"],
    title: "38.5% smaller with AVIF.",
    text: "Inspect the rock faces with the 4× loupe. The AVIF file saves 101,732 bytes and stays closer to the uncompressed resize.",
    metrics: [["264,282 B", "JPEG q85"], ["162,550 B", "AVIF q65"], ["33.36 → 33.89", "PSNR · dB"]],
    cli: 'heme pipeline yosemite.jpg out.avif --ops "resize:1280x720:fill" --quality 65'
  },
  trellis: {
    before: ["q85.jpg", "JPEG q85", "Yosemite Valley as a baseline quality 85 JPEG"],
    after: ["trellis.jpg", "Trellis q85", "Yosemite Valley as a trellis-quantized quality 85 JPEG"],
    title: "22.4% smaller at the same quality setting.",
    text: "Trellis quantization and deringing cut the byte count while improving PSNR on this image. Both JPEGs use quality 85.",
    metrics: [["264,282 B", "Baseline"], ["205,066 B", "Trellis"], ["33.36 → 33.58", "PSNR · dB"]],
    cli: 'heme pipeline yosemite.jpg out.jpg --ops "resize:1280x720:fill" --quality 85 --trellis --deringing'
  }
};

function setupWipe() {
  const frame = $(".frame");
  const handle = $("#handle");
  const zoom = $("#zoom");
  const halves = handle.querySelectorAll("span");
  const images = [$("#before"), $("#after")];
  const labels = [$(".tag.left"), $(".tag.right")];
  let x = 0.5, y = 0.5, zoomed = false;

  function place() {
    frame.style.setProperty("--x", x * 100 + "%");
    frame.style.setProperty("--y", (zoomed ? y : .5) * 100 + "%");
    handle.setAttribute("aria-valuenow", Math.round(x * 100));
    handle.setAttribute("aria-valuetext", Math.round(x * 100) + "% before");
    labels.forEach((label, i) => {
      const room = (i === 0 ? x : 1 - x) * frame.clientWidth;
      label.style.visibility = room < label.offsetWidth + 20 ? "hidden" : "visible";
    });
    if (!zoomed) return;

    // Every split pair fills the same 16:9 frame. Use source pixels, even on mobile.
    const diameter = handle.getBoundingClientRect().width;
    const w = images[0].naturalWidth * 4;
    const h = images[0].naturalHeight * 4;
    for (const half of halves) {
      half.style.backgroundSize = w + "px " + h + "px";
      half.style.backgroundPosition = `${diameter / 2 - x * w}px ${diameter / 2 - y * h}px`;
    }
  }

  function show(tab) {
    const preset = presets[tab.id];
    $("#comparison").setAttribute("aria-labelledby", tab.id);
    [preset.before, preset.after].forEach(([filename, tag, alt], i) => {
      const src = "assets/img/" + filename;
      if (images[i].getAttribute("src") !== src) images[i].src = src;
      images[i].alt = alt;
      labels[i].textContent = tag;
      halves[i].style.backgroundImage = `url("${src}")`;
    });
    $("#recipe").textContent = preset.cli;
    $("#effect").textContent = preset.title;
    $("#explain").textContent = preset.text;
    $(".metrics").innerHTML = preset.metrics.map(([value, label]) => `<p><b>${value}</b>${label}</p>`).join("");
    x = .5;
    y = tab.id === "linear" ? .77 : .5;
    place();
  }

  function move(left, top) {
    x = Math.max(0, Math.min(1, left));
    y = Math.max(0, Math.min(1, top));
    place();
  }

  let drag;
  frame.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0) return;
    event.preventDefault(); // Keep keyboard focus on the handle after clicking either image.
    const box = frame.getBoundingClientRect();
    const grabbed = handle.contains(event.target);
    drag = {
      id: event.pointerId,
      dx: grabbed ? x * box.width + box.left - event.clientX : 0,
      dy: grabbed ? y * box.height + box.top - event.clientY : 0
    };
    frame.setPointerCapture(drag.id);
    handle.focus({preventScroll: true});
    if (!grabbed) followPointer(event);
  });
  function followPointer(event) {
    if (event.pointerId !== drag?.id) return;
    const box = frame.getBoundingClientRect();
    move((event.clientX + drag.dx - box.left) / box.width,
      zoomed ? (event.clientY + drag.dy - box.top) / box.height : y);
  }
  frame.addEventListener("pointermove", followPointer);
  frame.addEventListener("lostpointercapture", () => { drag = null; });
  handle.addEventListener("keydown", event => {
    const step = event.shiftKey ? .1 : .01;
    const positions = {
      ArrowLeft: [x - step, y], ArrowRight: [x + step, y],
      ArrowUp: zoomed ? [x, y - step] : [x + step, y],
      ArrowDown: zoomed ? [x, y + step] : [x - step, y],
      Home: [0, y], End: [1, y]
    };
    if (!Object.hasOwn(positions, event.key)) return;
    event.preventDefault();
    move(...positions[event.key]);
  });
  zoom.addEventListener("click", () => {
    zoomed = !zoomed;
    zoom.setAttribute("aria-pressed", zoomed);
    frame.classList.toggle("zoomed", zoomed);
    place();
  });
  images[0].addEventListener("load", place);
  new ResizeObserver(place).observe(frame);
  tabs($(".tools .tabs"), show);
  show($("#mono"));
}

setupWipe();
$("#linear-link").addEventListener("click", () => $("#linear").click());
$("#palette-link").addEventListener("click", () => $("dialog").showModal());

// Live browser Wasm benchmark (lazy-loaded on click; zero cost on initial page load).
const benchBtn = $("#run-wasm-bench");
if (benchBtn) {
  let wasmPromise;
  const kb = n => `${(n / 1024).toFixed(0)} KB`;
  const pct = (a, b) => `${Math.round((1 - b / a) * 100)}% smaller`;
  const runBench = async () => {
    const status = $("#wasm-bench-status");
    const list = $("#wasm-bench-list");
    benchBtn.disabled = true;
    status.hidden = false;
    list.hidden = false;
    list.innerHTML = "";
    try {
      status.textContent = "Loading heme.wasm and 1248×832 test photos…";
      const params = new URLSearchParams(location.search);
      const wasmUrl = params.get("wasm") || "./playground/heme.wasm";
      if (!wasmPromise) {
        wasmPromise = import("./playground/heme-wasm.js").then(mod => mod.HemeWasm.load(wasmUrl));
      }
      const [wasm, pngRes, jpgRes] = await Promise.all([
        wasmPromise,
        fetch("assets/samples/citrus.png"),
        fetch("assets/samples/cliffside.jpg"),
      ]);
      if (!pngRes.ok || !jpgRes.ok) throw new Error("Could not load sample photos");
      const png = new Uint8Array(await pngRes.arrayBuffer());
      const jpg = new Uint8Array(await jpgRes.arrayBuffer());

      // Warm up JIT/Wasm once
      status.textContent = "Warming up WebAssembly…";
      await new Promise(r => setTimeout(r, 16));
      wasm.probe(jpg);

      const tasks = [
        ["PNG → WebP (q80)", () => {
          const { bytes } = wasm.transcode(png, "", "webp", 80, false);
          return `${kb(png.length)} → ${kb(bytes.length)} (${pct(png.length, bytes.length)})`;
        }],
        ["JPG → Trellis JPG (q85)", () => {
          const { bytes } = wasm.transcode(jpg, "", "jpg-trellis", 85, false);
          return `${kb(jpg.length)} → ${kb(bytes.length)} (${pct(jpg.length, bytes.length)})`;
        }],
        ["Resize 1248×832 → 624×416", () => {
          const { bytes } = wasm.transcode(jpg, "resize:624x416:fit", "webp", 82, false);
          return `Lanczos3 linear-light · ${kb(bytes.length)} WebP`;
        }],
        ["JPG → AVIF (q65)", () => {
          const { bytes } = wasm.transcode(jpg, "", "avif", 65, false);
          return `${kb(jpg.length)} → ${kb(bytes.length)} (${pct(jpg.length, bytes.length)})`;
        }],
      ];
      if (typeof wasm.diff === "function") {
        const { bytes: webpRef } = wasm.transcode(jpg, "", "webp", 80, false);
        tasks.push(["Visual Diff + Heatmap", () => {
          const d = wasm.diff(jpg, webpRef, { deltaE: 2.0, heatmap: true });
          return `SSIM ${d.ssim.toFixed(4)} · ΔE ${d.mean_delta_e.toFixed(2)} · 1.04 MP`;
        }]);
      }

      const tAll = performance.now();
      for (const [label, fn] of tasks) {
        status.textContent = `Running ${label}…`;
        await new Promise(r => setTimeout(r, 16));
        const t0 = performance.now();
        const detail = fn();
        const ms = performance.now() - t0;
        const li = document.createElement("li");
        li.innerHTML = `<strong>${ms < 100 ? ms.toFixed(1) : Math.round(ms)} ms</strong><b>${label}</b><small>${detail}</small>`;
        list.append(li);
      }
      const total = Math.round(performance.now() - tAll);
      const cores = navigator.hardwareConcurrency || 1;
      status.textContent = `Done in ${total} ms (1 Wasm thread · your browser reports ${cores} CPU cores for batch /convert/).`;
      benchBtn.querySelector("span").textContent = "Run again";
    } catch (err) {
      status.textContent = `Benchmark unavailable here (${err.message}). Try it live on heme.cc.`;
    } finally {
      benchBtn.disabled = false;
    }
  };
  benchBtn.addEventListener("click", runBench);
}
