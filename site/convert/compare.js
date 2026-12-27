// Before and after split with 1× and 4× zoom.
const $ = selector => document.querySelector(selector);
const dialog = $("#compare"), frame = $("#frame"), handle = $("#handle");
const [before, after] = frame.querySelectorAll(".layer");
const RENDER_SIDE = 2560;

let size = { width: 1, height: 1 }, split = .5, zoom = 0, pan = { x: 0, y: 0 }, visit = 0;

function place() {
  const { clientWidth: w, clientHeight: h } = frame;
  const scale = zoom || Math.min(w / size.width, h / size.height);
  const width = size.width * scale, height = size.height * scale;
  // Keep the image centered when it is smaller than the frame, and edge to edge when larger.
  const settle = (offset, image, room) => image <= room ? (room - image) / 2 : Math.min(0, Math.max(room - image, offset));
  pan.x = settle(pan.x, width, w);
  pan.y = settle(pan.y, height, h);
  for (const layer of [before, after]) {
    const picture = layer.firstElementChild;
    if (!picture) continue;
    Object.assign(picture.style, {
      width: width + "px", height: height + "px", transform: `translate(${pan.x}px, ${pan.y}px)`,
      imageRendering: scale > 2 ? "pixelated" : "",
    });
  }
  frame.style.setProperty("--x", split * 100 + "%");
  handle.setAttribute("aria-valuenow", Math.round(split * 100));
  handle.setAttribute("aria-valuetext", `${Math.round(split * 100)}% original`);
}

function setZoom(next) {
  const { clientWidth: w, clientHeight: h } = frame;
  const scale = value => value || Math.min(w / size.width, h / size.height);
  const ratio = scale(next) / scale(zoom);
  pan = { x: w / 2 - (w / 2 - pan.x) * ratio, y: h / 2 - (h / 2 - pan.y) * ratio };
  zoom = next;
  frame.classList.toggle("zoomed", zoom > 0);
  for (const button of $("#zoom").children) button.setAttribute("aria-pressed", Number(button.dataset.zoom) === zoom);
  place();
}

for (const button of $("#zoom").children) button.addEventListener("click", () => setZoom(Number(button.dataset.zoom)));
$("#close").addEventListener("click", () => dialog.close());
dialog.addEventListener("click", event => { if (event.target === dialog) dialog.close(); });
dialog.addEventListener("close", () => {
  visit++;
  before.replaceChildren();
  after.replaceChildren();
});
new ResizeObserver(place).observe(frame);

let drag = null;
frame.addEventListener("pointerdown", event => {
  if (!event.isPrimary || event.button !== 0) return;
  event.preventDefault();
  const wiping = zoom === 0 || handle.contains(event.target);
  drag = { wiping, x: event.clientX - pan.x, y: event.clientY - pan.y };
  frame.setPointerCapture(event.pointerId);
  handle.focus({ preventScroll: true });
  if (wiping) wipe(event);
});
frame.addEventListener("pointermove", event => {
  if (!drag || !event.isPrimary) return;
  if (drag.wiping) wipe(event);
  else {
    pan = { x: event.clientX - drag.x, y: event.clientY - drag.y };
    place();
  }
});
frame.addEventListener("lostpointercapture", () => { drag = null; });
frame.addEventListener("wheel", event => {
  if (!zoom) return;
  event.preventDefault();
  pan = { x: pan.x - event.deltaX, y: pan.y - event.deltaY };
  place();
}, { passive: false });

function wipe(event) {
  const box = frame.getBoundingClientRect();
  split = Math.max(0, Math.min(1, (event.clientX - box.left) / box.width));
  place();
}

handle.addEventListener("keydown", event => {
  const step = event.shiftKey ? .1 : .01;
  const next = { ArrowLeft: split - step, ArrowRight: split + step, Home: 0, End: 1 }[event.key];
  if (next === undefined) return;
  event.preventDefault();
  split = Math.max(0, Math.min(1, next));
  place();
});

// Let the browser draw what it can. Heme decodes the rest.
async function picture(url, draw) {
  const image = new Image();
  image.src = url;
  image.draggable = false;
  try {
    await image.decode();
    return image;
  } catch {
    return draw(RENDER_SIDE);
  }
}

/**
 * @param {{name, download, width, height}} meta
 * @param {{url, label, draw}} original
 * @param {{url, label, draw}} output `draw(side)` resolves to a canvas when the browser can't show the format.
 */
export async function compare(meta, original, output) {
  const mine = ++visit;
  size = { width: meta.width, height: meta.height };
  split = .5;
  zoom = 0;
  $("#compare-name").textContent = meta.name;
  $("#before-label").textContent = original.label;
  $("#after-label").textContent = output.label;
  $("#compare-save").href = output.url;
  $("#compare-save").download = meta.download;
  frame.classList.add("loading");
  $(".wait").textContent = "Developing";
  dialog.showModal();
  setZoom(0);
  const [a, b] = await Promise.all([
    picture(original.url, original.draw).catch(() => null),
    picture(output.url, output.draw).catch(() => null),
  ]);
  if (mine !== visit) return;
  before.replaceChildren(...a ? [a] : []);
  after.replaceChildren(...b ? [b] : []);
  frame.classList.toggle("loading", !a || !b);
  handle.focus({ preventScroll: true });
  if (!a || !b) $(".wait").textContent = b ? "The original can’t be shown here" : "This output can’t be shown here";
  place();
}
