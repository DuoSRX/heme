<img src="assets/logo.png" width="96" height="96" alt="Heme">

# Heme

**A streaming image engine and fifteen built-in codecs in pure, safe Blood — zero C dependencies, zero `std.Unsafe`, no GC.**

Heme builds a demand-driven tile pipeline from decoder to encoder: AVIF/AV1 intra, JPEG XL, HEIC/HEVC intra, progressive trellis JPEG, PNG/PNG-8, animated WebP and GIF, TIFF, expanded SVG 1.1/2, ICO, TGA, PSD, camera RAW previews (`CR2`/`NEF`/`ARW`/`DNG`/`ORF`/`RW2`), QOI, and BMP, paired with ~45 linear-light & perceptual operators including attention/entropy SmartCrop, full ICC v2/v4 3D CLUT transforms, and pure-Blood TrueType text/watermarking with BiDi/Arabic shaping.

One codebase ships as a **~3 MiB self-contained CLI binary** (`heme`, ~1.5 MiB compressed, zero shared libraries — vs 60 transitive `.dylib`s / 34.3 MiB for Homebrew `libvips`), an `imgproxy`-style HTTP image server with bounded LRU cache (`heme serve`), a `libheme` C ABI with in-tree C, Node.js, Python, Rust, and Go bindings, a browser WebAssembly module (`heme.wasm`), and a desktop/web split-wipe visual workbench.

![Heme Workbench](assets/workbench-hero.png)

## Install

Download the self-contained executable (no Blood toolchain or shared libraries required — ~1.5 MiB compressed, single binary):

**macOS (Apple Silicon) & Linux:**

```sh
curl -fsSL https://xavier-perez.com/heme/install.sh | sh
```

**Windows (PowerShell):**

```powershell
irm https://xavier-perez.com/heme/install.ps1 | iex
```

