// Heme showcase. No dependencies, no build step.
// The data and the pure functions come first and are exported, so they can be checked in Node
// against the real `heme` binary. Everything that touches the page is below `start()`.

/* ---------- Benchmark data: README.md, Apple M4, synthetic corpus. [ms, MiB, output] ---------- */

export const WORKLOADS = [
  { name: "TIFF 5000²", detail: "crop, 0.9× Lanczos3, sharpen", heme: [78.2, 44.2], vips: [271.3, 65.1], im: [1573.8, 798.6], x: 3.5, rss: -32 },
  { name: "JPEG 5000²", detail: "same pipeline, q90 4:2:0", heme: [129.1, 66.6, "4535 KiB"], vips: [345.5, 72.1, "3732 KiB"], im: [1744.5, 850.2, "4427 KiB"], x: 2.7, rss: -8 },
  { name: "JPEG thumbnail", detail: "4000×3000 to 400×300, q85", heme: [21.6, 13.2, "22.2 KiB"], vips: [78.6, 34.5, "22.7 KiB"], im: [37.0, 14.1, "21.4 KiB"], sips: [52.6, 18.5], x: 3.6, rss: -62 },
  { name: "PNG resize", detail: "2048² to 1024², level 6", heme: [48.6, 30.0, "1573 KiB"], vips: [111.7, 36.4, "2769 KiB"], im: [234.6, 105.5, "1575 KiB"], sips: [94.9, 46.6], x: 2.3, rss: -18 },
  { name: "PNG to WebP", detail: "2048² to 1024², q85", heme: [69.2, 30.2, "115.1 KiB, 41.16 dB"], vips: [139.6, 40.1, "116.2 KiB, 40.98 dB"], im: [148.0, 101.3, "116.4 KiB, 41.05 dB"], x: 2.0, rss: -25 },
  { name: "TIFF rotate, blur", detail: "2048², 90°, σ 2.0", heme: [17.5, 22.4], vips: [59.6, 40.5], im: [1793.7, 107.3], x: 3.4, rss: -45 },
  { name: "PNG 5000²", detail: "stream in and out, level 6", heme: [376.8, 41.9, "34.0 MB"], vips: [1169.2, 73.8, "49.0 MB"], im: [3504.5, 796.9, "33.9 MB"], x: 3.1, rss: -43 },
  { name: "Progressive JPEG 5000²", detail: "SOF2, q90 4:2:0", heme: [147.3, 93.7, "4165 KiB"], vips: [528.1, 179.1, "3458 KiB"], im: [1872.9, 850.1, "4252 KiB"], x: 3.6, rss: -48 },
  { name: "WebP to WebP", detail: "2048² q90 to 1024² q85", heme: [67.3, 38.3, "107.1 KiB, 41.57 dB"], vips: [149.3, 73.0, "107.2 KiB, 41.46 dB"], im: [155.0, 104.5, "105.8 KiB, 41.36 dB"], x: 2.2, rss: -48 },
  { name: "PNG to lossless WebP", detail: "2048² to 1024², VP8L", heme: [51.9, 29.1, "1565 KiB"], vips: [281.6, 71.5, "1536 KiB"], im: [290.4, 139.2, "1535 KiB"], x: 5.4, rss: -59 },
  { name: "PNG to GIF", detail: "1024² to 512², 256 colours", heme: [27.4, 17.7, "120.7 KiB, 37.05 dB"], vips: [137.2, 53.4, "152.6 KiB, 35.93 dB"], im: [62.6, 33.1, "133.9 KiB, 33.56 dB"], x: 5.0, rss: -67 },
  { name: "SVG to PNG", detail: "2048², 216 paths, 73 gradients", heme: [42.2, 35.0, "1763 KiB"], vips: [208.0, 46.0, "1951 KiB"], im: [1346.4, 222.1, "828 KiB"], x: 4.9, rss: -24 },
  { name: "PNG to AVIF", detail: "1024², q80", heme: [48.7, 30.5, "121.9 KiB, 36.22 dB"], vips: [512.5, 64.6, "195.2 KiB, 35.76 dB"], im: [89.9, 65.2, "196.5 KiB, 35.71 dB"], x: 10.5, rss: -53 },
  { name: "PNG-8 palette", detail: "1024², 256 colours, level 6", heme: [60.9, 13.9, "458.1 KiB, 37.04 dB"], vips: [342.4, 103.9, "504.5 KiB, 35.71 dB"], im: [201.8, 56.7, "439.5 KiB, 33.33 dB"], x: 5.6, rss: -87 },
  { name: "JPEG trellis", detail: "2048², progressive q85 4:2:0", heme: [43.8, 32.6, "536.7 KiB, 40.80 dB"], vips: [256.6, 52.4, "513.9 KiB, 40.70 dB"], im: [88.5, 69.3, "582.1 KiB, 40.78 dB"], x: 5.9, rss: -38 },
  { name: "SmartCrop", detail: "2048×1365 to 512², attention", heme: [25.6, 42.2, "411.7 KiB"], vips: [90.3, 40.2, "707.8 KiB"], x: 3.5, rss: 5 },
  { name: "Animated GIF to WebP", detail: "512² to 256² q85, 16 frames", heme: [78.1, 16.8, "114.0 KiB"], vips: [136.2, 31.1, "111.2 KiB"], im: [189.7, 142.6, "125.0 KiB"], x: 1.7, rss: -46 },
];

const ENGINES = { heme: "heme", vips: "libvips", im: "ImageMagick", sips: "sips" };

const DSLR = [
  ["heme", "heme", 25.2, "15.0 MiB, 33.8 KiB out"],
  ["im", "ImageMagick", 41.7, "15.3 MiB, 36.9 KiB out"],
  ["sips", "sips", 54.5, "21.3 MiB"],
  ["vips", "vipsthumbnail", 84.3, "35.9 MiB"],
];

const X86 = [
  ["TIFF 5000²", "29.9 vs 141.0 MiB RSS", 119.5, 297.2, 2.5],
  ["JPEG 5000²", "80.6 vs 152.2 MiB RSS", 193.3, 353.5, 1.8],
  ["Progressive JPEG 5000²", "108.7 vs 204.9 MiB RSS", 206.4, 657.5, 3.2],
  ["PNG 5000²", "43.0 vs 156.5 MiB RSS", 458.5, 1358.7, 3.0],
  ["JPEG thumbnail", "14.9 vs 40.6 MiB RSS", 33.5, 68.5, 2.0],
  ["PNG to lossless WebP", "27.8 vs 89.0 MiB RSS", 55.1, 437.1, 7.9],
  ["SVG to PNG", "35.6 vs 56.9 MiB RSS", 57.6, 265.3, 4.6],
];

