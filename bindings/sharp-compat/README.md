# @heme/sharp

A zero-npm-dependency, ESM implementation of the single-image Sharp API for Node.js and Bun. Both runtimes use one shared library, **libheme ABI v1**. Replace the import in a supported Sharp pipeline with `import sharp from '@heme/sharp'`.

```js
import sharp from '@heme/sharp'

const image = sharp('photo.jpg').rotate()
const metadata = await image.metadata() // source, before auto-orientation

await image.clone()
  .resize(640, 400, { fit: 'cover', position: sharp.strategy.attention })
  .sharpen({ sigma: 1.2 })
  .webp({ quality: 84 })
  .toFile('card.webp')

const { data, info } = await image.clone()
  .resize({ width: 96, height: 96, fit: 'contain', background: 'transparent' })
  .raw()
  .toBuffer({ resolveWithObject: true })
console.log(metadata.orientation, info.width, info.height, data.length)
```

In a source checkout, use `import sharp from './bindings/sharp-compat/index.mjs'` from the repository root. For another project you can install the directory with `npm install /path/to/heme/bindings/sharp-compat`.

## Bun

Use Bun 1.4.5+ and a prebuilt shared library. **There is no addon build, node-gyp, external compiler or install script.** Point `HEME_LIB_PATH` at the library or install it on the loader's search path as `libheme.dylib`, `libheme.so` or `heme.dll`.

```sh
HEME_LIB_PATH=/opt/heme/lib/libheme.dylib bun thumbnail.mjs
```

```js
// thumbnail.mjs
import sharp from '@heme/sharp'

const bytes = await Bun.file('photo.jpg').bytes()
const thumb = await sharp(bytes).rotate().resize(320).png({ palette: true, colours: 64 }).toBuffer()
await Bun.write('thumb.png', thumb)
```

