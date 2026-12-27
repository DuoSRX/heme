# Roadmap

Planned work for Heme in priority order. Completed milestones are documented in [CHANGELOG.md](CHANGELOG.md).

## Next

1. **Codec depth, provenance & pyramid output**
   - C2PA / Content Credentials metadata preservation.
   - WebP near-lossless mode, spatial noise shaping (`sns_strength`), and target file-size rate control.
   - JPEG CMYK/YCCK encoding, arithmetic-coded JPEG, and custom progressive scan scripts.
   - Multi-page, pyramidal, tiled, Zstd/JPEG/WebP-compressed, `F32`/`F64`, and BigTIFF (>4 GB) writing.
   - Deep Zoom tile pyramid writer (`dzsave` — DZI, Google, Zoomify, IIIF).
   - Single-page PDF overlay wrapper (`--format pdf --density DPI`).

## Later

2. **Specialty formats**
   - PDF page rasterization.
   - JPEG 2000 (`JP2`/`J2K`).
   - HDR, Camera RAW (full Bayer demosaicing), and scientific formats (OpenEXR, Radiance HDR, FITS, NIfTI, OpenSlide).
3. **Scientific & computer-vision operators**
   - Arbitrary N-band multispectral images (>4 channels) and `F64`/complex pixel formats.
   - FFT/iFFT, morphology (erode, dilate, median, rank), Sobel/Canny edge detection, Hough transform, connected components (`labelregions`), displacement-map warps (`mapim`), and image stitching (`mosaic`).