const RAW = [
  ["JPEG decode", "", 5.26, 7.07, 1.34],
  ["JPEG encode", "4:2:0, q85", 5.56, 7.78, 1.40],
  ["PNG encode", "level 1, 7.02 against 7.47 MB", 6.21, 11.98, 1.93],
  ["WebP VP8 decode", "", 40.97, 51.35, 1.25],
  ["WebP VP8L encode", "lossless, 5.67 against 5.95 MB", 12.11, 19.27, 1.59],
];

/* bars: [label, detail, unit, [[engine class, engine name, value], …], gain] */
const WAVE = [
  {
    id: "avif", tab: "AVIF",
    text: "A built-in ISOBMFF parser and AV1 intra codec, both in Blood, against libvips with libaom. Yosemite at 1024², q80, encoded in memory.",
    bars: [
      ["Encode time", "", "ms", [["heme", "heme", 37.6], ["vips", "libvips", 594.5]], "15.8×"],
      ["File size", "", "KB", [["heme", "heme", 235.4], ["vips", "libvips", 271.9]], "−13%"],
    ],
    numbers: [["Heme RGB PSNR", "37.37", "dB"], ["libvips RGB PSNR", "37.00", "dB"], ["Bytes at equal PSNR (BD-rate)", "−12.4", "%"], ["Heme files read by libheif, libvips and dav1d", "220/220", ""]],
    note: "BD-rate covers q65 to q85 on this one crop. Inbound decoding passes 1,342/1,342 external heif-enc, libvips and aomenc cases within ±1 sample value. Animated AVIF (avis) and ISO 21496-1 gain maps are supported as of 0.2.2.",
  },
  {
    id: "png8", tab: "PNG-8 palette",
    text: "A perceptual 256-colour quantiser against libvips with libimagequant. Yosemite at 1024², median of seven in-memory runs.",
    bars: [
      ["Time", "", "ms", [["heme", "heme", 42.9], ["vips", "libvips", 126.4]], "2.9×"],
      ["Peak RSS", "", "MiB", [["heme", "heme", 7.6], ["vips", "libvips", 60.0]], "−87%"],
      ["File size", "", "KB", [["heme", "heme", 601.7], ["vips", "libvips", 620.7]], "−3%"],
    ],
    numbers: [["Heme RGB PSNR", "39.74", "dB"], ["libvips RGB PSNR", "39.41", "dB"]],
  },
  {
    id: "trellis", tab: "JPEG trellis",
    text: "Viterbi trellis quantisation, overshoot deringing and optimised progressive scans. Yosemite at 5000², q85 4:2:0.",
    bars: [
      ["Encode time", "", "ms", [["heme", "heme", 55.8], ["vips", "libvips", 1658], ["im", "mozjpeg", 1667]], "30×"],
      ["File size", "", "KB", [["heme", "heme", 4594], ["vips", "libvips", 4821], ["im", "mozjpeg", 4627]], "−5%"],
    ],
    numbers: [["Heme RGB PSNR", "37.30", "dB"], ["libvips RGB PSNR", "36.60", "dB"], ["mozjpeg RGB PSNR", "37.19", "dB"]],
    note: "Heme and libvips were timed in memory. The standalone mozjpeg 4.1.5 timing includes process start-up and file I/O. One photograph; savings vary by image.",
  },
  {
    id: "smartcrop", tab: "SmartCrop",
    text: "Finding a 768² window in a 2048² image, by saliency or by entropy.",
    bars: [
      ["Attention", "", "ms", [["heme", "heme", 1.40], ["vips", "libvips", 2.45]], "1.8×"],
      ["Entropy", "", "ms", [["heme", "heme", 0.87], ["vips", "libvips", 13.86]], "15.9×"],
    ],
    note: "A synthetic image with a known best crop. It shows speed and exact placement on that image, not that either mode picks better crops on photographs.",
  },
  {
    id: "animation", tab: "Animation",
    text: "Streaming animated GIF to animated WebP, with full compositing, disposal and transparent-delta compression, against libvips (16 frames, standalone lossless on Yosemite).",
    bars: [
      ["Lossless time", "", "ms", [["heme", "heme", 80.2], ["vips", "libvips", 788.8]], "9.8×"],
      ["Peak RSS", "", "MiB", [["heme", "heme", 15.9], ["vips", "libvips", 48.7]], "−67%"],
      ["File size", "", "KiB", [["heme", "heme", 2325], ["vips", "libvips", 2342]], "−1%"],
    ],
    numbers: [["Synthetic lossless speedup", "18.1", "×"], ["Synthetic lossless size", "2,034 vs 2,628", "KiB"], ["Q85 Yosemite RSS", "17.1 vs 33.7", "MiB"], ["Lossless round-trip", "pixel-exact", ""]],
    note: "On lossy Q85 animated GIF to WebP (512² to 256²), Heme runs 1.6×–1.7× faster at ~48% lower RSS, while libvips writes slightly smaller files (253.8 vs 265.7 KiB on Yosemite; 111.2 vs 114.0 KiB on synthetic).",
  },
];

