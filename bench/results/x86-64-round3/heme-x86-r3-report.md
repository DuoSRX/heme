# Heme Round 3 · x86-64 AVX2

All main tables show median milliseconds. The revisions are 24c899f, f346ea8, d2204cb and the uncommitted Round 3 working tree. The reference engines were measured alongside Round 3. In the main tables, a single byte count indicates identical Heme sizes across all four rounds. Peak RSS is the median process high-water mark.

## Results

- VP8 decode moved from 90.74 to **87.54 ms** (-3.5%). The image package measured 64.65 ms.
- VP8L decode moved from 65.82 to **60.64 ms** (-7.9%). The image package measured 51.15 ms.
- JPEG decode moved from 23.09 to **22.20 ms** (-3.9%). The image package measured 15.56 ms.
- JPEG encode moved from 13.04 to **11.59 ms** (-11.1%). The image package measured 8.64 ms.
- PNG L1 RGB moved from 32.50 to **30.57 ms** (-5.9%). The image package measured 19.65 ms.

All five serial gaps to the image package remain. The smaller changes should be read alongside the paired trials below. Every Heme output in the main raw suite matched its Round 2 SHA-256. PNG L1 RGB retained 7,022,746 bytes, compared with 7,470,040 for the image package.

## Raw codecs · Yosemite 2048²

Each engine received one warmup and nine timed fresh processes, rotating execution order. Timing covers the public in-memory codec call. The image package uses RGBA internally. libvips uses RGB. Parallel rows repeat the RGB references. RGBA rows show the image package when available. The brief’s 22.77 and 13.26 ms JPEG medians are the archived R1 figures. R2 measured 23.09 and 13.04 ms. Earlier PNG L6 RGBA values use the nine-run supplementary controls saved in Round 2. All other earlier medians use archived main suites.

| Workload | Baseline | R1 | R2 | R3 | Δ vs R2 | pkg/image | libvips | R3 peak MiB | Bytes |
|:--|--:|--:|--:|--:|--:|--:|--:|--:|--:|
| VP8 decode | 116.98 | 118.05 | 90.74 | 87.54 | -3.5% | 64.65 | 89.62 | 24.83 | 12,582,912 |
| VP8 decode parallel | 58.85 | 59.22 | 52.65 | 49.53 | -5.9% | 64.65 | 89.62 | 25.79 | 12,582,912 |
| VP8 encode | 248.72 | 244.42 | 241.73 | 240.95 | -0.3% | — | 351.53 | 20.57 | 1,176,268 |
| VP8L decode | 104.04 | 103.68 | 65.82 | 60.64 | -7.9% | 51.15 | 101.97 | 37.04 | 12,582,912 |
| VP8L encode | 27.21 | 26.95 | 26.92 | 27.07 | +0.6% | 38.77 | 1462.81 | 36.72 | 5,672,668 |
| VP8L encode RGBA | 90.71 | 89.83 | 27.67 | 27.28 | -1.4% | 38.77 | — | 40.79 | 6,169,232 → 6,169,232 → 5,672,668 → 5,672,668 |
| JPEG decode | 40.56 | 22.77 | 23.09 | 22.20 | -3.9% | 15.56 | 26.67 | 22.70 | 12,582,912 |
| JPEG decode parallel | 13.05 | 11.07 | 11.01 | 10.31 | -6.4% | 15.56 | 26.67 | 20.07 | 12,582,912 |
| JPEG encode | 42.04 | 13.26 | 13.04 | 11.59 | -11.1% | 8.64 | 15.75 | 16.98 | 1,140,911 |
| JPEG encode parallel | 7.47 | 3.34 | 3.26 | 3.07 | -5.7% | 8.64 | 15.75 | 16.91 | 1,140,942 |
| JPEG encode RGBA | 59.00 | 13.64 | 13.27 | 12.26 | -7.6% | 8.64 | — | 20.88 | 1,140,911 |
| PNG decode | 30.12 | 30.47 | 29.53 | 29.30 | -0.8% | 31.32 | 51.62 | 30.64 | 12,582,912 |
| PNG L1 encode | 36.65 | 36.22 | 32.50 | 30.57 | -5.9% | 19.65 | 223.50 | 34.16 | 7,022,946 → 7,022,946 → 7,022,746 → 7,022,746 |
| PNG L1 encode parallel | 15.07 | 14.89 | 12.47 | 12.21 | -2.1% | 19.65 | 223.50 | 40.41 | 7,022,946 → 7,022,946 → 7,022,746 → 7,022,746 |
| PNG L1 encode RGBA | 52.65 | 51.78 | 43.28 | 40.41 | -6.6% | 19.65 | — | 43.20 | 8,073,744 → 8,073,744 → 8,073,776 → 8,073,776 |
| PNG L6 encode | 80.59 | 80.94 | 75.52 | 75.52 | +0.0% | — | 303.78 | 34.91 | 6,793,079 |
| PNG L6 encode parallel | 61.20 | 59.45 | 59.07 | 59.29 | +0.4% | — | 303.78 | 44.04 | 6,793,079 |
| PNG L6 encode RGBA | 113.44 | 113.69 | 109.59 | 109.76 | +0.2% | — | — | 43.66 | 7,631,508 |

