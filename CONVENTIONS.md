# Heme — Blood Language Conventions & Architecture Guide

> **Verified Toolchain:** `blood 0.0.23` (`/Users/xavier/.blood/bin/blood`, store vintage `#ce5d0f30`)
> **Host:** Apple Silicon macOS (arm64); zero C dependencies, zero `unsafe`, zero GC.

Always ensure Blood is on `PATH` in shell commands:
```sh
export PATH="$HOME/.blood/bin:$PATH"
```

---

## 1. Exact CLI Commands

| Task | Command |
|---|---|
| Fast inner loop (checks + runs tests) | `blood test` or `blood test pkg/core` or `blood test -k halo` |
| Seeded / property test sweep | `blood test --seeds 0:64` or `blood test --fuzz 5s` |
| Replay failing tape token | `blood test --replay bt1_...` |
| Full typecheck & ownership gate | `blood check` |
| Soundness & style lint gate | `blood lint` |
| Build release binary (`-O3`, native CPU) | `BLOOD_CPU=native blood build heme.cli.main --opt 3 --lto thin -o ./heme` |
| Build Wasm module (`wasm32-unknown-unknown`) | `blood build heme.wasm --target wasm32-unknown-unknown --emit cdylib -o ./heme.wasm` |
| Inspect stdlib/package signatures | `blood map --sig 'std.compress.*'` / `blood show --docs SYM` |
| Benchmarks | `blood bench [-k SUBSTR] [--samples 10]` |
| Profile / inspect asm / allocs | `blood profile ENTRY --lines` / `--alloc` / `--fn SUBSTR --asm` |
| Add a first-party Blood package | `blood pkg add verify --test` / `blood pkg lock` |

**Mandatory gate before completing any task or merging a worktree:**
```sh
export PATH="$HOME/.blood/bin:$PATH"
blood check && blood test && blood lint
```
*(Note: `blood test` exits `2` if zero tests match!)*

---

## 2. Verified Blood `v0.0.23` Syntax (Do NOT Write Rust/Zig!)

| Write in Blood | NEVER write (Rust/Zig hallucination) |
|---|---|
| `namespace heme.core` (no imports; use full paths or `@prelude`) | `use foo::bar;`, `import`, `::` |
| `pub` exported items/fields; `priv` hidden | bare items without `pub`/`priv` |
| `//` and `///` comments only | `/* block comments */` (syntax error!) |
| Omit trailing semicolons `;` (one statement per line) | `let x = 1;` everywhere |
| `let i: u64 = 0` then `i += 1` (`let` is mutable by default!) | `let mut i = 0` |
| `@derive(Copy, Eq, Ord, Hash, Show, Default)` | `@derive(Clone)` or `impl std.Clone` (built in!) |
| `struct` / `linear struct` (not `copy struct`) | `copy struct` |
| `r#region` or avoid the name (`region` & `recur` are **keywords**!) | `let region = ...` (syntax error!) |
| `s.len()`, `v.len()`, `m.len()` | `s.len` |
| `x.to_u8()`, `x.to_u64()`, `x.to_i64()`, `x.to_f32()`, `x.to_f64()` | `x as u8`, `x as f32` |
| `0u64`, `255u8`, `1.0f32` or typed `let x: u64 = 0` | untyped ambiguous literals |
| `.Some(v)`, `.None`, `Option<T>.None`, `.Ok(v)`, `.Err(e)` | bare `Some(v)`, `None`, `Ok(v)` |
| `if x is .Some(v) { ... }`, `let .Some(v) = x else { return }` | `if let Some(v) = x` |
| `fn f(x: T, mut y: U, move z: V) -> R needs { S } fails { E }` | `needs`/`fails` before `-> R` |
| Call site repeats modes: `f(x, mut y, move z)` (dot `mut` is auto) | `f(x, &mut y, z)` |
| `fail .InvalidDimensions { ... }` or `fail HemeError.InvalidDimensions { ... }` | `return Err(...)` in `fails` fns |
| `try { f()? } catch { HemeError.OutOfBounds { .. } => ... }` | `match f() { Err(..) => .. }` |
| `f() ?? fallback` | `.unwrap_or(...)` on `fails` |
| `for i in 0..n { }`, `for i in 0..=n { }`, `for x in mut xs { }` | `for (i = 0; i < n; i++)` |
| `loop (i: u64 = 0) { if i == n { break }; continue(i + 1) }` | `recur(i + 1)` |
| Closures: `xs.filter { x => x > 0 }`, `{ (a: T, b: T) -> Ordering => ... }` | `\|x\| x > 0` (legacy; prefer `{ x => ... }`) |
| String interp: `"$x"` or `"${rect.w}x${rect.h}"`; append `s.push(t)` | `"$rect.w"`, `a + b` on `str` |
| `std.u64.MAX`, `std.f32.PI`, `std.f32.sin(x)`, `std.f32.sqrt(x)` | `u64::MAX`, `std.math.sin(x)` |
| `Vec.filled<f32>(n, 0.0f32)`, `Vec.with_capacity<u8>(n)` | `vec![0.0; n]` |

