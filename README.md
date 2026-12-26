<img src="assets/icon.svg" width="64" height="64" alt="">

# Heme

A clean-room, **zero-`unsafe`**, **zero-GC**, **zero-C-dependency** demand-driven streaming image processing engine, CLI (`heme`), `imgproxy`-style HTTP CDN server (`heme serve`), WebAssembly library (`heme.wasm`), and dark crimson/obsidian Split-Wipe Workbench — written in **Blood** (`blood 0.0.23`).

---

## Architecture & Packages

| Package | Path | Responsibility |
|---|---|---|
| `heme.core` | `pkg/core/` | `PixelFormat` (`U8`/`U16`/`F32`), `ColorSpace`, `TileRect`/`Halo`, `BorderMode`, flat-slice `TileBuffer`, arena-indexed lazy `Pipeline` DAG (supports diamond graphs), and parallel `par_for_chunks_mut` strip/tile pull scheduler |
| `heme.ops` | `pkg/ops/` | ~40 `sharp`-parity streaming ops: linear-light separable resize (`BoxShrink` + `Lanczos3`/`Lanczos2`/`Mitchell`/`Bicubic`/`Bilinear`/`Box`/`Nearest`), crop, extend, flip/flop, 90° & affine rotate, trim, Gaussian blur (`blur_linear`), unsharp mask, 20 Porter-Duff & photo blend modes, levels/gamma/modulate/grayscale/threshold/negate/normalize, EXIF auto-orient, ICC v2/v4 (sRGB / Display-P3 / AdobeRGB) & CMYK→sRGB + 22 `pkg/verify` differential seam proof properties |
| `heme.codecs` | `pkg/codecs/` | 7 pure-Blood codecs with zero C: **PNG** (Adam7, 1/2/4/8/16-bit, palette/`tRNS`, `iCCP`/`eXIf` via `std.compress.deflate` + hardware `std.hash.crc32`), **JPEG** (baseline + progressive + **1/2, 1/4, 1/8 DCT shrink-on-load** inside IDCT + EXIF/ICC), **WebP** (VP8L lossless + VP8 lossy intra-frame + `ALPH`), **GIF** (LZW + animated + median-cut quantization/dithering), **TIFF** (II/MM, strips/tiles, LZW/Deflate/PackBits, Predictor=2, 8/16-bit), **QOI**, and **BMP** |
| `heme.cli` | `pkg/cli/` | Single-binary `heme` CLI (`info`, `convert`, `resize`, `pipeline`, `bench`, `serve`) with batch processing, automatic JPEG DCT shrink-on-load, and `imgproxy`-style HTTP CDN via Blood's `pkg/http` |
| `heme.wasm` | `pkg/wasm/` | Compact **674 KiB** pure-Blood `wasm32-unknown-unknown` `--emit cdylib` module (zero host imports) + PSNR/SSIM telemetry + zero-dep ES module bridge (`pkg/wasm/web/heme-wasm.js`) |
| `heme.workbench` | `pkg/workbench/` | Dark crimson/obsidian Live Pipeline & Split-Wipe Workbench (`pkg/ui` native desktop app + `--headless-render` + self-contained Wasm browser playground in `pkg/workbench/web/`) |
| `heme.bench` | `pkg/bench/` | Official 5000×5000 `vips-bench` JPEG/TIFF suite, JPEG DCT shrink-on-load benchmarks, codec/op matrices, and `blood bench` microbenchmarks |

---

## Quick Start

Ensure Blood `0.0.23` is on your `PATH` (`export PATH="$HOME/.blood/bin:$PATH"`):

