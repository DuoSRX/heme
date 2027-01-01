# Heme benchmarks

Run from the workspace root with Blood 0.0.30.

```sh
export PATH="$HOME/.blood/bin:$PATH"
BLOOD_CPU=native blood build heme.bench.main --opt 3 -o /tmp/heme-bench
/tmp/heme-bench --quick
/tmp/heme-bench --size 2048 --strips 64 --threads 4 --json
/tmp/heme-bench --vips-bench
blood bench pkg/bench --samples 10
```

The default suite uses a deterministic 2048 × 2048 RGB image. `--quick` selects
512 and `--full` selects 5000. `--vips-bench` selects just the two end-to-end
pipelines at 5000. `--size N` overrides any preset. The renderer uses 64-row
strips by default. `--threads N` caps parallel rendering at the smaller of N
and the Blood task pool width. It has no effect on codec internals.

## Reading a run

- **Pipelines** measure in-memory decode through encode. The clock excludes
  fixture generation and source encoding. Each pipeline crops 100 pixels per
  edge, rounds the 0.9× output dimensions to the nearest pixel, and applies
  Lanczos3 and an unsharp mask (sigma 1, amount 0.8) in linear f32. Input and
  output use the same encoding, JPEG quality 90 or uncompressed TIFF.
- **Thumbnails** time JPEG decode plus linear Lanczos3 resize to 400 × 400.
  The full decode is the reference for the 8× IDCT reduction. Below 3200 px
  the reduced image can require upscaling, so compare quality alongside speed.
- **Codecs** measure encode and decode separately. Raw RGB bytes divided by
  encoded size gives the compression ratio. PSNR and windowed SSIM compare the
  decoded image with the source outside the timer. Heme reports an exact match
  as 100 dB and 1.0. The TIFF matrix entry uses Deflate.
- **Operations** time rendering from an existing graph. MP/s counts output
  pixels. Strip bytes measure the largest output chunk. Peak RSS is the
  cumulative process high-water mark in MiB (bytes in JSON), including previous
  workloads. Missing RSS is `n/a` or JSON `null`.
- **Comparisons** are opt-in with `--compare`. Each installed tool gets the
  exact JPEG fixture in a temporary directory. Times include process startup
  and disk I/O, including intermediate images for the multi-command vips CLI.

## Profiling

The runner collects one observation per row. For repeated kernel samples, use
`blood bench`. Microbenchmarks exclude fixture and graph setup and render
sequentially. The CLI's timings vary, so disable stdout checksum comparison
when sampling a pipeline.

```sh
export PATH="$HOME/.blood/bin:$PATH"
BLOOD_CPU=native blood profile heme.bench.main --release --sample --lines \
  --runs 1 --warmup 0 --no-checksum -- --vips-bench --size 2048 --threads 1
```