### Critical Blood Rules & Traps
1. **Zero `unsafe` in Heme:** Never use `std.Unsafe`, `std.os.Libc`, `extern service`, or raw pointers (`Ptr`/`MutPtr`) in core, ops, codecs, CLI, or server.
2. **No `dyn`, no associated types, no generic trait methods:** Use closed `enum`s (like `OpKind`), static `<T: Trait>` bounds, or `service`/`layer`.
3. **Checked arithmetic by default:** `+`, `-`, `*`, unary `-`, shifts, and `/` trap on overflow or shift >= width in BOTH dev and release!
   - Use `@overflow(wrap)` on wrapping hot functions (CRC, hashing, bitstream shifts, integer IDCT wrapping helpers).
   - Float-to-int `.to_u8()` / `.to_u16()` / `.to_i32()` **saturates without trapping** (NaN -> 0).
   - Int-to-int `.to_u8()` truncates low bits without trapping — clamp first: `std.num.clamp(v, 0, 255).to_u8()`.
4. **Zero-RC ownership & avoiding hidden clones:**
   - Params borrow by default; `mut` is exclusive borrow; `move` transfers ownership.
   - `v[i]` and `v.get_view(i)` borrow (zero copy); `v.get(i)` CLONES.
   - `v.view_of()[a..b]` and `v.view_of_mut()` borrow slices; `v.slice(a, b)` CLONES.
   - `Vec.append_move(mut dst, move src)` / `append_copy` instead of `append_cloned`.
   - Reuse scratch `Vec`/`Bytes` across strips with `.clear()` + `.reserve(...)`.
   - You cannot `move v[i]`; use `std.Vec.replace(mut v, i, move x)` or `std.Vec.take(mut v, i)`.
5. **Stored closures (`fn(A) -> B`) cannot capture.** Passing capturing closures directly into higher-order calls works (`{ x => ... }`). Parenthesize closures in `if`/`while`/`for`/`match` headers.
6. **No `match mut x`:** `match` and `is` cannot mutate payloads in place. Either use flat struct fields (like `TileBuffer.{u8_data, u16_data, f32_data}`) or `match move x` and reassign.
7. **Always write `?` on every `fails` call, even in tail return position:** `f()?`, never bare `f()`.
8. **Turn a `view T` into an owned `T` with `.to_owned()`** (not `.clone()`, which clones the view).
9. **Reserved keywords to avoid as identifiers:** `region`, `recur`. Use `rect`, `tile_rect`, `strip`, `bounds` instead of `region`.
10. **Lint discipline (`blood lint`):** Keep `@derive(Copy)` structs <= 64 bytes (omit `Copy` on larger structs; params borrow by default), don't stutter package names in type names, name config parameters `config` (not `cfg`), and avoid silent catch-all `catch { _ => ... }`.

---

## 3. Verified Stdlib & First-Party Packages for Heme

### Compression & Checksums (Built into `std` — Zero C!)
- `std.compress.deflate`:
  - `deflate_zlib(input: [u8]) -> Vec<u8>`
  - `deflate_zlib_level(input: [u8], level: u8) -> Vec<u8>`
  - `deflate_zlib_level_with_scratch_into(input: [u8], level: u8, mut scratch: CompressScratch, mut out: Vec<u8>) -> u64`
  - `inflate_zlib(input: [u8], options: Options) -> Vec<u8> fails { Error }`
  - `inflate_zlib_with_scratch_into(input: [u8], options: Options, mut scratch: InflateScratch, mut out: Vec<u8>) -> u64 fails { Error }`
  - `inflate_zlib_prefix_with_scratch_into(...) -> InflatePrefix fails { Error }` (streaming prefix inflate!)
  - `adler32(bytes: [u8]) -> u32`, `adler32_from(adler: u32, bytes: [u8]) -> u32`
- `std.compress.zstd`: full pure-Blood Zstd encode/decode.
- `std.hash.crc32(d: [u8]) -> u32` & `std.hash.crc32_from(crc: u32, d: [u8]) -> u32` (hardware IEEE CRC32 intrinsic!).

### Math (`std.f32.*`, `std.f64.*`, `std.num.*`)
- Constants: `std.f32.PI`, `std.f32.TAU`, `std.f32.EPSILON`, `std.f64.PI`, etc.
- Functions: `sin`, `cos`, `sin_cos`, `acos`, `asin`, `atan`, `atan2`, `sqrt`, `pow`, `exp`, `exp2`, `ln`, `floor`, `fma`, `clamp`, `min`, `max`, `lerp`, `is_finite`, `is_nan`.
- Integer helpers: `std.num.min`, `std.num.max`, `std.num.clamp`, `std.i64.div_floor`, `std.i64.rem_floor`.

