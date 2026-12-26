#!/usr/bin/env python3
"""Fair, interleaved apples-to-apples benchmark harness: Heme vs libvips vs ImageMagick vs sips.

Methodology:
- Identical on-disk input fixtures generated once using realistic multi-frequency
  edges, color gradients, and fine detail (no flat solid-color cheats).
- Every tool runs as a fresh OS process reading from disk and writing to disk.
- libvips uses a native compiled C streaming driver (VIPS_ACCESS_SEQUENTIAL) + vipsthumbnail
  so it gets its full zero-disk-intermediate fused pipeline advantage.
- ImageMagick gets `-define jpeg:size=...` on thumbnailing so it gets fair DCT shrink-on-load.
- Interleaved round-robin execution (1 warmup + N timed runs) to cancel thermal/cache drift.
- External wall-clock time (time.perf_counter) AND external OS peak RSS (/usr/bin/time -l on macOS, -v on Linux).
- Untimed quality against an independent NumPy Lanczos3 reference in sRGB.
- Output dimension & file-size validation on every single run.
"""

import argparse
import hashlib
import json
import math
import re
import shutil
import statistics
import subprocess
import sys
import tempfile
import time
from pathlib import Path


def run_timed(cmd, env=None):
    """Measure wall time in milliseconds and OS peak RSS in bytes."""
    linux = sys.platform.startswith("linux")
    wrapped = ["/usr/bin/time", "-v" if linux else "-l"] + cmd
    t0 = time.perf_counter()
    proc = subprocess.run(
        wrapped,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        env=env,
        text=True,
    )
    dt_ms = (time.perf_counter() - t0) * 1000.0
    if proc.returncode != 0:
        raise RuntimeError(
            f"Command failed ({proc.returncode}): {' '.join(cmd)}\n"
            f"stdout: {proc.stdout}\nstderr: {proc.stderr}"
        )
    if linux:
        # GNU time reports KiB despite labelling the field "kbytes".
        m = re.search(r"Maximum resident set size \(kbytes\):\s+(\d+)", proc.stderr)
        if not m:
            raise RuntimeError("Expected GNU /usr/bin/time -v peak RSS statistics")
        return dt_ms, int(m.group(1)) * 1024
    # macOS `/usr/bin/time -l` prints "<bytes>  maximum resident set size"
    m = re.search(r"(\d+)\s+maximum resident set size", proc.stderr)
    if not m:
        raise RuntimeError("Expected macOS /usr/bin/time -l peak RSS statistics")
    return dt_ms, int(m.group(1))


def probe_dims_vips(path, workload=None):
    out = subprocess.check_output(["vipsheader", "-a", str(path)], text=True)
    w = int(re.search(r"width:\s+(\d+)", out).group(1))
    h = int(re.search(r"height:\s+(\d+)", out).group(1))
    if workload == "progressive_jpeg_5000" and not re.search(r"^interlaced:\s+1$", out, re.M):
        raise RuntimeError(f"{path}: expected progressive JPEG, got sequential output")
    if workload and path.suffix == ".webp":
        expected = b"VP8L" if workload == "png_to_webp_lossless_2048" else b"VP8 "
        # A VP8X wrapper may carry metadata or a separate alpha plane before
        # the image. Check actual RIFF chunk IDs, never substrings in payloads.
        with path.open("rb") as stream:
            stream.seek(12)
            while True:
                header = stream.read(8)
                if len(header) != 8:
                    raise RuntimeError(f"{path}: missing WebP image chunk")
                if header[:4] in (b"VP8L", b"VP8 "):
                    if header[:4] != expected:
                        raise RuntimeError(f"{path}: expected {expected!r}, got {header[:4]!r}")
                    break
                size = int.from_bytes(header[4:], "little")
                stream.seek(size + size % 2, 1)
    return w, h


