<img src="assets/icon.svg" width="64" height="64" alt="">

# Heme

A clean-room, **zero-`unsafe`**, **zero-GC**, **zero-C-dependency** demand-driven streaming image processing engine, CLI (`heme`), `imgproxy`-style HTTP CDN server (`heme serve`), WebAssembly library (`heme.wasm`), and dark crimson/obsidian Split-Wipe Workbench — written in **Blood** (`blood 0.0.23`).

![Heme Dark Crimson/Obsidian Split-Wipe Workbench](assets/workbench-hero.png)

---

## Architecture & Packages

| Package | Path | Responsibility |
|---|---|---|
| `heme.core` | `pkg/core/` | `PixelFormat` (`U8`/`U16`/`F32`), `ColorSpace`, `TileRect`/`Halo`, `BorderMode`, flat-slice `TileBuffer`, arena-indexed lazy `Pipeline` DAG (supports diamond graphs), and parallel `par_for_chunks_mut` strip/tile pull scheduler |
| `heme.ops` | `pkg/ops/` | ~40 `sharp`-parity streaming ops: linear-light separable resize (`BoxShrink` + `Lanczos3`/`Lanczos2`/`Mitchell`/`Bicubic`/`Bilinear`/`Box`/`Nearest`), crop, extend, flip/flop, 90° & affine rotate, trim, Gaussian blur (`blur_linear`), unsharp mask, 20 Porter-Duff & photo blend modes, levels/gamma/modulate/grayscale/threshold/negate/normalize, EXIF auto-orient, ICC v2/v4 (sRGB / Display-P3 / AdobeRGB) & CMYK→sRGB + 22 `pkg/verify` differential seam proof properties |
| `heme.codecs` | `pkg/codecs/` | 8 pure-Blood codecs with zero C: **PNG** (streaming `Fd` reader via incremental RFC 1950/1951 zlib inflater + streaming parallel SIMD `PngStreamWriter` / `ZlibWriter`, Adam7, 1/2/4/8/16-bit, palette/`tRNS`, `iCCP`/`eXIf`), **JPEG** (streaming MCU-row reader + parallel `DRI` strip writer + true ITU-T T.81 progressive `SOF2` with 2-pass optimal Huffman + **1/2, 1/4, 1/8 DCT shrink-on-load** + EXIF/ICC), **WebP** (VP8 lossy with 4×4 RDO + VP8L lossless adaptive predictors/LZ77/canonical Huffman + `ALPH`), **GIF** (variance-weighted quantization + Lloyd refinement + O(1)-reset hash LZW + animated), **TIFF** (streaming `pread` scanline reader + strip writer, II/MM, strips/tiles, LZW/Deflate/PackBits, Predictor=2, 8/16-bit), **SVG** (pure-Blood parallel antialiased SVG 1.1 rasterizer with paths/beziers/arcs/gradients/transforms), **QOI**, and **BMP** |
| `heme.cli` | `pkg/cli/` | Single-binary `heme` CLI (`info`, `convert`, `resize`, `pipeline`, `bench`, `serve`) with batch processing, automatic JPEG DCT shrink-on-load, and `imgproxy`-style HTTP CDN via Blood's `pkg/http` |
| `heme.wasm` | `pkg/wasm/` | Compact **674 KiB** pure-Blood `wasm32-unknown-unknown` `--emit cdylib` module (zero host imports) + PSNR/SSIM telemetry + zero-dep ES module bridge (`pkg/wasm/web/heme-wasm.js`) |
| `heme.workbench` | `pkg/workbench/` | Dark crimson/obsidian Live Pipeline & Split-Wipe Workbench (`pkg/ui` native desktop app + `--headless-render` + self-contained Wasm browser playground in `pkg/workbench/web/`) |
| `heme.bench` | `pkg/bench/` | Official 5000×5000 `vips-bench` JPEG/TIFF suite, JPEG DCT shrink-on-load benchmarks, codec/op matrices, and `blood bench` microbenchmarks |

---

## Quick Start

Ensure Blood `0.0.23` is on your `PATH` (`export PATH="$HOME/.blood/bin:$PATH"`):

```sh
# Typecheck, run all 284 release tests (including 100k+ pkg/verify seam trials), and lint
blood check && blood test --release && blood lint

# Build the release `heme` CLI binary
BLOOD_CPU=native blood build heme.cli.main --opt 3 -o ./heme

# Inspect, resize, chain pipelines, or batch-process directories
./heme info photo.jpg --json
./heme resize photo.jpg thumb.webp --width 800 --kernel lanczos3 --quality 85
./heme pipeline in.jpg out.png --ops "orient,crop:100,100,2000,2000,resize:1024x1024,sharpen:1.0:0.8"

# Start the imgproxy-style HTTP image CDN server
./heme serve --root ./public --port 8080
# e.g. GET http://127.0.0.1:8080/rs:fit:800:600/blur:1.5/q:85/f:webp/plain/photo.jpg

# Build & launch the native Split-Wipe Workbench (or render a headless frame)
BLOOD_CPU=native blood build heme.workbench.main --opt 3 -o ./heme-workbench
./heme-workbench
./heme-workbench --headless-render frame.png

# Build the 674 KiB Wasm target (requires wasm-ld / BLOOD_WASM_LD) and open the browser playground
blood build heme.wasm --target wasm32-unknown-unknown --emit cdylib --opt 3 -o pkg/workbench/web/heme.wasm
python3 -m http.server 8000
# Open http://localhost:8000/pkg/workbench/web/
```

