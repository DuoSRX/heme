# Heme for Node.js

Requires Node.js 18+, native build tools and [libheme ABI v1](../c/README.md). From the repository root after building the shared library, compile the Node-API addon directly on macOS.

```sh
mkdir -p bindings/node/build/Release
clang -std=c11 -Wall -Wextra -Werror -shared -undefined dynamic_lookup \
  -I"$(node -p 'process.config.variables.node_prefix')/include/node" -Ibindings/c \
  bindings/node/src/heme_napi.c -L/tmp -lheme -Wl,-rpath,/tmp \
  -o bindings/node/build/Release/heme.node
node --test bindings/node/test.mjs
```

On Linux use `-fPIC -shared` in place of `-shared -undefined dynamic_lookup`. For a standard node-gyp build run `HEME_LIB_DIR=/tmp npm install` in this directory, then `npm test`. The build defaults to `/usr/local/lib` and the sibling C header directory. Set `HEME_INCLUDE_DIR` to an absolute directory containing `heme.h` for a standalone install. Use a trusted library directory when deploying.

```js
import heme, { probe } from './index.mjs'
import { readFile, writeFile } from 'node:fs/promises'

const buf = await readFile('input.jpg')
console.log(await probe(buf))
const image = heme(buf).resize(800, 600).smartcrop(400, 400).sharpen()
await writeFile('thumb.webp', await image.webp({ quality: 85 }).toBuffer())
const { data, width, height } = await image.toRawRgba()
```

`probe()` describes the source. Builder calls append operations, with `operation(spec)` for the full operations syntax. Use `sharpenLab()` for lightness-only sharpening. `toBuffer()` defaults to PNG. Select an encoder with `jpeg({ progressive: true, trellis: true })`, `png({ palette: true })`, `avif()`, `jxl()` or any format in [the declarations](index.d.ts).

The addon snapshots input bytes when work is queued, runs libheme on a worker, then copies output into a Node Buffer and frees the native result. Invalid JS options throw synchronously. Image processing failures reject the promise.
