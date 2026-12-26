<img src="assets/icon.svg" width="64" height="64" alt="">

# Heme

A clean-room, **zero-`unsafe`**, **zero-GC**, **zero-C-dependency** demand-driven streaming image processing engine, CLI (`heme`), `imgproxy`-style HTTP CDN server (`heme serve`), WebAssembly library (`heme.wasm`), and dark crimson/obsidian Split-Wipe Workbench — written in **Blood** (`blood 0.0.23`).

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
# Typecheck, run all 264 release tests (including 100k+ pkg/verify seam trials), and lint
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

## Fair Competitor Benchmarks — 12 Workloads (Apple M4 Mac Mini)

Measured via [`bench/compare.py`](bench/compare.py) against Homebrew **`libvips 8.19.0`** (compiled native C streaming driver `bench/vips_driver.c` with `VIPS_ACCESS_SEQUENTIAL`, `vipsthumbnail`, `librsvg`, `cgif`, `libwebp`, `libjpeg-turbo`, `libpng`), **`ImageMagick 7.1.2-38`** (`magick` with fair `-define jpeg:size=...`), and Apple **`sips`**. Every workload uses identical on-disk fixtures, 1 warmup + 5 interleaved round-robin runs, external wall-clock timing, OS `/usr/bin/time -l` Peak RSS, and untimed NumPy BT.601 Luma/RGB PSNR & 8×8 SSIM quality checks:

| Workload | **`heme` (Pure Blood)** | `libvips 8.19` (C) | `ImageMagick 7.1` | Apple `sips` |
|---|---:|---:|---:|---:|
| **vips-bench TIFF 5000²** (crop→0.9× Lanczos3→sharpen) | **154.9 ms · 43.8 MiB** | 268.6 ms · 65.1 MiB | 1591.0 ms · 798.6 MiB | — |
| **vips-bench JPEG 5000²** (q90) | **258.1 ms · 66.1 MiB** (4530 KiB) | 346.1 ms · 72.3 MiB (5836 KiB) | 1815.3 ms · 903.5 MiB (6988 KiB) | — |
| **CDN JPEG Thumb 4000×3000→400×300** (q85) | **38.2 ms · 16.7 MiB** (22.2 KiB) | 80.3 ms · 34.3 MiB (22.7 KiB) | 44.4 ms · 23.0 MiB (34.6 KiB) | 52.7 ms · 18.3 MiB |
| **PNG Resize 2048²→1024²** (comp=6) | **54.0 ms · 26.1 MiB** (1573 KiB) | 113.3 ms · 36.4 MiB (2769 KiB) | 240.0 ms · 105.5 MiB (1575 KiB) | 96.1 ms · 46.3 MiB |
| **PNG→WebP Lossy Resize 2048²→1024²** (q85) | **73.7 ms · 28.8 MiB** (115.1 KiB, **41.16 dB Y**) | 142.3 ms · 40.0 MiB (116.2 KiB, 40.98 dB) | 151.6 ms · 101.3 MiB (116.4 KiB, 41.05 dB) | — |
| **Pure Compute TIFF 2048²** (Rot90→Blur σ=2) | **26.9 ms · 22.3 MiB** | 61.7 ms · 41.3 MiB | 1801.1 ms · 107.3 MiB | — |
| **vips-bench PNG 5000²→4320²** (stream R+W, comp=6) | **520.3 ms · 39.0 MiB** (34.0 MB) | 1158.2 ms · 74.0 MiB (49.0 MB) | 3556.2 ms · 796.9 MiB (33.9 MB) | — |
| **Progressive JPEG 5000²→4320²** (`SOF2`, q90) | **267.5 ms · 93.6 MiB** (4160 KiB) | 633.6 ms · 286.0 MiB (5397 KiB) | 2005.9 ms · 903.5 MiB (6750 KiB) | — |
| **WebP q90 2048² → WebP q85 1024²** | **132.4 ms · 36.0 MiB** (107.1 KiB, **41.57 dB Y**) | 153.2 ms · 73.1 MiB (107.2 KiB, 41.46 dB) | 159.5 ms · 104.5 MiB (105.8 KiB, 41.36 dB) | — |
| **PNG 2048² → Lossless WebP 1024²** (VP8L) | **61.2 ms · 28.5 MiB** (1565 KiB) | 287.0 ms · 71.5 MiB (1536 KiB) | 296.0 ms · 139.1 MiB (1535 KiB) | — |
| **PNG 1024² → 256-color GIF 512²** | **28.3 ms · 16.5 MiB** (120.7 KiB, **37.05 dB Y**) | 136.9 ms · 53.4 MiB (152.6 KiB, 35.93 dB) | 62.7 ms · 33.0 MiB (133.9 KiB, 33.56 dB) | — |
| **Layered Vector SVG → PNG 2048²** (216 paths, 73 grads) | **57.8 ms · 33.4 MiB** (1763 KiB) | 211.3 ms · 45.6 MiB (1951 KiB) | 1387.4 ms · 222.0 MiB (828 KiB) | — |

**Honest notes & public photography (`--corpus public`):**
- `heme` sweeps **12/12 workloads on wall-clock latency** and **12/12 on OS Peak RSS** on **both** the synthetic suite above and real public-domain DSLR photography (`--corpus public`, 6000×3916 Yosemite Tunnel View).
- On the default suite, `heme` also wins quality (Luma PSNR, RGB PSNR, SSIM) and size on WebP q85, WebP→WebP, and GIF, and beats `libvips` on JPEG Y PSNR/SSIM/size. On real smooth-sky Yosemite photography, `libwebp` edges Heme on WebP q85 PSNR/size (`39.3 vs 37.7 dB`, `247 vs 270 KiB`) and `libvips`/`cgif` edges Heme on GIF PSNR (`45.9 vs 41.8 dB`) while Heme stays 1.8×–3.5× faster with 29%–57% less RAM.
- SVG text rendering (`<text>`), Adam7 interlaced PNG streaming, and video-derived codecs (AVIF/HEIF) remain out of scope.

Reproduce on your own machine (synthetic or real public photography):
```sh
BLOOD_CPU=native blood build heme.cli.main --opt 3 --lto thin -o /tmp/heme
clang -O3 bench/vips_driver.c $(pkg-config --cflags --libs vips) -o /tmp/vips-driver
python3 bench/compare.py --heme /tmp/heme --vips-driver /tmp/vips-driver --runs 5
python3 bench/compare.py --heme /tmp/heme --vips-driver /tmp/vips-driver --runs 3 --corpus public --fixtures /tmp/heme-public-corpus
```

---

## Verification Highlights
- **Zero `unsafe`**, **zero C sources**, **zero lint findings** across all 7 workspace packages.
- **264/264 workspace tests passing** in release mode, including **22 `pkg/verify` differential seam & boundary properties** (100,480 trials/run; 1.88M trials in release sweep; ThreadSanitizer clean).
- **Adversarial codec verification:** 540M+ hostile inputs fuzzed across PNG/JPEG/QOI/BMP/EXIF + 525k across WebP/GIF/TIFF with **0 traps**; byte-exact interop verified against `libpng` (624/624), `libwebp` (3,000/3,000), `libjpeg-turbo` (702/702 within ±3 across 1/2, 1/4, 1/8 DCT shrink-on-load), `libtiff`, and Pillow.

See [CONVENTIONS.md](CONVENTIONS.md) for Blood `v0.0.23` idioms and workflow guidelines.
