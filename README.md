<img src="assets/logo.png" width="96" height="96" alt="Heme">

# Heme

[![BloodPkg](https://bloodpkg.org/badge/duosrx/heme.svg)](https://bloodpkg.org/pkg/duosrx/heme/)

**A streaming image engine and 15 built-in codecs in pure, safe Blood — zero C, zero `std.Unsafe`, no GC.**

Ships as **1 standalone ~3.6 MB CLI binary (~1.95 MB compressed) with 0 shared libraries** (vs 60 transitive `.dylib`s / 34.3 MB for Homebrew `libvips`), a separate standalone `imgproxy`-style HTTP CDN binary (`heme-server`, ~4.6 MB), drop-in `vips` CLI shims, `@heme/sharp` (Node & Bun) + C/Node/Python/Rust/Go bindings, `heme.wasm`, and a Split-Wipe visual workbench.

[**Website**](https://heme.cc/) · [**Local Converter**](https://heme.cc/convert/) · [**Wasm Workbench**](https://heme.cc/playground/) · [**Releases**](https://github.com/DuoSRX/heme/releases) · [**Benchmarks**](#benchmarks) · [**12-Corpus Conformance**](#conformance)

![Heme Workbench](assets/workbench-hero.png)

## Install & Quick Start

Download the verified single-file `heme` CLI (~1.95 MB compressed, zero runtime dependencies) — add `--server` (or install `heme-server` via Homebrew) if you also want the standalone HTTP CDN. Prebuilt `macos-arm64`, `linux-x86_64`, `linux-arm64`, `windows-x86_64`, and `wasm32` archives are on [GitHub Releases](https://github.com/DuoSRX/heme/releases):

```sh
# macOS (Apple Silicon) & Linux (pass --server to also install heme-server)
curl -fsSL https://heme.cc/install.sh | sh

# Homebrew (macOS Apple Silicon & Linux)
brew install DuoSRX/heme/heme
brew install DuoSRX/heme/heme-server   # optional HTTP CDN binary
```

```powershell
# Windows (PowerShell; set $env:HEME_SERVER="1" to also install heme-server.exe)
irm https://heme.cc/install.ps1 | iex
```

Resize, transcode, pipe via `stdin`/`stdout`, grade with `.cube` 3D LUTs, diff visuals, drop in for `vips`, or run the standalone signed HTTP image CDN (`heme-server`):

```sh
heme resize photo.jpg card.avif --width 800 --height 800 --smartcrop attention --quality 65
heme optimize photo.jpg out.auto --min-ssim 0.985 --formats avif,webp,jpg
cat photo.png | heme pipeline - - --ops "orient,lut3d:warm_film:0.8,sharpen:1.0:0.8" --format webp > out.webp
heme watermark page.png overlay.pdf --text "© 2026 Studio" --size 32 --shadow-blur 2 --density 216
heme diff expected.png actual.png --out heatmap.png --threshold 0.005 --json
heme-server --root ./public --allow-origin cdn.example.com --key "$KEY" --salt "$SALT" --port 8080
```

<details>
<summary>Build from source (requires <code>blood 0.0.23</code>)</summary>

```sh
export PATH="$HOME/.blood/bin:$PATH"
blood pkg fetch
BLOOD_CPU=native blood build heme.cli.main --opt 2 --lto full -o ./heme
BLOOD_CPU=native blood build heme.server.main --opt 2 --lto full -o ./heme-server
```

</details>

## Benchmarks

Fresh-process wall-clock time and OS peak RSS measured via [`bench/compare.py`](bench/compare.py) against `libvips 8.19` (`VIPS_ACCESS_SEQUENTIAL` C driver), `ImageMagick 7.1`, and Apple `sips`:

| Suite / Metric | `heme` (`blood 0.0.23`) | vs `libvips 8.19` |
|---|---|---|
| **Apple M4 — 17 Synthetic Workloads** | **17/17 fastest** · **16/17 lowest RSS** | **3.5× median faster** (up to **10.5×** AVIF, **5.9×** trellis JPEG) · **-45% median RSS** (up to **-87%**) |
| **Apple M4 — 17 Yosemite DSLR Workloads** | **17/17 fastest** · **17/17 lowest RSS** | **3.4× median faster** (up to **13.5×** AVIF, **9.0×** trellis JPEG) · **-44% median RSS** (up to **-79%**) |
| **AMD Ryzen 7 5800X3D (x86-64 AVX2)** | **24/24 fastest & lowest RSS** (12 synth + 12 DSLR) | **2.23×–2.26× median faster** (up to **7.9×** lossless WebP) · **-50% to -53% median RSS** |
| **Raw Codecs vs Blood `pkg/image 0.1.0`** | `5.26 ms` JPEG dec · `6.21 ms` PNG enc · `12.11 ms` VP8L | **1.25×–1.93× faster** on 2048² Yosemite decode & encode |
| **`heme-server` HTTP CDN** (Apple M4, `c=8`) | **18,534 req/s** warm 64 MiB LRU (`p50 = 0.378 ms`, **15.7 MiB** RSS) | **1,061.5 req/s** HTTP `304` ETag · **40.0 req/s** live `4000×3000 → 400×300` (**17.3 MiB** RSS) |
| **Binary & Dependency Footprint** | **`heme`: ~3.6 MB (~1.95 MB gz)** · **`heme-server`: ~4.6 MB** · **0 shared libs** | Homebrew `libvips`: **60 transitive `.dylib`s / 34.3 MB** |

Full 17-workload tables, PSNR/SSIM breakdowns, methodology caveats, and reproduction commands: **[`docs/BENCHMARKS.md`](docs/BENCHMARKS.md)** · **[Interactive Web Charts](https://heme.cc/#benchmarks)**

## <a id="conformance"></a>Conformance & Testing

**`815/815` `--release` tests · `0` `std.Unsafe` · `0` C sources · `0` lint findings · `22` `pkg/verify` differential seam proofs (`1.88M+` trials, TSan clean) · `540M+` fuzz inputs (`0` traps) · `0` crashes across ~3,500+ real-world & hostile conformance files.**

| Corpus | Scorecard | Verification & Edge Cases Covered |
|---|---|---|
| **PngSuite** (175 official PNGs) | **`175/175 (100%)`** | `161` valid PNGs pixel-exact vs reference, `14` corrupt files cleanly rejected |
| **`libjxl/conformance`** (ISO/IEC 18181-3) | **`40/40 (100%)`** | Passes all official ISO float peak & RMS thresholds (XYB/YCbCr, patches, splines, noise, layers) |
| **`libwebp-test-data`** | **`131/131 (100%)`** | Verified against `dwebp -pam` across VP8, VP8L, `ALPH`, and animated `ANIM`/`ANMF` |
| **`av1-avif` + `libavif`** | **`213` matched, `0` mismatches** | `99.99 dB` median PSNR across 8/10/12-bit, `grid` tiles, `clap`, auxiliary alpha, IntraBC & film grain |
| **`resvg-test-suite`** (1,679 SVGs) | **`1,621/1,679 (96.55%)`** | Rendered with **`0` crashes** (`<style>`, CSS units, `<clipPath>`, `<mask>`, `<pattern>`, 16 `feBlend` filters) |
| **`raw.pixls.us`** (CC0 Camera RAWs) | **`12/12 (100%)`** | Real RAWs across Canon, Nikon, Sony, Olympus, Panasonic, Blackmagic & Samsung |
| **`lcms2` ICC v2/v3/v4** | **`10/10 (100%)`** | Matrix/TRC & 3D/4D CLUT transforms within 1 native level of LittleCMS |
| **Brasseur Linear-Light Resize** | **`188.0` vs ideal `187.5`** | Physically linear resampling on 1px alternating black/white stripes (`libvips` encoded sRGB: `128.0`) |
| **Kodak 24** (true-color round-trip) | **`168/168 (100%)`** | 24 photos × 7 codecs (`0` max pixel diff on lossless WebP & JXL; JPEG Q85 trellis, WebP Q85, AVIF Q80, JXL Q85, PNG-8) |
| **`psd-tools` / `libtiff` / `image-rs` / `wuffs`** | **`0` crashes** | `608+` real PSDs, `38` `libtiff` (`0` fails), `134` `image-rs` (`0` mismatches), `11/11` Wuffs BMPs, `18/18` TGAs exact |

Cross-codec interoperability is continuously verified against `libpng` (`624/624`), `libwebp` (`3,000/3,000`), `libjpeg-turbo` (`702/702` across 1/2, 1/4, 1/8 DCT shrink), `heif-enc`/`aomenc` AVIF (`1,342/1,342`), `cjxl`/`djxl` JXL (`90/90`), and `x265`/`heif-dec` HEIC (`224/224`).

## What's Included

Pipelines compile ~45 linear-light and perceptual operators into an arena-indexed lazy DAG (`heme.core.Pipeline`) that propagates spatial halos (`TileRect` / `Halo`) upstream and streams parallel strips and tiles (`par_for_chunks_mut`) directly from decoder to encoder without materializing full-frame intermediates.

| Formats & Layers | Pure-Blood Capabilities |
|---|---|
| **PNG / PNG-8** | Streaming 8/16-bit SIMD reader & writer, 9 adaptive filter strategies, perceptual palette quantizer, Adam7 |
| **JPEG & Ultra HDR** | Streaming MCU R/W, progressive `SOF2`, Viterbi trellis, deringing, 1/2–1/8 DCT shrink-on-load, ISO 21496-1 Gain Maps |
| **AVIF** (Still & Animated) | 8/10/12-bit ISOBMFF & `avis` tracks, parallel tiles, `grid`, `clap`, auxiliary alpha, IntraBC, film grain, `tmap` HDR |
| **JPEG XL** | ISO/IEC 18181 Modular lossless & VarDCT lossy R/W, 8/16-bit, XYB/YCbCr, patches, splines, noise, layered frames |
| **HEIC / HEIF** | 8/10-bit HEVC Intra (`hvc1`) & iPhone-style `grid` tile decode, `irot`/`imir`/`clap`, auxiliary alpha, Apple HDR `auxC` |
| **WebP & GIF** | VP8 lossy RDO, VP8L lossless, `ALPH`, Lloyd palette quantizer, O(1) LZW, streaming animated WebP & GIF R/W |
| **SVG 1.1 / SVG 2** | Parallel antialiased rasterizer: CSS `<style>` & units, gradients, `<clipPath>`, `<mask>`, `<pattern>`, 16 `feBlend` filters, `<text>` |
| **TIFF & PSD / PSB** | Streaming 8/16-bit strip/tile TIFF R/W (LZW/Deflate/PackBits, palette, planar); 8/16-bit RGB/Gray/Indexed/CMYK PSD/PSB |
| **Camera RAW** | `CR2`, `NEF`, `ARW`, `DNG`, `ORF`, `RW2` IFD/SubIFD/MakerNote preview decode + packed/tiled Bayer DNG demosaicing |
| **ICO, TGA, QOI, BMP, PDF** | Multi-frame ICO R/W, raw/RLE TGA R/W, QOI R/W, 1–32-bit/RLE BMP R/W, single-page PDF 1.4 overlay writer (`/SMask`, `--density`) |
| **Geometry & Filters (`pkg/ops`)** | Linear-light resize (`Lanczos3`, `Mitchell`, `Bicubic`, `BoxShrink`), attention/entropy **SmartCrop**, affine rotate/trim/orient, reduced-grid Gaussian blur & Lab/RGB unsharp, 20 blend modes |
| **Color, LUTs & HDR (`pkg/ops`)** | Full **ICC v2/v3/v4 3D CLUT** engine, **`.cube` 1D/3D tetrahedral LUTs** + 5 film presets, perceptual spaces (`Oklab`/`CIELAB`/`XYZ`/`scRGB`), CMYK→sRGB, ISO 21496-1 HDR & ACES/Reinhard tone mapping |
| **Text, Diff & Stats (`pkg/ops`)** | Pure-Blood **TrueType text & watermarking** (`FontChain`, BiDi UAX #9, Arabic shaping, drop shadows), visual diff & ΔE/SSIM heatmaps, **`dHash`/`pHash`**, dominant palette, **ThumbHash & BlurHash** |

- **CLI & `vips` Shims (`pkg/cli`, `heme` ~3.6 MB):** `info`, `stats`, `diff`, `phash`, `convert`, `resize`, `pipeline --batch`, `composite`, `watermark`, `vips`/`vipsthumbnail`/`vipsheader` multi-call shims, and `bench` with `-` stdin/stdout piping, `--lut3d`, `--density`, and `--lenient` recovery — zero HTTP/TLS code linked in.
- **Standalone HTTP CDN (`pkg/server`, `heme-server` ~4.6 MB):** `imgproxy`-compatible HMAC-SHA256 signed URLs (`sign-url`), SSRF-safe `--allow-origin` HTTP/HTTPS remote proxying, bounded-concurrency workers, 64 MiB O(1) LRU cache, `Accept` `avif`/`jxl`/`webp` negotiation, and ETag `304` hits.
- **Drop-In `@heme/sharp` & 5 Native Bindings (`pkg/ffi`, `bindings/`):** Zero-`std.Unsafe` `libheme` C ABI (`cdylib` & `staticlib`) with **[`@heme/sharp`](bindings/sharp-compat)** (zero-dep Node.js & Bun `bun:ffi` `sharp`-compatible API) plus **[C](bindings/c)**, **[Node.js](bindings/node)**, **[Python](bindings/python)**, **[Rust](bindings/rust)**, and **[Go](bindings/go)** bindings.
- **WebAssembly & Split-Wipe Workbench (`pkg/wasm`, `pkg/workbench`):** ~1.6 MiB zero-import `heme.wasm` + ES module bridge (`heme-wasm.js`), native GPU desktop workbench (`--headless-render`), and [live browser playground](https://heme.cc/playground/).

## Development

```sh
blood pkg fetch && blood check && blood test --release && blood lint
BLOOD_CPU=native blood build heme.workbench.main --opt 3 -o ./heme-workbench
blood build heme.wasm --target wasm32-unknown-unknown --emit cdylib --opt 3 -o pkg/workbench/web/heme.wasm
```

[**Benchmarks & Methodology**](docs/BENCHMARKS.md) · [**Roadmap**](ROADMAP.md) · [**Changelog**](CHANGELOG.md) · [**Conventions**](CONVENTIONS.md) · [**MIT License**](LICENSE)