### Paired controls

These are separate 24-pair trials of the two native revisions, alternating which version ran first after one warmup. They use the same inputs as the primary measurements.

| Workload | R2 ms | R3 ms | Change |
|:--|--:|--:|--:|
| VP8 decode | 90.654 | 87.244 | -3.8% |
| VP8 parallel | 53.296 | 49.843 | -6.5% |
| VP8L decode | 65.415 | 60.965 | -6.8% |
| JPEG decode | 22.107 | 20.604 | -6.8% |
| JPEG encode | 12.904 | 11.349 | -12.0% |
| PNG L1 | 32.332 | 30.810 | -4.7% |
| PNG L1 parallel | 12.981 | 12.789 | -1.5% |
| PNG L1 RGBA parallel | 15.054 | 14.908 | -1.0% |

### Opaque RGBA

The extended raw harness enables parallel RGBA input. All four revisions rotated over 12 trials after a warmup. Independent decoding matched all RGBA bytes for all 20 outputs. Both PNG levels also produced identical serial and parallel files per revision.

| Workload | Baseline | R1 | R2 | R3 | Δ vs R2 | Bytes |
|:--|--:|--:|--:|--:|--:|--:|
| vp8l rgba | 88.83 | 88.76 | 27.65 | 27.25 | -1.4% | 6,169,232 → 6,169,232 → 5,672,668 → 5,672,668 |
| png1 rgba | 50.01 | 50.71 | 42.17 | 39.95 | -5.3% | 8,073,744 → 8,073,744 → 8,073,776 → 8,073,776 |
| png1 rgba parallel | 17.03 | 17.51 | 15.29 | 14.67 | -4.0% | 8,073,744 → 8,073,744 → 8,073,776 → 8,073,776 |
| png6 rgba | 112.64 | 112.45 | 107.97 | 107.69 | -0.3% | 7,631,508 |
| png6 rgba parallel | 92.02 | 90.66 | 91.41 | 91.45 | +0.0% | 7,631,508 |

## CLI

The unchanged Linux harness includes startup, checks every output dimension and requires nonempty output. Each case has one interleaved warmup.

### Synthetic · 5 runs

Heme was faster than libvips on 12/12 and used less peak RSS on 12/12. The median libvips to Heme time ratio was 2.23×. The median workload change from R2 was -0.3%.

