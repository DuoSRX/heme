# Changelog

All notable changes to Heme are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and Heme adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.7.4] - 2027-01-01

### Changed
- Upgraded the workspace, dependencies, CI, and release builds to Blood 0.0.30.

### Fixed
- Use the supported host and port flags and the `/health` endpoint in the server Docker image.
- Convert profiled gray samples to sRGB before WebP, indexed PNG, or color JPEG encoding. Grayscale JPEG output now applies the source RGB profile before dropping it. The CLI also converts CMYK for JPEG and TIFF output.
- Apply embedded profiles before LUT presets and Lab sharpening on animated WebP. Preserve compatible HDR gain maps during strict Wasm transcoding.
- Include partial edge blocks in benchmark SSIM scores, including images smaller than 8×8.

## [0.7.3] - 2027-01-01

### Added
- **Strict color-management mode (`pkg/ffi`, `pkg/wasm`, `pkg/cli_lib`, bindings):** Added `HEME_STRICT_COLOR` (`1 << 6`) and `heme_render_rgba_flags` to the C ABI (exposed in Go, Python, Node, and Rust bindings), `heme_render_rgba_flags` / `heme_transcode_flags` / `TranscodeFlags` in WebAssembly (`HemeWasm`), and `--strict-color` in the CLI to surface malformed, unsupported, or channel-mismatched ICC profiles as errors instead of silently discarding them.
- **Explicit Lanczos3 reference boundary & transfer modes (`bench/compare.py`, `bench/lanczos_boundary_study.py`):** Added `--reference-boundary {clamp,truncate,both}` and `--reference-space {srgb,linear}` to distinguish clamp-edge vs. truncated-and-renormalized kernel support from transfer-space and compression differences without altering Heme's resampler.
- `heme.develop.MaskShape.Raster` accepts U8 alpha mattes up to 2048×2048 with source-aligned bilinear sampling, luminance-guided edge refinement and Gaussian feathering. Overlays, cached renders and GPU sessions share the same local mask pass.
- `heme.raw.extract_bayer_planes` and `apply_bayer_planes` expose normalized R, G1, G2 and B planes for Sony ARW and Bayer DNG. Unchanged samples retain their original sensor codes, including values outside the black-to-white range.
- `heme.develop.prepare_post_local_cached` and its parallel variant share validation, passthrough, denoise, spots, masks and airlight preparation with the CPU renderer.
- `heme.develop.gpu` adds a compute service, a fault-injectable simulator and a budgeted develop session with cached linear pixels and tone guides, tiled export, histograms and CPU fallback.
- `heme.gpu.metal` provides the macOS Metal backend and BGRA8 IOSurface output. Linux and Windows builds select a portable unsupported backend.
- `heme.develop.DevelopCache` reuses linear RGB checkpoints, dehaze airlight input and the tone guide across serial and parallel edits. The default budget is 256 MiB.
- `heme.raw.LensCorrectionOptions.resample` selects bilinear interpolation for faster lens-corrected drafts. Catmull–Rom remains the default.

### Fixed
- **ICC color corruption during flattening, grayscale conversion, and metadata stripping (`pkg/ffi`, `pkg/wasm`, `pkg/cli_lib`):** Embedded ICC profiles (linear gray, Display P3, Adobe RGB, CMYK, custom) are now converted to sRGB **before** alpha flattening (`flatten`), non-gray `grayscale`, `sharpen_lab`/LUT ops, `--strip`, ICC-incapable output formats, and `composite`/`watermark` instead of discarding or invalidating the profile on unconverted samples (fixing `linear_gray_png()` + `flatten:#ff0000` producing RGB `(217, 39, 39)` instead of `(235, 57, 57)` across native FFI, Go/C/Python bindings, CLI streaming/in-memory paths, and WebAssembly).
- Smoothly ramped sharpen ratio near zero luminance in `heme.develop` and `heme.develop.gpu`.

## [0.7.2] - 2026-12-31

### Fixed
- **Low-quality JPEG DC quantizer cap (`pkg/codecs`):** Capped JPEG DC quantization at `32` for luma (`Q < 25`) and chroma (`Q < 27`), eliminating coarse 8×8/16×16 mean shifts, color blocking in smooth gradients/shadows, and non-monotonic low-quality SSIM inversions while leaving `Q >= 27` unchanged.
- **Byte-budget optimizer ranking and reporting (`pkg/codecs`, `pkg/cli_lib`):** In pure byte-budget mode (`--max-bytes` without `--min-ssim`, or `min_ssim: 0.0` with `max_bytes > 0`), `optimize_image` now ranks fitting candidates by highest SSIM instead of smallest size and retains lossless PNG when it fits the budget; `heme optimize` no longer flags passing budgets as `(target missed)` and reports `(target missed: over budget)` on genuine overruns.
- **Wasm optimizer byte-budget parity (`pkg/wasm`, `heme-wasm.js`):** `heme_optimize` and `HemeWasm.optimize()` now default to `minSsim = 0` and `minQuality = min(10, maxQuality)` when `maxBytes > 0` without explicit overrides, matching the CLI's Q10 budget floor and target reporting.

## [0.7.1] - 2026-12-30

### Added
- **Localized SSIM tail metrics (`min_ssim`, `p01_ssim`)** in `heme.ops.compare_images`, `heme diff` (text & `--json`), `heme_diff` Wasm ABI v1, and `https://heme.cc/diff/` to catch localized fine-line and small-text damage that whole-image mean SSIM can mask.

