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

## Apple M4 Baseline Benchmarks (`vips-bench`)

Measured on Apple M4 Mac Mini (10 workers, 64-row strips, `--opt 3`, `BLOOD_CPU=native`), running the full `vips-bench` pipeline (**Decode → Crop 100px each edge → Linear-light Lanczos3 0.9× Resize → Unsharp Mask → Encode**):

| Workload | Baseline | Post-SIMD & Direct-Strip | Speedup | Throughput |
|---|---:|---:|---:|---:|
| 2048² TIFF | 446.14 ms | **66.12 ms** | **6.75×** | **41.83 MP/s** |
| 5000² TIFF (25 MP) | 3108.25 ms | **505.16 ms** | **6.15×** | **36.94 MP/s** |
| 2048² JPEG | 805.97 ms | **386.97 ms** | **2.08×** | **7.15 MP/s** |
| 5000² JPEG (25 MP) | 4973.65 ms | **2340.52 ms** | **2.13×** | **7.97 MP/s** |
| 5000² Peak RSS | 928.72 MiB | **520.05 MiB** | **-44% (-409 MiB)** | — |
| JPEG 1/8 DCT Shrink-on-Load (2048²) | — | **8.38× faster** than full decode + resize | **8.38×** | — |

Run benchmarks yourself via:
```sh
BLOOD_CPU=native blood build heme.bench.main --opt 3 -o ./heme-bench
./heme-bench --quick
./heme-bench --vips-bench
blood bench
```

---

## Verification Highlights
- **Zero `unsafe`**, **zero C sources**, **zero lint findings** across all 7 workspace packages.
- **183/183 workspace tests passing** in release mode, including **22 `pkg/verify` differential seam & boundary properties** (100,480 trials/run; 1.88M trials in release sweep; ThreadSanitizer clean).
- **Adversarial codec verification:** 540M+ hostile inputs fuzzed across PNG/JPEG/QOI/BMP/EXIF + 525k across WebP/GIF/TIFF with **0 traps**; byte-exact interop verified against `libpng` (624/624), `libwebp` (3,000/3,000), `libjpeg-turbo` (702/702 within ±3 across 1/2, 1/4, 1/8 DCT shrink-on-load), `libtiff`, and Pillow.

See [CONVENTIONS.md](CONVENTIONS.md) for Blood `v0.0.23` idioms and workflow guidelines.
