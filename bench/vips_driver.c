#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <vips/vips.h>

static void die(const char *msg) {
    fprintf(stderr, "vips_driver: %s: %s\n", msg, vips_error_buffer());
    vips_shutdown();
    exit(1);
}

int main(int argc, char **argv) {
    if (VIPS_INIT(argv[0])) die("VIPS_INIT");
    if (argc != 4) {
        fprintf(stderr, "usage: vips_driver <vips-bench-tif|vips-bench-jpg|vips-bench-png|"
                "progressive-jpg|png-resize|webp-resize|webp-lossless|gif-resize|"
                "svg-render|compute-tif|avif-encode|png-palette|jpeg-trellis|"
                "smartcrop|anim-gif-webp> <in> <out>\n");
        vips_shutdown();
        return 2;
    }
    const char *mode = argv[1];
    const char *in_path = argv[2];
    const char *out_path = argv[3];
    VipsImage *in = NULL, *t1 = NULL, *t2 = NULL, *t3 = NULL;

    if (strcmp(mode, "svg-render") == 0) {
        if (vips_svgload(in_path, &in, "access", VIPS_ACCESS_SEQUENTIAL, NULL)) die("svgload");
        if (vips_pngsave(in, out_path, "compression", 6, NULL)) die("save");
    } else if (strcmp(mode, "smartcrop") == 0) {
        if (vips_thumbnail(in_path, &t1, 512, "height", 512,
                           "crop", VIPS_INTERESTING_ATTENTION, NULL)) die("smartcrop");
        if (vips_pngsave(t1, out_path, "compression", 6, NULL)) die("pngsave");
    } else if (strcmp(mode, "anim-gif-webp") == 0) {
        if (vips_gifload(in_path, &in, "n", -1, "access", VIPS_ACCESS_SEQUENTIAL, NULL)) die("gifload");
        /* thumbnail_image resizes each page and updates page-height for webpsave. */
        if (vips_thumbnail_image(in, &t1, 256, "height", 256, NULL)) die("thumbnail_image");
        if (vips_webpsave(t1, out_path, "Q", 85, NULL)) die("webpsave");
    } else if (strcmp(mode, "compute-tif") == 0) {
        if (!(in = vips_image_new_from_file(in_path, "access", VIPS_ACCESS_RANDOM, NULL))) die("load");
        if (vips_rot(in, &t1, VIPS_ANGLE_D90, NULL)) die("rot");
        if (vips_gaussblur(t1, &t2, 2.0, NULL)) die("blur");
        if (vips_tiffsave(t2, out_path, "compression", VIPS_FOREIGN_TIFF_COMPRESSION_NONE, NULL)) die("save");
    } else {
        if (!(in = vips_image_new_from_file(in_path, "access", VIPS_ACCESS_SEQUENTIAL, NULL))) die("load");
        if (strcmp(mode, "avif-encode") == 0) {
            if (vips_heifsave(in, out_path, "Q", 80,
                              "compression", VIPS_FOREIGN_HEIF_COMPRESSION_AV1, NULL)) die("heifsave AV1");
        } else if (strcmp(mode, "png-palette") == 0) {
            if (vips_pngsave(in, out_path, "palette", TRUE, "colours", 256,
                             "compression", 6, NULL)) die("pngsave palette");
        } else if (strcmp(mode, "jpeg-trellis") == 0) {
            if (vips_jpegsave(in, out_path, "Q", 85, "interlace", TRUE, "optimize_coding", TRUE,
                              "trellis_quant", TRUE, "overshoot_deringing", TRUE, "optimize_scans", TRUE,
                              "subsample_mode", VIPS_FOREIGN_SUBSAMPLE_ON, NULL)) die("jpegsave trellis");
        } else if (strcmp(mode, "vips-bench-tif") == 0 || strcmp(mode, "vips-bench-jpg") == 0 ||
                   strcmp(mode, "vips-bench-png") == 0 || strcmp(mode, "progressive-jpg") == 0) {
            if (vips_crop(in, &t1, 100, 100, in->Xsize - 200, in->Ysize - 200, NULL)) die("crop");
            if (vips_resize(t1, &t2, 0.9, "kernel", VIPS_KERNEL_LANCZOS3, NULL)) die("resize");
            if (vips_sharpen(t2, &t3, "sigma", 1.0, NULL)) die("sharpen");
            if (strcmp(mode, "vips-bench-tif") == 0) {
                if (vips_tiffsave(t3, out_path, "compression", VIPS_FOREIGN_TIFF_COMPRESSION_NONE, NULL)) die("save");
            } else if (strcmp(mode, "vips-bench-png") == 0) {
                if (vips_pngsave(t3, out_path, "compression", 6, NULL)) die("save");
            } else if (strcmp(mode, "progressive-jpg") == 0) {
                if (vips_jpegsave(t3, out_path, "Q", 90, "interlace", TRUE, "optimize_coding", TRUE,
                                  "subsample_mode", VIPS_FOREIGN_SUBSAMPLE_ON, NULL)) die("save");
            } else if (vips_jpegsave(t3, out_path, "Q", 90,
                                     "subsample_mode", VIPS_FOREIGN_SUBSAMPLE_ON, NULL)) die("save");
        } else {
            if (vips_resize(in, &t1, 0.5, "kernel", VIPS_KERNEL_LANCZOS3, NULL)) die("resize");
            if (strcmp(mode, "png-resize") == 0) {
                if (vips_pngsave(t1, out_path, "compression", 6, NULL)) die("save");
            } else if (strcmp(mode, "webp-resize") == 0) {
                if (vips_webpsave(t1, out_path, "Q", 85, NULL)) die("save");
            } else if (strcmp(mode, "webp-lossless") == 0) {
                if (vips_webpsave(t1, out_path, "lossless", TRUE, NULL)) die("save");
            } else if (strcmp(mode, "gif-resize") == 0) {
                if (vips_gifsave(t1, out_path, "bitdepth", 8, NULL)) die("save");
            } else {
                fprintf(stderr, "unknown mode: %s\n", mode);
                vips_shutdown();
                return 2;
            }
        }
    }

    if (t3) g_object_unref(t3);
    if (t2) g_object_unref(t2);
    if (t1) g_object_unref(t1);
    if (in) g_object_unref(in);
    vips_shutdown();
    return 0;
}