### Changed
- **Upgraded workspace, lockfile, and CI to Blood `0.0.28`** (including explicit `Grant.source` and `tls.Tls` wiring for `heme-server`).
- **`heme optimize --max-bytes` default quality floor:** When `--max-bytes` is set without an explicit `--min-q`, Heme now searches down to quality 10 (instead of stopping at 30) to fit tight byte budgets.

## [0.7.0] - 2026-12-30

### Added
- **Opt-in sensor decoding (`heme.raw`)** supports Sony ARW and Bayer DNG, including packed rows, lossless JPEG strips and tiles, DNG linearization and signed black-level corrections. Serial and parallel renders offer RCD, bilinear and half-size demosaicing, oriented viewports and embedded Sony lens corrections.
- **Opt-in photo editing (`heme.develop`)** adds reusable recipes for tone, color, denoising, black-and-white mixing, grain, perspective, local masks and spot removal, with HDR Smart Previews and a white balance eyedropper.

### Changed
- Upgraded the workspace, lockfile and CI to Blood 0.0.26. Moved the CLI implementation into `heme.cli_lib` and kept `heme.cli` as the executable entry point.

### Fixed
- The JPEG decoder accepts a trailing standalone restart marker before the end of the image.

## [0.6.0] - 2026-12-27

### Added
- **Local Visual Diff & Perceptual Inspector (`https://heme.cc/diff/` & Wasm ABI v1):**
  - Exposed `heme_diff` (SSIM, PSNR, OKLab ΔE, RGBA8888 heatmap, dHash/pHash, optional Lanczos3 size matching) and `heme_phash` in `pkg/wasm` and `HemeWasm.diff()` / `HemeWasm.phash()` with zero host imports.
  - Built a 100% client-side visual diff studio at `https://heme.cc/diff/` supporting all 15 Heme formats with Split, Heatmap, Onion-skin, Blink, and Side-by-side views, `Fit`–`8×` zoom/pan, dual 11×11 pixel loupes, live ΔE threshold slider, size-mismatch resize toggle, heatmap PNG download, and Copy JSON / Copy CLI.
- **1-Click Ultra HDR Sample & Upgraded Converter Samples (`https://heme.cc/convert/`):**
  - Added a 1248×832 Ultra HDR sunrise sample (`+2.4 stops` ISO 21496-1 + XMP + MPF gain map) so visitors can verify `HDR +2.4 stops` → `HDR preserved` in one click.
  - Replaced low-res samples with crisp, distinct high-quality JPG, 24-bit PNG, WebP, AVIF, and HDR photos.
- **Live Browser Wasm Benchmark & Multi-Arch `Dockerfile`:**
  - Added an interactive **"Try it on your CPU"** live WebAssembly benchmark runner to `https://heme.cc/#benchmarks` (lazy-loaded on click).
  - Added a multi-arch `Dockerfile` (`linux/amd64` and `linux/arm64`) for `heme` + `heme-server` with non-root user and `/healthz` healthcheck.

### Changed
- **3.4× Faster Wasm AVIF & 8.7× Faster Wasm Auto-SSIM (`pkg/codecs`, `pkg/ops`):**
  - Specialized lossy AV1 superblock transforms, chroma prediction, and entropy coding; reused reconstructed AVIF tiles during optimizer probes; deferred full OKLab ΔE calculation until each format picks a winner; and added bounded logarithmic quality interpolation.
  - Cut single-threaded Wasm AVIF Q65 from `482 ms → 140 ms` (**3.43×**) and Wasm AVIF Auto-SSIM from `6,278 ms → 724 ms` (**8.67×**), and native serial AVIF Auto-SSIM from `3,195 ms → 483 ms` (**6.61×**) with byte-identical outputs.

### Fixed
- **Converter Drag-Over Curtain Clipping (`site/convert/`):** Bounded the drop overlay headline against both viewport width and height so `DROP TO CONVERT LOCALLY.` and the status line stay cleanly framed on laptop and mobile screens (`823/823` `--release` tests, `0` lint findings).

## [0.5.0] - 2026-12-27

### Added
- **Perceptual Auto-Optimizer (`heme optimize`, `heme-server q:auto`, `heme.wasm` & `heme.cc/convert/`):**
  - Added pure-Blood `optimize_image` / `optimize_image_parallel` (`pkg/codecs/src/optimize.blood`) that binary-searches encoder quality against measured windowed SSIM (`--min-ssim`), OKLab ΔE (`--max-delta-e`), or hard file-size budgets (`--max-bytes`), and runs multi-format shootouts (`out.auto` / `--formats webp,avif,jpg,jxl,png`) keeping the smallest passing output.
  - Added `heme optimize INPUT OUTPUT` (including `--batch`, `--json`, `-` stdin/stdout piping, animation protection, same-file `.auto` overwrite protection, and HDR gain-map preservation).
  - Added `q:auto` / `q=auto` / `min_ssim=...` perceptual auto-quality in `heme-server` with cached `X-Heme-Quality` and `X-Heme-SSIM` headers.
  - Exposed `heme_optimize` in Wasm ABI v1 (`HemeWasm.optimize(...)`) and added the **Auto (SSIM)** preset with live target SSIM slider to `https://heme.cc/convert/`.
