#ifndef HEME_H
#define HEME_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define HEME_ABI_VERSION 1u

enum heme_status {
    HEME_OK = 1,
    HEME_TRAP = 0,
    HEME_ERROR = -1,
    HEME_OUT_OF_MEMORY = -2
};

enum heme_flags {
    HEME_LOSSLESS = 1u << 0,
    HEME_PROGRESSIVE = 1u << 1,
    HEME_PALETTE = 1u << 2,
    HEME_TRELLIS = 1u << 3,
    HEME_DERINGING = 1u << 4,
    HEME_STRIP_METADATA = 1u << 5,
    HEME_STRICT_COLOR = 1u << 6
};

/* Returned by value. On HEME_OK, data holds the requested bytes. On
 * HEME_ERROR, data holds a UTF-8 diagnostic. Neither is NUL-terminated.
 * HEME_TRAP and HEME_OUT_OF_MEMORY have no payload. Release every non-NULL
 * data pointer exactly once, including errors, with heme_buffer_free. */
typedef struct heme_ffi_HemeBuffer {
    uint8_t *data;
    size_t len;
    uint32_t width;
    uint32_t height;
    int32_t status;
} heme_buffer;

uint32_t heme_abi_version(void);
const char *heme_version_string(void); /* static, do not free */
void heme_buffer_free(uint8_t *data);  /* NULL is allowed */

/* Optional Blood runtime hook to release the calling thread's cached arena
 * before process shutdown. Worker threads register an automatic exit hook. */
void blood_thread_leave(void);

/* All inputs are borrowed and must remain immutable until return.
 * NULL is allowed only with length zero. Strings are counted UTF-8.
 * Calls may run concurrently. No initialization or shutdown required. */
heme_buffer heme_probe(const uint8_t *input, size_t input_len); /* UTF-8 JSON */
heme_buffer heme_render_rgba(const uint8_t *input, size_t input_len,
                             const uint8_t *ops, size_t ops_len); /* straight sRGB RGBA8 */
heme_buffer heme_render_rgba_flags(const uint8_t *input, size_t input_len,
                                   const uint8_t *ops, size_t ops_len,
                                   uint32_t flags); /* accepts 0 or HEME_STRICT_COLOR */
heme_buffer heme_transcode(const uint8_t *input, size_t input_len,
                           const uint8_t *ops, size_t ops_len,
                           const uint8_t *format, size_t format_len,
                           uint8_t quality, uint32_t flags);

#ifdef __cplusplus
}
#endif
#endif