const CODECS = [
  // name, read, write, alpha, animation, row streaming, notes
  ["PNG", 1, 1, 1, 0, 1, "1 to 16-bit streaming, adaptive filter effort tuning, Adam7, PNG-8 palette, iCCP and eXIf"],
  ["JPEG", 1, 1, 0, 0, 1, "Baseline/progressive, trellis, deringing, Ultra HDR ISO 21496-1 gain maps, 1/2–1/8 shrink-on-load"],
  ["AVIF", 1, 1, 1, 1, 0, "AV1 intra & animated avis tracks: 8/10-bit decode, parallel encode, alpha, ISO 21496-1 gain maps"],
  ["JPEG XL", 1, 1, 1, 0, 0, "ISO/IEC 18181 bare codestream & ISOBMFF, Modular lossless & VarDCT lossy, 8/16-bit"],
  ["HEIC / HEIF", 1, 0, 1, 0, 0, "ISOBMFF hvc1 & tiled grid, 8/10-bit HEVC Intra (CABAC, deblock, SAO), irot/imir/clap"],
  ["WebP", 1, 1, 1, 1, 0, "VP8 lossy with 4×4 RDO, VP8L lossless"],
  ["GIF", 1, 1, 1, 1, 0, "Variance-weighted palette with Lloyd refinement, frame-diff encoding"],
  ["TIFF", 1, 1, 1, 0, 1, "8 and 16-bit, strips and tiles, LZW, Deflate, PackBits. Streams when uncompressed"],
  ["SVG", 1, 0, 1, 0, 0, "SVG 1.1/2 paths, gradients, clipPath, use, mask, filter, pattern, data-URI image, vector text"],
  ["ICO", 1, 1, 1, 0, 0, "Multi-frame PNG and BMP/DIB (1–32-bit XOR+AND masks), encoder"],
  ["TGA", 1, 1, 1, 0, 0, "Uncompressed and RLE colormapped, truecolor (15–32-bit) and gray, encoder"],
  ["PSD", 1, 0, 1, 0, 0, "PSD v1 / PSB v2 merged composite preview (Raw & PackBits, 8/16-bit RGB/Gray/Indexed/CMYK, ICC)"],
  ["Camera RAW", 1, 0, 0, 0, 0, "CR2, NEF, ARW, DNG, ORF, RW2 embedded full-res JPEG preview extractor with shrink-on-load"],
  ["QOI", 1, 1, 1, 0, 0, "Reader and writer"],
  ["BMP", 1, 1, 1, 0, 0, "Reader and writer"],
];

/* ---------- Showcase presets. Sizes and PSNR were measured on the files in assets/img. ---------- */

const IMG = "assets/img/";
const FILL = "resize:1280x720:fill";
const SOURCE = ["Source", "6000×3916 JPEG, 7.4 MiB"];

export const PRESETS = [
  {
    id: "mono", tab: "Black and white", size: [1280, 720], at: [0.5, 0.56],
    before: ["fill.webp", "Resized source", "Tunnel View in Yosemite Valley, in colour"],
    after: ["mono.webp", "Black and white", "The same view after Heme’s black and white pipeline"],
    note: "Five operations in one graph: resize, levels, gamma, grayscale, sharpen. Drag the loupe to compare pixels on either side of the split.",
    cli: `heme pipeline yosemite.jpg mono.webp --ops "${FILL},levels:0.1,1,gamma:0.75,grayscale,sharpen:1:0.8" --quality 80`,
    url: "/rs:fill:1280:720/levels:0.1,1/gamma:0.75/grayscale/sh:1:0.8/q:80/f:webp/plain/yosemite.jpg",
    facts: [SOURCE, ["Output", "1280×720 WebP"], ["Size", "287,674 bytes"]],
  },
  {
    id: "linear", tab: "Linear light", size: [1280, 720], at: [0.5, 0.77],
    before: ["chart-srgb.png", "libvips, encoded sRGB", "Test chart halved by libvips in encoded sRGB, with darkened stripes"],
    after: ["chart-linear.png", "Heme, linear light", "The same chart halved by Heme in linear light, with brighter stripes"],
    note: "Each band is one-pixel stripes of two colours, halved with Lanczos3. Black and white stripes average to half the light, which is #BCBCBC on screen. Averaging the encoded values gives #808080, so fine detail goes dark.",
    cli: 'heme pipeline chart.svg linear.png --ops "resize:1280x720"',
    url: "/rs:fit:1280:720/f:png/plain/chart.svg",
    facts: [["Source", "2560×1440 SVG chart"], ["Black + white, libvips", "#808080", "#808080"], ["Black + white, Heme", "#BCBCBC", "#BCBCBC"], ["Red + green, libvips", "#808000", "#808000"], ["Red + green, Heme", "#BCBC00", "#BCBC00"]],
  },
  {
    id: "kernel", tab: "Kernel", size: [1280, 720], at: [0.62, 0.74],
    before: ["nearest.webp", "nearest", "The valley downscaled with nearest-neighbour sampling, with jagged aliasing"],
    after: ["fill.webp", "lanczos3", "The valley downscaled with Lanczos3, with clean edges"],
    note: "A 4.7× downscale with nearest on the left and the default lanczos3 on the right. Put the loupe over the trees. Aliased detail also costs bytes.",
    cli: `heme pipeline yosemite.jpg out.webp --ops "${FILL}:lanczos3" --quality 80`,
    url: "/rs:fill:1280:720:lanczos3/q:80/f:webp/plain/yosemite.jpg",
    facts: [SOURCE, ["nearest", "237,140 bytes"], ["lanczos3", "217,310 bytes"], ["Difference", "−8.4%", "hot"]],
  },
  {
    id: "smartcrop", tab: "SmartCrop", size: [1280, 720], crop: true,
    before: ["fill.webp", "", "Tunnel View with the selected crop window outlined"],
    note: "Three ways to take a 4:5 crop from a wide frame. Attention finds Bridalveil Fall, entropy settles on the face of El Capitan, and centre just measures.",
    cli: mode => `heme pipeline yosemite.jpg crop.webp --ops "${FILL},smartcrop:576x720:${mode}" --quality 80`,
    url: mode => `/rs:fill:1280:720/sc:576x720:${mode}/q:80/f:webp/plain/yosemite.jpg`,
    windows: { attention: [704, 0, 576, 720, 1024, 389], entropy: [0, 0, 576, 720], centre: [352, 0, 576, 720] },
  },
  {
    id: "png8", tab: "PNG-8", size: [960, 540], at: [0.5, 0.3],
    before: ["png24.webp", "24-bit", "The valley as a truecolour PNG"],
    after: ["png8.png", "256 colours", "The valley reduced to a 256-colour palette, almost indistinguishable"],
    note: "The right half has 256 colours. Without the loupe you will struggle to find the seam.",
    cli: 'heme pipeline yosemite.jpg png8.png --ops "resize:960x540:fill" --palette',
    url: "/rs:fill:960:540/pal:1/f:png/plain/yosemite.jpg",
    facts: [["24-bit PNG", "959,882 bytes"], ["PNG-8", "353,489 bytes"], ["Saved", "63.2%", "hot"], ["PSNR", "39.64 dB"]],
  },
  {
    id: "trellis", tab: "JPEG trellis", size: [1280, 720], at: [0.77, 0.24],
    before: ["q85.jpg", "JPEG q85", "The valley as a baseline JPEG at quality 85"],
    after: ["trellis.jpg", "q85, trellis", "The valley as a trellis-quantised JPEG at quality 85"],
    note: "The same quality setting on both sides. Trellis quantisation spends bits where they buy the most, so the smaller file also scores higher.",
    cli: `heme pipeline yosemite.jpg out.jpg --ops "${FILL}" --quality 85 --trellis --deringing`,
    url: "/rs:fill:1280:720/trellis:1/dering:1/q:85/plain/yosemite.jpg",
    facts: [["Baseline", "264,282 bytes"], ["Trellis", "205,066 bytes"], ["Saved", "22.4%", "hot"], ["PSNR", "33.36 to 33.58 dB"]],
  },
  {
    id: "avif", tab: "AVIF", size: [1280, 720], at: [0.77, 0.24],
    before: ["q85.jpg", "JPEG q85", "The valley as a baseline JPEG at quality 85"],
    after: ["q65.avif", "AVIF q65", "The valley as an AVIF at quality 65"],
    note: "The right half is an AVIF from Heme’s own AV1 encoder, decoded by your browser. It is over a third smaller than the JPEG and closer to the source.",
    cli: `heme pipeline yosemite.jpg out.avif --ops "${FILL}" --quality 65`,
    url: "/rs:fill:1280:720/q:65/f:avif/plain/yosemite.jpg",
    facts: [["JPEG q85", "264,282 bytes"], ["AVIF q65", "162,550 bytes"], ["Saved", "38.5%", "hot"], ["PSNR", "33.36 to 33.89 dB"]],
  },
];