- **End-to-End Ultra HDR Gain Maps (iPhone HEIC / Pixel Ultra HDR JPEG ↔ AVIF / JPEG):**
  - Added pixel-free `probe_gain_map_info`, lockstep geometric transforms (`orient`, `crop`, `smartcrop`, `rotate`, `flip`, `flop`, `resize` across SDR base + half/full-res gain maps), and unified JPEG/AVIF gain-map encoding.
  - Automatically preserves Ultra HDR gain maps across `heme convert`, `heme resize`, `heme pipeline`, `heme optimize`, `heme-server`, and `heme.wasm` (with graceful SDR fallback on damaged secondary gain maps, `--strip-gain-map`, and P3-aware `--hdr-tonemap`).
  - Added `gain_map` / `hdr_headroom` reporting in `heme info`, `heme_probe_json`, and live **`HDR`** / **`HDR preserved`** badges in `https://heme.cc/convert/`.
- **TrueType SVG Text & Wrapping (`pkg/ops`, `pkg/codecs`):**
  - Added SFNT `name`/`OS/2`/`head` metadata, `Font.glyph_outline`, and CSS `FontRegistry` matching with fallback chains.
  - Wired TrueType glyph outlines, kerning, Arabic/BiDi shaping, SVG 2 `inline-size` multi-line wrapping, EXIF-oriented `<image>` decoding, and preloaded asset maps into `decode_svg_with_options`.
- **Site SEO, Zero-Credit Samples & Portfolio Links (`site/`):**
  - Added `robots.txt`, `sitemap.xml`, 1200×630 OpenGraph share banners (`og-home.jpg`, `og-convert.jpg`), canonical/Twitter/JSON-LD schema, zero-credit twilight sample photos in `/convert/`, and author links.

### Fixed
- **HEIF / AVIF Orientation Interop (`pkg/codecs`):** Reset EXIF orientation tag after applying HEIC/AVIF `irot`/`imir` transforms (preventing double rotation when converting HEIC → JPEG) and emit ISO/IEC 23008-12 `irot`/`imir` properties on AVIF encode (verified across all 8 EXIF orientations against `heif-dec`, `libvips`, and Apple `sips`).
- **FFI & Wasm Malformed ICC Fallback:** Gracefully drop malformed or channel-mismatched ICC chunks during best-effort sRGB conversion when stripping metadata (`815/815` `--release` tests, `0` lint findings).

## [0.4.2] - 2026-12-27

### Added
- **Local Browser Image Converter (`https://heme.cc/convert/`):** Multi-core Web Worker batch image converter running `heme.wasm` 100% client-side with zero uploads, live size estimates across 13 formats, split-wipe inspector, and ZIP export.

### Fixed
- **Compressed `ALPH` in still lossy WebP (`pkg/codecs`):** Shared headerless VP8L alpha compression with horizontal filtering across still and animated lossy WebP (up to 99.5% smaller transparent WebP files) and avoided allocating a full 32-bit plane for uniform alpha.
- **HEIF / AVIF / AV1 / DNG / BMP / PDF codecs (`pkg/codecs`):** Preserved premultiplied alpha (`prem`), EXIF orientation & ICC metadata on AVIF/HEIC, independent HEIC auxiliary alpha transforms, AVIF gain map clean apertures (`clap`), and limited-range monochrome HEIC consistency; bounded AV1 superblock-padded scratch memory (`102 MiB → 7 MiB` on extreme aspect ratios); fixed DNG `ActiveArea` CFA parity, masked borders, `RATIONAL` tags & repeating black levels; fixed BMP 40-byte optional palette detection and Poppler 1 px rounding at non-72 DPI.
- **SVG rasterizer (`pkg/codecs`):** Fixed CSS child selector matching & specificity, immutable cascade matching, `@import`/`@charset`/`@media` at-rule skipping, CSS `transform` `px`/`deg` units, single-axis `viewBox` sizing, `<pattern href>` inheritance, zero-size `objectBoundingBox` gradients, and moderate-sigma Gaussian blur box-approximation cutoff.
- **Engine, CLI & `heme-server` (`pkg/ops`, `pkg/cli`, `pkg/server`):** Fixed `8000² → 400²` + `blur:16` streaming tile halo cliff (`46.6 s / 2.9 GB → 0.81 s / 43.5 MiB`), empty `--key ""` auth handling, content-hashed remote proxy ETags + TTL revalidation, 16-deep bounded server wait queue, aggregate animated `--max-pixels`, per-animation `smartcrop`/`trim`, case-insensitive `--batch` collisions, `--lut3d` ordering before `--flatten`, single-frame `--page` memory (`61.7 MiB → 10.5 MiB`), `vips resize [n=-1]`, ICC-aware `diff`/`phash`, `watermark` EXIF orientation, and BiDi `+`/`-` + Persian digit handling.
- **FFI, Wasm, `@heme/sharp` & `site/convert/`:** Fixed animated WebP frame-0 decoding, automatic CMYK & non-ICC sRGB conversion, `@heme/sharp` intermediate EXIF preservation & `withoutEnlargement`/`withoutReduction`, converter stale error clearing, grayscale PSD & PNG `eXIf` header sniffing, and interrupted thumbnail re-queueing (`759/759` `--release` tests, `0` lint findings).

## [0.4.0] - 2026-12-27

### Changed
- **Split standalone `heme-server` binary (`pkg/server`) from the `heme` CLI (`pkg/cli`) — 41% smaller CLI:**
  - Moved the HTTP CDN (`server.blood`, `cache.blood`, `signed_url.blood`, `origin_proxy.blood`) into its own `pkg/server` package (`heme-server` binary) so `heme` no longer links `http`, `tls`, or TLS/X.509 crypto dependencies.
  - **`heme` CLI** dropped from **6.04 MB → 3.58 MB** uncompressed (**1.95 MB** gzipped) at full `--opt 2 --lto full` speed.
  - **`heme-server`** ships as its own **4.56 MB** uncompressed (**2.44 MB** gzipped) standalone binary (with `heme-server --root ...`, `heme-server serve ...`, and `heme-server sign-url ...`), with separate GitHub Release archives, Homebrew formula (`brew install DuoSRX/heme/heme-server`), and opt-in installer flags (`install.sh --server`, `$env:HEME_SERVER="1"`).
  - Running `heme serve` or `heme sign-url` now exits with a clear pointer to `heme-server`.
