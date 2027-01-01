#include "heme.h"
#include <assert.h>
#include <pthread.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define BYTES(s) (const uint8_t *)(s), sizeof(s) - 1

/* QOI with 16x16 varying RGB samples. */
static uint8_t input[14 + 16 * 16 * 4 + 8] = {
    'q', 'o', 'i', 'f', 0, 0, 0, 16, 0, 0, 0, 16, 3, 0
};

static void check(heme_buffer b, unsigned w, unsigned h) {
    if (b.status != HEME_OK) {
        fprintf(stderr, "heme status %d: %.*s\n", b.status, (int)b.len,
                b.data ? (char *)b.data : "");
        abort();
    }
    assert(b.data && b.len && b.width == w && b.height == h);
}

static void reject(heme_buffer b) {
    assert(b.status == HEME_ERROR && b.data && b.len && !b.width && !b.height);
    heme_buffer_free(b.data);
}

static void probe(const uint8_t *data, size_t len, const char *format) {
    heme_buffer b = heme_probe(data, len);
    check(b, 16, 16);
    char json[512];
    assert(b.len < sizeof json);
    memcpy(json, b.data, b.len);
    json[b.len] = 0;
    assert(strstr(json, format) && strstr(json, "\"channels\":") &&
           strstr(json, "\"color_space\":") && strstr(json, "\"orientation\":1") &&
           strstr(json, "\"icc\":false"));
    heme_buffer_free(b.data);
}

static void *worker(void *unused) {
    (void)unused;
    for (int i = 0; i < 4; ++i) {
        heme_buffer b = heme_render_rgba(input, sizeof input,
            BYTES("resize:240x160:force,smartcrop:12x10,sharpen_lab:1:0.8"));
        check(b, 12, 10);
        assert(b.len == 12 * 10 * 4 && b.data[3] == 255);
        heme_buffer_free(b.data);
        b = heme_transcode(input, sizeof input, NULL, 0, BYTES("png"), 85, 0);
        check(b, 16, 16);
        probe(b.data, b.len, "\"png\"");
        heme_buffer_free(b.data);
        reject(heme_probe(BYTES("corrupt")));
    }
    return NULL;
}

int main(void) {
    assert(heme_abi_version() == HEME_ABI_VERSION);
    assert(strlen(heme_version_string()) > 0);
    heme_buffer_free(NULL);
    for (size_t i = 0; i < 256; ++i) {
        uint8_t *p = input + 14 + 4 * i;
        p[0] = 0xfe;
        p[1] = (uint8_t)i;
        p[2] = (uint8_t)(255 - i);
        p[3] = 42;
    }
    input[sizeof input - 1] = 1;
    probe(input, sizeof input, "\"qoi\"");
    heme_buffer b = heme_render_rgba(input, sizeof input, NULL, 0);
    check(b, 16, 16);
    assert(b.len == 1024 && !memcmp(b.data, "\x00\xff\x2a\xff", 4));
    heme_buffer_free(b.data);

    const struct { const char *format, *name; uint32_t flags; } cases[] = {
        {"png", "\"png\"", HEME_PALETTE},
        {"jpg", "\"jpeg\"", HEME_PROGRESSIVE | HEME_TRELLIS | HEME_DERINGING},
        {"webp", "\"webp\"", HEME_LOSSLESS}, {"avif", "\"avif\"", HEME_STRIP_METADATA},
        {"jxl", "\"jxl\"", HEME_LOSSLESS}, {"gif", "\"gif\"", 0},
        {"tiff", "\"tiff\"", 0}, {"qoi", "\"qoi\"", 0}, {"bmp", "\"bmp\"", 0}
    };
    for (size_t i = 0; i < sizeof cases / sizeof cases[0]; ++i) {
        const char *fmt = cases[i].format;
        b = heme_transcode(input, sizeof input, BYTES("flip,flop"),
                           (const uint8_t *)fmt, strlen(fmt), 85, cases[i].flags);
        check(b, 16, 16);
        probe(b.data, b.len, cases[i].name);
        heme_buffer_free(b.data);
    }
    reject(heme_probe(NULL, 0));
    reject(heme_render_rgba(BYTES("bad"), NULL, 0));
    reject(heme_render_rgba(input, sizeof input, BYTES("\xff")));
    reject(heme_transcode(BYTES("bad"), NULL, 0, BYTES("png"), 85, 0));
    reject(heme_transcode(input, sizeof input, NULL, 0, BYTES("png"), 85, 128));
    reject(heme_render_rgba_flags(input, sizeof input, NULL, 0, 1));
    reject(heme_render_rgba(input, sizeof input, BYTES("resize:0x0")));
    reject(heme_transcode(input, sizeof input, NULL, 0, BYTES("png"), 0, 0));
    reject(heme_transcode(input, sizeof input, NULL, 0, BYTES("bogus"), 85, 0));
    b = heme_render_rgba_flags(input, sizeof input, NULL, 0, HEME_STRICT_COLOR);
    check(b, 16, 16);
    assert(b.len == 1024 && !memcmp(b.data, "\x00\xff\x2a\xff", 4));
    heme_buffer_free(b.data);
    pthread_t threads[6];
    for (size_t i = 0; i < 6; ++i)
        assert(pthread_create(&threads[i], NULL, worker, NULL) == 0);
    for (size_t i = 0; i < 6; ++i)
        assert(pthread_join(threads[i], NULL) == 0);
    blood_thread_leave();
    puts("Heme C ABI tests passed");
}