---

## Fair Competitor Benchmarks — 12 Matched Workloads (Apple M4 Mac Mini)

Measured via [`bench/compare.py`](bench/compare.py) against Homebrew **`libvips 8.19.0`** (compiled native C streaming driver `bench/vips_driver.c` with `VIPS_ACCESS_SEQUENTIAL`, linking `mozjpeg 4.1.5`, `libpng`, `libwebp`, `cgif`, `librsvg`), **`ImageMagick 7.1.2-38`** (`magick` linking `libjpeg-turbo 3.2.2`, with matched `-define jpeg:size=400x300` and `-sampling-factor 4:2:0`), and Apple **`sips`**. Every workload uses fresh OS processes, identical on-disk fixtures, 1 warmup + interleaved timed runs, external wall-clock timing, OS `/usr/bin/time -l` Peak RSS, and untimed NumPy BT.601 Luma/RGB PSNR & 8×8 SSIM on the 5 lossy/quantized rows:

| Workload (Synthetic Fractal Corpus, 3–5 runs) | **`heme` (Pure Blood)** | `libvips 8.19` (C) | `ImageMagick 7.1` | Apple `sips` |
|---|---:|---:|---:|---:|
| **Custom 5000² TIFF** (crop→0.9× Lanczos3→sharpen) | **160.7 ms · 44.0 MiB** | 268.3 ms · 65.2 MiB | 1593.4 ms · 798.6 MiB | — |
| **Custom 5000² JPEG** (q90, matched 4:2:0) | **226.9 ms · 66.4 MiB** (4535 KiB) | 342.9 ms · 72.2 MiB (**3732 KiB**) | 1748.3 ms · 850.1 MiB (4427 KiB) | — |
| **CDN JPEG Thumb 4000×3000→400×300** (q85, matched 1/8 4:2:0) | **24.7 ms · 13.8 MiB** (22.2 KiB) | 78.3 ms · 34.4 MiB (22.7 KiB) | 36.8 ms · 14.1 MiB (**21.4 KiB**) | 50.7 ms · 18.3 MiB |
| **PNG Resize 2048²→1024²** (comp=6) | **53.6 ms · 26.8 MiB** (**1573 KiB**) | 113.4 ms · 36.4 MiB (2769 KiB) | 235.5 ms · 105.5 MiB (1575 KiB) | 95.5 ms · 46.3 MiB |
| **PNG→WebP Lossy Resize 2048²→1024²** (q85) | **72.4 ms · 28.8 MiB** (**115.1 KiB**, **41.16 dB Y**) | 142.2 ms · 40.0 MiB (116.2 KiB, 40.98 dB) | 150.7 ms · 101.3 MiB (116.4 KiB, 41.05 dB) | — |
| **TIFF 2048² Rotate90 → GaussBlur σ=2.0** | **28.5 ms · 22.6 MiB** | 60.9 ms · 41.3 MiB | 1797.9 ms · 107.4 MiB | — |
| **Custom 5000² PNG** (stream R+W, comp=6) | **513.3 ms · 39.2 MiB** (34.0 MB) | 1157.9 ms · 75.3 MiB (49.0 MB) | 3535.3 ms · 796.9 MiB (**33.9 MB**) | — |
| **Custom 5000² Progressive JPEG** (`SOF2`, q90, matched 4:2:0) | **231.6 ms · 93.6 MiB** (4165 KiB) | 524.9 ms · 179.2 MiB (**3458 KiB**) | 1876.5 ms · 850.2 MiB (4252 KiB) | — |
| **WebP q90 2048² → WebP q85 1024²** | **77.9 ms · 37.2 MiB** (107.1 KiB, **41.57 dB Y**) | 152.0 ms · 73.0 MiB (107.2 KiB, 41.46 dB) | 157.3 ms · 104.5 MiB (**105.8 KiB**, 41.36 dB) | — |
| **PNG 2048² → Lossless WebP 1024²** (VP8L) | **55.0 ms · 28.3 MiB** (1565 KiB) | 285.7 ms · 71.5 MiB (1536 KiB) | 295.9 ms · 139.1 MiB (**1535 KiB**) | — |
| **PNG 1024² → 256-color GIF 512²** | **28.2 ms · 17.5 MiB** (**120.7 KiB**, **37.05 dB Y**) | 137.2 ms · 53.5 MiB (152.6 KiB, 35.93 dB) | 63.7 ms · 33.0 MiB (133.9 KiB, 33.56 dB) | — |
| **Layered Vector SVG → PNG 2048²** (216 paths, 73 grads) | **56.9 ms · 33.5 MiB** (1763 KiB) | 210.5 ms · 45.9 MiB (1951 KiB) | 1383.2 ms · 222.0 MiB (828 KiB*) | — |