| Workload | Baseline | R1 | R2 | R3 | Δ vs R2 | libvips | ImageMagick | R3 peak MiB | Bytes |
|:--|--:|--:|--:|--:|--:|--:|--:|--:|--:|
| TIFF 5000² | 187.96 | 130.83 | 122.34 | 122.59 | +0.2% | 280.22 | 1442.89 | 29.96 | 55,988,504 |
| JPEG 5000² | 323.22 | 191.00 | 199.29 | 196.68 | -1.3% | 358.03 | 1675.66 | 80.05 | 4,643,788 |
| JPEG thumbnail | 37.31 | 31.88 | 31.20 | 29.30 | -6.1% | 63.73 | 47.44 | 13.79 | 22,773 |
| PNG resize | 73.88 | 72.84 | 65.57 | 65.53 | -0.1% | 127.67 | 351.98 | 28.28 | 1,610,515 |
| PNG → VP8 | 110.29 | 107.05 | 103.89 | 105.30 | +1.4% | 154.91 | 198.62 | 27.68 | 117,858 |
| TIFF rotate + blur | 41.62 | 34.92 | 33.46 | 33.19 | -0.8% | 43.14 | 351.18 | 33.68 | 12,583,320 |
| PNG 5000² | 707.66 | 627.31 | 510.19 | 506.30 | -0.8% | 1566.90 | 4345.28 | 42.89 | 34,864,856 |
| Progressive JPEG | 317.69 | 207.50 | 206.01 | 211.89 | +2.9% | 598.30 | 1874.12 | 98.01 | 4,264,472 |
| VP8 → VP8 | 129.19 | 126.70 | 105.27 | 105.30 | +0.0% | 167.35 | 177.08 | 44.93 | 109,684 |
| PNG → VP8L | 78.41 | 74.81 | 72.73 | 72.27 | -0.6% | 334.16 | 368.34 | 27.71 | 1,602,314 |
| PNG → GIF | 34.55 | 32.87 | 32.13 | 33.15 | +3.2% | 145.36 | 113.78 | 20.84 | 123,622 |
| SVG → PNG | 84.05 | 84.21 | 59.81 | 59.24 | -1.0% | 266.87 | 1238.02 | 34.96 | 1,805,173 |

### Yosemite DSLR · 3 runs

Heme was faster than libvips on 12/12 and used less peak RSS on 12/12. The median libvips to Heme time ratio was 2.26×. The median workload change from R2 was -0.3%.

| Workload | Baseline | R1 | R2 | R3 | Δ vs R2 | libvips | ImageMagick | R3 peak MiB | Bytes |
|:--|--:|--:|--:|--:|--:|--:|--:|--:|--:|
| TIFF 5000² | 176.57 | 119.67 | 114.08 | 119.55 | +4.8% | 297.18 | 1515.80 | 29.90 | 55,991,660 |
| JPEG 5000² | 313.25 | 196.04 | 192.56 | 193.31 | +0.4% | 353.53 | 1672.97 | 80.63 | 6,699,541 |
| JPEG thumbnail | 44.09 | 42.08 | 35.58 | 33.51 | -5.8% | 68.47 | 53.41 | 14.89 | 34,582 |
| PNG resize | 74.16 | 74.67 | 63.37 | 63.52 | +0.2% | 127.77 | 294.44 | 29.84 | 1,795,239 |
| PNG → VP8 | 117.56 | 116.58 | 113.05 | 114.13 | +1.0% | 164.25 | 203.91 | 27.69 | 276,468 |
| TIFF rotate + blur | 42.44 | 34.33 | 36.55 | 33.58 | -8.1% | 42.63 | 342.15 | 33.47 | 12,586,476 |
| PNG 5000² | 653.42 | 596.88 | 458.53 | 458.49 | -0.0% | 1358.65 | 4016.69 | 42.99 | 31,969,599 |
| Progressive JPEG | 311.69 | 211.13 | 207.79 | 206.37 | -0.7% | 657.52 | 1868.04 | 108.74 | 6,156,298 |
| VP8 → VP8 | 138.29 | 133.13 | 128.50 | 124.09 | -3.4% | 196.80 | 207.16 | 45.64 | 271,082 |
| PNG → VP8L | 58.43 | 57.15 | 57.44 | 55.07 | -4.1% | 437.06 | 462.04 | 27.79 | 1,498,500 |
| PNG → GIF | 34.63 | 33.96 | 33.04 | 33.30 | +0.8% | 98.53 | 92.80 | 20.88 | 171,506 |
| SVG → PNG | 82.48 | 81.10 | 58.36 | 57.61 | -1.3% | 265.33 | 1225.39 | 35.58 | 1,805,173 |

