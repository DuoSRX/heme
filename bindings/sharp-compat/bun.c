// bun:ffi has no struct return type. Let Bun's built-in C compiler handle
// the platform calling convention (including the indirect result in x8 on
// AArch64). Only the result pointer and scalar arguments cross the JS ABI.
// Avoid system headers so a machine without a developer SDK also works.
typedef unsigned char uint8_t;
typedef unsigned int uint32_t;
typedef int int32_t;
typedef __SIZE_TYPE__ size_t;

typedef struct {
    uint8_t *data;
    size_t len;
    uint32_t width, height;
    int32_t status;
} heme_buffer;

_Static_assert(sizeof(heme_buffer) == 32, "expected 64-bit libheme ABI v1");

typedef heme_buffer (*probe_fn)(const uint8_t *, size_t);
typedef heme_buffer (*render_fn)(const uint8_t *, size_t, const uint8_t *, size_t);
typedef heme_buffer (*transcode_fn)(const uint8_t *, size_t, const uint8_t *, size_t,
                                    const uint8_t *, size_t, uint8_t, uint32_t);

void probe(heme_buffer *out, probe_fn fn, const uint8_t *src, size_t len) {
    *out = fn(src, len);
}

void render(heme_buffer *out, render_fn fn, const uint8_t *src, size_t len,
            const uint8_t *ops, size_t n) {
    *out = fn(src, len, ops, n);
}

void transcode(heme_buffer *out, transcode_fn fn, const uint8_t *src, size_t len,
               const uint8_t *ops, size_t n, const uint8_t *fmt, size_t m,
               uint8_t quality, uint32_t flags) {
    *out = fn(src, len, ops, n, fmt, m, quality, flags);
}