**Methodology & honest trade-offs:**
- **Wins vs trade-offs:** Across both the synthetic corpus and real DSLR photography (`--corpus public`, Yosemite Tunnel View by David Iliff, CC BY-SA 3.0 / GFDL via Wikimedia Commons), `heme` wins **12/12 on wall-clock latency** and **12/12 on OS Peak RSS** (matched 1/8 Yosemite thumbnail: **28.3 ms / 15.0 MiB / 33.8 KiB** vs matched ImageMagick `41.5 ms / 15.3 MiB / 36.9 KiB`, `sips` `55.9 ms / 21.0 MiB`, and `vipsthumbnail` `82.9 ms / 35.9 MiB`).
- **Custom vs upstream `vips-bench`:** The 5000² pipelines above use Lanczos3 resize + unsharp mask rather than upstream `libvips/vips-bench`'s bilinear shrink + integer 3×3 convolution. Sharpening also differs by engine convention (Heme linear RGB 7-tap unsharp, ImageMagick encoded sRGB unsharp, `libvips` selective Lab lightness sharpen).
- **Color space & codec quality:** Heme resizes in linear light while `libvips`/`ImageMagick` default to sRGB, so PSNR against an sRGB vs linear reference flips on natural photography (on Yosemite `PNG→WebP q85`, Heme scores `40.40 dB` vs `libvips` `37.15 dB` against a linear Lanczos3 reference, and `37.67` vs `39.30 dB` against sRGB). On matched 4:2:0 synthetic JPEG, `libvips` (`mozjpeg`) produces smaller files (`3.73` vs `4.53 MB` baseline; `3.46` vs `4.16 MB` progressive); on Yosemite progressive JPEG, Heme is smaller (`6.01` vs `6.25 MB`) and 2.52× faster.
- **\*SVG note:** Heme matches `librsvg` (`libvips`) at **43.66 dB RGB PSNR / 0.9989 SSIM**; ImageMagick's built-in `MSVG` renderer diverged at 9.15 dB (14k vs 82k–87k colors), explaining its 828 KiB file. Unsupported SVG features (`<clipPath>`, `<use>`, `<mask>`, `<filter>`, `<pattern>`, `<image>`) fail explicitly with `UnsupportedFormat`; `<text>` is omitted.
- **HTTP CDN server (`heme serve`, Apple M4, 8 concurrent clients on Yosemite 4000×3000 JPEG):** **40.0 req/s** live `4000×3000 → 400×300` transforms (`p50=197 ms`), **1,061.5 req/s** on `If-None-Match` HTTP 304 ETag short-circuits (`p50=7.50 ms`), **17.3 MiB** live RSS across 520 requests.
- **Raw codec face-off vs Blood's first-party `pkg/image` (`image 0.1.0`, Yosemite 2048²):** Heme beats `pkg/image` on JPEG decode (`5.26` vs `7.07 ms`), JPEG 4:2:0 q85 encode (`5.56` vs `7.78 ms`), PNG encode at level 1 (`6.21 ms` / `7.02 MB` vs `11.98 ms` / `7.47 MB`; level 6 is `36.75 ms` / `6.79 MB`), WebP VP8 decode (`40.97` vs `51.35 ms`), and WebP VP8L lossless encode (`12.11 ms` / `5.67 MB` vs `19.27 ms` / `5.95 MB`).

Reproduce on your own machine (synthetic or real photography):
```sh
BLOOD_CPU=native blood build heme.cli.main --opt 3 --lto thin -o /tmp/heme
PKG_CONFIG_PATH="/opt/homebrew/opt/libarchive/lib/pkgconfig:/opt/homebrew/lib/pkgconfig:$PKG_CONFIG_PATH" \
  clang -O3 bench/vips_driver.c $(pkg-config --cflags --libs vips) -o /tmp/vips-driver
python3 bench/compare.py --heme /tmp/heme --vips-driver /tmp/vips-driver --runs 5
python3 bench/compare.py --heme /tmp/heme --vips-driver /tmp/vips-driver --runs 3 --corpus public --fixtures /tmp/heme-public-corpus
```

---

## Verification Highlights
- **Zero `unsafe`**, **zero C sources**, **zero lint findings** across all 7 workspace packages.
- **284/284 workspace tests passing** in release mode, including **22 `pkg/verify` differential seam & boundary properties** (100,480 trials/run; 1.88M trials in release sweep; ThreadSanitizer clean).
- **Adversarial codec verification:** 540M+ hostile inputs fuzzed across PNG/JPEG/QOI/BMP/EXIF + 525k across WebP/GIF/TIFF with **0 traps**; byte-exact interop verified against `libpng` (624/624), `libwebp` (3,000/3,000), `libjpeg-turbo` (702/702 within ±3 across 1/2, 1/4, 1/8 DCT shrink-on-load), `libtiff`, and Pillow.

See [CONVENTIONS.md](CONVENTIONS.md) for Blood `v0.0.23` idioms and workflow guidelines. Licensed under the [MIT License](LICENSE).
