# Heme Benchmarks & Methodology

[← Back to README](../README.md) · [Interactive Benchmarks on Website](https://heme.cc/#benchmarks)

Measured on an Apple M4 Mac Mini with [`bench/compare.py`](../bench/compare.py) (fresh OS processes against identical on-disk fixtures, 1 warmup followed by 3 interleaved timed runs, `/usr/bin/time -l` peak RSS, plus untimed NumPy BT.601 Luma/RGB PSNR and 8×8 SSIM on lossy/quantized workloads).

Across all **17 workloads** on both the synthetic corpus and real DSLR photography, `heme` finishes first in wall-clock time on **17/17** (**1.7×–10.5× faster** than `libvips 8.19` on synthetic, median **3.5×**; **1.6×–13.5× faster** on Yosemite DSLR, median **3.4×**) and uses less peak RSS on **16/17** synthetic (median **45% lower**, up to **87% lower**) and **17/17** DSLR (median **44% lower**, up to **79% lower**), while shipping as **1 standalone ~3 MiB binary** (~1.5 MiB compressed, **0 shared libraries**) versus **60 transitive `.dylib`s / 34.3 MiB** for Homebrew `libvips`:

- `libvips 8.19.0` (Homebrew, compiled C streaming driver [`bench/vips_driver.c`](../bench/vips_driver.c) using `VIPS_ACCESS_SEQUENTIAL`, linking `mozjpeg 4.1.5`, `libpng`, `libwebp`, `libheif`/`libaom`, `libimagequant`, `cgif`, and `librsvg`)
- `ImageMagick 7.1.2-38` (`magick` linking `libjpeg-turbo 3.2.2`, configured with `-define jpeg:size=400x300` and `-sampling-factor 4:2:0` to match DCT shrink and chroma subsampling)
- Apple `sips`

## 17-Workload Suite (Apple M4, Synthetic Fractal Corpus)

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

## DSLR Corpus (Yosemite) and Methodology Caveats

On real DSLR photography (`--corpus public`, using *Yosemite Tunnel View* by David Iliff, CC BY-SA 3.0 / GFDL via Wikimedia Commons), `heme` places **17/17** on wall-clock time (**1.6×–13.5× faster** than `libvips`, median **3.4×**) and **17/17** on OS peak RSS (median **44% lower**). Highlights on Yosemite:

- **CDN JPEG Thumbnail (`4000×3000 → 400×300`, q85, 1/8 4:2:0):** **25.2 ms** · **15.0 MiB** (33.8 KiB) vs ImageMagick 41.7 ms · 15.3 MiB (36.9 KiB), `sips` 54.5 ms · 21.3 MiB, and `vipsthumbnail` 84.3 ms · 35.9 MiB (**3.3×**).
- **AVIF q80 (`1024²`):** **48.6 ms** · **30.7 MiB** (233.2 KiB, 37.37 dB RGB) vs `libvips`/`libaom` 656.1 ms · 65.8 MiB (272.2 KiB, 37.00 dB RGB) (**13.5×**, -53% RSS, -14% size).
- **PNG-8 Palette (`1024²`, 256 colors):** **54.2 ms** · **12.1 MiB** (590.4 KiB, 46.29 dB Y / 39.74 dB RGB) vs `libvips`/`libimagequant` 179.3 ms · 58.5 MiB (612.3 KiB, 45.63 dB Y / 39.41 dB RGB) (**3.3×**, -79% RSS).
- **Progressive Trellis JPEG (`2048²`, q85 4:2:0):** **45.1 ms** · **31.4 MiB** (874.2 KiB, 35.59 dB Y / 33.59 dB RGB) vs `libvips`/`mozjpeg` 405.2 ms · 53.5 MiB (959.4 KiB, 34.58 dB Y / 32.66 dB RGB) (**9.0×**, -41% RSS, -9% size).
- **Attention SmartCrop (`2048×1365 → 512²`):** **26.9 ms** · **38.6 MiB** vs `libvips` 94.4 ms · 40.6 MiB (**3.5×**, -5% RSS).
- **Animated GIF → Animated WebP (16 frames, q85):** **90.0 ms** · **17.1 MiB** (265.7 KiB) vs `libvips` 142.0 ms · 33.7 MiB (253.8 KiB) (**1.6×**, -49% RSS).

### Methodology Notes

- This is a custom 17-workload suite, not upstream `libvips/vips-bench`. The 5000² crop-resize-sharpen workloads use Lanczos3 resampling and an unsharp mask rather than upstream `vips-bench`'s bilinear shrink and integer 3×3 convolution. Sharpening follows each engine's native operator (`heme` linear RGB 7-tap unsharp, ImageMagick encoded sRGB unsharp, `libvips` selective Lab lightness sharpen).
- `heme` resizes in linear light by default while `libvips` and ImageMagick resize in encoded sRGB, so PSNR rankings flip depending on the reference space. On Yosemite `PNG → WebP q85`, `heme` scores 40.40 dB vs `libvips` 37.15 dB against a linear-light Lanczos3 reference, and 37.67 dB vs 39.30 dB against an sRGB reference.
- **Lanczos3 boundary convention:** `bench/compare.py` supports explicit `--reference-boundary {clamp,truncate,both}` and `--reference-space {srgb,linear}` flags (verified in `bench/lanczos_boundary_study.py`). Clamping out-of-bounds sample indices to the edge (`clamp`, used by `libvips`) vs. truncating kernel support at the image boundary and renormalizing remaining weights (`truncate`, used by `heme` and `ImageMagick`) are both valid conventions that differ independently of linear-light vs. sRGB transfer space:
  - On a 32×32 black image with a 1px white left column resized to 16×16 with Lanczos3, the first output column is `127.50` (`clamp`) vs. `120.28` (`truncate`) in encoded sRGB, and `187.52` (`clamp`) vs. `182.68` (`truncate`) in linear light (`heme` matches `linear/truncate` at `inf` dB; `ImageMagick` matches `srgb/truncate` at `inf` dB).
  - Holding transfer space constant, the 32²–256² framed graphics and UI card score `37.4–52.2 dB` Y-PSNR and `0.9968–0.9999` SSIM between boundary modes, with differences of up to 13 code levels. The two synthetic photo fixtures score `69.2–84.1 dB` and `0.999958–0.999997` SSIM, with a maximum difference of one code level.
  - SSIM uses nonoverlapping 8×8 luma windows. Partial windows along the right and bottom edges use the available pixels. The final score weights each window by its pixel count.
  - On steep reductions (>2×), both `heme` (`Pipeline.add_resize`) and `libvips` insert an integer box-shrink pre-stage before Lanczos3, which separates >2× thumbnails from single-pass direct Lanczos3 independently of boundary handling.
- On matched 4:2:0 non-trellis synthetic JPEG, `libvips` (`mozjpeg 4.1.5`) produces smaller files (3.73 vs 4.53 MB baseline; 3.46 vs 4.16 MB progressive); on Yosemite progressive JPEG and trellis JPEG, `heme` writes smaller files (6.01 vs 6.25 MB progressive; 874 vs 959 KiB trellis) and runs 3.9×–9.0× faster.
- On synthetic SmartCrop, `libvips` uses 2.0 MiB less peak RSS (40.2 vs 42.2 MiB); on Yosemite SmartCrop, `heme` uses less (38.6 vs 40.6 MiB). On lossy Q85 animated GIF → WebP, `libvips` writes slightly smaller files (111.2 vs 114.0 KiB synthetic; 253.8 vs 265.7 KiB Yosemite), while `heme` writes smaller lossless animated WebP files (2,034 vs 2,628 KiB synthetic; 2,325 vs 2,342 KiB Yosemite) at 9.8×–18.1× the speed.
- `*` On the SVG workload, `heme` matches `librsvg` (`libvips`) at 43.66 dB RGB PSNR and 0.9989 SSIM. ImageMagick's built-in `MSVG` renderer diverged on this scene at 9.15 dB (14k unique colors vs 82k–87k), producing the 828 KiB file.
- Animated AVIF (`avis` keyframe tracks) and Ultra HDR / ISO 21496-1 Gain Maps are supported as of `v0.2.2`.

## x86-64 AVX2 (AMD Ryzen 7 5800X3D, Linux / WSL2)

Measured on the 12-workload pre-Wave-1 suite against `libvips 8.19` (Highway AVX2) and `ImageMagick 7.1` (full data and raw codec progression in [`bench/results/x86-64-round3/heme-x86-r3-report.md`](../bench/results/x86-64-round3/heme-x86-r3-report.md)). `heme` won **24/24** on both wall-clock time and peak RSS (12 synthetic + 12 Yosemite DSLR), with a median speedup of **2.23×** on synthetic (**53% lower** median RSS) and **2.26×** on Yosemite (**50% lower** median RSS):

| Workload (Yosemite DSLR, 3 runs) | `heme` (AVX2) | `libvips 8.19` | `ImageMagick 7.1` | vs `libvips` |
|---|---:|---:|---:|---:|
| Custom 5000² TIFF | **119.5 ms** · **29.9 MiB** | 297.2 ms · 141.0 MiB | 1515.8 ms · 734.9 MiB | **2.5×** · -79% RSS |
| Custom 5000² JPEG (q90, 4:2:0) | **193.3 ms** · **80.6 MiB** | 353.5 ms · 152.2 MiB | 1673.0 ms · 734.8 MiB | **1.8×** · -47% RSS |
| Custom 5000² Progressive JPEG (`SOF2`) | **206.4 ms** · **108.7 MiB** | 657.5 ms · 204.9 MiB | 1868.0 ms · 734.9 MiB | **3.2×** · -47% RSS |
| Custom 5000² PNG (stream R+W, comp=6) | **458.5 ms** · **43.0 MiB** | 1358.7 ms · 156.5 MiB | 4016.7 ms · 734.3 MiB | **3.0×** · -73% RSS |
| CDN JPEG Thumb `4000×3000 → 400×300` | **33.5 ms** · **14.9 MiB** | 68.5 ms · 40.6 MiB | 53.4 ms · 21.3 MiB | **2.0×** · -63% RSS |
| PNG 2048² → Lossless WebP 1024² (VP8L) | **55.1 ms** · **27.8 MiB** | 437.1 ms · 89.0 MiB | 462.0 ms · 99.8 MiB | **7.9×** · -69% RSS |
| Layered Vector SVG → PNG 2048² | **57.6 ms** · **35.6 MiB** | 265.3 ms · 56.9 MiB | 1225.4 ms · 154.0 MiB | **4.6×** · -37% RSS |

## Raw Codecs vs Blood `pkg/image`

Measured on the 2048² Yosemite crop against Blood's first-party `pkg/image` (`image 0.1.0`):

| Operation (Yosemite 2048²) | `heme.codecs` | `pkg/image 0.1.0` | Speedup |
|---|---:|---:|---:|
| JPEG decode | **5.26 ms** | 7.07 ms | **1.34×** |
| JPEG encode (4:2:0, q85) | **5.56 ms** | 7.78 ms | **1.40×** |
| PNG encode (level 1) | **6.21 ms** (7.02 MB) | 11.98 ms (7.47 MB) | **1.93×** |
| PNG encode (level 6) | 36.75 ms (6.79 MB) | - | - |
| WebP VP8 decode | **40.97 ms** | 51.35 ms | **1.25×** |
| WebP VP8L lossless encode | **12.11 ms** (5.67 MB) | 19.27 ms (5.95 MB) | **1.59×** |

## HTTP Server Throughput (`heme-server`)

Under 8 concurrent clients (`c=8`) on Apple M4 serving the 4000×3000 Yosemite JPEG:

- **Warm LRU response cache (`--cache-mb 64`):** **18,534 req/s** (`p50 = 0.378 ms`, **15.7 MiB** peak RSS) — **78.6×** higher throughput than cold MISS.
- **`If-None-Match` HTTP 304 ETag hits:** **1,061.5 req/s** (`p50 = 7.50 ms`).
- **Live uncached `4000×3000 → 400×300` transforms:** **40.0 req/s** (`p50 = 197 ms`), holding **17.3 MiB** live RSS across 520 requests.

## Reproducing Benchmarks

```sh
BLOOD_CPU=native blood build heme.cli.main --opt 3 --lto thin -o /tmp/heme
PKG_CONFIG_PATH="/opt/homebrew/opt/libarchive/lib/pkgconfig:/opt/homebrew/lib/pkgconfig:$PKG_CONFIG_PATH" \
  clang -O3 bench/vips_driver.c $(pkg-config --cflags --libs vips) -o /tmp/vips-driver
python3 bench/compare.py --heme /tmp/heme --vips-driver /tmp/vips-driver --runs 5
python3 bench/compare.py --heme /tmp/heme --vips-driver /tmp/vips-driver --runs 3 --corpus public --fixtures /tmp/heme-public-corpus
```