- **Binary & Wasm size optimization (`pkg/codecs`):** Replaced 916 sequential `push_bytes` base64 calls in `jxl_dictionary.blood` and `av1_cdf.blood` with single raw-zlib byte literals (~130 KB smaller across native binaries and `heme.wasm`) and switched release builds to `--opt 2 --lto full`.
- **Custom domain (`https://heme.cc`):** Migrated site, installers (`https://heme.cc/install.sh`, `https://heme.cc/install.ps1`), Wasm playground (`https://heme.cc/playground/`), and Homebrew formulas to `heme.cc` (`721/721` `--release` tests passing across Linux, macOS, Windows & Wasm).

## [0.3.0] - 2026-12-27

### Added
- **Pure-Blood Single-Page PDF Overlay Writer (`pkg/codecs`, `pkg/cli`):** Added `--format pdf` and `--density DPI` (`1..10000`, default `72`) across `convert`, `resize`, `pipeline` (including `--batch`), `composite`, and `watermark`. Emits PDF 1.4 with FlateDecode RGB/Gray image XObjects, `/SMask` soft-mask transparency, and exact `/MediaBox` page sizing (verified byte-identical at 216 DPI with Poppler and `libvips`, including US Letter `612×792 pt` overlays).
- **Drop-In `sharp`-Compatible Package (`bindings/sharp-compat`, `@heme/sharp`):** Zero-dependency fluent `sharp(input)` API for **Node.js 18+** (via `bindings/node` N-API) and **Bun 1.4.5+** (via `bun:ffi` + built-in `bun:ffi` C compiler — zero `node-gyp` or external compiler needed), including TypeScript definitions, `.resize()`, `.extract()`, `.rotate()`, `.flip()`/`.flop()`, `.blur()`, `.sharpen()`, `.grayscale()`, `.flatten()`, `.negate()`, `.normalize()`, `.trim()`, `.modulate()`, `.gamma()`, `.jpeg()`/`.png()`/`.webp()`/`.avif()`/`.tiff()`/`.raw()`, `.metadata()`, `.clone()`, `.toBuffer()`, and atomic `.toFile()` (15/15 tests passing on Node 18/25 & Bun 1.4.5/1.5).
- **`stdin`/`stdout` Pipe I/O & Drop-In `vips` CLI Shims (`pkg/cli`):**
  - Added `-` stdin/stdout streaming support across `info`, `convert`, `resize`, and `pipeline` (e.g. `cat photo.png | heme convert - - --format webp > out.webp`).
  - Added drop-in `heme vips`, `heme vipsthumbnail`, and `heme vipsheader` shims — plus BusyBox-style `argv[0]` multi-call dispatch so symlinking `vips`/`vipsthumbnail`/`vipsheader` → `heme` works transparently, including `[Q=85,strip,optimize_coding]` bracket option syntax.
- **`imgproxy`-Compatible HMAC-SHA256 Signed URLs & SSRF-Safe Remote Origin Proxy (`pkg/cli`):**
  - Added `heme sign-url --key HEX --salt HEX [--signature-size N] /PATH` and `heme serve --key HEX --salt HEX [--signature-size N]` matching official `imgproxy` test vectors with constant-time verification prior to URL decoding (returning HTTP `403` on missing, tampered, or query-smuggled requests).
  - Added `heme serve --allow-origin ORIGINS [--max-remote-bytes N]` for HTTP/HTTPS remote image proxying with explicit origin allowlists, DNS-level RFC 6890 / loopback / link-local / metadata IP blocking, per-hop redirect validation, HTTPS downgrade prevention, streaming body caps, and LRU caching.
- **Visual Diff, Heatmaps & Perceptual Hashing (`pkg/ops`, `pkg/cli`):**
  - Added `heme diff A B [--out HEATMAP.png] [--delta-e N] [--threshold RATIO] [--ignore-alpha] [--json]` computing parallel pixel diffs, MAE/RMSE, RGB & luma PSNR, windowed SSIM, scaled OKLab ΔE (0–100), color-coded heatmaps, and CI-friendly exit code `1` on regression.
  - Added `heme phash INPUT [--compare OTHER] [--json]` computing 64-bit `dHash` (gradient hash) and `pHash` (32×32 DCT hash) with Hamming distance and similarity reporting.
- **Adobe/Resolve `.cube` 1D & 3D LUT Color Grading (`pkg/ops`, `pkg/cli`):**
  - Added pure-Blood `.cube` parser, serializer, and parallel Sakamoto tetrahedral 3D LUT evaluator with intensity blending and 5 built-in film presets (`warm_film`, `teal_orange`, `bleach_bypass`, `noir`, `vintage_fade`).
  - Wired `--lut3d FILE [--lut3d-intensity 0..1]` into CLI commands and `lut3d:PRESET[:INTENSITY]` into both `--ops` and `heme serve` URLs.
