# Run record and reproduction notes

[Full findings](report.md) · [Interactive chart](comparison.html) · [Summary statistics](heme-x86-summary.json) · [SHA-256 manifest](SHA256SUMS)

## Where the results live

The WSL distribution is `Ubuntu`. The original Linux working directory is `/home/duosrx/heme-x86.lq4R5nVc`. The project is its `heme` subdirectory, and the uncommitted harness change is also present in the existing Windows checkout. The local dependencies and LLVM tools are on the path after `source /home/duosrx/heme-x86.lq4R5nVc/env.sh`. No Windows-mounted files are required for timing.

| Data | WSL original | Local copy |
|:---|:---|:---|
| Synthetic CLI | `/tmp/heme-x86-synth.json` | [JSON](heme-x86-synth.json) |
| Yosemite CLI | `/tmp/heme-x86-public.json` | [JSON](heme-x86-public.json) |
| Yosemite codecs | `/tmp/heme-x86-raw.json` | [JSON](heme-x86-raw.json) |
| Additional checks | `$W/results` | [Quality](heme-x86-quality.json), [paired CLI](heme-x86-repeats.json), [paired codecs](heme-x86-raw-repeats.json), [JPEG controls](heme-x86-controls.json), [thumbnail quality](heme-x86-control-quality.json) |
| CPU controls | `$W/results` | [Process CPU](heme-x86-cpu.json), [targets](heme-x86-isa.json), [checks](heme-x86-isa-checks.json), [profiles](heme-x86-profiles.json), [hot routines](heme-x86-hot-instructions.json), [instruction matches](heme-x86-instruction-matches.json) |

The JSON copies remain separate from the repository and from WSL’s temporary directory. The CPU and quality helpers are included for inspection in [the local source bundle](benchmark-sources.zip). The bundle contains the runner and analysis sources only. The Linux workspace retains the binaries, dependency builds, source images and test outputs. No remote branch or pull request was created.

## Check the evidence

- [Linux system and tool inventory](logs/environment.txt) includes `lscpu`, OS, kernel, tool versions, pkg-config output, JPEG paths and source revisions. [Benchmark environment](logs/clean-env.txt) gives paths, thread overrides and the ext4 mount. [Binary checksums](logs/binaries.sha256) and [fixture digests and lengths](logs/final-fixtures.log) identify the exact material timed.
- [Full headless gate](logs/gate.log) and [separate native gate](logs/native-gate.log) each selected, executed and passed 284 tests. [Initial desktop attempt](logs/gate-desktop.log) shows all 22 refusals. [Clang 14 excerpt](logs/clang14-excerpt.txt) records the earlier LLVM parser issue. Neither failed attempt supplied results to the benchmark.
- [Independent rebuild](logs/confirm-build.log) used a fresh Blood cache and a separate output directory. The native CLI, Wasm, libvips driver and both raw binaries matched their originals by SHA-256.
- [Release build](logs/build-heme.log), [Wasm validation and exports](logs/wasm-validation.log), [patch](compare-linux.patch) and [harness tests](logs/compare-tests.log) record compile flags, Wasm ABI checks and platform handling.
- [Synthetic](logs/synthetic.log), [public](logs/public.log) and [codec](logs/raw-run.log) logs contain the primary printed results. [Final series log](logs/clean-pass.log) records their sequence. The original Linux time instrument returns KiB for peak RSS and the harness stores the median in MiB. Raw codec JSON also preserves every individual process peak in bytes.
- [Startup path audit](startup-audit.json) compares inherited WSL search paths with the Linux-only PATH. [PNG preflight and raw sources](logs/prepare-raw.log) identifies the duplicated EXIF chunks, checks unchanged compressed data and gives raw input hashes.
- [DCT probe](logs/thumbnail-probe.txt), [linkage controls](logs/controls.log) and [thumbnail score checks](logs/controls-check.log) document the ¼ vs ⅛ difference and the two JPEG shared libraries.
- [Vector dispatch](logs/vectors.txt), [disabled control](logs/vectors-disabled.txt), [ISA measurements](logs/isa.log), [profile summaries](logs/profile.log), [static counts](logs/disassembly-summary.txt) and [function matches](logs/hot-matches.txt) separate static code generation from sampled execution.
- [Integrity audit](logs/integrity.txt) checks original and copied series, sample counts, scores, aggregates and report rows. [Repository state](logs/repository.txt) records the final branch, changed files and hashes.

## Exact workflow

These commands identify the measured configuration. They use the retained WSL environment. The original commands write into `/tmp`, so rerunning them would replace those temporary outputs. The separately saved copies are checksummed.

