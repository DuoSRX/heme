<img src="assets/logo.png" width="96" height="96" alt="Heme">

# Heme

**A streaming image engine and nine built-in codecs in pure, safe Blood — zero C dependencies, zero `std.Unsafe`, no GC.**

Heme builds a demand-driven tile pipeline from decoder to encoder: AVIF/AV1 intra, progressive trellis JPEG, PNG/PNG-8, animated WebP and GIF, TIFF, SVG, QOI, and BMP, paired with ~40 linear-light operators including attention/entropy SmartCrop.

One codebase ships as a single-binary CLI (`heme`), an `imgproxy`-style HTTP image server (`heme serve`), a browser WebAssembly module (`heme.wasm`), and a desktop/web split-wipe visual workbench.

![Heme Workbench](assets/workbench-hero.png)

## Quick Start

Requires `blood 0.0.23` on `PATH`:

```sh
export PATH="$HOME/.blood/bin:$PATH"
blood pkg fetch
BLOOD_CPU=native blood build heme.cli.main --opt 3 -o ./heme
```

Inspect metadata, resize, convert formats, run multi-stage pipelines, or batch-process directories (`info`, `convert`, `resize`, `pipeline`, `bench`, `serve`):

```sh
./heme info photo.jpg --json
./heme resize photo.jpg thumb.webp --width 800 --kernel lanczos3 --quality 85
./heme pipeline in.jpg out.png --ops "orient,crop:100,100,2000,2000,resize:1024x1024,sharpen:1.0:0.8"
```

Run the HTTP image transform server:

```sh
./heme serve --root ./public --port 8080
# GET http://127.0.0.1:8080/rs:fit:800:600/blur:1.5/q:85/f:webp/plain/photo.jpg
```

## Benchmarks

Measured on an Apple M4 Mac Mini with [`bench/compare.py`](bench/compare.py) (fresh OS processes against identical on-disk fixtures, 1 warmup followed by 3–5 interleaved timed runs, `/usr/bin/time -l` peak RSS, plus untimed NumPy BT.601 Luma/RGB PSNR and 8×8 SSIM on lossy/quantized workloads).

Across all 12 workloads on both the synthetic corpus and real DSLR photography, `heme` finishes first in wall-clock time (**1.5×–5.2× faster** than `libvips 8.19`, median **2.2×**) and peak RSS (**8%–67% lower**, median **47%**):

- `libvips 8.19.0` (Homebrew, compiled C streaming driver [`bench/vips_driver.c`](bench/vips_driver.c) using `VIPS_ACCESS_SEQUENTIAL`, linking `mozjpeg 4.1.5`, `libpng`, `libwebp`, `cgif`, and `librsvg`)
- `ImageMagick 7.1.2-38` (`magick` linking `libjpeg-turbo 3.2.2`, configured with `-define jpeg:size=400x300` and `-sampling-factor 4:2:0` to match DCT shrink and chroma subsampling)
- Apple `sips`

### 12-Workload Suite (Synthetic Fractal Corpus)