- **Packaging, Homebrew & Full CI Coverage (`Formula/heme.rb`, `.github/workflows/`):**
  - Added in-repo Homebrew formula `Formula/heme.rb` (`brew install DuoSRX/heme/heme`) and automated `heme.rb` generation in releases.
  - Added prebuilt `libheme-{tag}-{target}` (`cdylib` + `staticlib` + `include/heme.h`) release archives across all 4 platforms (`macos-arm64`, `linux-x86_64`, `linux-arm64`, `windows-x86_64`).
  - Expanded CI to test all 5 native bindings + `@heme/sharp`, build & execute real `heme.wasm` in Node.js (`pkg/wasm/web/heme-wasm.e2e.mjs`), and run Windows x86-64 builds & tests (`719/719` `--release` tests, `0` lint findings).

## [0.2.4] - 2026-12-26

### Added & Fixed (12-Corpus Conformance Upgrade — 0 Crashes Across 3,500+ Real-World Files)
- **JPEG XL ISO/IEC 18181-3 (`40/40`, 100% conformance):** Added JXL YCbCr decoding, 2×/4×/8× upsampling, patches, splines, noise synthesis, layered frame blending, non-alpha extra channels, premultiplied alpha association, custom transfer curves/ICC metadata, and grayscale XYB accuracy (`4/40 → 40/40` passing all ISO floating-point peak and RMS thresholds within 1 native sample level).
- **AVIF & HEIC (`+93` files matching `heif-dec` within ±1; `0` mismatches on `av1-avif` + `libavif`):** Added AVIF `grid` tiled primary & auxiliary alpha decoding, `clap` clean apertures, 12-bit Professional profile stills, AV1 Intra Block Copy (`av1_intrabc.blood`), key-frame film grain synthesis (`av1_grain.blood`), independent color/alpha transforms, container color-range signaling, monochrome preservation, and Netflix deblocking fixes (`213/213` matched at `99.99 dB` median PSNR).
- **SVG (`resvg-test-suite`: `1,621/1,679` rendered, `96.55%`, MAE halved `5.89 → 2.98`):** Added CSS length units (`pt`, `pc`, `mm`, `cm`, `in`, `em`, `ex`, `rem`), `<style>` stylesheet rules, dashed strokes, text coordinate lists, `FillPaint`/`StrokePaint`/graceful `BackgroundImage` filter inputs, `feComponentTransfer`, `feMorphology`, `feConvolveMatrix`, `feTile`, `feImage`, lighting, turbulence, and all 16 W3C `feBlend` modes while keeping the 2048² benchmark byte-identical (`40.8 ms`).
- **BMP, TIFF, PSD, TGA, WebP & Real Camera RAWs:**
  - **BMP (`+38` files, `11/11` Wuffs BMPs):** Added OS/2 `BITMAPCOREHEADER`, 1/4/8-bit paletted, 16/32-bit `BI_BITFIELDS`/`BI_ALPHABITFIELDS`, and `BI_RLE4`/`BI_RLE8`.
  - **TIFF (`+9` files, `0` failures):** Added legacy non-early-change LZW, padded deflate strips, palette (`Photometric=3`), planar (`PlanarConfiguration=2`), and sub-byte packing.
  - **Camera RAWs (`12/12` real CC0 `raw.pixls.us` files across Canon/Nikon/Sony/Olympus/Panasonic/Blackmagic/Samsung):** Added Nikon & Olympus MakerNote preview extraction, rendered TIFF SubIFD previews, and packed/tiled Bayer DNG preview demosaicing.
  - **WebP (`131/131` vs `dwebp -pam`), PSD (`gray0` GrayAlpha fix), TGA (`18/18` exact), and ICC v3.4 (`10/10` on `lcms2` testbed).**

## [0.2.3] - 2026-12-26

### Security & Reliability
- **`heme serve` saturation & blur DoS hardening (`pkg/cli`):** Offloaded heavy transforms off the reactor with bounded concurrency (immediate `503` when saturated while `/health` and cache hits remain responsive), capped HTTP `sigma <= 50` and cumulative halo budget `<= 256 px`, and fixed `Accept` negotiation to respect `;q=0` rejections (`406 Not Acceptable`).
- **Decoder resource bounds (`pkg/codecs`):** Eliminated AVIF quadratic ICC profile copying before dimension checks, cached HEIC `hvcC` across grid tiles and capped VPS NALs, enforced `anim_budget()` unconditionally on GIF animations, enforced 16 MiB `PROFILE_LIMIT` on TIFF & still WebP ICC/EXIF, borrowed contiguous JXL `jxlc` streams without pre-check duplication, eliminated VP8L constant-color 4px tile allocation storms, streamed multi-tile AVIF plane joins to halve peak RAM, and rejected unsupported `trellis: true` in `JpegStreamWriter.start` cleanly.
- **Core & Wasm boundary safety (`pkg/core`, `pkg/wasm`):** Validated `TileBuffer` backing storage in `Pipeline.add_raster` and snapshotted Wasm-memory-backed caller views in `heme-wasm.js` before `blood_alloc` to prevent buffer detachment on `memory.grow`.