```sh
# Typecheck, run all 183 release tests (including 100k+ pkg/verify seam trials), and lint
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

## Fair Competitor Benchmarks (Apple M4 Mac Mini)

Measured via [`bench/compare.py`](bench/compare.py) against Homebrew **`libvips 8.19.0`** (compiled native C streaming driver `bench/vips_driver.c` with `VIPS_ACCESS_SEQUENTIAL` + `vipsthumbnail`), **`ImageMagick 7.1.2-38`** (`magick` with fair `-define jpeg:size=...` shrink-on-load), and Apple **`sips`**. Every workload uses identical high-entropy on-disk fixtures, 1 warmup + 5 interleaved round-robin runs, external wall-clock timing, and OS `/usr/bin/time -l` Peak RSS:

| Workload | `heme` (Before) | **`heme` (Current)** | `libvips 8.19` (C) | `ImageMagick 7.1` | Apple `sips` |
|---|---:|---:|---:|---:|---:|
| **vips-bench TIFF 5000²** (crop→0.9× Lanczos3→sharpen) | 521.6 ms · 422 MiB | **163.9 ms** · 155.5 MiB | 270.3 ms · **65.1 MiB** | 1576.3 ms · 798.6 MiB | — |
| **vips-bench JPEG 5000²** (crop→0.9× Lanczos3→sharpen, q90) | 1445.7 ms · 381 MiB | **437.4 ms** · 216.4 MiB | **344.4 ms** · **72.2 MiB** | 1839.7 ms · 903.5 MiB | — |
| **CDN JPEG Thumb 4000×3000→400×300** (shrink-on-load, q85) | 130.2 ms · 13.5 MiB | **40.4 ms · 12.3 MiB** | 80.2 ms · 34.5 MiB | 44.9 ms · 23.0 MiB | 53.1 ms · 18.3 MiB |
| **PNG Resize 2048²→1024²** (Lanczos3, level 6) | 117.9 ms · 126 MiB | **112.5 ms** · 83.8 MiB | 116.1 ms · **36.4 MiB** | 235.7 ms · 105.5 MiB | **96.5 ms** · 46.3 MiB |
| **PNG→WebP Lossy Resize 2048²→1024²** (q85) | 125.3 ms · 126 MiB | **119.1 ms** · 76.8 MiB | 142.6 ms · **40.1 MiB** | 151.9 ms · 101.3 MiB | — |
| **Pure Compute TIFF 2048²** (Rotate90→GaussBlur σ=2.0) | 92.6 ms · 110 MiB | **27.0 ms · 33.0 MiB** | 61.5 ms · 41.3 MiB | 1817.8 ms · 107.3 MiB | — |

**Honest notes:**
- `libvips` still wins on **5000² Peak RSS** (`65–72 MiB` vs `155–216 MiB`) because `libvips` streams TIFF/JPEG scanlines directly from disk without buffering full input/output rasters in RAM, and wins on **5000² JPEG latency** (`344 ms` vs `437 ms`) via hand-written ARM64 NEON assembly in `libjpeg-turbo`.
- `heme`'s PNG output is 43% smaller than `libvips` (`1584 KiB` vs `2769 KiB`), while `libwebp`'s full RD mode search yields smaller lossy WebP files (`116 KiB` vs `229 KiB`).

Reproduce on your own machine:
```sh
BLOOD_CPU=native blood build heme.cli.main --opt 3 -o /tmp/heme
clang -O3 bench/vips_driver.c $(pkg-config --cflags --libs vips) -o /tmp/vips-driver
python3 bench/compare.py --heme /tmp/heme --vips-driver /tmp/vips-driver --runs 5
```

---

## Verification Highlights
- **Zero `unsafe`**, **zero C sources**, **zero lint findings** across all 7 workspace packages.
- **183/183 workspace tests passing** in release mode, including **22 `pkg/verify` differential seam & boundary properties** (100,480 trials/run; 1.88M trials in release sweep; ThreadSanitizer clean).
- **Adversarial codec verification:** 540M+ hostile inputs fuzzed across PNG/JPEG/QOI/BMP/EXIF + 525k across WebP/GIF/TIFF with **0 traps**; byte-exact interop verified against `libpng` (624/624), `libwebp` (3,000/3,000), `libjpeg-turbo` (702/702 within ±3 across 1/2, 1/4, 1/8 DCT shrink-on-load), `libtiff`, and Pillow.

See [CONVENTIONS.md](CONVENTIONS.md) for Blood `v0.0.23` idioms and workflow guidelines.