All 24 Heme CLI replays matched Round 2 files, and 24/24 matched baseline file hashes. Each VP8L resize matched the corresponding PNG resize after independent RGB decoding. The hashes file records the reference quality scores and file comparisons. The raw JSON includes BT.601 luma PSNR, RGB PSNR and 8×8 luma SSIM.

## Edge checks

The supplied sprite sheet and greyscale Yosemite were decoded with all four raw binaries. The smaller WebP crops and raw PNG encode trials use a dimension-independent harness. The 16² and 33² clocks average 400 calls per process. The PNG CLI tests time full conversion with compression level 1. The 300² fixture was supplied, and the other PNG sizes use top-left Yosemite crops. All files matched the Round 2 bytes and all pixels matched independent RGB results.

| Case | Baseline | R1 | R2 | R3 | Change | Trials | Bytes |
|:--|--:|--:|--:|--:|--:|--:|--:|
| Sprites z6 | 140.06 | 140.88 | 228.5069 | 94.6494 | -58.6% | 9 | 12,582,912 |
| Greyscale z6 | 85.42 | 84.90 | 62.9401 | 43.4698 | -30.9% | 9 | 12,582,912 |
| VP8L 16² | — | — | 0.0138 | 0.0126 | -8.4% | 19 | 768 |
| VP8L 33² | — | — | 0.0234 | 0.0217 | -7.5% | 19 | 3,267 |
| VP8L 257² | — | — | 1.6915 | 1.1614 | -31.3% | 19 | 198,147 |
| PNG L1 300² | — | — | 1.1702 | 1.1261 | -3.8% | 21 | 43,867 |
| PNG L1 parallel 300² | — | — | 1.3673 | 1.5216 | +11.3% | 21 | 43,867 |
| PNG L1 CLI 300² | — | — | 4.6821 | 4.1761 | -10.8% | 21 | 45,616 |
| PNG L1 350² | — | — | 1.2675 | 1.1023 | -13.0% | 21 | 63,172 |
| PNG L1 parallel 350² | — | — | 1.3094 | 1.3328 | +1.8% | 21 | 63,172 |
| PNG L1 CLI 350² | — | — | 6.8734 | 5.4410 | -20.8% | 21 | 70,969 |
| PNG L1 418² | — | — | 1.9230 | 1.8008 | -6.4% | 21 | 115,314 |
| PNG L1 parallel 418² | — | — | 1.8649 | 1.7568 | -5.8% | 21 | 115,314 |
| PNG L1 CLI 418² | — | — | 6.5670 | 6.5160 | -0.8% | 21 | 123,743 |
| PNG L1 480² | — | — | 2.6373 | 2.5247 | -4.3% | 21 | 177,247 |
| PNG L1 parallel 480² | — | — | 2.0820 | 2.0447 | -1.8% | 21 | 177,247 |
| PNG L1 CLI 480² | — | — | 8.2963 | 8.0470 | -3.0% | 21 | 183,466 |
| PNG L1 520² | — | — | 3.1906 | 3.0333 | -4.9% | 21 | 216,908 |
| PNG L1 parallel 520² | — | — | 2.3373 | 2.2974 | -1.7% | 21 | 216,908 |
| PNG L1 CLI 520² | — | — | 9.6202 | 8.6476 | -10.1% | 21 | 222,968 |
| PNG L1 580² | — | — | 3.9108 | 3.7467 | -4.2% | 21 | 280,621 |
| PNG L1 parallel 580² | — | — | 2.6109 | 2.6038 | -0.3% | 21 | 280,621 |
| PNG L1 CLI 580² | — | — | 11.7444 | 9.5156 | -19.0% | 21 | 288,056 |

117 additional comparisons covered sizes from 1×1 to 1017×1025, including both sides of the 65,536-pixel VP8 lookup threshold, four VP8 qualities, three VP8L compression presets, three JPEG sampling layouts and three JPEG encoding qualities. Every output matched R2. Independent decoding also verified the VP8L files.


