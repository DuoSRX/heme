// The canvas inspector: five ways to look at A and B, sharing one zoom and pan.
export const MODES = ["split", "heat", "onion", "blink", "side"];
const MAX_ZOOM = 32;
const BLINK = 500; // ms per image

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

export class Viewer {
  #stage; #canvas; #ctx; #handle; #on;
  #a = null; #b = null; #heat = null;
  #layers = {}; #checker; #frame = 0; #serial = 0;
  #w = 0; #h = 0; #dpr = 1;
  #zoom = 0; // 0 means fit
  #pan = { x: 0, y: 0 };
  #timer = 0; #hover = null; #pointers = new Map(); #drag = null; #wheeled = 0;
  mode = "split"; split = .5; heatOpacity = 1; onion = .5;
  blinkB = false; paused = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /**
   * @param {HTMLElement} stage Holds a canvas and the split handle.
   * @param {{pixel: (at: {x, y} | null) => void, change: () => void}} on
   */
  constructor(stage, on) {
    this.#stage = stage;
    this.#on = on;
    this.#canvas = stage.querySelector("canvas");
    this.#ctx = this.#canvas.getContext("2d");
    this.#handle = stage.querySelector("[role=slider]");
    new ResizeObserver(() => this.#resize()).observe(stage);
    document.addEventListener("visibilitychange", () => this.#tick());
    this.#listen();
  }

  /* What to show */

  /** Images are {width, height, rgba, bitmap}. Zoom and pan survive unless the frame size changes. */
  show(a, b, heat) {
    if (a === this.#a && b === this.#b && heat === this.#heat) return;
    const before = this.#size;
    [this.#a, this.#b, this.#heat] = [a, b, heat];
    for (const image of [a, b, heat]) if (image) image.serial ??= ++this.#serial;
    const { width, height } = this.#size;
    if (before.width !== width || before.height !== height) this.#zoom = 0;
    this.#layers = {};
    this.#place();
  }

  setMode(mode) {
    this.mode = mode;
    this.#place();
    this.#tick();
  }

  set(patch) {
    Object.assign(this, patch);
    if ("paused" in patch) this.#tick();
    this.#place();
  }

  /* Geometry. Pan and scale are in CSS pixels, relative to one pane. */

  get #size() {
    return {
      width: Math.max(this.#a?.width ?? 1, this.#b?.width ?? 1),
      height: Math.max(this.#a?.height ?? 1, this.#b?.height ?? 1),
    };
  }

  // Side by side stacks the panes whenever that leaves the picture bigger.
  get #stacked() {
    const { width, height } = this.#size;
    return Math.min(this.#w / width, this.#h / 2 / height) > Math.min(this.#w / 2 / width, this.#h / height);
  }

  get #panes() {
    const [w, h] = [this.#w, this.#h];
    if (this.mode !== "side") return [{ x: 0, y: 0, w, h }];
    return this.#stacked ? [{ x: 0, y: 0, w, h: h / 2 }, { x: 0, y: h / 2, w, h: h / 2 }]
      : [{ x: 0, y: 0, w: w / 2, h }, { x: w / 2, y: 0, w: w / 2, h }];
  }

  get #fit() {
    const { width, height } = this.#size, [{ w, h }] = this.#panes;
    return Math.min(w / width, h / height) || 1;
  }

  get zoom() { return this.#zoom; }
  get scale() { return this.#zoom || this.#fit; }

  /** Zoom to a level (0 for fit), keeping the point under `at` still. */
  zoomTo(level, at) {
    const [{ w, h }] = this.#panes;
    const point = at ?? { x: w / 2, y: h / 2 };
    const before = this.scale;
    this.#zoom = level;
    const ratio = this.scale / before;
    this.#pan = { x: point.x - (point.x - this.#pan.x) * ratio, y: point.y - (point.y - this.#pan.y) * ratio };
    this.#place();
  }

  /** Multiply the zoom. Going below the fitted size snaps back to fit. */
  zoomBy(factor, at) {
    const floor = Math.min(this.#fit, 1);
    const next = clamp(this.scale * factor, floor, Math.max(MAX_ZOOM, this.#fit));
    this.zoomTo(next <= this.#fit && factor < 1 ? 0 : next, at);
  }

  panBy(x, y) {
    this.#pan = { x: this.#pan.x + x, y: this.#pan.y + y };
    this.#place();
  }

  #resize() {
    this.#w = this.#stage.clientWidth;
    this.#h = this.#stage.clientHeight;
    this.#dpr = devicePixelRatio || 1;
    this.#canvas.width = Math.round(this.#w * this.#dpr);
    this.#canvas.height = Math.round(this.#h * this.#dpr);
    this.#place();
  }

  #place() {
    const { width, height } = this.#size, [{ w, h }] = this.#panes, scale = this.scale;
    // Centered when the image is smaller than the pane, edge to edge when it is larger.
    const settle = (offset, image, room) => image <= room ? (room - image) / 2 : clamp(offset, room - image, 0);
    this.#pan = { x: settle(this.#pan.x, width * scale, w), y: settle(this.#pan.y, height * scale, h) };
    const { dataset, style, classList } = this.#stage;
    dataset.mode = this.mode;
    dataset.shown = this.blinkB ? "b" : "a";
    classList.toggle("stacked", this.mode === "side" && this.#stacked);
    classList.toggle("zoomed", this.#zoom > 0);
    style.setProperty("--x", this.split * 100 + "%");
    const percent = Math.round(this.split * 100);
    this.#handle.setAttribute("aria-valuenow", percent);
    this.#handle.setAttribute("aria-valuetext", `${percent}% A`);
    this.#on.change();
    this.#soon();
  }

  /* Drawing */

  #soon() {
    this.#frame ||= requestAnimationFrame(() => {
      this.#frame = 0;
      this.#draw();
    });
  }

  // Each image is resampled into its own pane-sized canvas, so wiping and fading only copy pixels.
  #layer(name, image, pane) {
    const dpr = this.#dpr, scale = this.scale * dpr;
    const w = Math.round(pane.w * dpr), h = Math.round(pane.h * dpr);
    const x = Math.round(this.#pan.x * dpr), y = Math.round(this.#pan.y * dpr);
    const layer = this.#layers[name] ??= { canvas: document.createElement("canvas"), key: "" };
    const key = [image?.serial, scale, w, h, x, y].join();
    if (layer.key === key) return layer.canvas;
    layer.key = key;
    layer.canvas.width = w;
    layer.canvas.height = h;
    if (!image) return layer.canvas;
    const ctx = layer.canvas.getContext("2d");
    ctx.imageSmoothingEnabled = this.scale < 2 && !(scale >= 1 && Number.isInteger(scale));
    ctx.imageSmoothingQuality = "high";
    // Only hand over the visible part. At 32× a photo would be hundreds of thousands of pixels wide.
    const left = clamp(Math.floor(-x / scale) - 1, 0, image.width), top = clamp(Math.floor(-y / scale) - 1, 0, image.height);
    const right = clamp(Math.ceil((w - x) / scale) + 1, left, image.width), bottom = clamp(Math.ceil((h - y) / scale) + 1, top, image.height);
    if (right > left && bottom > top) {
      ctx.drawImage(image.bitmap, left, top, right - left, bottom - top,
        x + left * scale, y + top * scale, (right - left) * scale, (bottom - top) * scale);
    }
    return layer.canvas;
  }

  // Transparent pixels, and the area only one image covers, show a checkerboard.
  #board() {
    if (!this.#checker) {
      const tile = document.createElement("canvas");
      tile.width = tile.height = 20;
      const ctx = tile.getContext("2d");
      ctx.fillStyle = "#191315";
      ctx.fillRect(0, 0, 20, 20);
      ctx.fillStyle = "#2b2022";
      ctx.fillRect(0, 0, 10, 10);
      ctx.fillRect(10, 10, 10, 10);
      this.#checker = this.#ctx.createPattern(tile, "repeat");
    }
    return this.#checker;
  }

  #draw() {
    const ctx = this.#ctx, dpr = this.#dpr, { width, height } = this.#canvas;
    ctx.clearRect(0, 0, width, height);
    if (!this.#a || !this.#b || !width || !height) return;
    const size = this.#size, scale = this.scale * dpr;
    this.#panes.forEach((pane, i) => {
      const [px, py] = [Math.round(pane.x * dpr), Math.round(pane.y * dpr)];
      const [w, h] = [Math.round(pane.w * dpr), Math.round(pane.h * dpr)];
      ctx.save();
      ctx.beginPath();
      ctx.rect(px, py, w, h);
      ctx.clip();
      ctx.translate(px, py);
      const x = Math.round(this.#pan.x * dpr), y = Math.round(this.#pan.y * dpr);
      ctx.fillStyle = this.#board();
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, size.width * scale, size.height * scale);
      ctx.clip();
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
      this.#compose(ctx, pane, i, w, h);
      this.#mark(ctx, x, y, scale);
      ctx.restore();
    });
  }

  #compose(ctx, pane, i, w, h) {
    const a = () => this.#layer("a", this.#a, pane), b = () => this.#layer("b", this.#b, pane);
    if (this.mode === "split") {
      const cut = Math.round(this.split * w);
      if (cut > 0) ctx.drawImage(a(), 0, 0, cut, h, 0, 0, cut, h);
      if (cut < w) ctx.drawImage(b(), cut, 0, w - cut, h, cut, 0, w - cut, h);
    } else if (this.mode === "heat") {
      if (this.heatOpacity < 1 || !this.#heat) ctx.drawImage(a(), 0, 0);
      if (!this.#heat) return;
      ctx.globalAlpha = this.heatOpacity;
      ctx.drawImage(this.#layer("heat", this.#heat, pane), 0, 0);
    } else if (this.mode === "onion") {
      // Adding weighted layers is a true crossfade, even where both are transparent.
      const mix = (this.#layers.mix ??= { canvas: document.createElement("canvas") }).canvas;
      mix.width = w;
      mix.height = h;
      const blend = mix.getContext("2d");
      blend.globalAlpha = 1 - this.onion;
      blend.drawImage(a(), 0, 0);
      blend.globalCompositeOperation = "lighter";
      blend.globalAlpha = this.onion;
      blend.drawImage(b(), 0, 0);
      ctx.drawImage(mix, 0, 0);
    } else {
      const second = this.mode === "side" ? i === 1 : this.blinkB;
      ctx.drawImage(second ? b() : a(), 0, 0);
    }
  }

  /** Box the pixel being read. Side by side shows it in both panes. */
  #mark(ctx, x, y, scale) {
    if (!this.#hover || this.#drag || (this.scale < 6 && this.mode !== "side")) return;
    const side = Math.max(scale, 9 * this.#dpr);
    const cx = x + (this.#hover.x + .5) * scale, cy = y + (this.#hover.y + .5) * scale;
    for (const [line, color] of [[3, "#0b090a"], [1, "#efede7"]]) {
      ctx.lineWidth = line * this.#dpr;
      ctx.strokeStyle = color;
      ctx.strokeRect(cx - side / 2, cy - side / 2, side, side);
    }
  }

  /* Blink */

  #tick() {
    clearInterval(this.#timer);
    if (this.mode !== "blink" || this.paused || document.hidden) return;
    this.#timer = setInterval(() => this.set({ blinkB: !this.blinkB }), BLINK);
  }

  /* Input */

  #local(event) {
    const box = this.#stage.getBoundingClientRect();
    const [x, y] = [event.clientX - box.left, event.clientY - box.top];
    const pane = this.#panes.findLast(pane => x >= pane.x && y >= pane.y) ?? this.#panes[0];
    return { stageX: x, x: x - pane.x, y: y - pane.y };
  }

  #read(event) {
    const { x, y } = this.#local(event), { width, height } = this.#size;
    const [ix, iy] = [Math.floor((x - this.#pan.x) / this.scale), Math.floor((y - this.#pan.y) / this.scale)];
    const at = ix >= 0 && iy >= 0 && ix < width && iy < height ? { x: ix, y: iy } : null;
    if (at?.x === this.#hover?.x && at?.y === this.#hover?.y) return;
    this.#hover = at;
    this.#on.pixel(at);
    this.#soon();
  }

  #listen() {
    const stage = this.#stage;
    const wipe = event => this.set({ split: clamp(this.#local(event).stageX / this.#w, 0, 1) });

    stage.addEventListener("pointerdown", event => {
      if (event.button !== 0) return;
      this.#pointers.set(event.pointerId, this.#local(event));
      stage.setPointerCapture(event.pointerId);
      if (this.#pointers.size > 1) {
        this.#drag = { pinch: true };
        return;
      }
      this.#read(event);
      const onHandle = this.#handle.contains(event.target);
      if (this.mode === "split" && (onHandle || !this.#zoom)) {
        this.#drag = { wipe: true };
        this.#handle.focus({ preventScroll: true });
        wipe(event);
      } else if (this.#zoom) this.#drag = { pan: true };
      // Capturing the pointer already stops text selection, so focus is all we lose by default.
      if (!onHandle) event.preventDefault();
    });
    stage.addEventListener("pointermove", event => {
      const last = this.#pointers.get(event.pointerId), now = this.#local(event);
      if (last) this.#pointers.set(event.pointerId, now);
      if (this.#drag?.pinch && last && this.#pointers.size === 2) {
        const other = [...this.#pointers].find(([id]) => id !== event.pointerId)[1];
        const gap = point => Math.hypot(point.x - other.x, point.y - other.y) || 1;
        this.zoomBy(gap(now) / gap(last), { x: (now.x + other.x) / 2, y: (now.y + other.y) / 2 });
        if (this.#zoom) this.panBy((now.x - last.x) / 2, (now.y - last.y) / 2);
      } else if (this.#drag?.wipe) wipe(event);
      else if (this.#drag?.pan && last) this.panBy(now.x - last.x, now.y - last.y);
      this.#read(event);
    });
    const lift = event => {
      this.#pointers.delete(event.pointerId);
      if (!this.#pointers.size) this.#drag = null;
      this.#soon();
    };
    stage.addEventListener("lostpointercapture", lift);
    stage.addEventListener("pointerleave", event => {
      if (event.pointerType !== "mouse" || this.#drag) return; // a tap keeps its reading
      this.#hover = null;
      this.#on.pixel(null);
      this.#soon();
    });

    stage.addEventListener("wheel", event => {
      const now = performance.now();
      // Zooming out past fit hands the wheel back to the page, once the gesture is over.
      const leaving = !this.#zoom && event.deltaY > 0 && !event.ctrlKey;
      if (leaving && now - this.#wheeled > 400) return;
      event.preventDefault();
      if (!event.deltaY || leaving) return;
      this.#wheeled = now;
      const pixels = event.deltaY * (event.deltaMode === 1 ? 24 : 1);
      this.zoomBy(Math.exp(clamp(-pixels, -120, 120) * (event.ctrlKey ? .01 : .0035)), this.#local(event));
      this.#read(event);
    }, { passive: false });
  }
}
