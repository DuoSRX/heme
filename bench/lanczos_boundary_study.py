#!/usr/bin/env python3
"""Quantify and verify Lanczos3 boundary conventions (clamp-edge vs truncate-renormalize).

Compares the two legitimate Lanczos3 boundary conventions implemented in:
  - bench/compare.py (`boundary="clamp"`): clamps out-of-bounds taps to edge pixels.
  - pkg/ops/src/resize.blood (`boundary="truncate"`): truncates kernel support at
    image bounds and renormalizes remaining in-bounds weights.

Also verifies the 32x32 black + leftmost white column -> 16x16 reproduction in both
encoded sRGB (127.50 vs 120.28) and linear light (187.55 vs 182.61), and optionally
cross-checks live outputs from Heme, libvips, and ImageMagick without altering Heme's
resampler.
"""

import argparse
import json
import math
import shutil
import struct
import subprocess
import sys
import tempfile
import zlib
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import compare  # noqa: E402


def encode_rgb_png(arr: np.ndarray) -> bytes:
    """Encode an HxWx3 uint8 array as a minimal uncompressed-filter PNG."""
    h, w, c = arr.shape
    assert c == 3 and arr.dtype == np.uint8

    def chunk(tag: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)

    ihdr = struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)
    raw = b"".join(b"\x00" + arr[y].tobytes() for y in range(h))
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + chunk(b"IDAT", zlib.compress(raw, 6))
        + chunk(b"IEND", b"")
    )


def decode_rgb_png(path: Path, expected_w: int, expected_h: int) -> np.ndarray:
    data = subprocess.check_output(
        ["magick", str(path), "-colorspace", "sRGB", "-depth", "8", "rgb:-"]
    )
    return np.frombuffer(data, dtype=np.uint8).reshape(expected_h, expected_w, 3)


def exact_first_column_values():
    """Reproduce the 32x32 black + leftmost white column -> 16x16 Lanczos3 discrepancy."""
    src = np.zeros((32, 32, 3), dtype=np.uint8)
    src[:, 0, :] = 255

    results = {}
    for colorspace in ("srgb", "linear"):
        work = compare.srgb_to_linear(np, src) if colorspace == "linear" else src.astype(np.float64)
        for boundary in ("clamp", "truncate"):
            idx_x, w_x = compare.lanczos3_weights(np, 32, 16, boundary=boundary)
            idx_y, w_y = compare.lanczos3_weights(np, 32, 16, boundary=boundary)
            vert = np.einsum("jk,jkwc->jwc", w_y, work[idx_y])
            block = np.einsum("jk,ijkc->ijc", w_x, vert[:, idx_x])
            if colorspace == "linear":
                block = compare.linear_to_srgb(np, block)
            col0_float = float(block[8, 0, 0])
            u8_img = compare.lanczos3_resize(np, src, 16, 16, boundary=boundary, colorspace=colorspace)
            results[(colorspace, boundary)] = {
                "col0_float": round(col0_float, 4),
                "col0_u8": int(u8_img[8, 0, 0]),
                "image": u8_img,
            }
    return src, results


