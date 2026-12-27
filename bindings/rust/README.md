# Heme for Rust

Build [libheme ABI v1](../c/README.md) and run from this directory. `HEME_LIB_DIR` adds a native linker search directory. The dynamic loader must also be able to find the library at run time.

```sh
export HEME_LIB_DIR=/tmp
export RUSTFLAGS="-C link-arg=-Wl,-rpath,$HEME_LIB_DIR"
cargo test
cargo clippy --all-targets -- -D warnings
```

Use a trusted library path for deployment. The crate mirrors the C header with a private `repr(C)` result and releases native data through `Drop`. Serde decodes probe JSON into `Metadata`.

```rust
use heme::{HemeImage, Options};

fn thumbnail(input: &[u8]) -> Result<Vec<u8>, heme::Error> {
    let image = HemeImage::from_bytes(input)
        .resize(800, 600).smartcrop(400, 400).sharpen_lab(1.0, 0.8, 0.0);
    image.transcode("webp", Options { quality: 85, ..Options::default() })
}
```

The builder borrows the input. Terminal methods return owned results and can be called repeatedly. The free functions are `probe(data)`, `render_rgba(data, ops)` and `transcode(data, ops, format, options)`. Use `operation(spec)` for additional pipeline steps.