| Workload | `heme` (`blood 0.0.23`) | `libvips 8.19` | `ImageMagick 7.1` | `sips` | vs `libvips` |
|---|---:|---:|---:|---:|---:|
| Custom 5000² TIFF (crop → 0.9× Lanczos3 → sharpen) | **160.7 ms** · **44.0 MiB** | 268.3 ms · 65.2 MiB | 1593.4 ms · 798.6 MiB | - | **1.7×** · -33% RSS |
| Custom 5000² JPEG (q90, matched 4:2:0) | **226.9 ms** · **66.4 MiB** (4535 KiB) | 342.9 ms · 72.2 MiB (3732 KiB) | 1748.3 ms · 850.1 MiB (4427 KiB) | - | **1.5×** · -8% RSS |
| CDN JPEG Thumb 4000×3000 → 400×300 (q85, 1/8 4:2:0) | **24.7 ms** · **13.8 MiB** (22.2 KiB) | 78.3 ms · 34.4 MiB (22.7 KiB) | 36.8 ms · 14.1 MiB (21.4 KiB) | 50.7 ms · 18.3 MiB | **3.2×** · -60% RSS |
| PNG Resize 2048² → 1024² (comp=6) | **53.6 ms** · **26.8 MiB** (1573 KiB) | 113.4 ms · 36.4 MiB (2769 KiB) | 235.5 ms · 105.5 MiB (1575 KiB) | 95.5 ms · 46.3 MiB | **2.1×** · -26% RSS |
| PNG → WebP Lossy Resize 2048² → 1024² (q85) | **72.4 ms** · **28.8 MiB** (115.1 KiB, 41.16 dB Y) | 142.2 ms · 40.0 MiB (116.2 KiB, 40.98 dB) | 150.7 ms · 101.3 MiB (116.4 KiB, 41.05 dB) | - | **2.0×** · -28% RSS |
| TIFF 2048² Rotate90 → GaussBlur σ=2.0 | **28.5 ms** · **22.6 MiB** | 60.9 ms · 41.3 MiB | 1797.9 ms · 107.4 MiB | - | **2.1×** · -45% RSS |
| Custom 5000² PNG (stream R+W, comp=6) | **513.3 ms** · **39.2 MiB** (34.0 MB) | 1157.9 ms · 75.3 MiB (49.0 MB) | 3535.3 ms · 796.9 MiB (33.9 MB) | - | **2.3×** · -48% RSS |
| Custom 5000² Progressive JPEG (`SOF2`, q90, 4:2:0) | **231.6 ms** · **93.6 MiB** (4165 KiB) | 524.9 ms · 179.2 MiB (3458 KiB) | 1876.5 ms · 850.2 MiB (4252 KiB) | - | **2.3×** · -48% RSS |
| WebP q90 2048² → WebP q85 1024² | **77.9 ms** · **37.2 MiB** (107.1 KiB, 41.57 dB Y) | 152.0 ms · 73.0 MiB (107.2 KiB, 41.46 dB) | 157.3 ms · 104.5 MiB (105.8 KiB, 41.36 dB) | - | **2.0×** · -49% RSS |
| PNG 2048² → Lossless WebP 1024² (VP8L) | **55.0 ms** · **28.3 MiB** (1565 KiB) | 285.7 ms · 71.5 MiB (1536 KiB) | 295.9 ms · 139.1 MiB (1535 KiB) | - | **5.2×** · -60% RSS |
| PNG 1024² → 256-color GIF 512² | **28.2 ms** · **17.5 MiB** (120.7 KiB, 37.05 dB Y) | 137.2 ms · 53.5 MiB (152.6 KiB, 35.93 dB) | 63.7 ms · 33.0 MiB (133.9 KiB, 33.56 dB) | - | **4.9×** · -67% RSS |
| Layered Vector SVG → PNG 2048² (216 paths, 73 grads) | **56.9 ms** · **33.5 MiB** (1763 KiB) | 210.5 ms · 45.9 MiB (1951 KiB) | 1383.2 ms · 222.0 MiB (828 KiB*) | - | **3.7×** · -27% RSS |

### DSLR Corpus and Methodology Caveats

On real DSLR photography (`--corpus public`, using *Yosemite Tunnel View* by David Iliff, CC BY-SA 3.0 / GFDL via Wikimedia Commons), `heme` again places 12/12 on wall-clock time and 12/12 on OS peak RSS. On the matched 1/8 DCT shrink-on-load Yosemite thumbnail (`4000×3000 → 400×300`, q85, 4:2:0), `heme` runs in **28.3 ms** at **15.0 MiB** peak RSS (33.8 KiB output), compared to matched ImageMagick at 41.5 ms / 15.3 MiB (36.9 KiB), `sips` at 55.9 ms / 21.0 MiB, and `vipsthumbnail` at 82.9 ms / 35.9 MiB.

This is a custom 12-workload suite, not upstream `libvips/vips-bench`. The 5000² crop-resize-sharpen workloads use Lanczos3 resampling and an unsharp mask rather than upstream `vips-bench`'s bilinear shrink and integer 3×3 convolution. Sharpening follows each engine's native operator (`heme` linear RGB 7-tap unsharp, ImageMagick encoded sRGB unsharp, `libvips` selective Lab lightness sharpen).

`heme` resizes in linear light by default while `libvips` and ImageMagick resize in encoded sRGB, so PSNR rankings flip depending on the reference space. On Yosemite `PNG → WebP q85`, `heme` scores 40.40 dB vs `libvips` 37.15 dB against a linear-light Lanczos3 reference, and 37.67 dB vs 39.30 dB against an sRGB reference. On matched 4:2:0 synthetic JPEG, `libvips` (`mozjpeg 4.1.5`) produces smaller files (3.73 vs 4.53 MB baseline; 3.46 vs 4.16 MB progressive); on Yosemite progressive JPEG, `heme` writes smaller output (6.01 vs 6.25 MB) and runs 2.52× faster.

