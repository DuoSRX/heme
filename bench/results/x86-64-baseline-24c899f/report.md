# Heme on Ryzen 7 5800X3D

**Local verification and benchmark report · 26 December 2026 · x86-64 AVX2 · Ubuntu on WSL2**

[Source snapshot](https://github.com/DuoSRX/heme/tree/24c899f33226fc38fe8495c525174a30cf784440) · [Interactive results](comparison.html) · [Synthetic JSON](heme-x86-synth.json) · [Yosemite JSON](heme-x86-public.json) · [Raw JSON](heme-x86-raw.json) · [Quality JSON](heme-x86-quality.json) · [Evidence and reproduction](reproduction.md)

**Heme was fastest and had the lowest median peak RSS in all 24 CLI cases.** Its typical lead over libvips was **1.73×** with **51.5% less peak RSS**. The narrowest result, Yosemite rotation and blur, was 42.44 vs 43.36 ms. Alternating the order over 30 pairs confirmed a small median lead with individual losses. The broader claim that every Heme codec is faster would be wrong. Blood’s `image 0.1.0` won five of seven shared serial codec timings.

## Results at a glance

Each row uses the unweighted median of workload ratios. Speedup is competitor median time divided by Heme median time. Peak savings are `100 × (1 − Heme MiB / competitor MiB)`. The two corpora count separately, including two runs of the same SVG scene. All figures in this section come from the requested runs.

| Corpus | Against | Faster | Less RSS | Speedup | Range | RSS saved | Smaller file |
|:---|:---|---:|---:|---:|---:|---:|---:|
| Synthetic · 5 runs | libvips | 12/12 | 12/12 | 1.75× | 1.07–4.34× | 52.1% | 7/12 |
| Synthetic · 5 runs | ImageMagick | 12/12 | 12/12 | 5.15× | 1.30–15.13× | 72.9% | 4/12 |
| Yosemite · 3 runs | libvips | 12/12 | 12/12 | 1.70× | 1.02–7.65× | 50.6% | 9/12 |
| Yosemite · 3 runs | ImageMagick | 12/12 | 12/12 | 5.89× | 1.29–15.26× | 72.9% | 4/12 |
| Both | libvips | 24/24 | 24/24 | 1.73× | 1.02–7.65× | 51.5% | 16/24 |
| Both | ImageMagick | 24/24 | 24/24 | 5.51× | 1.29–15.26× | 72.9% | 8/24 |
| Both, excluding SVG | libvips | 22/22 | 22/22 | 1.69× | 1.02–7.65× | 52.2% | 14/22 |

**Verification passed in the headless Linux configuration.** All 14 locked dependencies verified. Both the default and a separate native build passed 284/284 release tests with zero skips or refusals, zero lint findings and successful workspace and Wasm checks. The desktop configuration with XKB headers exposed hit a Blood UI build error. Details and the initial failure are preserved below.

**Scope.** Heme 0.1.0 from `main` at `24c899f33226fc38fe8495c525174a30cf784440`. No commits or pushes. The only worktree change is the [local Linux harness patch](compare-linux.patch). The README, driver, production code and package lock are unchanged.

## End-to-end workloads

Values in each tool column are **median ms / median process peak MiB / output KiB**. RSS is the median of process high-water marks, with one process per operation. Size comes from the last validated output. The last two columns compare Heme with libvips. Values rounded for display can hide small file-size differences.

The original 5000² and 4000×3000 JPEG fixtures on both corpora were **4:4:4**. The requested **4:2:0** setting applies to the outputs. The 5000² pipelines crop 100 pixels on each side, resize 4800² → 4320² using Lanczos3 and sharpen. JPEG outputs use q90 and 4:2:0, with SOF2 for progressive. The JPEG thumbnail is 4000×3000 → 400×300 at q85. PNG, VP8 and VP8L resizes are 2048² → 1024². PNG uses level 6. Lossy WebP uses q85, with q90 input for VP8 → VP8. The TIFF compute case rotates 2048² by 90° and blurs at σ 2. GIF quantizes 1024² → 512² to at most 256 colors. The SVG is a 2048² layered scene.

### Synthetic fractal · five timed runs

| Workload | Heme | libvips | ImageMagick | Speedup | RSS saved |
|:---|---:|---:|---:|---:|---:|
| TIFF 5000² | 187.96 / 29.88 / 54,676.3 | 290.30 / 147.06 / 54,675.5 | 1,506.33 / 734.56 / 54,675.7 | 1.54× | 79.7% |
| JPEG 5000² | 323.22 / 80.52 / 4,534.9 | 369.55 / 151.16 / 3,732.3 | 1,743.66 / 734.74 / 4,427.3 | 1.14× | 46.7% |
| JPEG thumbnail | 37.31 / 13.83 / 22.2 | 64.51 / 39.09 / 22.7 | 48.62 / 20.27 / 21.4 | 1.73× | 64.6% |
| PNG resize | 73.88 / 26.37 / 1,572.8 | 130.31 / 51.37 / 2,768.9 | 362.14 / 99.57 / 1,575.3 | 1.76× | 48.7% |
| PNG → VP8 | 110.29 / 27.64 / 115.1 | 158.57 / 56.87 / 116.2 | 203.60 / 99.68 / 116.4 | 1.44× | 51.4% |
| TIFF rotate + blur | 41.62 / 33.80 / 12,288.4 | 44.43 / 59.08 / 12,288.3 | 373.68 / 117.10 / 12,288.4 | 1.07× | 42.8% |
| PNG 5000² | 707.66 / 41.14 / 34,047.7 | 1,598.89 / 147.37 / 49,037.5 | 4,424.57 / 734.36 / 33,911.3 | 2.26× | 72.1% |
| JPEG progressive | 317.69 / 97.87 / 4,164.5 | 620.08 / 207.64 / 3,457.5 | 1,902.03 / 734.71 / 4,252.0 | 1.95× | 52.9% |
| VP8 → VP8 | 129.19 / 45.00 / 107.1 | 168.78 / 76.28 / 107.2 | 180.12 / 99.28 / 105.8 | 1.31× | 41.0% |
| PNG → VP8L | 78.41 / 27.61 / 1,564.8 | 340.24 / 90.51 / 1,535.8 | 381.92 / 99.56 / 1,535.2 | 4.34× | 69.5% |
| PNG → GIF | 34.55 / 20.96 / 120.7 | 146.67 / 55.71 / 152.6 | 115.25 / 35.58 / 131.1 | 4.25× | 62.4% |
| SVG → PNG | 84.05 / 33.94 / 1,762.9 | 274.17 / 57.65 / 1,819.9 | 1,271.96 / 153.87 / 828.4 | 3.26× | 41.1% |

### Yosemite DSLR · three timed runs

| Workload | Heme | libvips | ImageMagick | Speedup | RSS saved |
|:---|---:|---:|---:|---:|---:|
| TIFF 5000² | 176.57 / 30.09 / 54,679.4 | 292.76 / 138.96 / 54,689.5 | 1,519.07 / 735.03 / 54,689.8 | 1.66× | 78.3% |
| JPEG 5000² | 313.25 / 81.02 / 6,542.5 | 382.06 / 160.96 / 6,879.0 | 1,760.32 / 734.71 / 6,101.7 | 1.22× | 49.7% |
| JPEG thumbnail | 44.09 / 15.09 / 33.8 | 71.28 / 40.21 / 38.4 | 56.87 / 21.39 / 36.9 | 1.62× | 62.5% |
| PNG resize | 74.16 / 27.00 / 1,753.2 | 129.00 / 52.75 / 2,059.2 | 297.28 / 99.93 / 1,758.4 | 1.74× | 48.8% |
| PNG → VP8 | 117.56 / 27.84 / 270.0 | 165.78 / 60.34 / 247.2 | 205.06 / 99.77 / 244.9 | 1.41× | 53.9% |
| TIFF rotate + blur | 42.44 / 33.77 / 12,291.5 | 43.36 / 58.64 / 12,302.4 | 381.53 / 117.38 / 12,302.5 | 1.02× | 42.4% |
| PNG 5000² | 653.42 / 40.83 / 31,220.3 | 1,390.00 / 149.28 / 34,931.6 | 4,124.89 / 734.45 / 31,196.5 | 2.13× | 72.6% |
| JPEG progressive | 311.69 / 108.91 / 6,012.0 | 693.88 / 205.61 / 6,252.3 | 1,920.15 / 734.83 / 5,751.4 | 2.23× | 47.0% |
| VP8 → VP8 | 138.29 / 44.62 / 264.7 | 199.56 / 79.57 / 243.8 | 208.33 / 99.66 / 241.8 | 1.44× | 43.9% |
| PNG → VP8L | 58.43 / 27.06 / 1,463.4 | 446.98 / 91.46 / 1,383.7 | 479.32 / 99.79 / 1,379.9 | 7.65× | 70.4% |
| PNG → GIF | 34.63 / 21.02 / 167.5 | 98.55 / 43.43 / 179.0 | 95.11 / 35.43 / 163.3 | 2.85× | 51.6% |
| SVG → PNG | 82.48 / 34.46 / 1,762.9 | 274.64 / 58.53 / 1,819.9 | 1,258.52 / 153.98 / 828.4 | 3.33× | 41.1% |

The only overlapping Heme and libvips latency ranges were the two rotate-and-blur cases. No Heme and ImageMagick ranges overlapped. No primary median latency or median peak RSS favored a competitor. The harness does not retain individual RSS readings, so this is a statement about medians.

### Where a competitor wrote fewer bytes

The list includes every smaller competitor output by exact byte count. Uncompressed synthetic TIFF differences were only 40–810 bytes. The SVG file from ImageMagick renders a substantially different picture. Compactness alone says little about fidelity.

| Input | Smaller than Heme | Count | Workloads |
|:---|:---|---:|:---|
| Synthetic | libvips | 5 | TIFF 5000² · JPEG 5000² · TIFF rotate + blur · JPEG progressive · PNG → VP8L |
| Synthetic | ImageMagick | 8 | TIFF 5000² · JPEG 5000² · JPEG thumbnail · TIFF rotate + blur · PNG 5000² · VP8 → VP8 · PNG → VP8L · SVG → PNG |
| Yosemite | libvips | 3 | PNG → VP8 · VP8 → VP8 · PNG → VP8L |
| Yosemite | ImageMagick | 8 | JPEG 5000² · PNG → VP8 · PNG 5000² · JPEG progressive · VP8 → VP8 · PNG → VP8L · PNG → GIF · SVG → PNG |

On synthetic baseline JPEG, libvips saved 821,917 bytes (17.7% of Heme’s file). The synthetic progressive saving was 724,029 bytes (17.0%). On Yosemite, Heme beat libvips on both JPEG file sizes, while ImageMagick produced the smaller JPEGs. Both competitors compressed all three Yosemite WebP outputs more tightly than Heme. The [summary JSON](heme-x86-summary.json) lists every win and loss by metric.

## Image quality

Each cell is **BT.601 luma PSNR in dB / RGB PSNR in dB / luma SSIM**. Higher is closer to that reference. SSIM uses non-overlapping 8×8 blocks. `∞` means the corresponding error is zero. Bold cells have the highest **luma PSNR** in their row. A high SSIM can round to 1.000000 for slightly different pixels.

An independent NumPy implementation applied separable Lanczos3 with edge clamping in encoded sRGB and again in linear light, then converted both references to 8-bit sRGB for scoring. The large pipeline uses a 7-tap Gaussian σ 1, unsharp strength 0.8, with no intermediate clipping. The rotation uses a full Gaussian of radius 6 at σ 2. The thumbnail starts from a full-resolution JPEG decode. Its PSNR covers the full frame, and its SSIM uses the complete 8×8 blocks in the first 296 of 300 rows. The lossless WebP row measures agreement with the resize reference. Decoding the VP8L file reproduced that tool’s PNG resize pixels exactly for all six outputs.

The original harness scores baseline and progressive JPEG, PNG → VP8, VP8 → VP8 and GIF against sRGB. All 30 tool/corpus measurements agreed exactly on all three metrics when recalculated. Supplemental checks covered all 72 outputs. Of these, 61 were retained from the timing runs and 11 were untimed replays of identical commands after the temporary files had expired. All 72 matched the recorded byte counts. Checks confirmed all 18 JPEGs were 4:2:0 with the intended SOF and every GIF used at most 256 colors. The [quality data](heme-x86-quality.json) identify replays, checksums and pixel errors.

### Synthetic against encoded sRGB

| Workload | Heme | libvips | ImageMagick |
|:---|---:|---:|---:|
| TIFF 5000² | 51.754 / 48.951 / 0.996894 | 43.794 / 38.874 / 0.973599 | **64.043 / 60.529 / 0.999771** |
| JPEG 5000² | 41.361 / 33.286 / 0.955758 | 39.853 / 33.057 / 0.930270 | **41.367 / 33.279 / 0.955707** |
| JPEG thumbnail | 41.940 / 32.852 / 0.963155 | **42.010 / 32.830 / 0.964082** | 41.873 / 32.836 / 0.962648 |
| PNG resize | 58.902 / 56.188 / 0.999329 | 59.864 / 56.335 / 0.999281 | **82.845 / 79.248 / 0.999996** |
| PNG → VP8 | **41.157 / 34.744 / 0.944407** | 40.977 / 34.685 / 0.943215 | 41.046 / 34.685 / 0.943786 |
| TIFF rotate + blur | 54.350 / 52.607 / 0.998682 | 55.970 / 52.095 / 0.997806 | **74.013 / 70.558 / 0.999962** |
| PNG 5000² | 51.754 / 48.951 / 0.996894 | 43.794 / 38.874 / 0.973599 | **64.043 / 60.529 / 0.999771** |
| JPEG progressive | 41.361 / 33.286 / 0.955758 | 39.853 / 33.057 / 0.930270 | **41.367 / 33.279 / 0.955707** |
| VP8 → VP8 | **41.567 / 36.263 / 0.948723** | 41.464 / 36.137 / 0.948253 | 41.361 / 36.067 / 0.947247 |
| PNG → VP8L | 58.902 / 56.188 / 0.999329 | 59.864 / 56.335 / 0.999281 | **82.845 / 79.248 / 0.999996** |
| PNG → GIF | **37.046 / 30.679 / 0.896793** | 35.928 / 29.748 / 0.878191 | 33.719 / 30.200 / 0.809509 |

### Synthetic against linear light

| Workload | Heme | libvips | ImageMagick |
|:---|---:|---:|---:|
| TIFF 5000² | **55.620 / 52.120 / 0.998393** | 43.214 / 38.441 / 0.970652 | 53.090 / 50.580 / 0.997942 |
| JPEG 5000² | **41.360 / 33.222 / 0.955549** | 39.696 / 32.959 / 0.928421 | 41.193 / 33.186 / 0.954669 |
| JPEG thumbnail | **41.865 / 32.835 / 0.962740** | 41.843 / 32.799 / 0.963587 | 41.775 / 32.816 / 0.962211 |
| PNG resize | **82.864 / 79.239 / 0.999996** | 57.578 / 54.584 / 0.999002 | 58.902 / 56.189 / 0.999329 |
| PNG → VP8 | **41.177 / 34.741 / 0.944277** | 40.961 / 34.669 / 0.942923 | 41.016 / 34.665 / 0.943384 |
| TIFF rotate + blur | **103.920 / 100.555 / 1.000000** | 52.991 / 50.423 / 0.997610 | 54.350 / 52.607 / 0.998681 |
| PNG 5000² | **55.620 / 52.120 / 0.998393** | 43.214 / 38.441 / 0.970652 | 53.090 / 50.580 / 0.997942 |
| JPEG progressive | **41.360 / 33.222 / 0.955549** | 39.696 / 32.959 / 0.928421 | 41.193 / 33.186 / 0.954669 |
| VP8 → VP8 | **41.565 / 36.261 / 0.948651** | 41.455 / 36.132 / 0.948117 | 41.348 / 36.061 / 0.947062 |
| PNG → VP8L | **82.864 / 79.239 / 0.999996** | 57.578 / 54.584 / 0.999002 | 58.902 / 56.189 / 0.999329 |
| PNG → GIF | **37.066 / 30.682 / 0.897206** | 35.914 / 29.737 / 0.877758 | 33.711 / 30.191 / 0.809296 |

### Yosemite against encoded sRGB

| Workload | Heme | libvips | ImageMagick |
|:---|---:|---:|---:|
| TIFF 5000² | 33.422 / 33.423 / 0.991566 | 31.468 / 31.377 / 0.978282 | **57.335 / 55.853 / 0.999911** |
| JPEG 5000² | 32.887 / 32.044 / 0.986394 | 30.960 / 30.069 / 0.973386 | **39.806 / 36.166 / 0.993202** |
| JPEG thumbnail | 34.794 / 33.298 / 0.954928 | **35.948 / 33.937 / 0.963624** | 34.924 / 33.380 / 0.955148 |
| PNG resize | 41.079 / 41.152 / 0.995881 | 59.783 / 56.687 / 0.999578 | **75.371 / 74.424 / 0.999997** |
| PNG → VP8 | 37.669 / 34.753 / 0.981011 | 39.297 / 35.437 / 0.983994 | **39.362 / 35.459 / 0.984159** |
| TIFF rotate + blur | 38.774 / 38.978 / 0.995485 | 45.812 / 45.806 / 0.992497 | **71.073 / 67.994 / 0.999966** |
| PNG 5000² | 33.422 / 33.423 / 0.991566 | 31.468 / 31.377 / 0.978282 | **57.335 / 55.853 / 0.999911** |
| JPEG progressive | 32.887 / 32.044 / 0.986394 | 30.960 / 30.069 / 0.973386 | **39.806 / 36.166 / 0.993202** |
| VP8 → VP8 | 37.808 / 35.848 / 0.981608 | **39.409 / 36.817 / 0.984448** | 39.339 / 36.760 / 0.984321 |
| PNG → VP8L | 41.079 / 41.152 / 0.995881 | 59.783 / 56.687 / 0.999578 | **75.371 / 74.424 / 0.999997** |
| PNG → GIF | 41.784 / 39.088 / 0.990981 | **45.951 / 40.120 / 0.994508** | 41.799 / 39.043 / 0.986146 |

### Yosemite against linear light

| Workload | Heme | libvips | ImageMagick |
|:---|---:|---:|---:|
| TIFF 5000² | **56.032 / 52.844 / 0.999543** | 32.126 / 31.813 / 0.984128 | 33.572 / 33.581 / 0.992382 |
| JPEG 5000² | **39.227 / 35.549 / 0.993108** | 31.349 / 30.200 / 0.978639 | 32.620 / 31.616 / 0.985875 |
| JPEG thumbnail | 33.057 / 31.965 / 0.952424 | **33.064 / 31.892 / 0.958088** | 32.656 / 31.664 / 0.950253 |
| PNG resize | **74.932 / 74.075 / 0.999997** | 41.051 / 41.099 / 0.995529 | 41.078 / 41.152 / 0.995881 |
| PNG → VP8 | **40.394 / 35.664 / 0.985039** | 37.146 / 34.325 / 0.980015 | 37.174 / 34.338 / 0.980117 |
| TIFF rotate + blur | **100.231 / 96.773 / 1.000000** | 37.737 / 37.963 / 0.986572 | 38.779 / 38.982 / 0.995505 |
| PNG 5000² | **56.032 / 52.844 / 0.999543** | 32.126 / 31.813 / 0.984128 | 33.572 / 33.581 / 0.992382 |
| JPEG progressive | **39.227 / 35.549 / 0.993108** | 31.349 / 30.200 / 0.978639 | 32.620 / 31.616 / 0.985875 |
| VP8 → VP8 | **40.428 / 37.254 / 0.985427** | 37.318 / 35.378 / 0.980672 | 37.261 / 35.328 / 0.980464 |
| PNG → VP8L | **74.932 / 74.075 / 0.999997** | 41.051 / 41.099 / 0.995529 | 41.078 / 41.152 / 0.995881 |
| PNG → GIF | **46.045 / 40.651 / 0.993487** | 41.644 / 38.500 / 0.991946 | 39.714 / 37.794 / 0.983828 |

Heme resizes in linear light. The other tools use encoded sRGB here. For the large pipelines, Heme applies an unsharp mask in linear RGB, ImageMagick sharpens encoded RGB and libvips uses selective Lab lightness sharpening. On Yosemite PNG → VP8, Heme leads libvips 40.394 vs 37.146 dB Y against linear light, but trails 37.669 vs 39.297 dB Y against sRGB. These scores measure closeness to a specified transform, including decoding, resampling and encoding. Equal encoder quality numbers do not guarantee equal fidelity or bitrate.

### Competitor quality advantages

Each cell below lists all workload numbers where the competitor beat Heme strictly on that metric, using the precision saved in JSON. The order is the order of the end-to-end tables above. Rows 1–11 are raster tasks. The shared SVG is evaluated separately.

1 TIFF 5000² · 2 JPEG 5000² · 3 thumbnail · 4 PNG resize · 5 PNG → VP8 · 6 rotate + blur · 7 PNG 5000² · 8 progressive · 9 VP8 → VP8 · 10 VP8L · 11 GIF

| Input | Reference | Competitor | Higher Y PSNR | Higher RGB PSNR | Higher SSIM |
|:---|:---|:---|:---|:---|:---|
| Synthetic | sRGB | libvips | 3, 4, 6, 10 | 4, 10 | 3 |
| Synthetic | sRGB | ImageMagick | 1, 2, 4, 6, 7, 8, 10 | 1, 4, 6, 7, 10 | 1, 4, 6, 7, 10 |
| Synthetic | Linear | libvips | — | — | 3 |
| Synthetic | Linear | ImageMagick | — | — | — |
| Yosemite | sRGB | libvips | 3, 4, 5, 6, 9, 10, 11 | 3, 4, 5, 6, 9, 10, 11 | 3, 4, 5, 9, 10, 11 |
| Yosemite | sRGB | ImageMagick | 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11 | 1, 2, 3, 4, 5, 6, 7, 8, 9, 10 | 1, 2, 3, 4, 5, 6, 7, 8, 9, 10 |
| Yosemite | Linear | libvips | 3 | — | 3 |
| Yosemite | Linear | ImageMagick | — | — | — |

### SVG agreement with librsvg 2.52.5

| Same scene in both runs | File bytes | Y PSNR / RGB PSNR / SSIM |
|:---|---:|---:|
| Heme | 1,805,173 | 40.086 / 35.394 / 0.996495 |
| libvips | 1,863,584 | Reference |
| ImageMagick | 848,324 | 9.473 / 9.152 / 0.457871 |

The libvips render defines this reference. Heme’s 35.394 dB RGB and 0.996495 SSIM fall below the M4 README’s 43.66 dB and 0.9989. This run does not isolate the source of the difference. ImageMagick’s built-in MSVG scored 9.152 dB RGB and 0.457871 SSIM. Its small file represents a visibly different rendering. Treat SVG timing as renderer throughput on this scene.

## In-memory codecs on the 2048² Yosemite crop

[Raw samples and checksums](heme-x86-raw.json) · [Balanced repeats](heme-x86-raw-repeats.json) · [CPU and RGBA controls](heme-x86-cpu.json)

Each trial ran one public in-memory codec call in a fresh process. The clock excluded file access, process launch, validation, and the output checksum. Decoding materialized all pixels. GNU time measured the whole process peak RSS, including input and output buffers. Nine interleaved timed runs per tool followed one warmup. The starting engine rotated each round. Timings and RSS boundaries differ from the CLI suite.

Heme’s standard functions are `decode_image` and `encode_image`. Parallel columns use `decode_image_parallel` or `encode_image_parallel` where the format has a parallel implementation. Blood’s `image 0.1.0` was locked at `f3fc22cb0beab5bef698feaf274a7d472deb61af`. Both packages ran from one native opt-3 ThinLTO executable. The independent C libvips control used memory buffers and library concurrency. The opaque source supplied native RGB for Heme and libvips and the same pixels with alpha 255 for `image`. Exact-layout controls follow.

### Latency and memory

Each engine cell is **median ms / peak MiB**. The final two columns give competitor time divided by serial Heme time. Below 1× means Heme was slower. Dashes mean no corresponding interface or distinct implementation. The `image` PNG encoder has one policy. It appears once beside Heme’s low-compression setting. It has no level-6 option and its WebP writer is lossless only.

| Operation | Heme serial | Heme parallel | pkg/image | libvips | vs image | vs vips |
|:---|---:|---:|---:|---:|---:|---:|
| JPEG decode | 40.56 / 22.77 | 13.05 / 20.20 | 16.38 / 21.32 | 27.31 / 44.04 | 0.40× | 0.67× |
| JPEG encode | 42.04 / 17.33 | 7.47 / 16.92 | 8.72 / 20.32 | 16.10 / 39.77 | 0.21× | 0.38× |
| PNG decode | 30.12 / 30.83 | — | 32.33 / 34.89 | 52.57 / 49.33 | 1.07× | 1.75× |
| PNG encode L1 | 36.65 / 34.34 | 15.07 / 40.85 | 19.57 / 26.39 | 226.03 / 49.77 | 0.53× | 6.17× |
| PNG encode L6 | 80.59 / 35.00 | 61.20 / 44.45 | — | 307.16 / 49.88 | — | 3.81× |
| VP8 decode | 116.98 / 25.04 | 58.85 / 25.95 | 66.48 / 20.83 | 91.69 / 60.23 | 0.57× | 0.78× |
| VP8 encode | 248.72 / 20.81 | — | — | 356.28 / 77.47 | — | 1.43× |
| VP8L decode | 104.04 / 36.71 | — | 52.34 / 41.02 | 103.77 / 63.66 | 0.50× | 0.997× |
| VP8L encode | 27.21 / 36.88 | — | 39.93 / 42.22 | 1479.82 / 191.20 | 1.47× | 54.39× |

**Serial losses.** `pkg/image` was faster on JPEG decode and encode, PNG low-compression encode, VP8 decode and VP8L decode. libvips was faster on JPEG decode and encode and VP8 decode. It also edged Heme on VP8L decode by 0.275 ms in the first series. The latter reversed over 24 additional rounds, with Heme winning 14 at 104.11 vs 104.62 ms. That pair is effectively tied. `pkg/image` still won all 24 VP8L decode comparisons. Heme serial beat `pkg/image` on PNG decode and RGB-to-VP8L encode.

**Memory losses.** `pkg/image` used less process peak RSS than serial Heme for JPEG decode, low-compression PNG encode and VP8 decode. It also beat parallel Heme on PNG encode and VP8 decode. No raw libvips entry used less memory than the corresponding serial or parallel Heme entry. Native output layouts differ by 4 MiB on decode.

### Compressed sizes and fidelity

Quality uses the original 2048² RGB TIFF as the common reference, including lossy source compression for decodes. The decoded image was checked against a separate ImageMagick read as well. Input JPEG uses q90, 4:2:0. VP8 uses q90. JPEG output uses q85, baseline 4:2:0. VP8 output uses q85. All lossless round trips reproduced the original pixels. Where two Heme modes produced the same measurements they are grouped.

| Operation | Engine | File bytes¹ | Channels out | Y PSNR / RGB PSNR / SSIM |
|:---|:---|---:|---:|---:|
| JPEG decode | Heme both | 1,429,123 | 3 | 38.398 / 34.944 / 0.985810 |
| JPEG decode | pkg/image | 1,429,123 | 4 | 38.398 / 34.920 / 0.985848 |
| JPEG decode | libvips | 1,429,123 | 3 | 38.398 / 34.920 / 0.985848 |
| JPEG encode | Heme serial | 1,140,911 | — | 35.403 / 33.146 / 0.973964 |
| JPEG encode | Heme parallel | 1,140,942 | — | 35.403 / 33.146 / 0.973964 |
| JPEG encode | pkg/image | 1,143,939 | — | 35.394 / 33.134 / 0.973938 |
| JPEG encode | libvips | 1,143,921 | — | 35.394 / 33.134 / 0.973938 |
| PNG decode | Heme | 8,145,800 | 3 | ∞ / ∞ / 1.000000 |
| PNG decode | pkg/image | 8,145,800 | 4 | ∞ / ∞ / 1.000000 |
| PNG decode | libvips | 8,145,800 | 3 | ∞ / ∞ / 1.000000 |
| PNG encode L1 | Heme both | 7,022,946 | — | ∞ / ∞ / 1.000000 |
| PNG encode L1 | pkg/image | 7,470,040 | — | ∞ / ∞ / 1.000000 |
| PNG encode L1 | libvips | 8,327,809 | — | ∞ / ∞ / 1.000000 |
| PNG encode L6 | Heme both | 6,793,079 | — | ∞ / ∞ / 1.000000 |
| PNG encode L6 | libvips | 8,139,350 | — | ∞ / ∞ / 1.000000 |
| VP8 decode | Heme both | 1,288,392 | 3 | 42.098 / 37.035 / 0.992650 |
| VP8 decode | pkg/image | 1,288,392 | 4 | 42.098 / 37.035 / 0.992650 |
| VP8 decode | libvips | 1,288,392 | 3 | 42.098 / 37.035 / 0.992650 |
| VP8 encode | Heme | 1,176,268 | — | 40.541 / 35.904 / 0.988831 |
| VP8 encode | libvips | 1,026,002 | — | 39.162 / 35.422 / 0.987202 |
| VP8L decode | Heme | 5,428,632 | 3 | ∞ / ∞ / 1.000000 |
| VP8L decode | pkg/image | 5,428,632 | 4 | ∞ / ∞ / 1.000000 |
| VP8L decode | libvips | 5,428,632 | 3 | ∞ / ∞ / 1.000000 |
| VP8L encode | Heme | 5,672,668 | — | ∞ / ∞ / 1.000000 |
| VP8L encode | pkg/image | 5,946,566 | — | ∞ / ∞ / 1.000000 |
| VP8L encode | libvips | 5,428,632 | — | ∞ / ∞ / 1.000000 |

¹ File bytes are compressed input for decoding and compressed output for encoding. RGB output is 12,582,912 bytes and RGBA is 16,777,216. Heme’s JPEG decode differed from the independent read by at most 4 on an 8-bit channel. Both other decoders matched that read exactly. VP8 decoded identically across all tools in RGB. Both PNG sizes and the RGB VP8L size from Heme match the M4 report at its displayed precision.

libvips’s raw lossy WebP was 1,026,002 bytes vs Heme’s 1,176,268. Heme gained 1.379 dB Y at that q85 setting. For VP8L, both were pixel-exact and libvips made the smallest file at 5,428,632 bytes. Heme’s 5,672,668 bytes beat `image` at 5,946,566 when Heme received RGB. Compression effort and encoder search differ.

### Parallel speedup and CPU cost

The first two ratios use the original nine trials. The remaining columns come from a separate balanced series instrumented with Linux process CPU and monotonic clocks around the same calls. Wall / CPU shows milliseconds. CPU time sums work across threads. All original cases reproduced the warmup file hashes in this second runner.

| Parallel operation | vs image | vs vips | Heme wall / CPU | image wall / CPU | vips wall / CPU |
|:---|---:|---:|---:|---:|---:|
| JPEG decode | 1.25× | 2.09× | 13.28 / 67.72 | 16.05 / 15.89 | 27.37 / 38.69 |
| JPEG encode | 1.17× | 2.15× | 7.61 / 61.67 | 8.73 / 8.73 | 15.75 / 27.94 |
| PNG encode L1 | 1.30× | 15.00× | 14.71 / 70.65 | 19.74 / 19.74 | 229.94 / 244.64 |
| PNG encode L6 | — | 5.02× | 60.41 / 110.95 | — | 309.79 / 328.24 |
| VP8 decode | 1.13× | 1.56× | 58.86 / 141.42 | 66.61 / 66.62 | 91.93 / 117.14 |

Parallel Heme won the four shared parallel comparisons on native buffers. The gain has a cost. Heme’s parallel JPEG encoder consumed about seven times as much CPU as `image` per operation. That can reverse the capacity tradeoff in a saturated service. No throughput under concurrency was measured here.

### Same opaque RGBA input

All engines in this table received the same 16,777,216 bytes. Cells are **wall ms / peak MiB / compressed bytes** from the separate CPU series, with 12 timed runs. Heme’s alpha-capable encoder can take a different path for fully opaque RGBA. Every PNG and VP8L output here also reproduced the source pixels.

| Operation | Heme serial | Heme parallel | pkg/image |
|:---|---:|---:|---:|
| JPEG encode | 60.38 / 21.01 / 1,140,911 | 10.76 / 20.64 / 1,140,942 | 8.73 / 20.13 / 1,143,939 |
| PNG encode L1 | 54.72 / 43.19 / 8,073,744 | 18.70 / 49.51 / 8,073,744 | 19.74 / 26.21 / 7,470,040 |
| VP8L encode | 91.45 / 42.61 / 6,169,232 | — | 39.75 / 42.07 / 5,946,566 |

`pkg/image` won all three same-input serial comparisons, including VP8L. It also beat parallel Heme on RGBA JPEG. Parallel Heme won RGBA PNG on latency while using more memory and producing a larger file. These controls explain why an undifferentiated codec speedup would mislead.

## Fairness checks and close races

### Reversing the order

The requested harness runs Heme, libvips and ImageMagick in that order each round. I left that order intact. Separate paired runs alternated which engine went first. Each row gives milliseconds and a count of pairs Heme won. The two columns of first/second medians show the effect of running before or after the other tool.

| Input | Task | Heme | libvips | Pairs won | Heme first / second | vips first / second |
|:---|:---|---:|---:|---:|---:|---:|
| Synthetic | JPEG 5000² | 308.30 | 380.37 | 10/10 | 307.70 / 308.91 | 381.09 / 376.94 |
| Synthetic | TIFF rotate + blur | 42.62 | 44.33 | 25/30 | 42.49 / 43.43 | 44.34 / 44.33 |
| Synthetic | VP8 → VP8 | 131.04 | 169.88 | 12/12 | 131.75 / 130.57 | 168.79 / 171.65 |
| Yosemite | JPEG 5000² | 304.14 | 374.07 | 10/10 | 306.98 / 301.29 | 364.94 / 377.33 |
| Yosemite | TIFF rotate + blur | 43.04 | 45.13 | 23/30 | 43.42 / 42.90 | 45.71 / 44.76 |
| Yosemite | VP8 → VP8 | 141.52 | 203.09 | 12/12 | 142.27 / 137.49 | 201.73 / 204.99 |

The synthetic and Yosemite blur controls favored Heme by 1.71 and 2.09 ms. The 5 and 7 libvips wins matter at this scale. For GIF, using libimagequant 4.4.1 with libvips took 148.22 / 100.02 ms versus 311.59 / 250.83 ms with Ubuntu’s older 2.17 library on synthetic / Yosemite. The main results use the faster 4.4.1 build.

Raw comparisons below used another 24 rotating rounds with the original in-memory runner.

| Task | Heme API | Against | Heme ms | Other ms | Heme wins |
|:---|:---|:---|---:|---:|---:|
| JPEG encode | Heme parallel | pkg/image | 7.490 | 8.855 | 24/24 |
| PNG decode | Heme serial | pkg/image | 29.694 | 31.806 | 22/24 |
| PNG encode L1 | Heme parallel | pkg/image | 14.618 | 20.190 | 24/24 |
| VP8 decode | Heme parallel | pkg/image | 60.127 | 65.742 | 24/24 |
| VP8L decode | Heme serial | libvips | 104.112 | 104.624 | 14/24 |
| VP8L decode | Heme serial | pkg/image | 104.112 | 52.452 | 0/24 |

### Thumbnail decode scale

The same target dimensions and JPEG flags led to different internal decode scales. Heme’s scale selection uses the largest valid factor from 8, 4, 2. On both corpora `VIPS_INFO` reported a factor of 4 and a 1000×750 image for `vipsthumbnail`. ImageMagick’s `-define jpeg:size=400x300` produced 500×375. The main results preserve the original commands.

I also used direct `vips_jpegload` at ¼ and ⅛, Lanczos3 to the target and q85 4:2:0 output. These six-way controls rotated order for 12 runs. The ¼ driver reproduced the stock thumbnail bytes. The ⅛ driver reduced time and RSS but still trailed Heme. Its sRGB-reference quality also declined, especially on Yosemite.

| Input | Engine | ms | MiB | Bytes | Y dB sRGB / linear | SSIM sRGB / linear |
|:---|:---|---:|---:|---:|---:|---:|
| Synthetic | Heme ⅛ | 38.35 | 13.94 | 22,773 | 41.940 / 41.865 | 0.963155 / 0.962740 |
| Synthetic | ImageMagick ⅛ | 49.01 | 20.19 | 21,950 | 41.873 / 41.775 | 0.962648 / 0.962211 |
| Synthetic | vipsthumbnail ¼ | 64.76 | 39.10 | 23,273 | 42.010 / 41.843 | 0.964082 / 0.963587 |
| Synthetic | Direct libvips ¼ | 62.19 | 36.09 | 23,273 | 42.010 / 41.843 | 0.964082 / 0.963587 |
| Synthetic | Direct libvips ⅛ | 50.08 | 26.74 | 22,898 | 41.918 / 41.776 | 0.963011 / 0.962556 |
| Yosemite | Heme ⅛ | 44.91 | 15.20 | 34,582 | 34.794 / 33.057 | 0.954928 / 0.952424 |
| Yosemite | ImageMagick ⅛ | 54.92 | 21.44 | 37,769 | 34.924 / 32.656 | 0.955148 / 0.950253 |
| Yosemite | vipsthumbnail ¼ | 70.75 | 40.21 | 39,274 | 35.948 / 33.064 | 0.963624 / 0.958088 |
| Yosemite | Direct libvips ¼ | 68.57 | 37.36 | 39,274 | 35.948 / 33.064 | 0.963624 / 0.958088 |
| Yosemite | Direct libvips ⅛ | 55.35 | 27.96 | 38,220 | 34.934 / 32.594 | 0.955349 / 0.950459 |

### JPEG backend

The primary Linux libvips and ImageMagick linked libjpeg-turbo 3.2.2. A separate libvips 8.19.0 build linked mozjpeg 4.1.5 as in the M4 report. Both libraries enabled SIMD. libvips uses the `JCP_FASTEST` profile when that API is present. All six turbo/mozjpeg pairs had identical SHA-256 values under the matched flags. The stock JPEG workloads remained slower than Heme with either library. These controls are independent of the main numeric tables.

| Input | JPEG task | N | Heme ms / MiB | vips turbo | vips mozjpeg | Both vips bytes |
|:---|:---|---:|---:|---:|---:|---:|
| Synthetic | JPEG 5000² | 5 | 312.36 / 80.24 | 373.50 / 160.85 | 379.98 / 156.74 | 3,821,871 |
| Synthetic | JPEG thumbnail | 12 | 38.35 / 13.94 | 64.76 / 39.10 | 65.22 / 39.01 | 23,273 |
| Synthetic | JPEG progressive | 5 | 321.85 / 98.04 | 605.94 / 203.51 | 622.93 / 262.42 | 3,540,443 |
| Yosemite | JPEG 5000² | 3 | 299.12 / 80.78 | 366.01 / 155.42 | 371.75 / 157.81 | 7,044,119 |
| Yosemite | JPEG thumbnail | 12 | 44.91 / 15.20 | 70.75 / 40.21 | 71.10 / 40.30 | 39,274 |
| Yosemite | JPEG progressive | 3 | 314.30 / 107.96 | 686.81 / 206.82 | 702.48 / 258.27 | 6,402,313 |

## CPU instructions and realistic optimization targets

The 5800X3D exposed AVX2, FMA and BMI2. libvips reported AVX2 as its supported Highway target. Sampling caught actual `N_AVX2::vips_convi_uchar_hwy` work during the blur and `N_AVX2::vips_reduceh_uchar_hwy` during resize. Heme also generated AVX2 integer instructions. Different hot functions use different widths.

### CPU target checks

A separate comparison changed `BLOOD_CPU` for both Blood packages and rotated targets. v2 has no AVX, v3 enables AVX2 plus other features, and native can change scheduling. These comparisons do not isolate vector width. For libvips, `VIPS_NOVECTOR=1` disables Highway dispatch. Compiled native code and codec libraries can still use SIMD. All values are medians in ms on Yosemite.

| CLI | Heme v2 | Heme v3 | Heme native | vips default | vips no Highway |
|:---|---:|---:|---:|---:|---:|
| JPEG 5000² | 641.35 | 304.98 | 307.81 | 375.42 | 440.28 |
| JPEG thumbnail | 45.67 | 45.46 | 46.43 | 70.84 | 71.71 |
| TIFF rotate + blur | 107.47 | 42.23 | 41.43 | 46.77 | 67.18 |
| VP8 → VP8 | 181.60 | 138.65 | 142.99 | 200.28 | 207.88 |

All four Heme files matched across CPU targets by SHA-256. With Highway disabled, the libvips blur differed by at most one code value per channel (62.747 dB RGB, SSIM 0.999891). The other three libvips files matched exactly. These comparisons used six rounds for the large JPEG, nine for the other Heme workloads and ten for other libvips controls. Raw checks below used 12 rounds per variant. All raw target variants preserved the corresponding byte length and sum of output bytes.

| Raw serial | Heme v2 | Heme v3 | Heme native | image v2 | image v3 | image native |
|:---|---:|---:|---:|---:|---:|---:|
| JPEG decode | 40.01 | 39.49 | 40.08 | 17.81 | 15.63 | 15.56 |
| JPEG encode | 46.55 | 41.43 | 41.37 | 10.90 | 8.52 | 8.59 |
| PNG decode | 36.06 | 30.09 | 29.94 | 37.95 | 31.81 | 31.78 |
| PNG encode L1 | 37.30 | 36.61 | 36.82 | 22.26 | 19.57 | 19.67 |
| VP8 decode | 118.75 | 116.69 | 114.80 | 75.79 | 65.19 | 64.50 |
| VP8L decode | 107.79 | 103.42 | 104.63 | 52.14 | 51.31 | 51.93 |
| VP8L encode | 27.79 | 27.66 | 26.76 | 41.16 | 40.18 | 39.88 |

### What could close the gaps

Separate `perf` recordings used a user-mode CPU clock at 1,999 Hz with native opt-3 ThinLTO symbol builds. I located each of 25 inspected routines exactly once in its timed executable by matching disassembled instructions and registers after masking relative addresses. A sample share is the fraction of recorded user-mode CPU self samples for that job, including setup and validation. It is not an exact fraction of codec wall time. The hypothetical 2× changes below use the share as an approximation, with the rest held constant.

1. **JPEG decode.** Heme spent 47.94% in `jpeg_render_ycc`, 21.63% in `jpeg_idct8` and 20.69% in `jpeg_sequential_ac`. The color routine contained 128-bit packed math and scalar channel conversion, with 75 scalar float-to-integer conversions in the static listing and no YMM operands. The corresponding `image` 4:2:0 renderer used packed YMM arithmetic. A useful change would share chroma work across adjacent luma rows, vectorize clamping and narrowing, then pack full RGB groups. Doubling just color conversion projects about 30.84 ms from 40.56 ms, still behind libvips at 27.31 ms. Work on IDCT and entropy decoding is also warranted, especially for the 16.38 ms `image` target.
2. **JPEG encode.** `jpeg_write_block` and `jpeg_number` accounted for 58.25%. The forward DCT already uses 256-bit arithmetic. Explore a vector nonzero mask plus scans in zig-zag order, and a wider bit accumulator with an efficient 0xFF stuffing path. Even removing the two sampled entropy costs entirely would project about 17.55 ms vs 16.09 ms for libvips and 8.73 ms for `image`. Fused color conversion, subsampling and quantization deserve separate measurement.
3. **Lossy WebP decode.** `vp_lookup_block` took 38.68%, `vp_rgb_rows` 16.01% and `vp_filter_line` 13.91%. The last two had no XMM or YMM instructions in their own bodies. Vectorize independent filter edges, chroma interpolation and RGB packing. Doubling both pixel stages projects 99.48 ms vs libvips’s 91.69 ms. The dependent probability decoder and residual parsing also matter. Preserve exact edge behavior and verify RGB byte equality.
4. **Lossless WebP decode.** `vl_entropy` took 35.43%, `vl_interior` 23.46% and `vl_decode` 13.88%. Native was only about 3% faster than v2. Test cached Huffman tables per tile, a bounded bit reservoir with a short-code fast path and predictor-specific loops. Vectorize predictors without a left dependency first. `image` winning by about 2× calls for algorithmic improvements. For opaque RGBA encode, detect verified opacity cheaply and let RGB and RGBA share the optimized path if format semantics permit.
5. **PNG level 1.** Literal emission, run block construction and zero-run scanning together consumed 42.08%. A single-pass histogram and run scan with vector zero masks and less temporary traffic is worth measuring. The 46.6% cut required to reach `image` is larger than those three shares together. Preserve Heme’s smaller RGB output and measure size and peak memory alongside CPU.
6. **CLI blur and color conversion.** `encode_srgb8` took 45.97% and row convolution 30.56%. The encoder used scalar `vsqrtss` and table lookups. Try batching clamp, square root and index generation with the existing exact cutoff check, and test independent convolution outputs in wider groups. Measure gather costs on Zen 3. On the 5000² JPEG job the two sRGB conversion functions together took 38.01%. For thumbnails, sequential AC parsing alone took 58.65%. The latter has little evidence for a width-only fix.

These are engineering hypotheses. The only Heme source edit made here was to the benchmark runner. A credible follow-up should use held-out photos, non-multiple widths, gradients, alpha, malformed streams and byte-exact or explicitly bounded quality checks, with size, CPU and RSS budgets held visible.

[Profiles](heme-x86-profiles.json) · [CPU variants](heme-x86-isa.json) · [Pixel checks](heme-x86-isa-checks.json) · [Instruction counts](heme-x86-hot-instructions.json) · [Timed code matches](heme-x86-instruction-matches.json)

## How this compares with the Apple M4 results

The Apple numbers below are from the [README at the tested revision](https://github.com/DuoSRX/heme/blob/24c899f33226fc38fe8495c525174a30cf784440/README.md#benchmarks). I ran the x86 host only. For the **12 synthetic cases**, the median of libvips time / Heme time is **1.75× on Ryzen vs 2.20× on M4**, and the median peak savings are **52.1% vs 46.5%**. The Ryzen-to-M4 median time ratios across rows are 1.43 for Heme, 1.11 for libvips and 1.20 for ImageMagick. These are whole-system observations. They include the OS, linker, compilers, dispatch, tool versions, process initialization, memory accounting and default parallelism.

Each cell in the first three metric columns is **Ryzen / M4 milliseconds**. The two speedups compare Heme to libvips on that machine.

| Synthetic | Heme | libvips | ImageMagick | Ryzen | M4 |
|:---|---:|---:|---:|---:|---:|
| TIFF 5000² | 187.96 / 160.7 | 290.30 / 268.3 | 1506.33 / 1593.4 | 1.54× | 1.67× |
| JPEG 5000² | 323.22 / 226.9 | 369.55 / 342.9 | 1743.66 / 1748.3 | 1.14× | 1.51× |
| JPEG thumbnail | 37.31 / 24.7 | 64.51 / 78.3 | 48.62 / 36.8 | 1.73× | 3.17× |
| PNG resize | 73.88 / 53.6 | 130.31 / 113.4 | 362.14 / 235.5 | 1.76× | 2.12× |
| PNG → VP8 | 110.29 / 72.4 | 158.57 / 142.2 | 203.60 / 150.7 | 1.44× | 1.96× |
| TIFF rotate + blur | 41.62 / 28.5 | 44.43 / 60.9 | 373.68 / 1797.9 | 1.07× | 2.14× |
| PNG 5000² | 707.66 / 513.3 | 1598.89 / 1157.9 | 4424.57 / 3535.3 | 2.26× | 2.26× |
| JPEG progressive | 317.69 / 231.6 | 620.08 / 524.9 | 1902.03 / 1876.5 | 1.95× | 2.27× |
| VP8 → VP8 | 129.19 / 77.9 | 168.78 / 152.0 | 180.12 / 157.3 | 1.31× | 1.95× |
| PNG → VP8L | 78.41 / 55.0 | 340.24 / 285.7 | 381.92 / 295.9 | 4.34× | 5.19× |
| PNG → GIF | 34.55 / 28.2 | 146.67 / 137.2 | 115.25 / 63.7 | 4.25× | 4.87× |
| SVG → PNG | 84.05 / 56.9 | 274.17 / 210.5 | 1271.96 / 1383.2 | 3.26× | 3.70× |

The gap narrowed most conspicuously on blur, from 2.14× to 1.07×. The README gives no full per-workload public table. Its Yosemite thumbnail figures are Heme 28.3 ms / 15.0 MiB, libvips 82.9 / 35.9, and ImageMagick 41.5 / 15.3. Ryzen measured 44.09 / 15.09, 71.28 / 40.21, 56.87 / 21.39. The progressive JPEG speedup was 2.23× here and 2.52× in the README.

### Raw timing context from the README

This checkout does not supply the original M4 raw-comparison runner or its sample history. The following table shows reported timings next to the two explicitly measured Ryzen modes. The README does not establish identical threading, input encodings or measurement boundaries for this section. Treat the cross-host differences as descriptive.

| Operation · ms | M4 Heme | M4 image | Ryzen serial | Ryzen parallel | Ryzen image |
|:---|---:|---:|---:|---:|---:|
| JPEG decode | 5.26 | 7.07 | 40.56 | 13.05 | 16.38 |
| JPEG encode | 5.56 | 7.78 | 42.04 | 7.47 | 8.72 |
| PNG encode L1 | 6.21 | 11.98 | 36.65 | 15.07 | 19.57 |
| PNG encode L6 | 36.75 | — | 80.59 | 61.20 | — |
| VP8 decode | 40.97 | 51.35 | 116.98 | 58.85 | 66.48 |
| VP8L encode | 12.11 | 19.27 | 27.21 | — | 39.93 |

## Verification and environment

| Item | Verified result |
|:---|:---|
| Processor | AMD Ryzen 7 5800X3D 8-Core Processor, x86-64, 8 cores / 16 logical CPUs, 96 MiB L3, AVX2, FMA and BMI2 |
| OS | Ubuntu 22.04.4 LTS on WSL2, kernel `6.18.58.1-microsoft-standard-WSL2`, x86_64, ext4, about 39 GiB of RAM visible |
| Blood | `blood 0.0.23 (#304e45c1, store vintage #ce5d0f30)`, Ubuntu Clang 23.1.9 for Blood, GCC 11.4.0 for the native driver |
| libvips | `vips-8.19.0` with Highway 1.3.0, concurrency 16, libpng 1.6.59, libwebp 1.6.0, libtiff 4.3.0, cgif 0.5.4, libimagequant 4.4.1, librsvg 2.52.5 |
| JPEG linkage | `libjpeg.so.8 => /home/duosrx/heme-x86.lq4R5nVc/deps/lib/libjpeg.so.8`, libjpeg-turbo 3.2.2. The separate control linked mozjpeg 4.1.5. |
| ImageMagick | `ImageMagick 7.1.2-38 Q16-HDRI x86_64 2de4aad3f:20261213`, GCC 11.4, Cipher DPC HDRI OpenMP 4.5, default thread limit 15, libjpeg-turbo 3.2.2 |
| Python and tools | Python 3.10.12, NumPy 1.23.5, curl 7.81.0, GNU time 1.9. Verified `vips`, `vipsheader`, `vipsthumbnail` and `pkg-config --cflags --libs vips`. |
| Release builds | Native Heme 0.1.0, `BLOOD_CPU=native`, opt 3, ThinLTO, 2,672,552 bytes. Driver compiled unchanged with `cc -O3 -Wall -Wextra -Werror`. |
| Wasm | `wasm-ld-23` 23.1.9, wasm32-unknown-unknown cdylib opt 3, **1,147,228 bytes (1,120.34 KiB)**. Validated with WABT, zero imports, 9 exports and `heme_version() = 1`. The README’s 674 KiB figure did not reproduce. |

**Gate details.** Clang 14 rejected the generated LLVM IR. With Clang 23 and all desktop headers present, the locked UI shell’s dependency declarations used GNU inline assembly that Blood disabled. That attempt passed 262 tests and refused 22 at compile time. A private mount namespace hid `/usr/include/xkbcommon` from the build to choose Blood’s supported headless path. Both full headless runs passed all 284 tests. No tests or dependencies were edited, filtered or bypassed. Desktop-shell compilation remains an issue on the unadjusted host.

[Fresh-cache verification](logs/confirm-build.log) rebuilt the CLI, Wasm, libvips driver and both raw binaries to a second directory. All five matched their original SHA-256 hashes.

**Benchmark controls.** The Linux patch selects GNU `/usr/bin/time -v` and converts its maximum resident kbytes to bytes by multiplying by 1024. macOS still uses `-l` and byte counts. The runner omits `sips` when absent. Simulated Darwin and Linux parser tests, missing-stat failures, a live GNU allocation probe and a comparison with the original 38 commands including `sips` all passed. All 36 other command lines per corpus were unchanged, including ImageMagick’s `-define jpeg:size=400x300` and `-sampling-factor 4:2:0` and the original libvips `VIPS_FOREIGN_SUBSAMPLE_ON`. No physical Mac was retested.

**Data integrity.** The Linux clone and all timed inputs, outputs and executables were on ext4. A preliminary WSL run inherited the Windows search path. An audit saw 49 cross-filesystem lookups for the libvips driver, about 75 ms under tracing. That run was discarded. The final series used a Linux-only PATH for every tool, with zero such lookups in seven representative probes. No tracing ran during the main benchmarks. No values were subtracted. The median GNU wrapper plus `true` cost was 1.73 ms. An older libpng 1.6.37 had also written a duplicate eXIf chunk. Regenerating all six PNG fixtures with libpng 1.6.59 left every compressed IDAT stream identical and removed that fixture problem.

The requested runs measured **288 fresh processes plus 72 warmups**, with output dimensions and nonempty files checked every time. Raw tests added 297 timed calls and 33 warmups. Heme and the two competitors used their default worker policies. The ranges are observations on a shared WSL2 host, with a warm filesystem cache. No core pinning, manual frequency control or equivalence of Linux and macOS RSS accounting is assumed. Synthetic inputs use ImageMagick plasma seed 42. The public suite uses center crops of [David Iliff’s Yosemite Tunnel View](https://commons.wikimedia.org/wiki/File:Tunnel_View,_Yosemite_Valley,_Yosemite_NP_-_Diliff.jpg), CC BY-SA 3.0 / GFDL, plus the generated SVG scene. Kodak is downloaded by the harness but unused in the timed list.

**Files.** The WSL originals are `/tmp/heme-x86-synth.json`, `/tmp/heme-x86-public.json` and `/tmp/heme-x86-raw.json`. The linked local copies are byte-identical. See [commands, logs and hashes](reproduction.md) for exact environment output and independent controls.

## TLDR

Heme led all 24 CLI medians on time and peak RSS. Against libvips the typical lead was 1.73× and 51.5% less memory. Blur was close. File size and fidelity had real tradeoffs. Serial Heme lost five of seven shared codec timings to `image`. The best optimization targets are JPEG color conversion and bit coding, VP8 reconstruction, VP8L entropy and prediction, and sRGB conversion. The full headless gate passed. The desktop compile issue and larger Wasm size remain relevant before publication.
