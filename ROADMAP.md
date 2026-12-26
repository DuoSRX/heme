# Roadmap

Planned work for Heme in priority order. Completed 0.1.0 milestones are documented in [CHANGELOG.md](CHANGELOG.md).

## Next

1. **JPEG XL (`JXL`) codec**
   - Pure-Blood decode and encode (lossless modular and lossy VarDCT), progressive frames, and container metadata.
2. **Full ICC v2/v4 3D CLUT engine & perceptual color spaces**
   - Arbitrary 3D LUT ICC profile execution (perceptual, relative colorimetric, saturation intents; black-point compensation; print CMYK profiles such as SWOP and FOGRA39).
   - Perceptual working color spaces (`Oklab`/`Oklch`, `CIELAB`, `LCh`, `XYZ`, `HSV`, `scRGB`) and Lab-lightness sharpening.
3. **Rich metadata read/write**
   - Arbitrary EXIF tag reading and editing, plus XMP, IPTC, and PNG/GIF text chunks across codecs.
4. **Streaming I/O & HTTP server caching**
   - Non-seekable stream `Source`/`Target` support (`stdin`, sockets, and callback readers/writers without requiring a seekable file descriptor).
   - Configurable in-process LRU response/tile cache for `heme serve` with strict memory caps.
5. **C ABI & language bindings**
   - Stable C ABI (`libheme`) for embedding from Node (`sharp`-style), Python, Go, and Rust.

## Later

6. **Expanded SVG 1.1 / SVG 2 support**
   - `<clipPath>`, `<use>`, `<mask>`, `<filter>`, `<pattern>`, `<image>`, and `<text>`.
7. **Text rendering & vector drawing primitives**
   - TrueType/OpenType text rasterization, Unicode shaping, font fallback, RTL/CJK support, and text watermarks.
   - Canvas drawing primitives (`draw_rect`, `draw_circle`, `draw_line`, `draw_flood`).
8. **Codec depth & pyramid output**
   - Animated AVIF (`avis` / sequence tracks).
   - PNG 16-bit streaming writer and full filter effort tuning.
   - WebP near-lossless mode, spatial noise shaping (`sns_strength`), and target file-size rate control.
   - JPEG CMYK/YCCK encoding, arithmetic-coded JPEG, and custom progressive scan scripts.
   - Multi-page, pyramidal, tiled, Zstd/JPEG/WebP-compressed, `F32`/`F64`, and BigTIFF (>4 GB) writing.
   - Deep Zoom tile pyramid writer (`dzsave` — DZI, Google, Zoomify, IIIF).
9. **Specialty formats**
   - PDF page rasterization.
   - JPEG 2000 (`JP2`/`J2K`).
   - HDR, Camera RAW, and scientific formats (OpenEXR, Radiance HDR, DNG/RAW, FITS, NIfTI, OpenSlide).
   - HEIC/HEIF (HEVC).
10. **Scientific & computer-vision operators**
    - Arbitrary N-band multispectral images (>4 channels) and `F64`/complex pixel formats.
    - FFT/iFFT, morphology (erode, dilate, median, rank), Sobel/Canny edge detection, Hough transform, connected components (`labelregions`), displacement-map warps (`mapim`), and image stitching (`mosaic`).