`*` On the SVG workload, `heme` matches `librsvg` (`libvips`) at 43.66 dB RGB PSNR and 0.9989 SSIM. ImageMagick's built-in `MSVG` renderer diverged on this scene at 9.15 dB (14k unique colors vs 82k–87k), producing the 828 KiB file. Unsupported SVG elements (`<clipPath>`, `<use>`, `<mask>`, `<filter>`, `<pattern>`, `<image>`) fail explicitly with `UnsupportedFormat`; `<text>` is omitted.

### Raw Codecs vs Blood `pkg/image`

Measured on the 2048² Yosemite crop against Blood's first-party `pkg/image` (`image 0.1.0`):

| Operation (Yosemite 2048²) | `heme.codecs` | `pkg/image 0.1.0` | Speedup |
|---|---:|---:|---:|
| JPEG decode | **5.26 ms** | 7.07 ms | **1.34×** |
| JPEG encode (4:2:0, q85) | **5.56 ms** | 7.78 ms | **1.40×** |
| PNG encode (level 1) | **6.21 ms** (7.02 MB) | 11.98 ms (7.47 MB) | **1.93×** |
| PNG encode (level 6) | 36.75 ms (6.79 MB) | - | - |
| WebP VP8 decode | **40.97 ms** | 51.35 ms | **1.25×** |
| WebP VP8L lossless encode | **12.11 ms** (5.67 MB) | 19.27 ms (5.95 MB) | **1.59×** |

### HTTP Server Throughput (`heme serve`)

Under 8 concurrent clients (`c=8`) on Apple M4 serving the 4000×3000 Yosemite JPEG, `heme serve` sustains 40.0 req/s (`p50 = 197 ms`) on live `4000×3000 → 400×300` transforms and 1,061.5 req/s (`p50 = 7.50 ms`) on `If-None-Match` HTTP 304 ETag hits, holding 17.3 MiB live RSS across 520 requests.

### Reproducing Benchmarks

```sh
BLOOD_CPU=native blood build heme.cli.main --opt 3 --lto thin -o /tmp/heme
PKG_CONFIG_PATH="/opt/homebrew/opt/libarchive/lib/pkgconfig:/opt/homebrew/lib/pkgconfig:$PKG_CONFIG_PATH" \
  clang -O3 bench/vips_driver.c $(pkg-config --cflags --libs vips) -o /tmp/vips-driver
python3 bench/compare.py --heme /tmp/heme --vips-driver /tmp/vips-driver --runs 5
python3 bench/compare.py --heme /tmp/heme --vips-driver /tmp/vips-driver --runs 3 --corpus public --fixtures /tmp/heme-public-corpus
```

## Architecture

Pipelines compile into an arena-indexed lazy DAG (`heme.core.Pipeline`, including diamond graphs) rather than executing eagerly per stage. At sink evaluation, a parallel pull scheduler (`par_for_chunks_mut`) requests output strips or tiles, propagates required spatial halos (`TileRect` / `Halo`) upstream, and streams directly from decoder to encoder without materializing full-frame intermediates unless an operator requires global bounds (such as `trim`, `normalize`, or 90° rotation).

### Packages