/* ---------- Request rules, ported from pkg/cli/src/{render,server,pipeline_dsl}.blood ---------- */

export function scaled(sw, sh, w, h, fit) {
  if (w && h && fit === "force") return [w, h];
  const narrower = w * sh <= h * sw;
  if (h === 0 || (w !== 0 && narrower !== (fit === "fill"))) return [w, Math.max(1, Math.floor(w * sh / sw + 0.5))];
  return [Math.max(1, Math.floor(h * sw / sh + 0.5)), h];
}

const MIME = { avif: "image/avif", webp: "image/webp", jpg: "image/jpeg", png: "image/png" };

/** Turn builder options into a CLI command, a request path and the response Heme will send. */
export function buildRequest(o, source = [4000, 3000]) {
  const ops = [], path = [];
  let [w, h] = source;
  const step = (cli, http = cli) => { ops.push(cli); path.push(http); };

  if (o.orient) step("orient");
  if (o.w || o.h) {
    const k = o.kernel === "lanczos3" ? "" : `:${o.kernel}`;
    const mode = o.fit === "fit" && !k ? "" : `:${o.fit}`;
    step(`resize:${o.w}x${o.h}${mode}${k}`, `rs:${o.fit}:${o.w}:${o.h}${k}`);
    [w, h] = o.fit === "fill" && o.w && o.h ? [o.w, o.h] : scaled(w, h, o.w, o.h, o.fit);
  }
  if (o.sc && o.scw && o.sch) {
    step(`smartcrop:${o.scw}x${o.sch}:${o.sc}`, `sc:${o.scw}x${o.sch}:${o.sc}`);
    [w, h] = [o.scw, o.sch];
  }
  if (o.gray) step("grayscale");
  if (o.sharpen) step("sharpen:1:0.8", "sh:1:0.8");

  const auto = o.format === "auto";
  const out = !auto ? o.format : /avif/.test(o.accept) ? "avif" : /webp/.test(o.accept) ? "webp" : "jpg";
  const flags = [];
  if (out !== "png") { flags.push(`--quality ${o.q}`); path.push(`q:${o.q}`); }
  if (o.format === "jpg") {
    if (o.sub) { flags.push(`--subsampling ${o.sub}`); path.push(`sub:${o.sub}`); }
    if (o.trellis) { flags.push("--trellis"); path.push("trellis:1"); }
    if (o.dering) { flags.push("--deringing"); path.push("dering:1"); }
  }
  if (o.format === "png" && o.pal) { flags.push(o.pal === "256" ? "--palette" : `--palette --colors ${o.pal}`); path.push(`pal:${o.pal}`); }
  path.push(`f:${o.format}`);

  const verb = ops.length ? `pipeline photo.jpg out.${out} --ops "${ops.join(",")}"` : `convert photo.jpg out.${out}`;
  return {
    cli: `heme ${[verb, ...flags].join(" ")}`,
    path: `/${path.join("/")}/plain/photo.jpg`,
    accept: auto ? o.accept : null,
    type: MIME[out], width: w, height: h,
  };
}

/* ---------- Strip demand, ported from resample_input_span and ConvV in pkg/core/src/dag.blood ---------- */

export const DAG = { source: 3000, box: 1500, out: 600, strip: 64, support: 3, sharpen: 3 };

function resampleSpan(lo, len, inSize, outSize, radius) {
  const scale = inSize / outSize;
  const support = radius * Math.max(scale, 1) + 1;
  const first = (lo + 0.5) * scale - 0.5;
  const last = (lo + len - 1 + 0.5) * scale - 0.5;
  const from = Math.min(Math.max(Math.floor(first - support), 0), inSize - 1);
  const to = Math.min(Math.max(Math.floor(last + support + 1) + 1, from + 1), inSize);
  return [from, to - from];
}

/** Rows [first, count] each stage must provide for output strip `i`, from sink back to source. */
export function demand(i, g = DAG) {
  const y = i * g.strip;
  const sink = [y, Math.min(g.strip, g.out - y)];
  const lo = Math.max(sink[0] - g.sharpen, 0);
  const resized = [lo, Math.min(sink[0] + sink[1] + g.sharpen, g.out) - lo];
  const box = resampleSpan(...resized, g.box, g.out, g.support);
  const factor = g.source / g.box;
  return { sink, resized, box, source: [box[0] * factor, box[1] * factor] };
}

/* ---------- Page ---------- */

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const escape = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const places = n => (String(n).split(".")[1] ?? "").length;
/** One decimal unless a neighbour has more. Whole numbers above 1000 were never measured finer. */
const fmt = (n, digits = 1) => {
  const d = Number.isInteger(n) && n >= 1000 ? 0 : Math.max(1, digits);
  return n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
};