### Fixed
- **Large-radius blur & streaming performance (`pkg/core`, `pkg/ops`, `pkg/cli`):** Added reduced-grid Gaussian blur & Lab sharpening for `σ > 16` (3000×2000 `blur:200` dropped from >10 min CPU to ~180 ms; `sharpen_lab:200` from 14 s to 183 ms while staying exact through `σ = 16`), fixed `Nearest` downscale demand (1 pixel instead of full frame), and applied the 8 MiB `stream_config` source-window budget to streaming JPEG output.
- **Codec correctness (`pkg/codecs`):** Fixed AVIF `imir` mirror axis (matching ISO 23008-12 / `heic.blood`), AVIF EXIF `cdsc` selection and TIFF offset skip, AVIF/HEIC CICP & JXL AdobeRGB color tagging, animated AVIF finite `loop_count` & metadata preservation, PSD saved-alpha vs transparency detection + white-matte removal + indexed `0x0417` transparency, TGA 2.0 premultiplied alpha, high-precision U16/F32 unpremultiplication, streaming PNG empty dynamic DEFLATE blocks, and `options.page` selection in `probe_ico` & `decode_image`.
- **SVG rasterizer (`pkg/codecs`):** Fixed `<linearGradient>`/`<radialGradient>` `href` template inheritance, `<symbol>` viewport clipping for overhanging strokes, nested `<svg>` viewports, per-primitive filter subregions, and O(1) 3-pass sliding box approximation for large Gaussian blurs (`σ > 21.3`).
- **CLI, FFI, Wasm, ICC & BiDi (`pkg/cli`, `pkg/ffi`, `pkg/wasm`, `pkg/ops`):** Fixed `extend:mirror`/`wrap` on forward-only PNG/JPEG streams, CLI streaming JPEG pixel-format guard (16-bit / GrayAlpha8 fallback) and late PNG `eXIf`, animated WebP→AVIF `--to-srgb`, `grayscale` ICC clearing across CLI/FFI/Wasm, in-place EXIF `orient` patching, `sharpen_lab` CLI validation, `watermark --flatten` parity, JPEG late-EXIF shrink guard, FFI & Wasm embedded ICC→sRGB rendering, Wasm `blur_linear` / EXIF dimension updates / `smartcrop` raster reuse, ICC flat-TRC byte cache, BiDi UAX #9 W2/W4/W5 numbers (`12/25/2026`, `03-1234567`, `$50`, `50%`), wrapped `fit_font_size`, reusable `CanvasScan`, and MacRoman format-0 cmap lookup.

## [0.2.2] - 2026-12-26

### Added
- **Ultra HDR / ISO 21496-1 HDR Gain Maps (`pkg/codecs`):**
  - Full ISO 21496-1 binary `APP2`/`tmap` & Adobe `hdrgm`/GContainer XMP metadata parsing and serialization.
  - Gain map extraction across Ultra HDR JPEG (CIPA MPF `APP2` + GContainer), AVIF (`tmap`), and HEIC (Apple `auxC`), synchronized gain map + base resizing, HDR linear reconstruction at arbitrary display headroom, ACES/Reinhard tone mapping, and Ultra HDR JPEG & AVIF re-embedding (verified with Apple ImageIO and `libultrahdr`, 102,400 mutation trials clean).
- **Image Statistics, Dominant Color & Placeholders (`pkg/ops`, `pkg/cli`):**
  - Single-pass per-channel `min`/`max`/`mean`/`stddev`/`entropy`/256-bin histograms, Laplacian sharpness, and alpha-weighted dominant color & palette extraction.
  - Spec-compliant **ThumbHash** and **BlurHash** encode/decode (verified against Evan Wallace's ThumbHash and Wolt's BlurHash reference vectors; 32,000 randomized decoder trials clean) and `heme stats` CLI subcommand (`--json`, `--palette`, `--thumbhash`, `--blurhash`, `--histogram`).
- **Animated AVIF (`avis` sequence tracks, `pkg/codecs`, `pkg/cli`):**
  - Spec-compliant ISOBMFF `avis`/`moov`/`trak`/`stbl` sequence muxer & parser with frame-zero `meta` still posters, optional auxiliary alpha tracks (`auxi`/`auxC`), serial & parallel multi-frame decode/encode, and full CLI/animation transcoding (`GIF`/`WebP`/`AVIF` ↔ animated `AVIF` + `--page`/`--first-frame`; byte-exact lossless interop verified against `heif-dec 1.23.7` and `libvips 8.19`).
- **PNG 16-bit Streaming Writer & Adaptive Filter Effort Tuning (`pkg/codecs`):**
  - Nine `PngFilterStrategy` variants (`Auto`, `None`, `Sub`, `Up`, `Average`, `Paeth`, `MinSum`, `Bigram`, `Brute`) with SIMD-specialized MinSum + bounded Paeth, entropy/bigram scoring at levels 7–8, and real DEFLATE trial selection at level 9 across serial, parallel, Adam7, and streaming `PngStreamWriter`.
  - Fused 16-bit big-endian packing & unpremultiplication across all 4 layouts (`Gray`, `GrayAlpha`, `Rgb`, `Rgba`), cutting 2048² Yosemite level-1 encode time by ~15% (`5.79 ms → 4.93 ms`) and verified byte-exact across all 12 streamed 16-bit combinations with `libpng 1.6.59` and ImageMagick.

## [0.2.1] - 2026-12-26

### Added
- **Four new pure-Blood codecs (`pkg/codecs`):**
  - **ICO (`image/vnd.microsoft.icon`):** Multi-frame PNG and BMP/DIB (1/4/8/24/32-bit XOR + AND masks) decoding with automatic largest-frame or `--page` selection, plus ICO encoding.
  - **TGA (`image/x-tga`):** Uncompressed and RLE colormapped, truecolor (15/16/24/32-bit), and grayscale decoding (all origin orientations) plus TGA encoding.
  - **PSD (`image/vnd.adobe.photoshop`):** PSD v1 / PSB v2 merged composite preview decoder (Raw and PackBits RLE, 8/16-bit Grayscale, Indexed, RGB/RGBA, and inverted CMYK) with `8BIM` ICC/EXIF extraction.
  - **Camera RAW preview extractor (`CR2`, `NEF`, `ARW`, `DNG`, `ORF`, `RW2`):** TIFF-IFD/SubIFD/Panasonic-`0x002E` embedded full-resolution JPEG preview decoder with DCT shrink-on-load, parallel decode, and IFD0 EXIF orientation & ICC preservation.
