# heme.raw

Opt into sensor decoding by depending on `heme.raw` with the `.Scheduler` capability. The CLI, server, Wasm module, FFI and the preview decoder in `heme.codecs` have no dependency on this package.

```blood
pub fn develop(bytes: [u8]) -> heme.core.RasterImage
    needs { std.tasks.Tasks } fails { heme.core.HemeError } {
    let frame = heme.raw.decode_frame_parallel(bytes, heme.raw.DecodeOptions {})?
    heme.raw.render_parallel(frame, heme.raw.RenderOptions {
        highlights: .Unclip,
        auto_orient: true,
    })?
}
```

Provide `std.tasks.PoolTasks` for parallel calls. The serial functions `decode_frame`, `render` and `render_rect` need no scheduler. For a single render, `decode_and_render_parallel` returns the image and source `Metadata`.

## Reading a file

- `sniff_brand` checks the container signature and recognizes Sony ARW and DNG. Only Sony sensor decoding is implemented.
- `probe` returns a `Probe` with geometry, calibration, `Brand`, `Compression` and source metadata. It checks the sensor payload spans without decoding the samples. Damaged entropy can still fail during decoding.
- `decode_frame` and `decode_frame_parallel` return a reusable `Frame`. Its `probe` field contains the same information returned by `probe`. Its `cfa` field holds the full row-major sensor samples, including masked borders.
- `frame.probe.info` describes the original capture. Missing or invalid EXIF fractions return `.None`. When available, `raw_exif` holds a standalone TIFF metadata tree with sensor and preview links removed. The bytes are empty if preservation fails or `preserve_exif` is false. Parsed fields remain available.
- `extract_preview_jpeg` copies the largest embedded JPEG by pixel area. The preview is independent of the rendered sensor crop.
- Sony decoding supports unpacked words, standard TIFF MSB-first 12/14-bit rows (compression 1), ARW2 delta compression and lossless JPEG strips or tiles. For compression 32767, only ARW2 and unpacked little-endian words are supported. Legacy packed rows return `.UnsupportedFormat`. SOF3 accepts 1–4 equally sampled components and precision 8–16.

## Rendering a viewport

Keep the decoded frame while panning. Rectangles use output pixels after the selected crop, demosaic size and optional EXIF orientation. The rectangle must be nonempty and fit inside that output. The returned raster starts at (0, 0) and matches the corresponding slice of a full render bit-for-bit.

```blood
pub fn viewport(frame: heme.raw.Frame, x: i64, y: i64) -> heme.core.RasterImage
    needs { std.tasks.Tasks } fails { heme.core.HemeError } {
    let rect = heme.core.TileRect { x, y, w: 1600, h: 1000 }
    heme.raw.render_rect_parallel(frame, rect, heme.raw.RenderOptions {
        auto_orient: true,
        output_space: .Srgb,
        output_format: .U8,
    })?
}
```

The default decode limit is 268,435,456 sensor sites. The independent `heme.core.MAX_BUFFER_SAMPLES` limit applies to the requested RGB destination. A 9504 × 6336 F32 RGB image takes about 689 MiB in addition to the input and 117 MiB CFA. A 1600 × 1000 rectangle takes about 18.3 MiB in F32 or 4.6 MiB in U8. Each strip reuses its demosaicing buffers across blocks.

`frame.probe.active_rect` and `crop_rect` use absolute sensor coordinates. The Bayer pattern and four black and white levels share the sensor origin, ordered top left, top right, bottom left, bottom right. Disabling `apply_crop` selects the active area. Demosaicing uses neighbors across crop and viewport edges, with parity-preserving reflection at the active boundaries. `.HalfSize` averages the green pair in each complete quad and drops an unmatched final row or column.

## Color and highlights

Defaults are RCD demosaicing, as-shot white balance, `.Blend`, linear Display P3, F32 and the recommended crop. The image retains the source orientation tag unless `auto_orient` is set.

Black subtraction clamps negative sensor noise to zero before demosaicing so RCD ratio denominators stay positive. All white balance modes divide the gains by the smallest gain. `.Multipliers` accepts relative gains or camera coefficients. `.Auto` uses a deterministic gray-world estimate from unsaturated quads across the selected crop or active area, independent of the viewport.

- `.Blend` reduces chroma when a white-balanced channel exceeds 1.0. It preserves the mean of the three camera channels, keeping highlight detail available for negative `exposure_ev`.
- `.Clip` limits white-balanced samples and clamps the converted, exposed output to [0, 1].
- `.Unclip` with F32 preserves highlight headroom above 1.0 and signed out-of-gamut values after the color matrix.

The matrix and exposure operate in linear light. Choose `.LinearSrgb`, `.LinearDisplayP3` or `.LinearAdobeRgb` for linear output. For encoded output, `.Srgb` and `.DisplayP3` use the sRGB transfer curve and `.AdobeRgb` uses a power of 256/563. F32 and U16 accept all six spaces. U8 requires an encoded space. Integer outputs clip and round to the destination range.

## Verification

Run `export PATH="$HOME/.blood/bin:$PATH" && blood test pkg/raw --release` for offline fixtures. The ARW2 test includes a 32-byte group and independently decoded reference samples from [raw.pixls.us](https://raw.pixls.us/) CC0 capture 3480. The SR2 test also checks the first 16 known stream bytes, independently of its round-trip builder.

For differential checks, run LibRaw's `unprocessed_raw` without scaling or gamma correction. Compare the full PGM raster as big-endian 16-bit words against `frame.cfa`, including the masked borders. The reference captures used during development were 2045, 2414, 3151, 3479, 3480, 3481, 4466, 4822, 6232, 6736 and 6929 from raw.pixls.us. These files and LibRaw are unnecessary for the package tests.

The Sony metadata and sample conventions follow [LibRaw's Sony parser](https://github.com/LibRaw/LibRaw/blob/master/src/metadata/sony.cpp), [active-area trims](https://github.com/LibRaw/LibRaw/blob/master/src/metadata/identify.cpp), [TIFF handling](https://github.com/LibRaw/LibRaw/blob/master/src/metadata/tiff.cpp), [ARW2 sample decoder](https://github.com/LibRaw/LibRaw/blob/master/src/decoders/decoders_dcraw.cpp) and [camera color data](https://github.com/LibRaw/LibRaw/blob/master/src/tables/colordata.cpp). The interpolation stages follow Luis Sanz's [Ratio Corrected Demosaicing](https://github.com/LuisSR/RCD-Demosaicing).