def svg_scene():
    """A tiled collection of translucent botanical motifs on a shaded background."""
    defs = ['<linearGradient id="sky" x2="25%" y2="100%">'
            '<stop stop-color="#151937"/><stop offset="1" stop-color="#225769"/></linearGradient>']
    layers = ['<rect width="2048" height="2048" fill="url(#sky)"/>']
    palette = ["#ff7163", "#ffbe70", "#ec5e9d", "#60e3df", "#85bcfe", "#c69bff"]
    for i in range(36):
        x, y = 174 + i % 6 * 340, 174 + i // 6 * 340
        a, b = palette[(i * 5 + i // 6) % 6], palette[(i + 2) % 6]
        defs.append(f'<linearGradient id="leaf{i}" gradientTransform="rotate({i * 7} .5 .5)">'
                    f'<stop stop-color="{a}"/><stop offset=".6" stop-color="{b}"/>'
                    '<stop offset="1" stop-color="#ddffff" stop-opacity=".7"/></linearGradient>')
        defs.append(f'<radialGradient id="light{i}" fx="36%" fy="30%">'
                    f'<stop stop-color="#fff9b0"/><stop offset="1" stop-color="{a}"/></radialGradient>')
        layers.append(f'<g transform="translate({x} {y}) rotate({(i * 17) % 27 - 13})">'
                      '<rect x="-142" y="-142" width="284" height="284" rx="51" fill="#11172e" '
                      'fill-opacity=".56" stroke="#8fdace" stroke-opacity=".5" stroke-width="3"/>'
                      f'<g transform="rotate({i * 23})" fill="url(#leaf{i})" stroke="#c1eef4" '
                      'stroke-width="2.5" stroke-linejoin="round">')
        for j in range(5):
            layers.append(f'<path transform="rotate({j * 72})" d="M0 10 C-35 -18 -62 -74 -8 -122 '
                          'Q61 -71 28 -36 A67 42 30 0 1 0 10Z" fill-opacity=".89"/>')
        layers.append('</g><path d="M-119 62 A128 113 13 0 0 122 49" stroke="#ffe0ae" '
                      'stroke-width="5" stroke-linecap="round" fill="none"/>'
                      f'<circle r="{26 + i % 11}" fill="url(#light{i})"/></g>')
    return ('<svg xmlns="http://www.w3.org/2000/svg" width="2048" height="2048" '
            'viewBox="0 0 2048 2048">\n<defs>\n' + "\n".join(defs) + '\n</defs>\n'
            + "\n".join(layers) + '\n</svg>\n')


def ensure_public_source(directory):
    """Download Yosemite Tunnel View (6000x3916 DSLR photo by David Iliff,
    CC BY-SA 3.0 / GFDL via Wikimedia Commons) and Kodak kodim23.png once."""
    photo = directory / "yosemite_source.jpg"
    if not photo.exists():
        subprocess.run([
            "curl", "-sSL", "-A", "heme-bench/1.0",
            "https://upload.wikimedia.org/wikipedia/commons/1/13/Tunnel_View%2C_Yosemite_Valley%2C_Yosemite_NP_-_Diliff.jpg",
            "-o", str(photo),
        ], check=True)
    kodak = directory / "kodim23.png"
    if not kodak.exists():
        subprocess.run([
            "curl", "-sSL", "-A", "heme-bench/1.0",
            "https://r0k.us/graphics/kodak/kodak/kodim23.png",
            "-o", str(kodak),
        ], check=True)
    return photo


def file_sha256(path):
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def generate_fixtures(directory, sources, corpus="synthetic"):
    """Build only selected fixtures and their dependencies, invalidating cached
    derived files automatically whenever the corpus recipe or source hash changes."""
    directory.mkdir(parents=True, exist_ok=True)
    corpus_photo = None
    if corpus == "public":
        corpus_photo = ensure_public_source(directory)
        fingerprint = f"public:{file_sha256(corpus_photo)}"
    elif corpus != "synthetic":
        corpus_photo = Path(corpus)
        if not corpus_photo.exists():
            raise RuntimeError(f"corpus source not found: {corpus_photo}")
        fingerprint = f"file:{file_sha256(corpus_photo)}"
    else:
        fingerprint = "synthetic:plasma-seed42"

    manifest_path = directory / ".corpus_manifest.json"
    prev_fp = None
    if manifest_path.exists():
        try:
            prev_fp = json.loads(manifest_path.read_text()).get("fingerprint")
        except Exception:
            prev_fp = None
    if prev_fp != fingerprint:
        for name in ("photo_5000.tif", "photo_5000.jpg", "photo_5000.png",
                     "photo_4000x3000.tif", "photo_4000x3000.jpg",
                     "photo_2048.tif", "photo_2048.png", "photo_2048.webp", "photo_1024.png"):
            (directory / name).unlink(missing_ok=True)
        manifest_path.write_text(json.dumps({"corpus": corpus, "fingerprint": fingerprint}, indent=2))

    for source in sorted(sources):
        dest = directory / source
        if source == "scene_2048.svg":
            scene = svg_scene()
            if not dest.exists() or dest.read_bytes() != scene.encode():
                dest.write_text(scene)
            continue
        if source == "kodim23.png":
            ensure_public_source(directory)
            continue
        if dest.exists():
            continue
        size = dest.stem.split("_")[1]
        base = "2048" if size == "1024" else size
        tif = directory / f"photo_{base}.tif"
        if not tif.exists():
            dims = base if "x" in base else f"{base}x{base}"
            if corpus_photo is not None:
                # Derive exact dimensions from real photography (cover-crop via Lanczos).
                subprocess.run([
                    "magick", str(corpus_photo),
                    "-colorspace", "sRGB", "-depth", "8", "-type", "TrueColor",
                    "-filter", "Lanczos", "-resize", f"{dims}^",
                    "-gravity", "center", "-extent", dims,
                    "-compress", "None", str(tif),
                ], check=True)
            else:
                subprocess.run(["magick", "-size", dims, "-seed", "42", "plasma:fractal",
                                "-modulate", "100,130,100", "-colorspace", "sRGB", "-depth", "8",
                                "-type", "TrueColor", "-compress", "None", str(tif)], check=True)
        if dest != tif:
            save = {".jpg": ["jpegsave", str(tif), str(dest), "--Q", "90"],
                    ".png": ["pngsave", str(tif), str(dest), "--compression", "6"],
                    ".webp": ["webpsave", str(tif), str(dest), "--Q", "90"]}[dest.suffix]
            if size == "1024":
                save = ["resize", str(tif), str(dest), "0.5", "--kernel", "lanczos3"]
            subprocess.run(["vips", *save], check=True)


def workloads(args, directory, out_dir):
    """Keep the command lines for each operation and encoder together."""
    cases = []

    def add(key, title, source, dims, ext, mode, heme, magick, quality=False, thumb=False, sips=False):
        src = str(directory / source)
        target = f"{dims[0]}x{dims[1]}"
        h, v, m, s = [out_dir / f"{tool}_{key}.{ext}" for tool in ("heme", "vips", "im", "sips")]
        vips = [args.vips_driver, mode, src, str(v)]
        im = ["magick"]
        if thumb:
            vips = ["vipsthumbnail", src, "-s", target, "-o", str(v) + "[Q=85]"]
            im.extend(["-define", f"jpeg:size={target}"])
        tools = [
            ("heme", [args.heme, heme[0], src, str(h), *heme[1:]], h),
            ("libvips", vips, v),
            ("ImageMagick", [*im, src, *magick, str(m)], m),
        ]
        if sips and shutil.which("sips") is not None:
            options = ["-s", "format", "jpeg", "-s", "formatOptions", "85"] if thumb else ["-s", "format", "png"]
            tools.append(("sips", ["sips", "-z", str(dims[1]), str(dims[0]), *options, src, "--out", str(s)], s))
        cases.append(dict(id=key, title=title, source=source, expected_dims=dims, tools=tools, quality=quality))

    pipeline = ["pipeline", "--ops", "crop:100,100,4800,4800,resize:4320x4320:force:lanczos3,sharpen:1.0:0.8"]
    sharpen = ["-crop", "4800x4800+100+100", "+repage", "-filter", "Lanczos",
               "-resize", "4320x4320!", "-unsharp", "0x1+0.8+0"]
    png6 = ["-define", "png:compression-level=6", "-depth", "8"]

    def resize(w, h):
        return ["resize", "--width", str(w), "--height", str(h), "--kernel", "lanczos3"]

    def lanczos(w, h):
        return ["-filter", "Lanczos", "-resize", f"{w}x{h}!"]

    add("vips_bench_tiff_5000", "Custom 5000² TIFF pipeline (crop→0.9× Lanczos3→sharpen→TIFF)",
        "photo_5000.tif", (4320, 4320), "tif", "vips-bench-tif",
        pipeline + ["--compression", "0"], sharpen + ["-compress", "None"])
    add("vips_bench_jpeg_5000", "Custom 5000² JPEG pipeline (crop→0.9× Lanczos3→sharpen→JPEG q90 4:2:0)",
        "photo_5000.jpg", (4320, 4320), "jpg", "vips-bench-jpg",
        pipeline + ["--quality", "90"], sharpen + ["-sampling-factor", "4:2:0", "-quality", "90"], quality=True)
    add("cdn_thumb_4000x3000", "CDN JPEG Thumbnail 4000×3000 → 400×300 q85 4:2:0 (shrink-on-load)",
        "photo_4000x3000.jpg", (400, 300), "jpg", None, resize(400, 300) + ["--quality", "85"],
        lanczos(400, 300) + ["-sampling-factor", "4:2:0", "-quality", "85"], thumb=True, sips=True)
    add("png_resize_2048", "PNG Resize 2048² → 1024² (Lanczos3, compression=6)",
        "photo_2048.png", (1024, 1024), "png", "png-resize", resize(1024, 1024),
        lanczos(1024, 1024) + png6, sips=True)
    add("webp_resize_2048", "PNG → WebP Lossy Resize 2048² → 1024² q85",
        "photo_2048.png", (1024, 1024), "webp", "webp-resize", resize(1024, 1024) + ["--quality", "85"],
        lanczos(1024, 1024) + ["-quality", "85"], quality=True)
    add("compute_tif_2048", "TIFF 2048² Rotate90 → GaussBlur σ=2.0 → TIFF",
        "photo_2048.tif", (2048, 2048), "tif", "compute-tif",
        ["pipeline", "--ops", "rotate:90,blur:2.0", "--compression", "0"],
        ["-rotate", "90", "-gaussian-blur", "0x2", "-compress", "None"])
    add("vips_bench_png_5000", "Custom 5000² PNG pipeline (crop→0.9× Lanczos3→sharpen→PNG level 6)",
        "photo_5000.png", (4320, 4320), "png", "vips-bench-png",
        pipeline + ["--compression", "6"], sharpen + png6)
    add("progressive_jpeg_5000", "Custom 5000² Progressive JPEG (crop→0.9× Lanczos3→sharpen→SOF2 q90 4:2:0)",
        "photo_5000.jpg", (4320, 4320), "jpg", "progressive-jpg",
        pipeline + ["--progressive", "--quality", "90"],
        sharpen + ["-interlace", "Plane", "-sampling-factor", "4:2:0", "-quality", "90"],
        quality=True)
    add("webp_to_webp_2048", "WebP q90 2048² → WebP q85 1024²",
        "photo_2048.webp", (1024, 1024), "webp", "webp-resize", resize(1024, 1024) + ["--quality", "85"],
        lanczos(1024, 1024) + ["-quality", "85"], quality=True)
    add("png_to_webp_lossless_2048", "PNG 2048² → lossless WebP 1024²",
        "photo_2048.png", (1024, 1024), "webp", "webp-lossless", resize(1024, 1024) + ["--lossless"],
        lanczos(1024, 1024) + ["-define", "webp:lossless=true"])
    add("gif_quantize_1024", "PNG 1024² → 256-color GIF 512²", "photo_1024.png",
        (512, 512), "gif", "gif-resize", resize(512, 512), lanczos(512, 512) + ["-colors", "256"], quality=True)
    add("svg_render_2048", "Layered vector scene → PNG 2048² level 6", "scene_2048.svg",
        (2048, 2048), "png", "svg-render", ["convert"], png6)
    return cases


def read_rgb(np, path):
    w, h = probe_dims_vips(path)
    data = subprocess.check_output(["magick", str(path), "-colorspace", "sRGB", "-depth", "8", "rgb:-"])
    return np.frombuffer(data, np.uint8).reshape(h, w, 3)


def reference_rgb(np, source, size):
    """Independent separable, normalized Lanczos3 with half-pixel centers and clamped edges."""
    data = read_rgb(np, source)
    sharpen = size == 4320
    if sharpen:
        data = data[100:-100, 100:-100]
    scale = data.shape[0] / size
    radius = math.ceil(3 * scale)
    center = (np.arange(size) + 0.5) * scale - 0.5
    idx = np.floor(center[:, None]).astype(int) + np.arange(1 - radius, radius + 1)
    x = (idx - center[:, None]) / scale
    weights = np.sinc(x) * np.sinc(x / 3) * (np.abs(x) < 3)
    weights /= weights.sum(axis=1, keepdims=True)
    idx = idx.clip(0, data.shape[0] - 1)
    # Work in strips to avoid materializing a taps × width × height intermediate.
    result = np.empty((size, size, 3), dtype=np.uint8)
    for y in range(0, size, 64):
        start, end = max(0, y - 3), min(size, y + 67)
        rows = slice(start, end)
        vert = np.einsum("jk,jkwc->jwc", weights[rows], data[idx[rows]])
        block = np.einsum("jk,ijkc->ijc", weights, vert[:, idx])
        if sharpen:
            # Gaussian unsharp mask, sigma 1, amount 0.8, no threshold.
            kernel = np.exp(-0.5 * np.arange(-3, 4) ** 2)
            kernel /= kernel.sum()
            blur = block
            for axis in (0, 1):
                pad = [(0, 0)] * 3
                pad[axis] = (3, 3)
                windows = np.lib.stride_tricks.sliding_window_view(np.pad(blur, pad, mode="edge"), 7, axis=axis)
                blur = np.einsum("ijkn,n->ijk", windows, kernel)
            block += 0.8 * (block - blur)
        result[y:y+64] = block[y-start:y-start+64].round().clip(0, 255)
    return result


def quality_metrics(np, reference, path):
    """BT.601 luma and RGB PSNR (dB), mean SSIM over nonoverlapping 8×8 luma windows."""
    output = read_rgb(np, path)
    rgb_error = y_error = similarity = 0.0
    for y in range(0, len(reference), 128):
        a = reference[y:y+128].astype(float)
        b = output[y:y+128].astype(float)
        rgb_error += np.sum((a - b) ** 2)
        luma = [0.299, 0.587, 0.114]
        x, z = np.einsum("ijk,k->ij", a, luma), np.einsum("ijk,k->ij", b, luma)
        y_error += np.sum((x - z) ** 2)

        def mean(values):
            return values.reshape(len(x) // 8, 8, x.shape[1] // 8, 8).mean(axis=(1, 3))

        mx, mz = mean(x), mean(z)
        vx, vz = mean(x * x) - mx**2, mean(z * z) - mz**2
        cov = mean(x * z) - mx * mz
        c1, c2 = 2.55**2, 7.65**2
        similarity += np.sum((2 * mx * mz + c1) * (2 * cov + c2) /
                             ((mx**2 + mz**2 + c1) * (vx + vz + c2)))

    def psnr(error, n):
        return round(10 * math.log10(255**2 * n / error), 3) if error else "inf"

    pixels = reference.size // 3
    return dict(luma_psnr_db=psnr(y_error, pixels), rgb_psnr_db=psnr(rgb_error, reference.size),
                ssim=round(float(similarity * 64 / pixels), 6))


def measure(wl, runs, directory, np):
    print(f"\n=== {wl['title']} ===", flush=True)
    times = {name: [] for name, _, _ in wl["tools"]}
    rss = {name: [] for name, _, _ in wl["tools"]}
    for iteration in range(runs + 1):
        for name, cmd, out_path in wl["tools"]:
            out_path.unlink(missing_ok=True)
            dt, peak = run_timed(cmd)
            if not out_path.stat().st_size or probe_dims_vips(out_path, wl["id"]) != wl["expected_dims"]:
                raise RuntimeError(f"{wl['id']} {name}: expected nonempty {wl['expected_dims']} output")
            if iteration:  # Exclude the interleaved warmup.
                times[name].append(dt)
                rss[name].append(peak)

    report = {"id": wl["id"], "title": wl["title"], "results": {}}
    header = f"{'Tool':<14} {'Median ms':>10} {'Min ms':>9} {'Max ms':>9} {'Peak RSS MiB':>13} {'Out KiB':>10}"
    ref = None
    if np is not None and wl["quality"]:
        ref = reference_rgb(np, directory / wl["source"], wl["expected_dims"][0])
        header += "   Y PSNR dB  RGB PSNR dB      SSIM"
    print(header)
    print("-" * len(header))
    for name, _, path in wl["tools"]:
        samples = times[name]
        med, low, high = statistics.median(samples), min(samples), max(samples)
        peak = statistics.median(rss[name]) / (1024 * 1024)
        size = path.stat().st_size
        row = dict(median_ms=round(med, 2), min_ms=round(low, 2), max_ms=round(high, 2),
                   peak_rss_mib=round(peak, 2), output_bytes=size, output_kib=round(size / 1024, 2),
                   samples_ms=[round(x, 2) for x in samples])
        line = f"{name:<14} {med:>10.2f} {low:>9.2f} {high:>9.2f} {peak:>13.1f} {size/1024:>10.1f}"
        if ref is not None:
            row.update(quality_metrics(np, ref, path))
            line += f" {row['luma_psnr_db']:>11} {row['rgb_psnr_db']:>12} {row['ssim']:>9.6f}"
        print(line)
        report["results"][name] = row
    return report


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--heme", required=True, help="Path to release heme binary")
    parser.add_argument("--vips-driver", required=True, help="Path to compiled vips_driver binary")
    parser.add_argument("--runs", type=int, default=5, help="Timed runs per tool per workload")
    parser.add_argument("--fixtures", default="/tmp/heme-bench-fixtures", help="Fixture cache dir")
    parser.add_argument("--corpus", default="synthetic",
                        help="'synthetic' (default), 'public' (real Yosemite DSLR + Kodak), or path to a real photo")
    parser.add_argument("--json-out", default="", help="Optional JSON output file")
    parser.add_argument("--only", default="", help="Comma-separated workload IDs to run")
    parser.add_argument("--no-quality", action="store_true", help="Skip untimed NumPy PSNR and SSIM")
    args = parser.parse_args()
    if args.runs < 1:
        parser.error("--runs must be positive")
    directory = Path(args.fixtures)
    with tempfile.TemporaryDirectory(prefix="heme-bench-out-") as tmp:
        cases = workloads(args, directory, Path(tmp))
        selected = {key.strip() for key in args.only.split(",") if key.strip()}
        unknown = selected - {wl["id"] for wl in cases}
        if unknown:
            parser.error(f"unknown workloads: {', '.join(sorted(unknown))}")
        cases = [wl for wl in cases if not selected or wl["id"] in selected]
        generate_fixtures(directory, {wl["source"] for wl in cases}, corpus=args.corpus)
        np = None
        if not args.no_quality and any(wl["quality"] for wl in cases):
            try:
                import numpy as np
            except ImportError:
                print("NumPy unavailable, skipping untimed PSNR and SSIM.", file=sys.stderr)
        results = [measure(wl, args.runs, directory, np) for wl in cases]
    if args.json_out:
        Path(args.json_out).write_text(json.dumps(results, indent=2, allow_nan=False))
        print(f"\nSaved JSON report to {args.json_out}")


if __name__ == "__main__":
    main()