- **Expanded SVG 1.1 / SVG 2 rasterizer (`pkg/codecs`):** Added `<clipPath>`, `<use>`/`<symbol>`, `<mask>` (luminance & alpha), `<filter>` (`feGaussianBlur`, `feDropShadow`, `feOffset`, `feFlood`, `feColorMatrix`, `feComposite`, `feBlend`, `feMerge`), `<pattern>`, inline data-URI `<image>`, and `<text>`/`<tspan>` with a self-contained proportional vector font and strict recursion/expansion budgets (46.1–55.4 dB RGB PSNR and >0.9992 SSIM vs `librsvg`).
- **`heme composite` & `heme watermark` CLI commands + advanced text layout (`pkg/ops`, `pkg/cli`):**
  - `FontChain` multi-font fallback, word wrapping, auto-size-to-fit (`--fit-width`/`--fit-height`), Gaussian-blurred drop shadows (`--shadow-blur`), optional 2× supersampling, Unicode BiDi RTL reordering with bracket mirroring, and Arabic contextual shaping (Presentation Forms-B + Lam-Alef ligatures).
  - `heme composite` and `heme watermark` (text or logo, all 20 blend modes, 9-point gravity anchoring, rotation, tiling, opacity).
- **Production CLI controls & lenient partial decoding (`pkg/cli`, `pkg/codecs`, `pkg/ops`):**
  - `--flatten COLOR` (and `flatten:COLOR` pipeline op) for alpha compositing before opaque JPEG/preview output.
  - `--first-frame` and `--page N` for single-frame/page extraction from animated GIF/WebP, multi-page TIFF, and multi-entry ICO.
  - `--max-pixels N` to override the default 256 MP decode ceiling (verified streaming >268 MP PNG/JPEG/TIFF crops).
  - `--to-srgb` to convert Display P3, Adobe RGB, custom ICC, and CMYK sources to sRGB via Heme's ICC 3D CLUT engine and strip the source profile.
  - `--lenient` (`DecodeOptions.lenient`) for partial pixel recovery on truncated baseline/progressive JPEGs and PNGs, matching `libvips` default `fail-on=none`.

## [0.2.0] - 2026-12-26

### Added
- **One-line verified binary installers & `linux-arm64` release target:** SHA-256 verified installers (`install.sh`, `install.ps1`) and prebuilt `linux-arm64` release archives alongside `macos-arm64`, `linux-x86_64`, `windows-x86_64`, and `wasm32`.
- **Pure-Blood JPEG XL (`JXL`) codec (`pkg/codecs`):** ISO/IEC 18181 bare codestream and ISOBMFF container (`JXL `/`jxlc`/`jxlp`/`Exif`/`brob`) support with Modular lossless and VarDCT lossy decode & encode, 8/16-bit RGB/RGBA/Grayscale, multi-group parallel execution, CLI (`--format jxl`), `heme info`, and `Accept: image/jxl` negotiation in `heme serve`.
- **Full ICC v2/v4 3D CLUT engine & perceptual color spaces (`pkg/ops`):** Matrix/TRC (`curv`/`para`) and 3D/4D CLUT (`mft1`/`mft2`/`mAB`/`mBA`) execution with rendering intents, black-point compensation, and CMYK → sRGB transforms; `Oklab`/`Oklch`, `CIELAB`/`LCh`, `CIE XYZ`, `HSV`, `scRGB`, DeltaE (`ΔE76`, `CIEDE2000`, `Oklab`), and Lab-lightness sharpening (`sharpen_lab` / `shlab` in CLI and HTTP).
- **Rich metadata module (`pkg/codecs`):** Arbitrary EXIF IFD0/ExifIFD/GPS/Interop tag reading and editing across all 12 TIFF field types, XMP (`XmpPacket`), IPTC-IIM (`IptcDocument` + Photoshop `8BIM`), PNG `tEXt`/`zTXt`/`iTXt`, and GIF Comment Extensions.
- **Non-seekable stream I/O & `heme serve` LRU cache (`pkg/core`, `pkg/cli`):** Bounded `BufferedByteSource`/`BufferedByteSink` sequential byte streams and thread-safe O(1) memory-capped LRU response cache in `heme serve` (`--cache-mb`, default 64 MiB, `X-Heme-Cache: HIT|MISS|BYPASS`).
- **C ABI (`pkg/ffi`) & language bindings (`bindings/{c,node,python,rust,go}`):** Pure-Blood zero-`std.Unsafe` `libheme` ABI v1 (`heme_abi_version`, `heme_version_string`, `heme_probe`, `heme_render_rgba`, `heme_transcode`, `heme_buffer_free`) supporting shared (`cdylib`) and static (`staticlib`) builds, with in-tree C, Node.js (N-API `sharp`-style), Python (`ctypes`), Rust, and Go (`cgo`) bindings.
- **TrueType text rendering & canvas drawing primitives (`pkg/ops`):** Pure-Blood SFNT/TrueType font parser & antialiased scanline text/watermark renderer (`Font.parse`, `measure_text`, `render_text`, `draw_text`, `draw_watermark`, zero `fontconfig`/FreeType) plus antialiased shapes (`draw_rect`, `draw_rounded_rect`, `draw_circle`, `draw_ellipse`, `draw_line`, `draw_polyline`, `draw_polygon`, `draw_flood`).
- **Pure-Blood HEIC / HEIF (HEVC Intra) decoder (`pkg/codecs`):** ISOBMFF `hvc1` and iPhone-style parallel `grid` tiled HEIC decoding with `irot`/`imir`/`clap`, auxiliary alpha, EXIF/ICC, and 8/10-bit H.265 Intra (CABAC, 35 intra modes, DST/IDCT, deblocking, SAO).