```bash
source /home/duosrx/heme-x86.lq4R5nVc/env.sh
cd "$W/heme"
git rev-parse HEAD
# 24c899f33226fc38fe8495c525174a30cf784440
blood --version
vips --version
ldd "$(command -v vips)" | grep jpeg
magick --version
pkg-config --cflags --libs vips
```

The tested tree was a fresh `git clone --branch main` of [DuoSRX/heme](https://github.com/DuoSRX/heme). The only source delta is [compare-linux.patch](compare-linux.patch). The installer was obtained from `https://blood-lang.org/install.sh` and run for version 0.0.23. libvips, JPEG backends and ImageMagick were built locally with release options and the CPU’s native instruction set. The C benchmark driver uses the exact command below. The additional source bundle includes environment and build scripts, some of which rely on the retained source checkouts and prefixes.

The headless gate used the following private mount only for verification. The directory remained visible to the host. The locked UI package selects its headless build when XKB headers are absent. A second run used a new cache and `BLOOD_CPU=native`. The CLI, benchmark and Wasm builds ran outside this namespace.

```bash
bwrap --bind / / --dev-bind /dev /dev --tmpfs /usr/include/xkbcommon -- \
  bash -ec 'blood pkg fetch && blood check && blood test --release && blood lint && blood check pkg/wasm'

BLOOD_CPU=native blood build heme.cli.main --opt 3 --lto thin -o /tmp/heme
cc -O3 -Wall -Wextra -Werror bench/vips_driver.c $(pkg-config --cflags --libs vips) -o /tmp/vips-driver
BLOOD_WASM_LD=$(command -v wasm-ld-23) blood build heme.wasm --target wasm32-unknown-unknown --emit cdylib --opt 3 -o /tmp/heme.wasm

python3 bench/compare.py --heme /tmp/heme --vips-driver /tmp/vips-driver --runs 5 --corpus synthetic --fixtures /tmp/heme-bench-fixtures --json-out /tmp/heme-x86-synth.json
python3 bench/compare.py --heme /tmp/heme --vips-driver /tmp/vips-driver --runs 3 --corpus public --fixtures /tmp/heme-public-corpus --json-out /tmp/heme-x86-public.json
```

The [Yosemite input](https://commons.wikimedia.org/wiki/File:Tunnel_View,_Yosemite_Valley,_Yosemite_NP_-_Diliff.jpg) is by David Iliff, CC BY-SA 3.0 / GFDL. The SHA-256 of the 6000×3916 original is `fa231af6a74fc86646b211de14f3d832dc90dedbe0b76b79a7badf8a5460bbe4`. The synthetic generator uses `plasma:fractal` and seed 42. Both share one SVG. TIFF pixels are opaque 8-bit RGB. All engines see identical compressed bytes for each task.

## Codec runner

The separate `$W/raw` workspace contains byte-identical copies of Heme’s `pkg/core` and `pkg/codecs`, plus a small `rawbench` package. Its own lock selects Blood’s `pkg/image` 0.1.0 and the accompanying test dependency. The Heme workspace lock remains unchanged. To reconstruct a fresh raw workspace from the bundle, copy those two Heme directories from the tested Git revision alongside `raw/pkg/raw`. The helper scripts assume the directory layout above.

```bash
cd "$W/raw"
blood pkg fetch
blood check
BLOOD_CPU=native blood build rawbench.main --opt 3 --lto thin -o /tmp/heme-raw
cd "$W"
cc -O3 -march=native -Wall -Wextra -Werror raw-vips.c $(pkg-config --cflags --libs vips) -o /tmp/heme-raw-vips
mkdir -p raw-data results
python3 -B prepare-raw.py
python3 -B -u bench-raw.py
```

The runner reads the compressed input or source pixels before taking the first timestamp. It invokes a single public API, obtains the end timestamp, consumes the complete output and verifies its length and byte sum against the warmup. Only warmups save the payload. Validation reopens compressed output with ImageMagick, checks the JPEG sampling and WebP chunk types, checks opacity and compares every lossless pixel. The independent CPU-instrumented series verified all 33 primary output hashes again. `cpu-prepare.py` adds process clock calls in a separate copy and leaves the original binary intact. `cpu-check.py` adds identical-RGBA-input controls. `supplement.py` recalculates both reference spaces. To score fresh trials, use a clean output folder rather than a previous retained set.

The publication suite has no original raw runner in the tested revision. The codec comparison here uses explicitly identified APIs and data. It makes no claim that the M4 raw measurements shared the same setup.

