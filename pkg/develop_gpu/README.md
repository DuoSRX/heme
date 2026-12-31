# GPU develop

Use one `GpuDevelopSession` per render stream inside a single compute provider.
Give independent preview and 1:1 streams separate sessions. Reuse the provider
and session across edits so compiled pipelines, the uploaded post-local image
and the tone guide stay warm. Never clone a live session. Call `close()` before
leaving the provider.

A desktop root can wire the macOS adapter with the following Blood code.
Declare `heme.gpu.metal` with `allow_ffi: true` in the consuming package and
depend directly on `heme.develop.gpu`, `heme.develop` and `heme.core`.

```blood
provide { heme.gpu.metal.Native, heme.gpu.metal.Metal, std.tasks.PoolTasks } {
    let session = heme.develop.gpu.GpuDevelopSession.new()
    defer session.close()
    let out = session.process(source_key,input,recipe,options)?
    // Consume out.image and out.histogram here.
}
```

The source key has the same contract as `DevelopCache`. Change it whenever
the pixel generation, decoded subrectangle, lens correction, demosaic method
or other input pixel settings change. The session compares the complete CPU
checkpoint key before reusing a generation. The session tracks the recipe's
adaptation and dehaze bits and guide radius separately.

The defaults reserve up to 192 MiB for CPU checkpoints and 384 MiB for
GPU buffers. `used_bytes()` and `stats().peak_bytes` count requested GPU
buffer lengths. They exclude driver allocations, compiled code, CPU working
images and caller-owned surfaces. Large images use destination tiles from
256 to 1024 pixels per side. The session checks padded source windows and
retained dehaze buffers against the budget before choosing a tile size.
CPU preprocessing and the dehaze reduction still see the entire
input. The GPU estimates the veil once and uses global coordinates during
reconstruction. A compute failure drops the GPU resources, reruns the CPU
renderer and records `stats().last_error`. Input errors propagate to callers.

## Film

With Film enabled, the CPU bakes the spectral table and reduces the full scene to two scalar scatter planes. The GPU caches the table independently of the source and reuses the planes across amount edits. An external `film_proxy` has no generation key, so the session refreshes those planes on each render. Metal computes the local Gaussian core, reconstructs the two wide scales in global coordinates, and applies acutance, tetrahedral lookup and grain before the tone pass. The export planner includes the retained table, scatter planes and core weights in its budget.

Set `HEME_FILM_SONY_DIR` to a directory with DSC07311.ARW and DSC06767.ARW for the optional parity and timing test. Set `HEME_FILM_102MP=1` separately for the synthetic 11648×8736 stress test. Run with `BLOOD_NO_VERDICT_CACHE=1 blood test pkg/gpu_metal -k Film --release --show-output --timeout 600`. Use `MTL_DEBUG_LAYER=1` for validation and omit it for timing.

## Display

Request U8 sRGB or Display P3 with the same encoding used by the destination.
Allocate a matching surface with `heme.gpu.metal.iosurface_create_bgra8`.
Pass its token to `process_to_iosurface`. On `.Surface(histogram)` the GPU
has finished writing encoded BGRA8 and the consumer can bind the surface
using an sRGB sampling view. On `.Pixels(output)` display the returned raster
instead. This includes neutral passthrough, unsupported hosts and tiled
renders. If the surface is busy or the wrong size, the renderer returns CPU
pixels and records `InvalidHandle` while keeping the GPU buffers and compiled
pipelines available for the next slot. `process_bgra8` requests packed
readback and returns `.Bgra8` or `.Pixels`.

Keep a surface out of the write pool while queued for presentation or
actively bound. After retirement, check `iosurface_is_in_use` before reuse.
A false result alone cannot detect a pending handoff. Release each owned
token with `iosurface_release` when retiring the pool. The application owns
the presentation queue and ring lifetime.

## Testing on Apple Silicon

```sh
BLOOD_TEST_TIMEOUT_MS=120000 blood test pkg/develop_gpu
MTL_DEBUG_LAYER=1 BLOOD_NO_VERDICT_CACHE=1 BLOOD_TEST_TIMEOUT_MS=120000 blood test pkg/gpu_metal --release --show-output
```

The rotated U16 test uses a 128 MiB budget on a small ramp by default.
Set `HEME_GPU_FULL=1` and `BLOOD_NO_VERDICT_CACHE=1` to run it on a
9504×6336 ramp with the default 384 MiB budget.

Set `HEME_SONY_DIR` for the optional Sony previews and 9504×6336 export
oracle. It should contain DSC06767, DSC01459, DSC07311 and DSC05610 with
the .ARW extension. To benchmark, set `HEME_SONY_BENCH` to the full path
of a Sony file and select `-k 'Sony timings'` without the debug layer.
Use `BLOOD_NO_VERDICT_CACHE=1` when changing fixture paths or validation
settings. Benchmarks exclude RAW decode, warm each cache once and report
median wall time for nine renders with histogram and readback enabled.

For the native-resolution matrix, set `HEME_SONY_FULL` to one ARW path
and select `-k 'Sony native resolution matrix'` in a release test. The test
compares all six format and color-space combinations for neutral, typical
and heavy B&W grades. Repeat for each fixture. The preview oracle also
runs the heavy grade with B&W disabled to exercise HSL and vibrance.