const GRAMMAR = {
  sh: /(?<c>(?<=^|\s)#.*)|(?<s>"[^"]*"|'[^']*')|(?<k>(?<=^|\n)(?:git|blood|\.?\/?heme(?:-workbench)?|curl|irm|BLOOD_CPU=native)(?=\s))|(?<f>(?<=\s)--?[a-zA-Z][\w-]*)/gm,
  blood: /(?<c>\/\/.*)|(?<s>b?"[^"]*")|(?<k>\b(?:namespace|fn|pub|let|needs|fails|move|mut|provide)\b)|(?<p>[{}()[\]<>,;?])/g,
  js: /(?<c>\/\/.*)|(?<s>"[^"]*")|(?<k>\b(?:import|from|const|new|await)\b)|(?<p>[{}()[\],;])/g,
  url: /(?<k>(?<=\/)(?:rs|sc|sh|f|q|pal|trellis|dering|levels|gamma|grayscale)(?=[:/]))|(?<p>[/:])/g,
};

function paint(source, lang) {
  let html = "", at = 0;
  for (const m of source.matchAll(GRAMMAR[lang])) {
    const kind = Object.keys(m.groups).find(k => m.groups[k] !== undefined);
    html += escape(source.slice(at, m.index)) + `<span class="tk-${kind}">${escape(m[0])}</span>`;
    at = m.index + m[0].length;
  }
  return html + escape(source.slice(at));
}

function highlight(code) {
  if (!code.dataset.lang) return;
  // Paint text nodes only, so sample output keeps its own markup.
  for (const node of [...code.childNodes]) {
    if (node.nodeType !== Node.TEXT_NODE) continue;
    const span = document.createElement("span");
    span.innerHTML = paint(node.data, code.dataset.lang);
    node.replaceWith(...span.childNodes);
  }
}

/** Replace a generated command, letting it wrap after commas and slashes. */
function setCode(el, text) {
  el.textContent = text;
  highlight(el);
  el.innerHTML = el.innerHTML.replace(/(?<!<|image|:|:\/)[,/](?![^<]*>)/g, "$&<wbr>");
}

function initCode() {
  $$(".code code").forEach(highlight);
  for (const box of $$(".code:not(.plain)")) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "copy";
    button.textContent = "copy";
    button.addEventListener("click", async () => {
      const copy = $("code", box).cloneNode(true);
      $$(".out", copy).forEach(o => o.remove());
      try {
        await navigator.clipboard.writeText(copy.textContent.trim());
        button.textContent = "copied";
      } catch {
        getSelection().selectAllChildren($("code", box));
        button.textContent = "selected";
      }
      button.classList.add("done");
      setTimeout(() => { button.textContent = "copy"; button.classList.remove("done"); }, 1600);
    });
    box.append(button);
  }
}

/** Roving-focus tabs. `pick` receives the chosen tab. */
function initTabs(list, pick) {
  const tabs = $$('[role="tab"]', list);
  const select = (tab, focus) => {
    for (const t of tabs) {
      t.setAttribute("aria-selected", t === tab);
      t.tabIndex = t === tab ? 0 : -1;
    }
    if (focus) tab.focus();
    pick(tab, tabs);
  };
  list.addEventListener("click", e => {
    const tab = e.target.closest('[role="tab"]');
    if (tab) select(tab);
  });
  list.addEventListener("keydown", e => {
    const at = tabs.indexOf(document.activeElement);
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (at < 0 || to === undefined) return;
    e.preventDefault();
    select(tabs[(to + tabs.length) % tabs.length], true);
  });
  return select;
}

const showPanel = (tab, tabs) => tabs.forEach(t => { document.getElementById(t.getAttribute("aria-controls")).hidden = t !== tab; });

/* Showcase */

