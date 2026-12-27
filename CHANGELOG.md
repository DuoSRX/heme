# Changelog

All notable changes to Heme are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and Heme adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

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
