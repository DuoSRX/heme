# Roadmap

Planned work for Heme in priority order. Completed milestones are documented in [CHANGELOG.md](CHANGELOG.md).

## Next

1. **Develop pipeline performance & GPU compute (`heme.develop`)**
   - **CPU stage caching (`DevelopCache`) + draft drags:** cache post-denoise, post-spot/mask, guided-filter base planes, and mask alpha planes keyed by upstream recipe fields so downstream tone/color/grading/vignette/grain drags run in ~5–10 ms on CPU across Desktop, Server, and WebAssembly.
   - **Opt-in GPU compute backend (Metal first, cross-platform later):** MSL compute kernels using Blood's `abi` (auto-generated `.metal` structs from `@repr(C)` Blood types), `gpu` resource/fence/cache primitives, and unified-memory shared buffers on Apple Silicon, targeting ~1–4 ms warm `1920×1280` slider updates, ~10–20 ms NR/Clarity drags, and 3–5× faster full-resolution exports — verified within `≤ 1 LSB` against the pure-Blood CPU reference oracle (with future Vulkan/DX12 and WebGPU backends).
   - **Darkroom & retouching depth:** parametric tone curve (movable region splits), Point Color, Camera Calibration, PatchMatch content-aware Fill, Red Eye / Pet Eye removal, Auto Mask & Refine Edges for local masks, synthetic Lens Blur (depth-of-field bokeh), Auto Straighten & Auto Upright (Auto/Level/Vertical/Full/Guided perspective), and output sharpening.
   - **Photo merge & HDR output:** auto-aligned, deghosted HDR Merge, Panorama stitching (spherical/cylindrical/perspective + boundary warp + auto crop), HDR Panorama → DNG, and HDR export encodings (gain-map JPEG, PQ/HLG AVIF, PQ PNG/JPEG XL, float TIFF) plus Visualize HDR diagnostics.
2. **Codec depth, provenance & pyramid output**
   - C2PA / Content Credentials metadata preservation.
   - WebP near-lossless mode, spatial noise shaping (`sns_strength`), and target file-size rate control.
   - JPEG CMYK/YCCK encoding, arithmetic-coded JPEG, and custom progressive scan scripts.
   - Multi-page, pyramidal, tiled, Zstd/JPEG/WebP-compressed, `F32`/`F64`, and BigTIFF (>4 GB) writing.
   - Deep Zoom tile pyramid writer (`dzsave` — DZI, Google, Zoomify, IIIF).
   - Header-only fast path for `heme_probe` (JPEG, PNG, WebP, GIF, AVIF, TIFF) so `Probe` + `Transcode` integrations avoid paying a full pixel decode.

## Later

3. **Camera RAW expansion & 3rd-party RAW test suite**
   - [`heme.raw`](pkg/raw/README.md) now decodes Sony ARW and uncompressed or lossless JPEG Bayer DNG. Extend DNG support to LinearRaw, Apple ProRAW, JPEG XL and embedded lens correction opcodes.
   - Add Canon CR2/CR3 (lossless & C-RAW), Nikon NEF, Fujifilm RAF (Bayer & X-Trans), Olympus ORF, Panasonic RW2 / Leica RWL, Pentax PEF, and Samsung SRW.
   - Fast bilinear lens-correction draft resampler for interactive 1:1 RAW panning.
   - Automated 3rd-party RAW conformance & quality test suite:
     - Curated CC0 [raw.pixls.us](https://raw.pixls.us/) corpus across camera bodies and compression modes validated against LibRaw / RawSpeed as a golden oracle (decoded sensor pixels, black/white levels, active/crop rects, EXIF orientation, WB, color matrices, and embedded lens profiles).
     - Kodak (24) and McMaster (18) synthetic-Bayer demosaicing benchmark (CPSNR / SSIM regression gate for RCD and future demosaicers).
     - Recipe-based `heme.develop` CIE ΔE 2000 integration regression harness (and optional MIT-Adobe FiveK Auto Tone/WB and SIDD/DND denoise evaluations).
     - Malformed RAW fuzz/regression corpus (corrupt TIFF/IFD/Huffman/SOF3/ARW2/CR3 headers).
4. **Specialty formats**
   - PDF page rasterization.
   - JPEG 2000 (`JP2`/`J2K`).
   - HDR and scientific formats (OpenEXR, Radiance HDR, FITS, NIfTI, OpenSlide).
5. **Scientific & computer-vision operators**
   - Arbitrary N-band multispectral images (>4 channels) and `F64`/complex pixel formats.
   - FFT/iFFT, morphology (erode, dilate, median, rank), Sobel/Canny edge detection, Hough transform, connected components (`labelregions`), displacement-map warps (`mapim`), and image stitching (`mosaic`).