function initStage() {
  const frame = $("#frame"), lens = $("#lens"), before = $("#before"), after = $("#after");
  const halves = [$("#lens-a"), $("#lens-b")];
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const ZOOM = 4;
  const view = { x: 0.5, y: 0.5, preset: PRESETS[0] };
  let ticket = 0;

  function place() {
    const { width: fw, height: fh } = frame.getBoundingClientRect();
    if (!fw) return;
    frame.style.setProperty("--x", `${view.x * 100}%`);
    frame.style.setProperty("--y", `${view.y * 100}%`);
    $("#ruler-mark").style.left = `${view.x * 100}%`;
    $("#tag-before").style.opacity = view.x < 0.16 ? 0 : 1;
    $("#tag-after").style.opacity = view.x > 0.84 ? 0 : 1;
    lens.setAttribute("aria-valuenow", Math.round(view.x * 100));
    lens.setAttribute("aria-valuetext", `${Math.round(view.x * 100)}% before`);

    // The picture covers the frame, so undo that crop to find the image pixel under the blade.
    const [nw, nh] = view.preset.size;
    const scale = Math.max(fw / nw, fh / nh);
    const px = nw / 2 + (view.x - 0.5) * fw / scale;
    const py = nh / 2 + (view.y - 0.5) * fh / scale;
    const r = lens.clientWidth / 2;
    for (const half of halves) {
      half.style.backgroundSize = `${nw * ZOOM}px ${nh * ZOOM}px`;
      half.style.backgroundPosition = `${Math.round(r - px * ZOOM)}px ${Math.round(r - py * ZOOM)}px`;
    }
  }

  function move(x, y = view.y) {
    view.x = clamp(x, 0, 1);
    view.y = clamp(y, 0, 1);
    place();
  }

  // Drag the frame to wipe, or the loupe to move in both directions.
  frame.addEventListener("pointerdown", e => {
    if (view.preset.crop || e.button) return;
    const free = lens.contains(e.target) || e.pointerType === "mouse";
    const box = frame.getBoundingClientRect();
    const grab = lens.contains(e.target)
      ? [box.left + view.x * box.width - e.clientX, box.top + view.y * box.height - e.clientY] : [0, 0];
    const drag = m => {
      const b = frame.getBoundingClientRect();
      move((m.clientX + grab[0] - b.left) / b.width, free ? (m.clientY + grab[1] - b.top) / b.height : view.y);
    };
    const stop = () => {
      frame.removeEventListener("pointermove", drag);
      frame.removeEventListener("pointerup", stop);
      frame.removeEventListener("pointercancel", stop);
    };
    frame.setPointerCapture(e.pointerId);
    frame.addEventListener("pointermove", drag);
    frame.addEventListener("pointerup", stop);
    frame.addEventListener("pointercancel", stop);
    lens.focus({ preventScroll: true });
    drag(e);
    e.preventDefault();
  });
  lens.addEventListener("keydown", e => {
    const d = e.shiftKey ? 0.1 : 0.01;
    const to = {
      ArrowLeft: [view.x - d], ArrowRight: [view.x + d], Home: [0], End: [1],
      ArrowUp: [view.x, view.y - d * 2], ArrowDown: [view.x, view.y + d * 2],
    }[e.key];
    if (!to) return;
    e.preventDefault();
    move(...to);
  });

  // Heme’s default 192×64 tiles, revealed in rows as a pull would complete them.
  function layTiles(animate) {
    const [w, h] = view.preset.size;
    const cols = Math.ceil(w / 192), rows = Math.ceil(h / 64);
    const tiles = $("#tiles");
    tiles.style.gridTemplateColumns = `repeat(${cols - 1}, 192fr) ${w - 192 * (cols - 1)}fr`;
    tiles.style.gridTemplateRows = `repeat(${rows - 1}, 64fr) ${h - 64 * (rows - 1)}fr`;
    tiles.classList.toggle("pull", animate && !calm.matches);
    tiles.innerHTML = Array.from({ length: cols * rows }, (_, i) =>
      `<i style="--t:${Math.floor(i / cols) * 46 + (i * 7 % cols) * 16}ms"></i>`).join("");
  }

  function cropMode() {
    const mode = $("#crop-modes input:checked").value;
    const { cli, url, windows, size } = view.preset;
    const [x, , w, , fx, fy] = windows[mode];
    const box = $("#crop-window"), focus = $("#crop-focus");
    box.style.left = `${x / size[0] * 100}%`;
    box.style.width = `${w / size[0] * 100}%`;
    $("#crop-label").textContent = mode;
    focus.hidden = fx === undefined;
    if (fx !== undefined) Object.assign(focus.style, { left: `${fx / size[0] * 100}%`, top: `${fy / size[1] * 100}%` });
    setCode($("#stage-cli"), cli(mode));
    setCode($("#stage-url"), url(mode));
    facts([SOURCE, ["Frame", "1280×720"], ["Window", `576×720 at x ${x}`, "hot"], ["Saliency centre", fx === undefined ? "not used" : `${fx}, ${fy}`]]);
  }

  function facts(rows) {
    $("#stage-facts").innerHTML = rows.map(([k, v, mark = ""]) => {
      const chip = mark.startsWith("#") ? `<span class="chip" style="background:${mark}"></span>` : "";
      return `<div><dt>${escape(k)}</dt><dd class="${mark === "hot" ? "hot" : ""}">${chip}${escape(v)}</dd></div>`;
    }).join("");
  }

  async function show(preset) {
    const mine = ++ticket;
    const files = [preset.before, preset.after].filter(Boolean).map(f => IMG + f[0]);
    await Promise.all(files.map(src => { const i = new Image(); i.src = src; return i.decode().catch(() => {}); }));
    if (mine !== ticket) return;

    view.preset = preset;
    frame.classList.toggle("is-crop", Boolean(preset.crop));
    frame.setAttribute("aria-labelledby", `preset-${preset.id}`);
    $("#crop").hidden = $("#crop-modes").hidden = !preset.crop;
    $("#ruler").hidden = $("#stage-tools").hidden = Boolean(preset.crop);
    before.src = files[0];
    before.alt = preset.before[2];
    $("#stage-note").textContent = preset.note;
    if (preset.crop) {
      cropMode();
    } else {
      [view.x, view.y] = preset.at; // start where the difference is easiest to see
      after.src = files[1];
      after.alt = preset.after[2];
      $("#tag-before").textContent = preset.before[1];
      $("#tag-after").textContent = preset.after[1];
      halves.forEach((half, i) => { half.style.backgroundImage = `url("${files[i]}")`; });
      setCode($("#stage-cli"), preset.cli);
      setCode($("#stage-url"), preset.url);
      facts(preset.facts);
    }
    layTiles(mine > 1); // the first picture is simply there; switching presets replays the pull
    place();
  }

  const list = $("#presets");
  list.innerHTML = PRESETS.map((p, i) =>
    `<button role="tab" type="button" id="preset-${p.id}" aria-controls="frame" aria-selected="${!i}" tabindex="${i ? -1 : 0}">${p.tab}</button>`).join("");
  initTabs(list, tab => show(PRESETS.find(p => `preset-${p.id}` === tab.id)));
  $("#lens-on").addEventListener("change", e => { frame.classList.toggle("no-lens", !e.target.checked); place(); });
  $("#tiles-on").addEventListener("change", e => $("#tiles").classList.toggle("lines", e.target.checked));
  $("#crop-modes").addEventListener("change", cropMode);
  new ResizeObserver(place).observe(frame);
  show(PRESETS[0]);
}

/* Charts */

const bar = (engine, label, value, max, unit, digits) =>
  `<div class="b ${engine}"><span>${label}</span><span class="track"><span class="fill" style="--v:${value / max * 100}%"></span></span><span class="val">${fmt(value, digits)} ${unit}</span></div>`;
const row = (name, detail, bars, gain = "") =>
  `<li><div class="name">${name}${detail ? `<small>${detail}</small>` : ""}</div><div class="bars">${bars}</div>${gain ? `<div class="gain">${gain}</div>` : "<span></span>"}</li>`;

function speedRow(name, detail, value, max, others = "libvips") {
  return `<li><div class="name">${name}${detail ? `<small>${detail}</small>` : ""}</div><div class="bars"><div class="b heme"><span class="track" style="--one:${100 / max}%"><span class="fill" style="--v:${value / max * 100}%"></span></span><span class="val">${value.toFixed(1)}×</span></div></div><span class="sr">times as fast as ${others}</span></li>`;
}

const fmtRss = r => r <= 0 ? `−${-r}%` : `+${r}%`;

