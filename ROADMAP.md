# Roadmap

Planned work for Heme in priority order. Completed milestones are documented in [CHANGELOG.md](CHANGELOG.md).

## Next

1. **Ultra HDR / HDR Gain Maps (ISO 21496-1)**
   - Read, resize/transform in sync with the base image, tone-map, and re-embed HDR gain maps across JPEG (MPF + XMP), AVIF, and HEIC.
2. **Image stats, dominant color & placeholders**
   - Per-channel statistics (min/max/mean/stddev/entropy/histograms), dominant color extraction, and ThumbHash / BlurHash placeholder generation.
3. **Expanded SVG 1.1 / SVG 2 support**
   - `<clipPath>`, `<use>`, `<mask>`, `<filter>`, `<pattern>`, `<image>`, and `<text>`.

## Later

4. **Codec depth, provenance & pyramid output**
   - Animated AVIF (`avis` / sequence tracks).
   - C2PA / Content Credentials metadata preservation.
   - PNG 16-bit streaming writer and full filter effort tuning.
   - WebP near-lossless mode, spatial noise shaping (`sns_strength`), and target file-size rate control.
   - JPEG CMYK/YCCK encoding, arithmetic-coded JPEG, and custom progressive scan scripts.
   - Multi-page, pyramidal, tiled, Zstd/JPEG/WebP-compressed, `F32`/`F64`, and BigTIFF (>4 GB) writing.
   - Deep Zoom tile pyramid writer (`dzsave` — DZI, Google, Zoomify, IIIF).
5. **Specialty formats**
   - PDF page rasterization.
   - JPEG 2000 (`JP2`/`J2K`).
   - HDR, Camera RAW, and scientific formats (OpenEXR, Radiance HDR, DNG/RAW, FITS, NIfTI, OpenSlide).
6. **Scientific & computer-vision operators**
   - Arbitrary N-band multispectral images (>4 channels) and `F64`/complex pixel formats.
   - FFT/iFFT, morphology (erode, dilate, median, rank), Sobel/Canny edge detection, Hough transform, connected components (`labelregions`), displacement-map warps (`mapim`), and image stitching (`mosaic`).
