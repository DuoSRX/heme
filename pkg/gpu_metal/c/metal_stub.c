#include "compute.h"

uint64_t heme_compute_open(void) { return 0; }
void heme_compute_close(uint64_t ctx) {}
uint64_t heme_compute_count(uint64_t ctx, uint32_t kind) { return 0; }
uint32_t heme_compute_buffer(uint64_t ctx, uint64_t bytes, uint64_t *id) { return UNSUPPORTED; }
uint32_t heme_compute_write(uint64_t ctx, uint64_t id, const uint8_t *src, size_t n) { return UNSUPPORTED; }
uint32_t heme_compute_floats(uint64_t ctx, uint64_t id, const float *src, size_t n) { return UNSUPPORTED; }
uint32_t heme_compute_rgb(uint64_t ctx, uint64_t id, const float *src, size_t n, uint64_t stride, uint32_t w, uint32_t h) { return UNSUPPORTED; }
uint32_t heme_compute_read(uint64_t ctx, uint64_t id, uint8_t *dst, size_t n) { return UNSUPPORTED; }
uint32_t heme_compute_read16(uint64_t ctx, uint64_t id, uint16_t *dst, size_t n) { return UNSUPPORTED; }
uint32_t heme_compute_read32(uint64_t ctx, uint64_t id, float *dst, size_t n) { return UNSUPPORTED; }
void heme_compute_destroy(uint64_t ctx, uint32_t kind, uint64_t id) {}
uint32_t heme_compute_pipeline(uint64_t ctx, const uint8_t *source, size_t n, const uint8_t *entry, size_t len, uint32_t x, uint32_t y, uint32_t z, uint64_t *id) { return UNSUPPORTED; }
uint32_t heme_compute_begin(uint64_t ctx, uint64_t *id) { return UNSUPPORTED; }
uint32_t heme_compute_dispatch(uint64_t ctx, uint64_t cmd, uint64_t pipeline, const uint64_t *buffers, size_t n, const uint8_t *push, size_t len, uint32_t x, uint32_t y, uint32_t z, uint64_t surface) { return UNSUPPORTED; }
uint32_t heme_compute_submit(uint64_t ctx, uint64_t cmd) { return UNSUPPORTED; }
uint32_t heme_compute_wait(uint64_t ctx, uint64_t cmd) { return UNSUPPORTED; }
uint64_t heme_compute_surface(uint32_t w, uint32_t h) { return 0; }
uint32_t heme_compute_busy(uint64_t ptr) { return UNSUPPORTED; }
void heme_compute_release(uint64_t ptr) {}
uint32_t heme_compute_pixels(uint64_t ptr, uint8_t *dst, size_t n) { return UNSUPPORTED; }
