# Roadmap

Planned work for Heme in priority order. Completed milestones are documented in [CHANGELOG.md](CHANGELOG.md).

## Next

1. **Codec depth, provenance & pyramid output**
   - C2PA / Content Credentials metadata preservation.
   - WebP near-lossless mode, spatial noise shaping (`sns_strength`), and target file-size rate control.
   - JPEG CMYK/YCCK encoding, arithmetic-coded JPEG, and custom progressive scan scripts.
   - Multi-page, pyramidal, tiled, Zstd/JPEG/WebP-compressed, `F32`/`F64`, and BigTIFF (>4 GB) writing.
   - Deep Zoom tile pyramid writer (`dzsave` — DZI, Google, Zoomify, IIIF).

## Later

2. **Camera RAW expansion & 3rd-party RAW test suite**
   - [`heme.raw`](pkg/raw/README.md) now decodes Sony ARW and uncompressed or lossless JPEG Bayer DNG. Extend DNG support to LinearRaw, Apple ProRAW, JPEG XL and embedded lens correction opcodes.
   - Add Canon CR2/CR3, Nikon NEF, Fujifilm RAF / X-Trans, Olympus ORF and Panasonic RW2.
   - Fast bilinear lens-correction draft resampler for interactive 1:1 RAW panning.
   - Automated 3rd-party RAW conformance & quality test suite:
     - Curated CC0 [raw.pixls.us](https://raw.pixls.us/) corpus across camera bodies and compression modes validated against LibRaw / RawSpeed as a golden oracle (decoded sensor pixels, black/white levels, active/crop rects, EXIF orientation, WB, color matrices, and embedded lens profiles).
     - Kodak (24) and McMaster (18) synthetic-Bayer demosaicing benchmark (CPSNR / SSIM regression gate for RCD and future demosaicers).
     - Recipe-based `heme.develop` CIE ΔE 2000 integration regression harness (and optional MIT-Adobe FiveK Auto Tone/WB and SIDD/DND denoise evaluations).
     - Malformed RAW fuzz/regression corpus (corrupt TIFF/IFD/Huffman/SOF3/ARW2/CR3 headers).
3. **Specialty formats**
   - PDF page rasterization.
   - JPEG 2000 (`JP2`/`J2K`).
   - HDR and scientific formats (OpenEXR, Radiance HDR, FITS, NIfTI, OpenSlide).
4. **Scientific & computer-vision operators**
   - Arbitrary N-band multispectral images (>4 channels) and `F64`/complex pixel formats.
   - FFT/iFFT, morphology (erode, dilate, median, rank), Sobel/Canny edge detection, Hough transform, connected components (`labelregions`), displacement-map warps (`mapim`), and image stitching (`mosaic`).
