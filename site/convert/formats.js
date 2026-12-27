// What Heme's ABI v1 can write, and how the presets map onto each encoder.
// `quality: false` marks encoders that ignore the quality argument.
export const FORMATS = {
  webp: { label: "WebP", ext: "webp", mime: "image/webp", primary: true, small: 60, balanced: 80, lossless: true, blurb: "For the web" },
  "jpg-trellis": { label: "JPG", ext: "jpg", mime: "image/jpeg", primary: true, small: 65, balanced: 82, max: 96, opaque: true, blurb: "Universal", note: "JPG has no lossless mode. Max is quality 96." },
  png: { label: "PNG", ext: "png", mime: "image/png", primary: true, quality: false, blurb: "Lossless", note: "PNG keeps every pixel. Small switches to PNG-8." },
  avif: { label: "AVIF", ext: "avif", mime: "image/avif", primary: true, small: 50, balanced: 68, lossless: true, blurb: "Tiny, slow" },
  png8: { label: "PNG-8", ext: "png", mime: "image/png", primary: true, quality: false, blurb: "256 colors", note: "256 colors with alpha. Lossless switches to PNG." },
  jxl: { label: "JXL", ext: "jxl", mime: "image/jxl", small: 50, balanced: 75, lossless: true, blurb: "JPEG XL" },
  gif: { label: "GIF", ext: "gif", mime: "image/gif", quality: false, blurb: "Still, 256 colors", note: "256 colors, on or off transparency, one frame." },
  tiff: { label: "TIFF", ext: "tiff", mime: "image/tiff", quality: false, blurb: "Print and archive", note: "TIFF keeps every pixel." },
  ico: { label: "ICO", ext: "ico", mime: "image/x-icon", quality: false, maxSide: 256, blurb: "Favicons", note: "Icons stop at 256 px, so bigger images shrink to fit." },
  pdf: { label: "PDF", ext: "pdf", mime: "application/pdf", quality: false, blurb: "Single-page PDF", note: "Single-page PDF at native image dimensions." },
  qoi: { label: "QOI", ext: "qoi", mime: "image/qoi", quality: false, blurb: "Quick to decode", note: "QOI keeps every pixel and decodes fast." },
  bmp: { label: "BMP", ext: "bmp", mime: "image/bmp", quality: false, opaque: true, blurb: "Uncompressed", note: "BMP is uncompressed. Expect a big file." },
  tga: { label: "TGA", ext: "tga", mime: "image/x-tga", quality: false, blurb: "Game textures", note: "TGA keeps every pixel with light compression." },
};

export const SOURCE_LABELS = { jpeg: "JPG", webp: "WebP" };
export const sourceLabel = format => SOURCE_LABELS[format] ?? format.toUpperCase();

/** Only these outputs can carry an Ultra HDR gain map. */
export const HDR_FORMATS = new Set(["jpg-trellis", "avif"]);

/**
 * Resolve the panel's settings for one encoder.
 * The Auto preset sets `minSsim` and lets Heme search for the quality.
 * `preset` is null once the slider moves, and `flatten` is "auto" until someone picks.
 */
export function planFor(format, { preset, quality, minSsim, cap, orient, flatten, background }) {
  const spec = FORMATS[format];
  const fill = flatten === "auto" ? !!spec.opaque : flatten;
  const plan = { format, quality: 85, lossless: false, cap, orient, flatten: fill, background: fill ? background : "", minSsim: 0 };
  if (spec.quality !== false) {
    if (!preset) plan.quality = quality;
    else if (preset === "auto") Object.assign(plan, { quality: spec.balanced, minSsim });
    else if (preset !== "lossless") plan.quality = spec[preset];
    else if (spec.lossless) plan.lossless = true;
    else plan.quality = spec.max;
  }
  return plan;
}

/** Visible size once EXIF rotation is applied. */
export function displaySize({ width, height, orientation }, orient = true) {
  return orient && orientation > 4 ? { width: height, height: width } : { width, height };
}

/**
 * Turn settings into the exact op string pipeline.blood accepts.
 * Resizing is skipped unless the source is over the cap, so nothing is ever upscaled.
 * @param {{format, cap: number, orient: boolean, flatten: boolean, background: string}} plan
 */
export function compile(plan, source) {
  const ops = [];
  let { width, height } = displaySize(source, plan.orient);
  if (plan.orient) ops.push("orient");
  const side = Math.min(plan.cap || Infinity, FORMATS[plan.format].maxSide ?? Infinity);
  if (Math.max(width, height) > side) {
    ops.push(`resize:${side}x${side}:fit:lanczos3`);
    // Same rounding as scaled() in pipeline.blood.
    [width, height] = width >= height
      ? [side, Math.max(1, Math.floor(side * height / width + .5))]
      : [Math.max(1, Math.floor(side * width / height + .5)), side];
  }
  const flattened = source.alpha && plan.flatten;
  if (flattened) ops.push(`flatten:${plan.background}`);
  return { ops: ops.join(","), width, height, flattened };
}