The backend loads [bun:ffi](https://bun.com/docs/runtime/ffi) on the first terminal call. Heme returns a struct by value, so Bun's built-in `cc()` compiles a small C adapter in memory once. This lets the platform ABI handle the return value on Apple Silicon and x64. Bun copies each payload and releases the native allocation in a `finally` block, including diagnostic payloads. The FFI calls run synchronously on the calling thread. Use a Bun worker if the event loop needs to stay responsive.

## Node.js

Use Node.js 18+ and the existing [Heme Node-API addon](../node/README.md). The loader defaults to `../node/build/Release/heme.node` in a checkout. For a standalone install, set `HEME_NODE_ADDON` to the absolute path of the compiled addon. The addon must be linked to libheme and able to locate it at runtime. It runs the native work on Node's worker pool.

```sh
HEME_NODE_ADDON=/opt/heme/lib/heme.node node convert.mjs
```

```js
// convert.mjs
import sharp from '@heme/sharp'
import { readFile } from 'node:fs/promises'

const original = await readFile('photo.png')
const info = await sharp(original)
  .flatten({ background: { r: 255, g: 255, b: 255 } })
  .resize(1200, 800, { fit: 'inside', kernel: sharp.kernel.lanczos3 })
  .jpeg({ quality: 88, progressive: true, trellisQuantisation: true })
  .toFile('photo.jpg')
console.log(info.format, info.size)
```

## Pipeline behaviour

- Pass a Buffer, Uint8Array or path. Byte inputs are copied. Paths are read on each terminal call. `metadata()` reports the source format, width, height, channels, space, profile and alpha flags, EXIF orientation and byte size.
- Operations run in the order chained. `clone()` copies the queue and output settings. Each terminal snapshots its own settings, so a pipeline can have several outputs in flight.
- `resize(width, height, options)` and `resize({ width, height, ... })` accept a single dimension to preserve aspect ratio. With two dimensions, `cover` uses smart crop with `centre` (default), `center`, `attention` or `entropy`. The shorthand `smartcrop(w, h, position)` defaults to attention. `contain` centres and pads, `inside` fits without padding, `outside` covers without cropping, and `fill` stretches.
- `withoutEnlargement` caps each requested resize dimension at the current image size. `withoutReduction` sets the current size as the minimum. Heme chooses JPEG shrink-on-load automatically and accepts the `fastShrinkOnLoad` hint for compatibility.
- `extract`, `rotate` (no angle for EXIF), `flip`, `flop`, `extend`, `trim` and `flatten` handle geometry and transparency. Extend with `background`, `copy`, `repeat` or `mirror`. Colours accept hex, RGB(A) objects, `rgb()`, `rgba()`, black, white, transparent and basic colour names.
- `blur()` defaults to sigma 1. `sharpen(1)` uses unsharp masking. `sharpen({ sigma: 1 })` sharpens Lab lightness by default and accepts `amount`, `threshold` and `lab: false`. Filters include `gamma`, `modulate`, `grayscale` / `greyscale`, `negate`, `normalize` / `normalise`, `threshold` and `toColorspace('srgb' | 'b-w')`. Trim and threshold take values on a 0–255 scale.
- Select `jpeg`, `png`, `webp`, `avif`, `jxl`, `tiff`, `gif`, `raw` or `toFormat`. By default `toBuffer()` keeps an encodable source format and falls back to PNG for decode-only inputs. `toFile(path)` infers the extension unless an encoder was selected. It writes a unique temporary file in the destination directory and renames it atomically.
- `toBuffer()` returns a Buffer. `toBuffer({ resolveWithObject: true })` returns `{ data, info }`. File output returns the same info with format, width, height, channels and byte size. Encoded channel counts come from probing the output. Raw bytes are always straight sRGB RGBA8, including after grayscale or flatten.
- By default libheme converts profiled and CMYK inputs to sRGB before stripping metadata. `keepMetadata()` and `withMetadata()` request preservation where the codec supports it. Coloured padding and explicit sRGB conversion use an intermediate RGBA8 raster. These stages carry forward EXIF for later operations and retire the source ICC profile after conversion.

## Compatibility notes

This package implements the promise-based operations in [the declarations](index.d.ts). It handles one frame per call. Streams, callbacks, raw pixel inputs and animated output are out of scope.

Heme's default quality is 85. ABI v1 couples JPEG chroma sampling to quality. Explicit `4:4:4` raises quality to at least 95 and `4:2:0` caps it at 94. Grayscale JPEG has no chroma channels. PNG `colours` / `colors` (2–256) enables the native palette encoder. The wrapper merges nearby palette entries if needed and uses built-in zlib for explicit `compressionLevel` (0–9). Encoded bytes can differ from Sharp's.

To test application code without a native installation, supply `sharp(input, { backend })` with the typed `probe`, `renderRgba` and `transcode` methods. Injection is scoped to that pipeline and its clones.

## Run the live tests

From the repository root on macOS with Blood 0.0.30, Node headers and Clang installed, build the native artifacts in a temporary directory.

```sh
export PATH="$HOME/.blood/bin:$PATH"
native="$(mktemp -d /tmp/heme-sharp.XXXXXXXX)"
export HEME_LIB_PATH="$native/libheme.dylib"
export HEME_NODE_ADDON="$native/heme.node"
blood build heme.ffi --emit cdylib --opt 3 -o "$HEME_LIB_PATH"
clang -std=c11 -Wall -Wextra -Werror -shared -undefined dynamic_lookup \
  -I"$(node -p 'process.config.variables.node_prefix')/include/node" -Ibindings/c \
  bindings/node/src/heme_napi.c -L"$native" -lheme -Wl,-rpath,"$native" -o "$HEME_NODE_ADDON"
node --test bindings/sharp-compat/test.mjs
bun test ./bindings/sharp-compat/test.mjs
```

For Bun alone, skip the Clang and Node steps. On Linux, name the shared library `libheme.so` and use `-fPIC -shared` in place of `-shared -undefined dynamic_lookup`. See the [C ABI guide](../c/README.md) for deployment details.