## [0.1.0] - 2026-12-26

### Added
- **Streaming Tile DAG Engine (`pkg/core`):** Zero-`unsafe`, zero-GC, arena-indexed lazy `Pipeline` DAG with `PixelFormat` (`U8`/`U16`/`F32`), `ColorSpace`, `TileRect`/`Halo` demand propagation, `BorderMode`, and parallel `par_for_chunks_mut` strip/tile execution.
- **Image Operators (`pkg/ops`):**
  - Linear-light separable resampling (`BoxShrink`, `Lanczos3`, `Lanczos2`, `Mitchell`, `Bicubic`, `Bilinear`, `Box`, `Nearest`).
  - Attention, Entropy, and Centre **SmartCrop** (`compute_smartcrop_rect`, `compute_smartcrop_aspect`, `smartcrop_image`).
  - Geometry (`crop`, `extend`, `flip`, `flop`, 90° and affine `rotate`, `trim`, EXIF auto-orient), filters (`blur_linear`, `box_blur`, unsharp mask `sharpen`), 20 Porter-Duff & photo blend modes, tone/color operators (`gamma`, `modulate`, `grayscale`, `threshold`, `negate`, `normalize`, `levels`, `color_matrix`, `lut_1d`), and ICC v2/v4 classification (`sRGB`, `DisplayP3`, `AdobeRGB`, `CMYK`).
  - 22 `pkg/verify` differential tile-seam and boundary properties.
- **Pure-Blood Codecs (`pkg/codecs`):**
  - **PNG:** Streaming `Fd` reader (incremental RFC 1950/1951 zlib inflater), parallel SIMD streaming writer (`PngStreamWriter`), Adam7, 1/2/4/8/16-bit, palette/`tRNS`, `iCCP`/`eXIf`, and **PNG-8 perceptual palette quantization** (`quantize_rgba_palette`, `encode_png_palette`).
  - **JPEG:** Streaming MCU-row reader, parallel `DRI` strip writer, ITU-T T.81 progressive `SOF2` with 2-pass optimal Huffman, 1/2, 1/4, and 1/8 DCT shrink-on-load, selectable chroma subsampling (`4:2:0`, `4:2:2`, `4:4:4`, `Gray`), Viterbi **trellis quantization**, **overshoot deringing**, and EXIF/ICC preservation.
  - **AVIF:** Built-in ISOBMFF/MIAF box parser & writer (`ftyp`/`meta`/`pitm`/`iloc`/`iinf`/`iref`/`iprp`/`auxC`/`Exif`/`rICC`) and pure-Blood **AV1 Intra-frame** 8-bit/10-bit decoder & parallel tile encoder with auxiliary alpha support (1,342/1,342 external interop cases verified against `heif-enc`/`libvips`/`aomenc`).
  - **WebP:** VP8 lossy (4×4 RDO + SIMD deblocking), VP8L lossless (adaptive predictors, LZ77, canonical Huffman), `ALPH`, and streaming **animated WebP** (`VP8X`/`ANIM`/`ANMF`) decode & encode with transparent-delta compression.
  - **GIF:** Variance-weighted quantization with Lloyd refinement, O(1)-reset hash LZW, and streaming **animated GIF** compositing, disposal methods, and frame-diff encoding.
  - **TIFF:** Streaming `pread` scanline reader & windowed strip writer (`II`/`MM`, strips/tiles, LZW/Deflate/PackBits, `Predictor=2`, 8/16-bit).
  - **SVG:** Parallel antialiased SVG 1.1 rasterizer (paths, cubic/quadratic Beziers, arcs, linear/radial gradients, transforms).
  - **QOI & BMP:** Pure-Blood readers and writers.
- **CLI & HTTP Image Server (`pkg/cli`):**
  - `heme info`, `convert`, `resize`, `pipeline` (single + `--batch`), `bench`, and `serve`.
  - Automatic JPEG DCT shrink-on-load, `--smartcrop`, `--palette`/`--colors`, `--trellis`/`--deringing`/`--subsampling`, `.avif` I/O, and automatic multi-frame animation preservation on GIF↔WebP.
  - `imgproxy`-style HTTP CDN server (`heme serve`) with `Accept: image/avif` and `image/webp` negotiation, strong ETags with `If-None-Match` HTTP 304 short-circuiting, and path-traversal defenses.
- **WebAssembly & Workbench (`pkg/wasm`, `pkg/workbench`):**
  - Standalone zero-host-import `wasm32-unknown-unknown` cdylib (`heme.wasm`) with zero-dependency ES module wrapper (`heme-wasm.js`).
  - Native desktop GPU & browser Split-Wipe visual pipeline workbench with live PSNR/SSIM telemetry and `--headless-render`.
- **Benchmarks & Packaging (`bench/`, `.github/workflows/`):**
  - Fair matched-settings benchmark harness (`bench/compare.py`, `bench/vips_driver.c`) supporting synthetic and real DSLR corpora.
  - GitHub Actions CI, GitHub Pages Wasm Playground deployment, and multi-platform release archive workflow (`.tar.gz`, `.zip`, `wasm32`, `SHA256SUMS.txt`).