Or grab prebuilt archives (`macos-arm64`, `linux-x86_64`, `linux-arm64`, `windows-x86_64`, `wasm32`) and `SHA256SUMS.txt` directly from [GitHub Releases](https://github.com/DuoSRX/heme/releases).

### Quick Start

Inspect metadata, image stats/ThumbHash/BlurHash, resize, convert formats, watermark, composite, run multi-stage pipelines, or batch-process directories (`info`, `stats`, `convert`, `resize`, `pipeline`, `composite`, `watermark`, `bench`, `serve`):

```sh
heme info photo.jpg --json
heme resize photo.jpg thumb.webp --width 800 --kernel lanczos3 --quality 85
heme resize photo.jpg card.avif --width 800 --height 800 --smartcrop attention --quality 65
heme convert photo.jpg web.jpg --quality 85 --trellis --deringing --progressive
heme pipeline in.jpg out.png --ops "orient,crop:100,100,2000,2000,resize:1024x1024,sharpen:1.0:0.8"
```

Run the HTTP image transform server:

```sh
heme serve --root ./public --port 8080
# GET http://127.0.0.1:8080/rs:fit:800:600/blur:1.5/q:85/f:webp/plain/photo.jpg
```

<details>
<summary>Build from source (requires <code>blood 0.0.23</code>)</summary>

```sh
export PATH="$HOME/.blood/bin:$PATH"
blood pkg fetch
BLOOD_CPU=native blood build heme.cli.main --opt 3 -o ./heme
```

</details>

## Benchmarks

Measured on an Apple M4 Mac Mini with [`bench/compare.py`](bench/compare.py) (fresh OS processes against identical on-disk fixtures, 1 warmup followed by 3 interleaved timed runs, `/usr/bin/time -l` peak RSS, plus untimed NumPy BT.601 Luma/RGB PSNR and 8×8 SSIM on lossy/quantized workloads).

Across all **17 workloads** on both the synthetic corpus and real DSLR photography, `heme` finishes first in wall-clock time on **17/17** (**1.7×–10.5× faster** than `libvips 8.19` on synthetic, median **3.5×**; **1.6×–13.5× faster** on Yosemite DSLR, median **3.4×**) and uses less peak RSS on **16/17** synthetic (median **45% lower**, up to **87% lower**) and **17/17** DSLR (median **44% lower**, up to **79% lower**):

- `libvips 8.19.0` (Homebrew, compiled C streaming driver [`bench/vips_driver.c`](bench/vips_driver.c) using `VIPS_ACCESS_SEQUENTIAL`, linking `mozjpeg 4.1.5`, `libpng`, `libwebp`, `libheif`/`libaom`, `libimagequant`, `cgif`, and `librsvg`)
- `ImageMagick 7.1.2-38` (`magick` linking `libjpeg-turbo 3.2.2`, configured with `-define jpeg:size=400x300` and `-sampling-factor 4:2:0` to match DCT shrink and chroma subsampling)
- Apple `sips`

### 17-Workload Suite (Apple M4, Synthetic Fractal Corpus)

| Workload | `heme` (`blood 0.0.23`) | `libvips 8.19` | `ImageMagick 7.1` | `sips` | vs `libvips` |
|---|---:|---:|---:|---:|---:|
| Custom 5000² TIFF (crop → 0.9× Lanczos3 → sharpen) | **78.2 ms** · **44.2 MiB** | 271.3 ms · 65.1 MiB | 1573.8 ms · 798.6 MiB | - | **3.5×** · -32% RSS |
| Custom 5000² JPEG (q90, matched 4:2:0) | **129.1 ms** · **66.6 MiB** (4535 KiB) | 345.5 ms · 72.1 MiB (3732 KiB) | 1744.5 ms · 850.2 MiB (4427 KiB) | - | **2.7×** · -8% RSS |
| CDN JPEG Thumb 4000×3000 → 400×300 (q85, 1/8 4:2:0) | **21.6 ms** · **13.2 MiB** (22.2 KiB) | 78.6 ms · 34.5 MiB (22.7 KiB) | 37.0 ms · 14.1 MiB (21.4 KiB) | 52.6 ms · 18.5 MiB | **3.6×** · -62% RSS |
| PNG Resize 2048² → 1024² (comp=6) | **48.6 ms** · **30.0 MiB** (1573 KiB) | 111.7 ms · 36.4 MiB (2769 KiB) | 234.6 ms · 105.5 MiB (1575 KiB) | 94.9 ms · 46.6 MiB | **2.3×** · -18% RSS |
| PNG → WebP Lossy Resize 2048² → 1024² (q85) | **69.2 ms** · **30.2 MiB** (115.1 KiB, 41.16 dB Y) | 139.6 ms · 40.1 MiB (116.2 KiB, 40.98 dB) | 148.0 ms · 101.3 MiB (116.4 KiB, 41.05 dB) | - | **2.0×** · -25% RSS |
| TIFF 2048² Rotate90 → GaussBlur σ=2.0 | **17.5 ms** · **22.4 MiB** | 59.6 ms · 40.5 MiB | 1793.7 ms · 107.3 MiB | - | **3.4×** · -45% RSS |
| Custom 5000² PNG (stream R+W, comp=6) | **376.8 ms** · **41.9 MiB** (34.0 MB) | 1169.2 ms · 73.8 MiB (49.0 MB) | 3504.5 ms · 796.9 MiB (33.9 MB) | - | **3.1×** · -43% RSS |
| Custom 5000² Progressive JPEG (`SOF2`, q90, 4:2:0) | **147.3 ms** · **93.7 MiB** (4165 KiB) | 528.1 ms · 179.1 MiB (3458 KiB) | 1872.9 ms · 850.1 MiB (4252 KiB) | - | **3.6×** · -48% RSS |
| WebP q90 2048² → WebP q85 1024² | **67.3 ms** · **38.3 MiB** (107.1 KiB, 41.57 dB Y) | 149.3 ms · 73.0 MiB (107.2 KiB, 41.46 dB) | 155.0 ms · 104.5 MiB (105.8 KiB, 41.36 dB) | - | **2.2×** · -48% RSS |
| PNG 2048² → Lossless WebP 1024² (VP8L) | **51.9 ms** · **29.1 MiB** (1565 KiB) | 281.6 ms · 71.5 MiB (1536 KiB) | 290.4 ms · 139.2 MiB (1535 KiB) | - | **5.4×** · -59% RSS |
| PNG 1024² → 256-color GIF 512² | **27.4 ms** · **17.7 MiB** (120.7 KiB, 37.05 dB Y) | 137.2 ms · 53.4 MiB (152.6 KiB, 35.93 dB) | 62.6 ms · 33.1 MiB (133.9 KiB, 33.56 dB) | - | **5.0×** · -67% RSS |
| Layered Vector SVG → PNG 2048² (216 paths, 73 grads) | **42.2 ms** · **35.0 MiB** (1763 KiB) | 208.0 ms · 46.0 MiB (1951 KiB) | 1346.4 ms · 222.1 MiB (828 KiB*) | - | **4.9×** · -24% RSS |
| PNG 1024² → AVIF (q80) | **48.7 ms** · **30.5 MiB** (121.9 KiB, 36.22 dB RGB) | 512.5 ms · 64.6 MiB (195.2 KiB, 35.76 dB) | 89.9 ms · 65.2 MiB (196.5 KiB, 35.71 dB) | - | **10.5×** · -53% RSS |
| PNG 1024² → PNG-8 Palette (256 colors, comp=6) | **60.9 ms** · **13.9 MiB** (458.1 KiB, 37.04 dB Y) | 342.4 ms · 103.9 MiB (504.5 KiB, 35.71 dB) | 201.8 ms · 56.7 MiB (439.5 KiB, 33.33 dB) | - | **5.6×** · -87% RSS |
| PNG 2048² → Progressive Trellis JPEG (q85, 4:2:0) | **43.8 ms** · **32.6 MiB** (536.7 KiB, 40.80 dB Y) | 256.6 ms · 52.4 MiB (513.9 KiB, 40.70 dB) | 88.5 ms · 69.3 MiB (582.1 KiB, 40.78 dB) | - | **5.9×** · -38% RSS |
| Attention SmartCrop PNG 2048×1365 → 512² | **25.6 ms** · 42.2 MiB (411.7 KiB) | 90.3 ms · **40.2 MiB** (707.8 KiB) | - | - | **3.5×** · +5% RSS |
| Animated GIF 512² → Animated WebP 256² (16 frames, q85) | **78.1 ms** · **16.8 MiB** (114.0 KiB) | 136.2 ms · 31.1 MiB (111.2 KiB) | 189.7 ms · 142.6 MiB (125.0 KiB) | - | **1.7×** · -46% RSS |

### DSLR Corpus (Yosemite) and Methodology Caveats

On real DSLR photography (`--corpus public`, using *Yosemite Tunnel View* by David Iliff, CC BY-SA 3.0 / GFDL via Wikimedia Commons), `heme` places **17/17** on wall-clock time (**1.6×–13.5× faster** than `libvips`, median **3.4×**) and **17/17** on OS peak RSS (median **44% lower**). Highlights on Yosemite:

- **CDN JPEG Thumbnail (`4000×3000 → 400×300`, q85, 1/8 4:2:0):** **25.2 ms** · **15.0 MiB** (33.8 KiB) vs ImageMagick 41.7 ms · 15.3 MiB (36.9 KiB), `sips` 54.5 ms · 21.3 MiB, and `vipsthumbnail` 84.3 ms · 35.9 MiB (**3.3×**).
- **AVIF q80 (`1024²`):** **48.6 ms** · **30.7 MiB** (233.2 KiB, 37.37 dB RGB) vs `libvips`/`libaom` 656.1 ms · 65.8 MiB (272.2 KiB, 37.00 dB RGB) (**13.5×**, -53% RSS, -14% size).
- **PNG-8 Palette (`1024²`, 256 colors):** **54.2 ms** · **12.1 MiB** (590.4 KiB, 46.29 dB Y / 39.74 dB RGB) vs `libvips`/`libimagequant` 179.3 ms · 58.5 MiB (612.3 KiB, 45.63 dB Y / 39.41 dB RGB) (**3.3×**, -79% RSS).
- **Progressive Trellis JPEG (`2048²`, q85 4:2:0):** **45.1 ms** · **31.4 MiB** (874.2 KiB, 35.59 dB Y / 33.59 dB RGB) vs `libvips`/`mozjpeg` 405.2 ms · 53.5 MiB (959.4 KiB, 34.58 dB Y / 32.66 dB RGB) (**9.0×**, -41% RSS, -9% size).
- **Attention SmartCrop (`2048×1365 → 512²`):** **26.9 ms** · **38.6 MiB** vs `libvips` 94.4 ms · 40.6 MiB (**3.5×**, -5% RSS).
- **Animated GIF → Animated WebP (16 frames, q85):** **90.0 ms** · **17.1 MiB** (265.7 KiB) vs `libvips` 142.0 ms · 33.7 MiB (253.8 KiB) (**1.6×**, -49% RSS).

Methodology notes:

- This is a custom 17-workload suite, not upstream `libvips/vips-bench`. The 5000² crop-resize-sharpen workloads use Lanczos3 resampling and an unsharp mask rather than upstream `vips-bench`'s bilinear shrink and integer 3×3 convolution. Sharpening follows each engine's native operator (`heme` linear RGB 7-tap unsharp, ImageMagick encoded sRGB unsharp, `libvips` selective Lab lightness sharpen).
- `heme` resizes in linear light by default while `libvips` and ImageMagick resize in encoded sRGB, so PSNR rankings flip depending on the reference space. On Yosemite `PNG → WebP q85`, `heme` scores 40.40 dB vs `libvips` 37.15 dB against a linear-light Lanczos3 reference, and 37.67 dB vs 39.30 dB against an sRGB reference.
- On matched 4:2:0 non-trellis synthetic JPEG, `libvips` (`mozjpeg 4.1.5`) produces smaller files (3.73 vs 4.53 MB baseline; 3.46 vs 4.16 MB progressive); on Yosemite progressive JPEG and trellis JPEG, `heme` writes smaller files (6.01 vs 6.25 MB progressive; 874 vs 959 KiB trellis) and runs 3.9×–9.0× faster.
- On synthetic SmartCrop, `libvips` uses 2.0 MiB less peak RSS (40.2 vs 42.2 MiB); on Yosemite SmartCrop, `heme` uses less (38.6 vs 40.6 MiB). On lossy Q85 animated GIF → WebP, `libvips` writes slightly smaller files (111.2 vs 114.0 KiB synthetic; 253.8 vs 265.7 KiB Yosemite), while `heme` writes smaller lossless animated WebP files (2,034 vs 2,628 KiB synthetic; 2,325 vs 2,342 KiB Yosemite) at 9.8×–18.1× the speed.
- `*` On the SVG workload, `heme` matches `librsvg` (`libvips`) at 43.66 dB RGB PSNR and 0.9989 SSIM. ImageMagick's built-in `MSVG` renderer diverged on this scene at 9.15 dB (14k unique colors vs 82k–87k), producing the 828 KiB file.
- Animated AVIF (`avis` keyframe tracks) and Ultra HDR / ISO 21496-1 Gain Maps are supported as of `v0.2.2`.

### x86-64 AVX2 (AMD Ryzen 7 5800X3D, Linux / WSL2)

Measured on the 12-workload pre-Wave-1 suite against `libvips 8.19` (Highway AVX2) and `ImageMagick 7.1` (full data and raw codec progression in [`bench/results/x86-64-round3/heme-x86-r3-report.md`](bench/results/x86-64-round3/heme-x86-r3-report.md)). `heme` won **24/24** on both wall-clock time and peak RSS (12 synthetic + 12 Yosemite DSLR), with a median speedup of **2.23×** on synthetic (**53% lower** median RSS) and **2.26×** on Yosemite (**50% lower** median RSS):

| Workload (Yosemite DSLR, 3 runs) | `heme` (AVX2) | `libvips 8.19` | `ImageMagick 7.1` | vs `libvips` |
|---|---:|---:|---:|---:|
| Custom 5000² TIFF | **119.5 ms** · **29.9 MiB** | 297.2 ms · 141.0 MiB | 1515.8 ms · 734.9 MiB | **2.5×** · -79% RSS |
| Custom 5000² JPEG (q90, 4:2:0) | **193.3 ms** · **80.6 MiB** | 353.5 ms · 152.2 MiB | 1673.0 ms · 734.8 MiB | **1.8×** · -47% RSS |
| Custom 5000² Progressive JPEG (`SOF2`) | **206.4 ms** · **108.7 MiB** | 657.5 ms · 204.9 MiB | 1868.0 ms · 734.9 MiB | **3.2×** · -47% RSS |
| Custom 5000² PNG (stream R+W, comp=6) | **458.5 ms** · **43.0 MiB** | 1358.7 ms · 156.5 MiB | 4016.7 ms · 734.3 MiB | **3.0×** · -73% RSS |
| CDN JPEG Thumb `4000×3000 → 400×300` | **33.5 ms** · **14.9 MiB** | 68.5 ms · 40.6 MiB | 53.4 ms · 21.3 MiB | **2.0×** · -63% RSS |
| PNG 2048² → Lossless WebP 1024² (VP8L) | **55.1 ms** · **27.8 MiB** | 437.1 ms · 89.0 MiB | 462.0 ms · 99.8 MiB | **7.9×** · -69% RSS |
| Layered Vector SVG → PNG 2048² | **57.6 ms** · **35.6 MiB** | 265.3 ms · 56.9 MiB | 1225.4 ms · 154.0 MiB | **4.6×** · -37% RSS |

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

Under 8 concurrent clients (`c=8`) on Apple M4 serving the 4000×3000 Yosemite JPEG:
- **Warm LRU response cache (`--cache-mb 64`):** **18,534 req/s** (`p50 = 0.378 ms`, **15.7 MiB** peak RSS) — **78.6×** higher throughput than cold MISS.
- **`If-None-Match` HTTP 304 ETag hits:** **1,061.5 req/s** (`p50 = 7.50 ms`).
- **Live uncached `4000×3000 → 400×300` transforms:** **40.0 req/s** (`p50 = 197 ms`), holding **17.3 MiB** live RSS across 520 requests.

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
| `heme.core` | `pkg/core/` | `PixelFormat` (`U8`/`U16`/`F32`), `ColorSpace`, `TileRect`/`Halo`, `BorderMode`, bounded sequential streams (`BufferedByteSource`/`BufferedByteSink`), arena-indexed lazy `Pipeline` DAG, parallel `par_for_chunks_mut` strip/tile scheduler |
| `heme.ops` | `pkg/ops/` | ~45 `sharp`-parity streaming operators: linear-light separable resize (`BoxShrink`, `Lanczos3`, `Lanczos2`, `Mitchell`, `Bicubic`, `Bilinear`, `Box`, `Nearest`), attention/entropy SmartCrop, crop, extend, flip/flop, 90° and affine rotate, trim, Gaussian blur (`blur_linear`), unsharp mask (`sharpen` + `sharpen_lab`), 20 Porter-Duff/photo blend modes, levels/gamma/modulate/grayscale/threshold/negate/normalize, EXIF auto-orient, full ICC v2/v4 3D CLUT & perceptual color spaces (`Oklab`/`Oklch`/`CIELAB`/`LCh`/`XYZ`/`HSV`/`scRGB`/CMYK→sRGB), pure-Blood TrueType text & antialiased canvas drawing, plus 22 `pkg/verify` differential seam properties |
| `heme.codecs` | `pkg/codecs/` | 15 pure-Blood image codecs (PNG/PNG-8, JPEG, AVIF, JPEG XL, HEIC/HEIF, WebP, GIF, TIFF, expanded SVG 1.1/2, ICO, TGA, PSD, Camera RAW previews, QOI, BMP) plus lenient partial JPEG/PNG decode and rich EXIF/XMP/IPTC/PNG-text metadata |
| `heme.ffi` | `pkg/ffi/` | Pure-Blood zero-`std.Unsafe` C ABI (`libheme`, shared `cdylib` & static `staticlib`) with in-tree C, Node.js, Python, Rust, and Go bindings (`bindings/`) |
| `heme.cli` | `pkg/cli/` | `heme` CLI (`info`, `convert`, `resize`, `pipeline`, `bench`, `serve`), batch processing, automatic JPEG DCT shrink-on-load, and `imgproxy`-style HTTP CDN with O(1) memory-capped LRU cache via Blood's `pkg/http` |
| `heme.wasm` | `pkg/wasm/` | ~1.6 MiB `wasm32-unknown-unknown` `--emit cdylib` module (zero host imports), PSNR/SSIM telemetry, zero-dependency ES module bridge (`pkg/wasm/web/heme-wasm.js`) |
| `heme.workbench` | `pkg/workbench/` | Split-wipe visual pipeline workbench (`pkg/ui` native desktop binary, `--headless-render`, and browser Wasm playground in `pkg/workbench/web/`) |
| `heme.bench` | `pkg/bench/` | 5000×5000 `vips-bench` JPEG/TIFF suite, JPEG DCT shrink-on-load benchmarks, codec/operator matrices, `blood bench` microbenchmarks |

### Codecs (`pkg/codecs/`)

| Format | Implementation |
|---|---|
| PNG | Streaming `Fd` reader via incremental RFC 1950/1951 zlib inflater; parallel SIMD 8/16-bit `PngStreamWriter` / `ZlibWriter` with full adaptive filter effort tuning (`None`–`Brute`); PNG-8 perceptual palette quantizer; Adam7, 1/2/4/8/16-bit, palette/`tRNS`, `iCCP`/`eXIf` |
| JPEG | Streaming MCU-row reader; parallel `DRI` strip writer; ITU-T T.81 progressive `SOF2` with 2-pass optimal Huffman, Viterbi trellis quantization, overshoot deringing, and selectable 4:2:0/4:2:2/4:4:4/Gray subsampling; 1/2, 1/4, and 1/8 DCT shrink-on-load; Ultra HDR / ISO 21496-1 Gain Maps; EXIF/ICC |
| AVIF | Built-in ISOBMFF container parser/muxer and AV1 intra codec: 8/10-bit still & animated (`avis`) decode/encode with parallel tiles, RDO, CfL, auxiliary alpha, and ISO 21496-1 `tmap` HDR gain maps |
| JPEG XL | ISO/IEC 18181 bare codestream & ISOBMFF container: Modular lossless and VarDCT lossy decode & encode, 8/16-bit, multi-group parallel, Brotli EXIF/ICC |
| HEIC / HEIF | ISOBMFF `hvc1` and tiled `grid` decoder (`irot`/`imir`/`clap`, auxiliary alpha, EXIF/ICC) with 8/10-bit HEVC Intra (CABAC, 35 intra modes, DST/IDCT, deblock, SAO) |
| WebP | VP8 lossy with 4×4 RDO; VP8L lossless (adaptive predictors, LZ77, canonical Huffman); `ALPH` chunk; animated WebP (`ANIM`/`ANMF`) |
| GIF | Variance-weighted quantization with Lloyd refinement; O(1)-reset hash LZW; animated frames with compositing/disposal and frame-diff encoding |
| TIFF | Streaming `pread` scanline reader and strip writer; `II`/`MM` byte order, strips/tiles, LZW/Deflate/PackBits, `Predictor=2`, 8/16-bit |
| SVG | Parallel antialiased SVG 1.1/2 rasterizer supporting paths, cubic/quadratic Beziers, arcs, linear/radial gradients, transforms, `<clipPath>`, `<use>`/`<symbol>`, `<mask>`, `<filter>`, `<pattern>`, data-URI `<image>`, and `<text>`/`<tspan>` |
| ICO / TGA / PSD / RAW | Pure-Blood ICO (PNG/BMP frames + writer), TGA (raw/RLE + writer), PSD/PSB merged-composite preview (8/16-bit RGB/Gray/Indexed/CMYK + ICC), and TIFF-IFD embedded-JPEG camera RAW preview extractor (`CR2`/`NEF`/`ARW`/`DNG`/`ORF`/`RW2`) |
| QOI / BMP | Pure-Blood readers and writers |

## Building and Testing

```sh
# Fetch locked packages, typecheck, run all 669 release tests (including 100k+ pkg/verify seam trials), and lint
blood pkg fetch && blood check && blood test --release && blood lint

# Build and run the native Split-Wipe Workbench (or render a headless frame)
BLOOD_CPU=native blood build heme.workbench.main --opt 3 -o ./heme-workbench
./heme-workbench
./heme-workbench --headless-render frame.png

# Build the ~1.6 MiB Wasm module (requires wasm-ld / BLOOD_WASM_LD) and serve the browser playground
blood build heme.wasm --target wasm32-unknown-unknown --emit cdylib --opt 3 -o pkg/workbench/web/heme.wasm
python3 -m http.server 8000
# Open http://localhost:8000/pkg/workbench/web/
```

All 8 workspace packages compile with zero `std.Unsafe`, zero C sources, and 0 `blood lint` findings. `669/669` tests pass in `--release` mode, including 22 `pkg/verify` differential tile-seam and boundary properties (100,480 trials per run; 1.88M trials in the release sweep; ThreadSanitizer clean).

Across a 12-corpus real-world conformance suite (~3,500 files, **0 crashes**): **PngSuite 175/175 (100%)**, **ISO/IEC 18181-3 `libjxl/conformance` 40/40 (100%)**, **`libwebp-test-data` 131/131 (100%)**, **`av1-avif` + `libavif` 213/213 matched (`0` mismatches, `99.99 dB` median PSNR)**, **`resvg-test-suite` 1,621/1,679 rendered (96.55%)**, **`raw.pixls.us` 12/12 real camera RAWs**, **`lcms2` ICC 10/10 (100%)**, **Brasseur linear-light resize (`188.0` vs ideal `187.5`)**, and **Kodak 24 168/168**.

Decoders have been fuzzed against 540M+ malformed inputs across PNG, JPEG, QOI, BMP, and EXIF plus hundreds of thousands of mutation inputs across WebP, GIF, TIFF, AVIF, JXL, HEIC, metadata, and TrueType fonts with 0 traps. Codec interoperability is verified against `libpng` (624/624), `libwebp` (3,000/3,000), `libtiff`, `libjpeg-turbo` (702/702 within ±3 across 1/2, 1/4, and 1/8 DCT shrink-on-load), `heif-enc`/`aomenc` AVIF (1,342/1,342 within ±1), `cjxl`/`djxl` JPEG XL (90/90), and `x265`/`heif-dec` HEIC (224/224 within ±1).

See [ROADMAP.md](ROADMAP.md) for planned features, [CHANGELOG.md](CHANGELOG.md) for release notes, and [CONVENTIONS.md](CONVENTIONS.md) for Blood `v0.0.23` conventions and development workflow.

## License

[MIT](LICENSE)