| Package | Path | Role |
|---|---|---|
| `heme.core` | `pkg/core/` | `PixelFormat` (`U8`/`U16`/`F32`), `ColorSpace`, `TileRect`/`Halo`, `BorderMode`, flat-slice `TileBuffer`, arena-indexed lazy `Pipeline` DAG, parallel `par_for_chunks_mut` strip/tile scheduler |
| `heme.ops` | `pkg/ops/` | ~40 `sharp`-parity streaming operators: linear-light separable resize (`BoxShrink`, `Lanczos3`, `Lanczos2`, `Mitchell`, `Bicubic`, `Bilinear`, `Box`, `Nearest`), crop, extend, flip/flop, 90° and affine rotate, trim, Gaussian blur (`blur_linear`), unsharp mask, 20 Porter-Duff and photo blend modes, levels/gamma/modulate/grayscale/threshold/negate/normalize, EXIF auto-orient, ICC v2/v4 (sRGB / Display-P3 / AdobeRGB) and CMYK→sRGB, plus 22 `pkg/verify` differential seam properties |
| `heme.codecs` | `pkg/codecs/` | 8 pure-Blood image codecs (PNG, JPEG, WebP, GIF, TIFF, SVG, QOI, BMP) with streaming readers/writers |
| `heme.cli` | `pkg/cli/` | `heme` CLI (`info`, `convert`, `resize`, `pipeline`, `bench`, `serve`), batch processing, automatic JPEG DCT shrink-on-load, and `imgproxy`-style HTTP CDN via Blood's `pkg/http` |
| `heme.wasm` | `pkg/wasm/` | 674 KiB `wasm32-unknown-unknown` `--emit cdylib` module (zero host imports), PSNR/SSIM telemetry, zero-dependency ES module bridge (`pkg/wasm/web/heme-wasm.js`) |
| `heme.workbench` | `pkg/workbench/` | Split-wipe visual pipeline workbench (`pkg/ui` native desktop binary, `--headless-render`, and browser Wasm playground in `pkg/workbench/web/`) |
| `heme.bench` | `pkg/bench/` | 5000×5000 `vips-bench` JPEG/TIFF suite, JPEG DCT shrink-on-load benchmarks, codec/operator matrices, `blood bench` microbenchmarks |

### Codecs (`pkg/codecs/`)

| Format | Implementation |
|---|---|
| PNG | Streaming `Fd` reader via incremental RFC 1950/1951 zlib inflater; parallel SIMD `PngStreamWriter` / `ZlibWriter`; Adam7, 1/2/4/8/16-bit, palette/`tRNS`, `iCCP`/`eXIf` |
| JPEG | Streaming MCU-row reader; parallel `DRI` strip writer; ITU-T T.81 progressive `SOF2` with 2-pass optimal Huffman; 1/2, 1/4, and 1/8 DCT shrink-on-load; EXIF/ICC |
| WebP | VP8 lossy with 4×4 RDO; VP8L lossless (adaptive predictors, LZ77, canonical Huffman); `ALPH` chunk |
| GIF | Variance-weighted quantization with Lloyd refinement; O(1)-reset hash LZW; animated frames |
| TIFF | Streaming `pread` scanline reader and strip writer; `II`/`MM` byte order, strips/tiles, LZW/Deflate/PackBits, `Predictor=2`, 8/16-bit |
| SVG | Parallel antialiased SVG 1.1 rasterizer supporting paths, cubic/quadratic Beziers, arcs, linear/radial gradients, and transforms |
| QOI / BMP | Pure-Blood readers and writers |

## Building and Testing

```sh
# Fetch locked packages, typecheck, run all 284 release tests (including 100k+ pkg/verify seam trials), and lint
blood pkg fetch && blood check && blood test --release && blood lint

# Build and run the native Split-Wipe Workbench (or render a headless frame)
BLOOD_CPU=native blood build heme.workbench.main --opt 3 -o ./heme-workbench
./heme-workbench
./heme-workbench --headless-render frame.png

# Build the 674 KiB Wasm module (requires wasm-ld / BLOOD_WASM_LD) and serve the browser playground
blood build heme.wasm --target wasm32-unknown-unknown --emit cdylib --opt 3 -o pkg/workbench/web/heme.wasm
python3 -m http.server 8000
# Open http://localhost:8000/pkg/workbench/web/
```

All 7 workspace packages compile with zero `std.Unsafe`, zero C sources, and 0 `blood lint` findings. `284/284` tests pass in `--release` mode, including 22 `pkg/verify` differential tile-seam and boundary properties (100,480 trials per run; 1.88M trials in the release sweep; ThreadSanitizer clean).

Decoders have been fuzzed against 540M+ malformed inputs across PNG, JPEG, QOI, BMP, and EXIF plus 525k inputs across WebP, GIF, and TIFF with 0 traps. Codec interoperability is verified byte-exact against `libpng` (624/624), `libwebp` (3,000/3,000), `libtiff`, and Pillow, and within ±3 against `libjpeg-turbo` (702/702 across 1/2, 1/4, and 1/8 DCT shrink-on-load).

See [CONVENTIONS.md](CONVENTIONS.md) for Blood `v0.0.23` conventions and development workflow.

## License

[MIT](LICENSE)
