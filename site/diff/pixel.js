// Per-pixel readings for the inspector, using the same ΔE as Heme's visual_diff.blood.
const linear = Float64Array.from({ length: 256 }, (_, i) => {
  const c = i / 255;
  return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
});

function oklab([r8, g8, b8]) {
  const r = linear[r8], g = linear[g8], b = linear[b8];
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b);
  const m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b);
  const s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  return [
    .2104542553 * l + .793617785 * m - .0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + .4505937099 * s,
    .0259040371 * l + .7827717662 * m - .808675766 * s,
  ];
}

export function deltaE(p, q, ignoreAlpha) {
  const opacity = ignoreAlpha ? 1 : Math.min(p[3], q[3]) / 255;
  const alpha = ignoreAlpha ? 0 : (p[3] - q[3]) / 255;
  const [x, y] = [oklab(p), oklab(q)];
  return 100 * Math.hypot(Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) * opacity, alpha);
}

/** RGBA at a pixel, or null outside the image. */
export function pixelAt(image, x, y) {
  if (!image || x < 0 || y < 0 || x >= image.width || y >= image.height) return null;
  const at = (y * image.width + x) * 4;
  return [...image.rgba.subarray(at, at + 4)];
}

export const hex = p => "#" + p.slice(0, p[3] === 255 ? 3 : 4).map(v => v.toString(16).padStart(2, "0")).join("");
