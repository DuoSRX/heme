// One vessel per worker. Cells drift while a core idles and race while it converts.
const IDLE = 16, RUSH = 760, HOLD = 340; // px/s, px/s, ms

// The red cell from the homepage poster, printed once into a bitmap.
const CELL = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="196" viewBox="-116 -94 232 190">
<defs>
<radialGradient id="d" cx=".5" cy=".41" r=".57"><stop stop-color="#1a0006"/><stop offset=".23" stop-color="#48020e"/><stop offset=".47" stop-color="#bd0e25"/><stop offset=".67" stop-color="#ff2c43"/><stop offset=".78" stop-color="#c20b23"/><stop offset=".96" stop-color="#420410"/><stop offset="1" stop-color="#220009"/></radialGradient>
<linearGradient id="r" x2="0" y2="1"><stop stop-color="#ff3b57"/><stop offset=".36" stop-color="#ad0a1a"/><stop offset=".85" stop-color="#1a0005"/><stop offset="1" stop-color="#82091c"/></linearGradient>
<pattern id="p" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(32)"><circle cx="4.5" cy="4.5" r="2" fill="#0a0405"/></pattern>
</defs>
<path fill="url(#r)" d="M-99 1C-112-62-51-83 6-79S109-32 99 14C91 54 29 88-24 75-68 64-92 42-99 1Z"/>
<path fill="url(#d)" d="M-99-10C-98-57-40-82 14-74 58-68 112-33 96 5 78 48 12 67-40 48-80 34-102 15-99-10Z"/>
<path fill="url(#p)" opacity=".6" d="M-99 1C-112-62-51-83 6-79S109-32 99 14C91 54 29 88-24 75-68 64-92 42-99 1Z"/>
<path fill="none" stroke="#ff5561" stroke-width="4" d="M-99-6C-103-56-47-86 9-78M-63-41Q-14-77 40-50"/>
</svg>`;

export class Vein {
  #canvas; #ctx; #sprite; #lanes; #cells = [];
  #width = 0; #height = 0; #last = 0; #frame = 0; #odd = false; #visible = true;
  #still = matchMedia("(prefers-reduced-motion: reduce)");

  constructor(canvas, lanes) {
    this.#canvas = canvas;
    this.#ctx = canvas.getContext("2d");
    this.#lanes = Array.from({ length: lanes }, () => ({ busy: false, until: 0, speed: IDLE }));
    this.#sprite = new Image();
    this.#sprite.src = "data:image/svg+xml," + encodeURIComponent(CELL);
    this.#sprite.decode().then(() => this.#wake(), () => {});
    new ResizeObserver(() => this.#resize()).observe(canvas);
    new IntersectionObserver(([entry]) => {
      this.#visible = entry.isIntersecting;
      this.#wake();
    }).observe(canvas);
    this.#still.addEventListener("change", () => this.#wake());
  }

  set(lane, busy) {
    const vessel = this.#lanes[lane];
    if (!vessel) return;
    vessel.busy = busy;
    // A 9 ms job still deserves a visible pulse.
    vessel.until = performance.now() + HOLD;
    this.#wake();
  }

  #resize() {
    const { clientWidth, clientHeight } = this.#canvas;
    const scale = Math.min(devicePixelRatio, 2);
    this.#width = clientWidth;
    this.#height = clientHeight;
    this.#canvas.width = clientWidth * scale;
    this.#canvas.height = clientHeight * scale;
    this.#ctx.setTransform(scale, 0, 0, scale, 0, 0);
    this.#populate();
    this.#wake();
  }

  #populate() {
    const pitch = this.#height / this.#lanes.length;
    const scale = Math.max(pitch, 46); // thin vessels still carry cells big enough to read
    const count = Math.ceil(this.#width / (scale * (pitch < 46 ? 3 : 1.15)));
    this.#cells = this.#lanes.flatMap((_, lane) => Array.from({ length: count }, (_, i) => {
      const depth = Math.random();
      return {
        lane, depth,
        x: (i + Math.random()) / count * this.#width,
        y: (Math.random() - .5) * pitch * .46,
        size: scale * (.2 + .42 * depth ** 2),
        angle: Math.random() * 6.28,
        spin: (Math.random() - .5) * .9,
      };
    })).sort((a, b) => a.depth - b.depth);
  }

  #wake() {
    if (this.#frame || !this.#width || !this.#visible) return;
    this.#last = performance.now();
    this.#frame = requestAnimationFrame(now => this.#tick(now));
  }

  #tick(now) {
    this.#frame = 0;
    const active = this.#lanes.some(lane => lane.busy || lane.until > now);
    // Half rate is plenty for a slow drift, and it leaves the battery alone.
    this.#odd = !this.#odd;
    if (active || this.#odd) {
      this.#draw(Math.min(.05, (now - this.#last) / 1000), now);
      this.#last = now;
    }
    if (this.#visible && (active || !this.#still.matches)) {
      this.#frame = requestAnimationFrame(next => this.#tick(next));
    }
  }

  #draw(dt, now) {
    const ctx = this.#ctx, width = this.#width;
    const pitch = this.#height / this.#lanes.length;
    ctx.clearRect(0, 0, width, this.#height);
    this.#lanes.forEach((lane, i) => {
      const rushing = lane.busy || lane.until > now;
      const target = rushing ? RUSH : IDLE;
      lane.speed += (target - lane.speed) * Math.min(1, dt * (rushing ? 14 : 3.2));
      lane.heat = (lane.speed - IDLE) / (RUSH - IDLE);
      ctx.fillStyle = `rgb(220 31 58 / ${.02 + lane.heat * .2})`;
      ctx.fillRect(0, i * pitch + pitch * .12, width, pitch * .76);
      ctx.fillStyle = `rgb(255 59 87 / ${.1 + lane.heat * .6})`;
      ctx.fillRect(0, (i + 1) * pitch - 1, width, 1);
    });
    if (!this.#sprite.naturalWidth) return;
    const move = this.#still.matches ? 0 : dt;
    for (const cell of this.#cells) {
      const { speed, heat } = this.#lanes[cell.lane];
      cell.x += speed * (.55 + cell.depth * .75) * move;
      cell.angle += cell.spin * move * (1 + heat * 5);
      const reach = cell.size * (1 + heat * 1.1);
      if (cell.x - reach > width) cell.x = -reach - Math.random() * 60;
      ctx.save();
      ctx.globalAlpha = Math.min(1, .3 + cell.depth * .5 + heat * .35);
      ctx.translate(cell.x, (cell.lane + .5) * pitch + cell.y);
      ctx.scale(1 + heat * 1.1, 1 - heat * .22); // smear along the flow
      ctx.rotate(cell.angle);
      ctx.drawImage(this.#sprite, -cell.size / 2, -cell.size * .41, cell.size, cell.size * .82);
      ctx.restore();
    }
  }
}