### Rechecks of small differences

Follow-up pairs alternate which revision runs first. The larger samples are separate from the primary suites and retain every timing.

| Operation | Pairs | R2 ms | R3 ms | Change |
|:--|--:|--:|--:|--:|
| PNG parallel 300 | 150 | 1.3992 | 1.3420 | -4.1% |
| PNG parallel 350 | 150 | 1.2732 | 1.2521 | -1.7% |
| PNG parallel 580 | 150 | 2.6100 | 2.5811 | -1.1% |
| PNG CLI 418 | 100 | 6.4616 | 6.4775 | +0.2% |
| PNG parallel 480 | 100 | 2.0722 | 2.0934 | +1.0% |
| PNG RGBA parallel | 60 | 14.8121 | 14.7220 | -0.6% |
| Yosemite SVG to PNG | 24 | 60.0019 | 58.6780 | -2.2% |

### CLI rechecks

Twelve additional R2 and R3 pairs covered VP8 → VP8 on both corpora and every CLI workload at least 2% slower in the main run. These use wall time with alternating order after one warmup pair. First and last outputs matched the main file hashes.

| Corpus | Operation | R2 ms | R3 ms | Change |
|:--|:--|--:|--:|--:|
| Synthetic | Progressive JPEG | 207.08 | 206.37 | -0.3% |
| Synthetic | VP8 → VP8 | 103.54 | 103.11 | -0.4% |
| Synthetic | PNG → GIF | 32.03 | 31.72 | -1.0% |
| Yosemite | TIFF 5000² | 118.60 | 117.10 | -1.3% |
| Yosemite | VP8 → VP8 | 126.18 | 124.22 | -1.6% |

## Verification and portability

Blood 0.0.23 passed workspace check, 308/308 debug tests, 308/308 release tests, lint with zero findings, and the Wasm package check under headless bubblewrap with verdict caching disabled. Both builds used optimization level 3. The native CLI used native CPU tuning and ThinLTO.

The CLI is 2,700,968 bytes. The validated Wasm module grew from 1,177,482 to 1,180,668 bytes (+3,186, +0.27%). It has no imports. All 5 R2 and R3 renders matched RGBA, as did 10 PNG and lossless WebP transcode round trips. Clang 23 compiled 10 relevant AArch64 IR shards to object files. No ARM hardware tests were available.

Across nine Wasm inputs, the final module also returned byte-identical RGBA renders and quality-85 JPEG files compared with Round 2. These include alpha, 16² WebP, the supplied 300² PNG and three JPEG crops.

### Wasm smoke timings

Node v22.13.1 on Windows. Medians use 12 alternating calls after 12 warmups per module. Probe includes decode and JSON metadata. Transcodes include rendering and output. The two smaller samples are the supplied 300² PNG and a 16² WebP crop. Other files are 517×329. Short timings can be noisy.

| Operation | R2 ms | R3 ms | Δ |
|:--|--:|--:|--:|
| vp8.webp decode and probe | 5.2112 | 5.2249 | +0.3% |
| vp8l.webp decode and probe | 2.4707 | 2.4385 | -1.3% |
| odd.png decode and probe | 1.9446 | 1.9621 | +0.9% |
| alpha.webp decode and probe | 2.6407 | 2.5014 | -5.3% |
| odd.jpg decode and probe | 1.1359 | 1.0694 | -5.9% |
| c300.png decode and probe | 0.2458 | 0.2389 | -2.8% |
| t16.webp decode and probe | 0.0186 | 0.0175 | -5.4% |
| odd.png to webp | 3.2333 | 3.2335 | +0.0% |
| vp8l.webp to png | 8.1996 | 8.1431 | -0.7% |


### JPEG on Wasm

The first native-oriented implementation also ran on Wasm. It slowed JPEG decoding across all three crops, so the final module keeps byte-wise interleaving and the compact progressive bit emitter for sequential JPEG. The following medians use 32 warmups and 64 alternating calls per module and take precedence over the shorter smoke test. Each change compares the candidate with R2 in the same trial series.