function initBench() {
  const chart = $("#chart"), note = $("#chart-note");
  const maxSpeed = Math.ceil(Math.max(...WORKLOADS.map(w => w.x)) * 1.05);

  function draw() {
    const measure = $("#measure input:checked").value;
    const extra = $$("#engines input:checked").map(i => i.value);
    $("#engines").hidden = measure === "x";
    chart.classList.toggle("speed", measure === "x");
    if (measure === "x") {
      note.textContent = "One shared scale. The vertical line is libvips at 1×. Longer is better.";
      chart.innerHTML = [...WORKLOADS].sort((a, b) => b.x - a.x).map(w => speedRow(w.name, w.detail, w.x, maxSpeed)).join("");
      return;
    }
    const at = measure === "ms" ? 0 : 1;
    const unit = measure === "ms" ? "ms" : "MiB";
    note.textContent = `Each row is scaled to its longest bar. Shorter is better. The figure on the right is Heme against libvips.`;
    chart.innerHTML = WORKLOADS.map(w => {
      const shown = ["heme", "vips", ...extra].filter(e => w[e]);
      const max = Math.max(...shown.map(e => w[e][at]));
      return row(w.name, w.detail, shown.map(e => bar(e, ENGINES[e], w[e][at], max, unit)).join(""),
        measure === "ms" ? `${w.x.toFixed(1)}×` : fmtRss(w.rss));
    }).join("");
  }
  $("#measure").addEventListener("change", draw);
  $("#engines").addEventListener("change", draw);
  draw();

  const dslrMax = Math.max(...DSLR.map(d => d[2]));
  $("#chart-dslr").innerHTML = DSLR.map(([engine, label, ms, detail]) => row(label, detail, bar(engine, "", ms, dslrMax, "ms"))).join("");
  const x86El = $("#chart-x86");
  if (x86El) {
    x86El.innerHTML = X86.map(([name, detail, a, b, x]) =>
      row(name, detail, bar("heme", "heme", a, b, "ms", 1) + bar("vips", "libvips", b, b, "ms", 1), `${x.toFixed(1)}×`)).join("");
  }
  $("#chart-raw").innerHTML = RAW.map(([name, detail, a, b, x]) =>
    row(name, detail, bar("heme", "heme", a, b, "ms", 2) + bar("vips", "pkg/image", b, b, "ms", 2), `${x.toFixed(2)}×`)).join("");
}

function initTable() {
  const columns = [
    ["Workload", w => w.name], ["heme", w => w.heme[0]], ["libvips", w => w.vips[0]], ["ImageMagick", w => w.im?.[0] ?? Infinity], ["sips", w => w.sips?.[0] ?? Infinity],
    ["heme RSS", w => w.heme[1]], ["libvips RSS", w => w.vips[1]], ["Speedup", w => w.x], ["RSS change", w => w.rss],
  ];
  const table = $("#table"), filter = $("#table-filter");
  const sort = { by: -1, dir: 1 };
  const time = e => e ? `${fmt(e[0])} ms${e[2] ? `<small>${e[2].replace(", ", "<br>")}</small>` : ""}` : "–";

  $("thead", table).innerHTML = `<tr>${columns.map(([label], i) => `<th scope="col"><button type="button" data-col="${i}">${label}</button></th>`).join("")}</tr>`;
  function draw() {
    const words = filter.value.toLowerCase().split(/\s+/).filter(Boolean);
    const rows = WORKLOADS.filter(w => words.every(q => `${w.name} ${w.detail}`.toLowerCase().replace("²", "² ").includes(q)));
    if (sort.by >= 0) {
      const key = columns[sort.by][1];
      rows.sort((a, b) => (key(a) > key(b) ? 1 : key(a) < key(b) ? -1 : 0) * sort.dir);
    }
    $$("thead th", table).forEach((th, i) => i === sort.by ? th.setAttribute("aria-sort", sort.dir > 0 ? "ascending" : "descending") : th.removeAttribute("aria-sort"));
    $("tbody", table).innerHTML = rows.map(w => `<tr><th scope="row">${w.name}<small>${w.detail}</small></th>
      <td class="h">${time(w.heme)}</td><td>${time(w.vips)}</td><td>${time(w.im)}</td><td>${time(w.sips)}</td>
      <td class="h">${w.heme[1].toFixed(1)} MiB</td><td>${w.vips[1].toFixed(1)} MiB</td><td class="h">${w.x.toFixed(1)}×</td><td>${fmtRss(w.rss)}</td></tr>`).join("")
      || `<tr><td colspan="${columns.length}">No workload matches. Try “png” or “5000”.</td></tr>`;
    $("#table-count").textContent = `${rows.length} of ${WORKLOADS.length} workloads`;
  }
  $("thead", table).addEventListener("click", e => {
    const button = e.target.closest("button");
    if (!button) return;
    const by = Number(button.dataset.col);
    Object.assign(sort, { by, dir: sort.by === by ? -sort.dir : 1 });
    draw();
  });
  filter.addEventListener("input", draw);
  draw();
}

function initWave() {
  $("#wave-tabs").innerHTML = WAVE.map((w, i) =>
    `<button role="tab" type="button" id="wave-t-${w.id}" aria-controls="wave-${w.id}" aria-selected="${!i}" tabindex="${i ? -1 : 0}">${w.tab}</button>`).join("");
  $("#wave-panels").innerHTML = WAVE.map((w, i) => {
    const bars = w.bars?.map(([name, detail, unit, list, gain]) => {
      const values = list.map(b => b[2]);
      const max = Math.max(...values), digits = Math.max(...values.map(places));
      return row(name, detail, list.map(([engine, label, value]) => bar(engine, label, value, max, unit, digits)).join(""), gain);
    }).join("");
    const speed = w.speed?.map(([name, x]) => speedRow(name, "", x, 9.5)).join("");
    return `<div class="wave" role="tabpanel" id="wave-${w.id}" aria-labelledby="wave-t-${w.id}"${i ? " hidden" : ""}><p>${w.text}</p>
      ${bars ? `<ol class="chart">${bars}</ol>` : ""}
      ${speed ? `<ol class="chart speed">${speed}</ol><p class="chart-note">Speedup. The vertical line is libvips at 1×.</p>` : ""}
      ${w.numbers ? `<dl class="numbers">${w.numbers.map(([k, v, u]) => `<div><dt>${k}</dt><dd>${v} <i>${u}</i></dd></div>`).join("")}</dl>` : ""}
      ${w.note ? `<p class="note">${w.note}</p>` : ""}</div>`;
  }).join("");
}

/* Request builder */