def make_corpus():
    """Build deterministic test images covering small graphics, sharp edges, thumbnails, and photos."""
    rng = np.random.default_rng(2026)
    cases = []

    # 1. Exact reproduction: 32x32 black + leftmost white column -> 16x16
    img = np.zeros((32, 32, 3), dtype=np.uint8)
    img[:, 0, :] = 255
    cases.append(("edge_col_32_to_16", "32x32 left-white edge -> 16x16", img, (16, 16)))

    # 2. 1px white border frame on black: 32x32 -> 16x16 (icon / badge)
    img = np.zeros((32, 32, 3), dtype=np.uint8)
    img[0, :, :] = 255
    img[-1, :, :] = 255
    img[:, 0, :] = 255
    img[:, -1, :] = 255
    cases.append(("frame_32_to_16", "32x32 1px white frame -> 16x16", img, (16, 16)))

    # 3. High-contrast 1px checkerboard: 32x32 -> 16x16
    yy, xx = np.indices((32, 32))
    cb = (((xx + yy) & 1) * 255).astype(np.uint8)
    cases.append(("checker_32_to_16", "32x32 1px checkerboard -> 16x16", np.repeat(cb[:, :, None], 3, axis=2), (16, 16)))

    # 4. 64x64 UI card with sharp 2px high-contrast border & stripes -> 32x32
    img = np.full((64, 64, 3), 20, dtype=np.uint8)
    img[:2, :, :] = 255
    img[-2:, :, :] = 255
    img[:, :2, :] = 255
    img[:, -2:, :] = 255
    img[12:52:4, 8:56, :] = [245, 40, 40]
    cases.append(("ui_card_64_to_32", "64x64 sharp UI card -> 32x32", img, (32, 32)))

    # 5. Thumbnail 256x256 high-contrast framed graphic -> 64x64
    img = np.zeros((256, 256, 3), dtype=np.uint8)
    img[:4, :, :] = 255
    img[-4:, :, :] = 255
    img[:, :4, :] = 255
    img[:, -4:, :] = 255
    yy, xx = np.indices((256, 256))
    img[4:-4, 4:-4, 0] = ((xx[4:-4, 4:-4] * 255) // 255).astype(np.uint8)
    img[4:-4, 4:-4, 1] = ((yy[4:-4, 4:-4] * 255) // 255).astype(np.uint8)
    img[4:-4, 4:-4, 2] = (((xx[4:-4, 4:-4] ^ yy[4:-4, 4:-4]) & 255)).astype(np.uint8)
    cases.append(("framed_thumb_256_to_64", "256x256 framed graphic -> 64x64", img, (64, 64)))

    # 6. Thumbnail 400x300 high-contrast border + natural-like smooth texture -> 100x75
    yy, xx = np.meshgrid(np.linspace(0, 1, 300), np.linspace(0, 1, 400), indexing="ij")
    photo = np.empty((300, 400, 3), dtype=np.uint8)
    photo[:, :, 0] = np.clip((0.5 + 0.45 * np.sin(10 * xx) * np.cos(8 * yy)) * 255, 0, 255).astype(np.uint8)
    photo[:, :, 1] = np.clip((0.5 + 0.40 * np.cos(6 * xx + 5 * yy)) * 255, 0, 255).astype(np.uint8)
    photo[:, :, 2] = np.clip((0.4 + 0.45 * np.sin(14 * yy)) * 255, 0, 255).astype(np.uint8)
    noise = rng.integers(-12, 13, size=photo.shape, dtype=np.int16)
    photo = np.clip(photo.astype(np.int16) + noise, 0, 255).astype(np.uint8)
    cases.append(("photo_thumb_400x300", "400x300 synthetic photo -> 100x75", photo, (100, 75)))

    # 7. Larger 1024x1024 framed high-contrast graphic -> 512x512
    img = np.full((1024, 1024, 3), 24, dtype=np.uint8)
    img[:2, :, :] = 255
    img[-2:, :, :] = 255
    img[:, :2, :] = 255
    img[:, -2:, :] = 255
    img[64:960:32, 64:960, :] = [240, 240, 240]
    cases.append(("framed_1024_to_512", "1024x1024 framed graphic -> 512x512", img, (512, 512)))

    # 8. Larger 1024x1024 smooth natural-like image -> 512x512
    yy, xx = np.meshgrid(np.linspace(0, 1, 1024), np.linspace(0, 1, 1024), indexing="ij")
    nat = np.empty((1024, 1024, 3), dtype=np.uint8)
    nat[:, :, 0] = np.clip((0.5 + 0.45 * np.sin(12 * xx) * np.cos(9 * yy)) * 255, 0, 255).astype(np.uint8)
    nat[:, :, 1] = np.clip((0.5 + 0.40 * np.cos(7 * xx + 6 * yy)) * 255, 0, 255).astype(np.uint8)
    nat[:, :, 2] = np.clip((0.4 + 0.45 * np.sin(16 * yy)) * 255, 0, 255).astype(np.uint8)
    cases.append(("photo_1024_to_512", "1024x1024 synthetic photo -> 512x512", nat, (512, 512)))

    return cases


def run_engine_resize(tool: str, binary: str, src_png: Path, dst_png: Path, w: int, h: int) -> np.ndarray:
    if tool == "heme":
        subprocess.run(
            [binary, "resize", str(src_png), str(dst_png),
             "--width", str(w), "--height", str(h), "--fit", "fill", "--kernel", "lanczos3"],
            check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
    elif tool == "libvips":
        # vips thumbnail_source / resize uses scale factor; use magick or vips resize
        img_w, img_h = compare.probe_dims_vips(src_png)
        subprocess.run(
            ["vips", "resize", str(src_png), str(dst_png), str(w / img_w),
             "--vscale", str(h / img_h), "--kernel", "lanczos3"],
            check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
    elif tool == "magick":
        subprocess.run(
            ["magick", str(src_png), "-filter", "Lanczos", "-resize", f"{w}x{h}!", str(dst_png)],
            check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
    else:
        raise ValueError(tool)
    return decode_rgb_png(dst_png, w, h)


def run_self_tests(heme_bin: str = ""):
    # A constant black vs white block has zero variance and covariance.
    black_white = 2.55**2 / (255**2 + 2.55**2)
    for h, w in [(1, 1), (7, 7), (8, 8), (75, 100), (129, 9)]:
        black = np.zeros((h, w, 3), dtype=np.uint8)
        white = np.full_like(black, 255)
        assert compare.quality_metrics_arrays(np, black, black)["ssim"] == 1.0
        assert compare.quality_metrics_arrays(np, black, white)["ssim"] == round(black_white, 6)
        # Only the last block differs. Partial blocks contribute in proportion
        # to their area, including the one-pixel corner after a strip boundary.
        y, x = (h - 1) // 8 * 8, (w - 1) // 8 * 8
        corner = black.copy()
        corner[y:, x:] = 255
        fraction = (h - y) * (w - x) / (h * w)
        expected = 1.0 - fraction * (1.0 - black_white)
        assert compare.quality_metrics_arrays(np, black, corner)["ssim"] == round(expected, 6)

    src, results = exact_first_column_values()
    srgb_clamp = results[("srgb", "clamp")]["col0_float"]
    srgb_trunc = results[("srgb", "truncate")]["col0_float"]
    lin_clamp = results[("linear", "clamp")]["col0_float"]
    lin_trunc = results[("linear", "truncate")]["col0_float"]

    assert abs(srgb_clamp - 127.5) < 0.05, f"expected ~127.5, got {srgb_clamp}"
    assert abs(srgb_trunc - 120.28) < 0.05, f"expected ~120.28, got {srgb_trunc}"
    assert abs(lin_clamp - 187.55) < 0.1, f"expected ~187.55, got {lin_clamp}"
    assert abs(lin_trunc - 182.61) < 0.1, f"expected ~182.61, got {lin_trunc}"

    # Verify interior pixels (away from boundary support) match exactly between clamp and truncate.
    diff_srgb = np.abs(results[("srgb", "clamp")]["image"].astype(int)
                       - results[("srgb", "truncate")]["image"].astype(int))
    assert diff_srgb[:, 4:, :].max() == 0, "interior columns should be identical"
    assert diff_srgb[:, 0, :].max() >= 7, "boundary column should differ by ~7-8 code values"

    if heme_bin:
        with tempfile.TemporaryDirectory(prefix="heme-lanczos-test-") as td:
            src_png = Path(td) / "src.png"
            dst_png = Path(td) / "heme.png"
            src_png.write_bytes(encode_rgb_png(src))
            heme_out = run_engine_resize("heme", heme_bin, src_png, dst_png, 16, 16)
            ref_lin_trunc = results[("linear", "truncate")]["image"]
            ref_lin_clamp = results[("linear", "clamp")]["image"]
            err_trunc = int(np.abs(heme_out.astype(int) - ref_lin_trunc.astype(int)).max())
            err_clamp = int(np.abs(heme_out.astype(int) - ref_lin_clamp.astype(int)).max())
            assert err_trunc <= 1, f"Heme should match truncate+linear reference (max err={err_trunc})"
            assert err_clamp >= 4, f"Heme should differ from clamp+linear at edge (max err={err_clamp})"
            assert int(heme_out[8, 0, 0]) == results[("linear", "truncate")]["col0_u8"]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--heme", default="", help="Optional path to heme binary for live verification")
    parser.add_argument("--with-engines", action="store_true",
                        help="Also compare live Heme, libvips, and ImageMagick outputs when available")
    parser.add_argument("--json-out", default="", help="Optional JSON output path")
    parser.add_argument("--test", action="store_true", help="Run assertions and exit")
    args = parser.parse_args()

    if args.test:
        run_self_tests(args.heme)
        print("Lanczos3 boundary reference self-tests PASSED.")
        return

    src, exact = exact_first_column_values()
    print("=== 32x32 Black + Leftmost White Column -> 16x16 Lanczos3 ===")
    for (cs, bnd), info in exact.items():
        print(f"  {cs:<6} / {bnd:<8}: col0 = {info['col0_float']:.4f} (u8={info['col0_u8']})")

    report = {
        "reproduction_32x32_to_16x16": {
            f"{cs}_{bnd}": {"col0_float": info["col0_float"], "col0_u8": info["col0_u8"]}
            for (cs, bnd), info in exact.items()
        },
        "cases": [],
    }

    have_vips = args.with_engines and shutil.which("vips") is not None
    have_magick = args.with_engines and shutil.which("magick") is not None

    print("\n=== Boundary Sensitivity (Clamp vs Truncate, Same Transfer Space) ===")
    print(f"{'Case':<34} {'sRGB Y-PSNR':>11} {'sRGB SSIM':>10} {'Lin Y-PSNR':>11} {'Lin SSIM':>10} {'Max|d|':>7}")
    print("-" * 88)

    with tempfile.TemporaryDirectory(prefix="heme-lanczos-study-") as td:
        td_path = Path(td)
        for case_id, title, img, (ow, oh) in make_corpus():
            c_srgb = compare.lanczos3_resize(np, img, ow, oh, boundary="clamp", colorspace="srgb")
            t_srgb = compare.lanczos3_resize(np, img, ow, oh, boundary="truncate", colorspace="srgb")
            c_lin = compare.lanczos3_resize(np, img, ow, oh, boundary="clamp", colorspace="linear")
            t_lin = compare.lanczos3_resize(np, img, ow, oh, boundary="truncate", colorspace="linear")

            m_srgb = compare.quality_metrics_arrays(np, c_srgb, t_srgb)
            m_lin = compare.quality_metrics_arrays(np, c_lin, t_lin)
            m_space = compare.quality_metrics_arrays(np, t_srgb, t_lin)
            max_diff_srgb = int(np.abs(c_srgb.astype(int) - t_srgb.astype(int)).max())
            max_diff_lin = int(np.abs(c_lin.astype(int) - t_lin.astype(int)).max())

            print(
                f"{title:<34} {str(m_srgb['luma_psnr_db']):>11} {m_srgb['ssim']:>10.6f}"
                f" {str(m_lin['luma_psnr_db']):>11} {m_lin['ssim']:>10.6f} {max(max_diff_srgb, max_diff_lin):>7}"
            )

            entry = {
                "id": case_id,
                "title": title,
                "src_dims": [int(img.shape[1]), int(img.shape[0])],
                "dst_dims": [ow, oh],
                "clamp_vs_truncate_srgb": {**m_srgb, "max_abs_diff": max_diff_srgb},
                "clamp_vs_truncate_linear": {**m_lin, "max_abs_diff": max_diff_lin},
                "srgb_vs_linear_truncate": m_space,
            }

            if args.heme or have_vips or have_magick:
                src_png = td_path / f"{case_id}.png"
                src_png.write_bytes(encode_rgb_png(img))
                engines = {}
                if args.heme:
                    engines["heme"] = run_engine_resize("heme", args.heme, src_png, td_path / f"{case_id}_heme.png", ow, oh)
                if have_vips:
                    engines["libvips"] = run_engine_resize("libvips", "vips", src_png, td_path / f"{case_id}_vips.png", ow, oh)
                if have_magick:
                    engines["ImageMagick"] = run_engine_resize("magick", "magick", src_png, td_path / f"{case_id}_im.png", ow, oh)
                entry["engines"] = {}
                for eng, out_arr in engines.items():
                    entry["engines"][eng] = {
                        "vs_srgb_clamp": compare.quality_metrics_arrays(np, c_srgb, out_arr),
                        "vs_srgb_truncate": compare.quality_metrics_arrays(np, t_srgb, out_arr),
                        "vs_linear_clamp": compare.quality_metrics_arrays(np, c_lin, out_arr),
                        "vs_linear_truncate": compare.quality_metrics_arrays(np, t_lin, out_arr),
                    }
            report["cases"].append(entry)

    if args.heme or have_vips or have_magick:
        print("\n=== Live Engine Alignment (Y PSNR dB against each reference convention) ===")
        print(f"{'Case':<26} {'Engine':<12} {'sRGB/Clamp':>11} {'sRGB/Trunc':>11} {'Lin/Clamp':>11} {'Lin/Trunc':>11}")
        print("-" * 86)
        for entry in report["cases"]:
            for eng, scores in entry.get("engines", {}).items():
                print(
                    f"{entry['id']:<26} {eng:<12}"
                    f" {str(scores['vs_srgb_clamp']['luma_psnr_db']):>11}"
                    f" {str(scores['vs_srgb_truncate']['luma_psnr_db']):>11}"
                    f" {str(scores['vs_linear_clamp']['luma_psnr_db']):>11}"
                    f" {str(scores['vs_linear_truncate']['luma_psnr_db']):>11}"
                )

    if args.json_out:
        Path(args.json_out).write_text(json.dumps(report, indent=2))
        print(f"\nSaved JSON report to {args.json_out}")


if __name__ == "__main__":
    main()