| Operation | Initial change | Final R2 ms | Final R3 ms | Final change |
|:--|--:|--:|--:|--:|
| odd.jpg decode and probe | +23.7% | 1.1215 | 1.1229 | +0.1% |
| crop420.jpg decode and probe | +18.7% | 1.4675 | 1.4754 | +0.5% |
| crop444.jpg decode and probe | +12.2% | 2.0661 | 2.0618 | -0.2% |
| odd.png to jpg | +3.5% | 3.4251 | 3.4096 | -0.5% |
| vp8l.webp to jpg | +1.8% | 3.9975 | 3.9777 | -0.5% |

## Profiling and implementation

Separate native symbol builds were sampled with perf at 1,999 Hz. The shares below use samples inside the Blood binary. Inlining and moving large VP8 categories to their own helper change attribution. The main suite uses the stripped builds.

| Job | Function | R2 share | R3 share |
|:--|:--|--:|--:|
| vp8-decode | `vp_lookup_block` | 49.41% | 44.19% |
| vp8-decode | `vp_category` | — | 3.02% |
| vp8l-decode | `vl_rgb_span` | 41.78% | 47.89% |
| vp8l-decode | `vl_restore` | 26.37% | 24.87% |
| vp8l-decode | `vl_entropy` | 12.99% | 8.32% |
| jpeg-decode | `jpeg_render_ycc` | 37.08% | 30.01% |
| jpeg-decode | `jpeg_sequential_ac` | 30.78% | 32.33% |
| jpeg-encode | `jpeg_write_block` | 55.64% | 54.36% |
| png1-encode | `deflate_literals` | 33.04% | 29.32% |
| png1-encode | `deflate_histogram` | 15.34% | 14.56% |
| png1-encode | `png_zero_runs` | 9.47% | 8.87% |

All eight changed files are in `pkg/codecs/src`. The code remains pure Blood. The new code uses bounded loads and stores and portable SIMD. No commit or push was made.

- [`webp.blood`](C:/Users/ldc_s/heme/pkg/codecs/src/webp.blood) updates `vp_interval`, `vp_token_table`, `vp_select`, `vp_lookup_block`, `vp_read_level` and `vp_category`. The normalized width and next coefficient context share an index. Zero and signed units share state updates. End-of-block normalization is direct and the uncommon categories refill separately. A larger fused interval table and a denser table both lost in trials.
- [`webp.blood`](C:/Users/ldc_s/heme/pkg/codecs/src/webp.blood) updates `vl_tree`, `vl_symbol`, `vl_read_tree`, `vl_rgb_span`, `vl_constant`, `vl_entropy` and `vl_restore`. Code-length tables now have 128 entries. RGB lookup distinguishes zero-bit zero from a long prefix. Constant tiles fill directly. Cache hits and copy prefixes reuse the literal lookahead. Select compares two Manhattan distances with a four-byte dot product and keeps top on ties.
- [`jpeg.blood`](C:/Users/ldc_s/heme/pkg/codecs/src/jpeg.blood) updates `jpeg_bytes`, `jpeg_channel8`, `jpeg_rgb8` and `jpeg_pack8`. The shared packing helper also serves `vp_rgb8` in `webp.blood`. Floating-point matrix operations and rounding stay unchanged. `jpeg_pairs` and `jpeg_sequential_ac` share a termination flag. `jpeg_append` and `jpeg_write_block` on native targets batch sequential codes in a 224-byte buffer and scan for byte stuffing in 16-byte groups.
- [`png.blood`](C:/Users/ldc_s/heme/pkg/codecs/src/png.blood) updates `png_zero_runs`. [`zlib_encode_stream.blood`](C:/Users/ldc_s/heme/pkg/codecs/src/zlib_encode_stream.blood) updates `deflate_tree`, `deflate_codes`, `deflate_symbol`, `deflate_header`, `deflate_literals` and `deflate_payload`. Storing lengths in a byte allows four lengths to add directly. The codebook, filter choice and compression settings remain unchanged.
- [`webp_r6_tests.blood`](C:/Users/ldc_s/heme/pkg/codecs/src/webp_r6_tests.blood) contains the relocated scalar `vp_filter_line` oracle plus group 256, zero-bit, long-code, tail and growth tests. [`jpeg_r5_tests.blood`](C:/Users/ldc_s/heme/pkg/codecs/src/jpeg_r5_tests.blood) checks dense and sparse byte stuffing against scalar emission. [`png_r6_tests.blood`](C:/Users/ldc_s/heme/pkg/codecs/src/png_r6_tests.blood) checks fixed code 285, the 1 and 32,768 distance limits and bounded IDAT tails. [`png_stream_writer_tests.blood`](C:/Users/ldc_s/heme/pkg/codecs/src/png_stream_writer_tests.blood) verifies that at most one block remains after the final strip.