function initBuilder() {
  const form = $("#builder");
  const draw = () => {
    const f = form.elements;
    const px = name => clamp(Math.floor(Number(f[name].value)) || 0, 0, 8000);
    const format = f.format.value;
    for (const el of $$("[data-for]", form)) {
      el.hidden = el.dataset.for === "lossy" ? format === "png" : el.dataset.for !== format;
    }
    f.scw.disabled = f.sch.disabled = !f.sc.value;
    f.qv.value = f.q.value;
    const r = buildRequest({
      fit: f.fit.value, w: px("w"), h: px("h"), kernel: f.kernel.value,
      sc: f.sc.value, scw: px("scw"), sch: px("sch"),
      orient: f.orient.checked, gray: f.gray.checked, sharpen: f.sharpen.checked,
      format, accept: f.accept.value, q: Number(f.q.value),
      sub: f.sub.value, trellis: f.trellis.checked, dering: f.dering.checked, pal: f.pal.value,
    });
    setCode($("#b-cli"), r.cli);
    setCode($("#b-url"), `curl -o photo ${r.accept ? `-H 'Accept: ${r.accept}' ` : ""}'http://127.0.0.1:8080${r.path}'`);
    $("#b-res").textContent = [
      "HTTP/1.1 200 OK",
      `Content-Type: ${r.type}`,
      `X-Heme-Dims: ${r.width}x${r.height}`,
      "Vary: Accept",
      "Cache-Control: public, max-age=31536000",
      'ETag: "<checksum of source and options>"',
    ].join("\n");
  };
  form.addEventListener("input", draw);
  form.addEventListener("submit", e => e.preventDefault());
  draw();
}

/* Demand diagram: the photo at each end, the stages between them seen edge-on. */

function initDag() {
  const svg = $("#dag-svg"), input = $("#dag-strip"), play = $("#dag-play");
  const mid = 152;
  // x, width and drawn height of each plane; rows it represents
  const planes = {
    source: { x: 0, w: 400, h: 300, rows: DAG.source },
    box: { x: 500, w: 6, h: 256, rows: DAG.box },
    resized: { x: 660, w: 6, h: 220, rows: DAG.out },
    sharp: { x: 820, w: 6, h: 200, rows: DAG.out },
    sink: { x: 960, w: 240, h: 180, rows: DAG.out },
  };
  const count = Math.ceil(DAG.out / DAG.strip);
  let timer = 0;

  function draw() {
    const i = Number(input.value);
    const d = demand(i);
    const spans = { source: d.source, box: d.box, resized: d.resized, sharp: d.sink, sink: d.sink };
    const band = key => {
      const p = planes[key], top = mid - p.h / 2;
      return { ...p, top, y0: top + spans[key][0] / p.rows * p.h, y1: top + (spans[key][0] + spans[key][1]) / p.rows * p.h };
    };
    const keys = Object.keys(planes), b = Object.fromEntries(keys.map(k => [k, band(k)]));
    const { source, sink } = b;
    const photo = p => `<image href="${IMG}photo-640.webp" x="${p.x}" y="${p.top}" width="${p.w}" height="${p.h}" preserveAspectRatio="none"`;

    svg.innerHTML = `
      <defs>
        <clipPath id="c-need"><rect x="${source.x}" y="${source.y0}" width="${source.w}" height="${source.y1 - source.y0}"/></clipPath>
        <clipPath id="c-done"><rect x="${sink.x}" y="${sink.top}" width="${sink.w}" height="${sink.y1 - sink.top}"/></clipPath>
      </defs>
      ${photo(source)} opacity=".22"/>
      ${photo(source)} clip-path="url(#c-need)"/>
      <rect x="${source.x + 1}" y="${source.y0}" width="${source.w - 2}" height="${source.y1 - source.y0}" fill="none" stroke="#dc1f3a" stroke-width="2"/>
      <rect x="${sink.x}" y="${sink.top}" width="${sink.w}" height="${sink.h}" fill="#111014" stroke="#443d48"/>
      ${photo(sink)} clip-path="url(#c-done)"/>
      <rect x="${sink.x + 1}" y="${sink.y0}" width="${sink.w - 2}" height="${sink.y1 - sink.y0}" fill="none" stroke="#dc1f3a" stroke-width="2"/>
      ${keys.slice(1).map((k, n) => {
        const l = b[keys[n]], r = b[k], x = l.x + l.w;
        return `<path d="M${x} ${l.y0}L${r.x} ${r.y0}V${r.y1}L${x} ${l.y1}z" fill="#dc1f3a" fill-opacity=".2"/>
          <path d="M${x} ${l.y0}L${r.x} ${r.y0}M${x} ${l.y1}L${r.x} ${r.y1}" stroke="#dc1f3a" stroke-width="1.25" fill="none"/>`;
      }).join("")}
      ${["box", "resized", "sharp"].map(k => `<rect x="${b[k].x}" y="${b[k].top}" width="${b[k].w}" height="${b[k].h}" fill="#443d48"/>
        <rect x="${b[k].x - 2}" y="${b[k].y0}" width="${b[k].w + 4}" height="${b[k].y1 - b[k].y0}" fill="#ff5367"/>`).join("")}`;

    const stage = (name, about, [y, n]) =>
      `<div><b>${name}</b><span>${about}</span><span class="rows">rows ${y}–${y + n - 1}</span><span>${n} high</span></div>`;
    $("#dag-stages").innerHTML =
      stage("Source", "4000×3000", d.source) + stage("Box shrink", "2× to 1500 rows", d.box) +
      stage("Lanczos3", "2.5× to 600 rows", d.resized) + stage("Sharpen", "±3 row halo", d.sink) +
      stage("Output strip", "800×600", d.sink);
    $("#dag-out").textContent = `${i + 1} of ${count}`;
  }
  const stop = () => { clearInterval(timer); timer = 0; play.textContent = "Play"; };
  play.addEventListener("click", () => {
    if (timer) return stop();
    play.textContent = "Stop";
    if (Number(input.value) === count - 1) { input.value = 0; draw(); }
    timer = setInterval(() => {
      input.value = Number(input.value) + 1;
      draw();
      if (Number(input.value) === count - 1) stop();
    }, 480);
  });
  input.addEventListener("input", () => { stop(); draw(); });
  draw();
}

function initMatrix() {
  const mark = v => v ? '<span class="yes"><span class="sr">yes</span></span>' : '<span class="no"><span class="sr">no</span></span>';
  $("#matrix tbody").innerHTML = CODECS.map(([name, ...cells]) =>
    `<tr><th scope="row">${name}</th>${cells.slice(0, 5).map(v => `<td>${mark(v)}</td>`).join("")}<td>${cells[5]}</td></tr>`).join("");
}

function start() {
  $("#local-note").hidden = !/^(localhost|127\.|\[::1\]|$)/.test(location.hostname);
  initWave();
  initMatrix();
  initCode();
  initStage();
  initBench();
  initTable();
  initBuilder();
  initDag();
  $$("[data-tabs]").forEach(group => initTabs($('[role="tablist"]', group), showPanel));
}

if (typeof document !== "undefined") start();