### SIMD & Performance (`std.simd.*`, `std.perf.*`)
- First-class SIMD vectors: `simd<f32, 4>`, `simd<f32, 8>`, `simd<u8, 16>`, `simd<u8, 32>`, `simd<i16, 8>`, `simd<i32, 4>`, `simd<u32, 4>`, etc.
- `std.simd.f32x4.{splat, load_slice, store_slice, add, sub, mul, div, fma, min, max, clamp, sqrt, reduce_add, to_i32, to_u32, select}`.
- `std.perf.{now_ns, heap_allocs, heap_bytes, buffer_copies, rss_bytes, peak_rss_bytes, Bencher}`.
- Compiler hints: `@inline`, `@inline(always)`, `@inline(never)`, `@cold`, `@overflow(wrap)`.
- Prefer tight counted loops over flat slices (`[f32]`, `mut [f32]`, `[u8]`, `mut [u8]`) with hoisted bounds so LLVM auto-vectorizes cleanly on both arm64 NEON and x86-64 AVX2, and use `std.simd.f32x4` explicitly in convolution/resize/color hot loops.

### Parallelism (`std.tasks.*`)
- `needs { std.tasks.Tasks }`; roots provide `provide { std.tasks.PoolTasks } { ... }` (OS thread pool on native; automatic single-threaded inline execution with `width() == 1` on `wasm32`!).
- `std.tasks.par_for_chunks_mut(mut items, chunk_len, { idx, mut chunk => ... })` — disjoint mutable slice chunks, zero locking!
- `std.tasks.for_n_bounded(n, max_concurrency, { idx => ... }) -> Vec<T>` — bounded parallel strip pull!
- `std.tasks.par_map_dynamic(items, chunk_len, { item => ... })` — work-stealing dynamic parallelism.
- Workers can only capture `std.Shareable` state; use `std.sync.Shared<T>` or read-only borrows.

### First-Party Packages (via `Dep { name: "...", source: .Blood }`)
- `pkg/verify`: `verify.property(seed:, trials:) { mut t => ... }`, `verify.compare(...)` for differential seam proofs.
- `pkg/http`: HTTP/1.1 & HTTP/2 server/routing for `heme serve`.
- `pkg/ui` + `pkg/ui/app` + `pkg/ui/web`: Native desktop & WebAssembly UI for the Visual Split-Wipe Workbench.

---

## 4. Heme Repository Layout

```text
heme/
  workspace.blood          # Toolchain pin ("0.0.23") + workspace members
  CONVENTIONS.md           # This file
  pkg/
    core/                  # package "heme.core" — PixelFormat, ColorSpace, TileRect, Halo, TileBuffer, Pipeline DAG, Pull Scheduler
    ops/                   # package "heme.ops"  — ~40 sharp-parity streaming ops + color/ICC/EXIF + pkg/verify seam proofs
    codecs/                # package "heme.codecs" — Pure-Blood PNG, JPEG (w/ DCT shrink-on-load), WebP, GIF, TIFF, QOI, BMP
    cli/                   # package "heme.cli"  — `heme` CLI + `heme serve` imgproxy HTTP server
    wasm/                  # package "heme.wasm" — Compact wasm32-unknown-unknown cdylib exports
    workbench/             # package "heme.workbench" — Dark crimson/obsidian Split-Wipe Workbench (pkg/ui + Wasm)
    bench/                 # package "heme.bench" — vips-bench suite + PSNR/SSIM harness
```

### Core Architectural Invariants
1. **Demand-driven pull model:** No intermediate full-frame allocations unless an op genuinely requires a global pass (e.g., `Trim` bounding-box scan or `Normalize` histogram). Every spatial/point/resize/blur/blend op pulls only the exact upstream `TileRect` (output rect + propagated `Halo`) needed to compute its target strip/tile.
2. **Arena-indexed DAG (`Pipeline` + `NodeId`):** Nodes live in `Pipeline.nodes: Vec<ImageNode>` with topological invariant `child.id < parent.id`. Supports diamond DAGs (Unsharp Mask, Blend/Composite, Split-Wipe) with zero `Box`/RC overhead and easy graph rewrites (e.g., fusing crop or pushing JPEG 1/2, 1/4, 1/8 DCT shrink-on-load into decode).
3. **Exact coordinate & halo math:** Every `TileRect` is integer image-space `(x: i64, y: i64, w: u32, h: u32)` with checked clamping (`clamp_to_bounds`), overflow-safe intersection/union, and explicit `BorderMode` (`ClampEdge`, `Mirror`, `Constant`, `Wrap`) so strip/tile output is bit-for-bit identical (or within strict float epsilon for parallel reductions) to full-frame reference execution.
4. **Canonical pixel memory layout:** Interleaved row-major buffers (`TileBuffer`) in `U8`, `U16`, or `F32` with `1..=4` channels (`Gray`, `GrayAlpha`, `Rgb`, `Rgba`, `Cmyk`), explicit `stride_elems: u64`, and zero-copy row slices.
5. **Linear-light correctness:** Resizing, blurring, and alpha compositing operate in linear light (with premultiplied alpha where required) and convert back to target `ColorSpace` at output boundaries.