Native timings were collected on a shared Ryzen 7 5800X3D WSL2 host. Round-to-round differences include scheduling noise, and small changes on untouched operations should be treated cautiously. The JSON files retain trial values and output hashes for review.

## Supporting data

- **Benchmark runs**  [Raw codecs](C:/Users/ldc_s/AppData/Local/Temp/heme-x86-r3/heme-x86-r3-raw.json) · [Synthetic CLI](C:/Users/ldc_s/AppData/Local/Temp/heme-x86-r3/heme-x86-r3-synth.json) · [Yosemite CLI](C:/Users/ldc_s/AppData/Local/Temp/heme-x86-r3/heme-x86-r3-public.json) · [RGBA](C:/Users/ldc_s/AppData/Local/Temp/heme-x86-r3/heme-x86-r3-rgba.json) · [Four-round medians](C:/Users/ldc_s/AppData/Local/Temp/heme-x86-r3/heme-x86-r3-progression.json)
- **Correctness**  [Build and source hashes](C:/Users/ldc_s/AppData/Local/Temp/heme-x86-r3/heme-x86-r3-verification.json) · [CLI and raw hashes](C:/Users/ldc_s/AppData/Local/Temp/heme-x86-r3/heme-x86-r3-hashes.json) · [Extra file hashes](C:/Users/ldc_s/AppData/Local/Temp/heme-x86-r3/heme-x86-r3-extra-hashes.json) · [Wasm round trips](C:/Users/ldc_s/AppData/Local/Temp/heme-x86-r3/heme-x86-r3-wasm.json) · [Wasm JPEG and RGBA output](C:/Users/ldc_s/AppData/Local/Temp/heme-x86-r3/heme-x86-r3-wasm-extra.json)
- **Additional trials**  [Edge cases](C:/Users/ldc_s/AppData/Local/Temp/heme-x86-r3/heme-x86-r3-edge.json) · [Paired runs](C:/Users/ldc_s/AppData/Local/Temp/heme-x86-r3/heme-x86-r3-paired.json) · [Rechecks](C:/Users/ldc_s/AppData/Local/Temp/heme-x86-r3/heme-x86-r3-rechecks.json) · [CLI pairs](C:/Users/ldc_s/AppData/Local/Temp/heme-x86-r3/heme-x86-r3-cli-pairs.json) · [PNG pairs](C:/Users/ldc_s/AppData/Local/Temp/heme-x86-r3/heme-x86-r3-png-pairs.json) · [Wasm](C:/Users/ldc_s/AppData/Local/Temp/heme-x86-r3/heme-x86-r3-wasm-time.json) · [Wasm JPEG](C:/Users/ldc_s/AppData/Local/Temp/heme-x86-r3/heme-x86-r3-wasm-jpeg.json)
- **Profiling**  [R2 samples](C:/Users/ldc_s/AppData/Local/Temp/heme-x86-r3/heme-x86-r2-profiles.json) · [R3 samples](C:/Users/ldc_s/AppData/Local/Temp/heme-x86-r3/heme-x86-r3-profiles.json) · [Native instruction counts](C:/Users/ldc_s/AppData/Local/Temp/heme-x86-r3/heme-x86-r3-instructions.json)
