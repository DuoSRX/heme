# libheme C ABI v1

From the repository root on macOS with Blood 0.0.30, build and test both libraries.

```sh
export PATH="$HOME/.blood/bin:$PATH"
blood build heme.ffi --emit cdylib --opt 3 --emit-header /tmp/heme-native.h -o /tmp/libheme.dylib
blood build heme.ffi --emit staticlib --opt 3 -o /tmp/libheme.a
clang -std=c11 -Wall -Wextra -Werror bindings/c/test_heme.c -L/tmp -lheme -Wl,-rpath,/tmp -pthread -o /tmp/heme-test-c
/tmp/heme-test-c
clang -std=c11 -Wall -Wextra -Werror bindings/c/test_heme.c /tmp/libheme.a -pthread -o /tmp/heme-test-c-static
/tmp/heme-test-c-static
```

Use `libheme.so` for a Linux shared build. The temporary paths are for local tests. For deployment, install the library in a trusted location and adjust the linker search path and runtime path accordingly.

Include [heme.h](heme.h) for the public API. The compiler-generated header is useful for ABI inspection. Its `heme_ffi_HemeBuffer` is called `heme_buffer` here. Both have a pointer, a `size_t`, two `uint32_t` dimensions and an `int32_t` status, in that order. On arm64 macOS the result is 32 bytes with 8-byte alignment. Use the platform C calling convention and return it by value.

```c
#include <stdio.h>
#include "heme.h"

int thumbnail(const uint8_t *src, size_t len, FILE *dest) {
    if (heme_abi_version() != HEME_ABI_VERSION) return -1;
    const uint8_t ops[] = "orient,resize:800x600,smartcrop:400x400,sharpen_lab:1:0.8";
    const uint8_t fmt[] = "webp";
    heme_buffer b = heme_transcode(src, len, ops, sizeof ops - 1,
                                   fmt, sizeof fmt - 1, 85, HEME_STRIP_METADATA);
    int ok = b.status == HEME_OK && fwrite(b.data, 1, b.len, dest) == b.len;
    if (b.status == HEME_ERROR) fwrite(b.data, 1, b.len, stderr);
    heme_buffer_free(b.data);
    return ok ? 0 : -1;
}
```

## Ownership and errors

Check `heme_abi_version()` before using the result ABI. `heme_version_string()` returns a borrowed, NUL-terminated library version. Input pointer/length pairs are read-only for the call. Pass `NULL, 0` for no operations. All lengths count bytes and exclude terminators.

Every result owns its non-NULL `data`. Release it once with `heme_buffer_free(data)`, even on error. Copies of the struct share that same allocation. The native bridge uses typed libc allocation, copy and release calls so Blood retains ownership of all internal vectors. There is no shared last-error state.

| Status | Payload |
| --- | --- |
| `HEME_OK` (1) | Exactly `len` result bytes and pixel dimensions |
| `HEME_ERROR` (−1) | Exactly `len` UTF-8 error bytes |
| `HEME_OUT_OF_MEMORY` (−2) | Output allocation failed, no payload |
| `HEME_TRAP` (0) | Blood runtime refused the call, no payload |

Concurrent calls are supported. Native decoding, tile rendering, Lab sharpening and supported encoders use Blood's `PoolTasks`. Blood registers a cleanup hook on worker threads. To release the main thread's cached arena before process exit or an exit-time leak check, call the runtime hook `blood_thread_leave()` after the final call. This hook is separate from result ownership.

## Data and operations

- `heme_probe` decodes the source and returns JSON with `format`, `width`, `height`, `channels`, `color_space`, EXIF `orientation` (1–8) and `icc` (boolean indicating an embedded profile). JPEG is reported as `jpeg`.
- `heme_render_rgba` returns straight-alpha sRGB RGBA8 in row-major order with a stride of `width * 4`.
- `heme_transcode` encodes a single image as `png`, `jpg`/`jpeg`, `webp`, `avif`, `jxl`, `gif`, `tiff`, `qoi` or `bmp`. Quality is 1–100. Pass zero flags or combine the `HEME_*` flags in the header with bitwise OR. Codec-specific options apply where supported. The API operates on a single frame.

Operations run left to right. Separate them with commas. The limit is 64 operations and 8192 UTF-8 bytes. Common forms include `orient`, `resize:800x600:fit:lanczos3`, `smartcrop:400x400:attention`, `crop:0,0,200,100`, `rotate:90`, `grayscale`, `blur:1`, `sharpen:1:0.8:0` and `sharpen_lab:1:0.8:0`. Resize defaults to fit within the box. Use `cover` to fill and center-crop, `force` to stretch or one zero dimension to preserve aspect ratio. Smart crop also accepts `entropy` and `centre`.
