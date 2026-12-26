# Changelog

All notable changes to Heme are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and Heme adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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
