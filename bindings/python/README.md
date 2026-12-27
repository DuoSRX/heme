# Heme for Python

Requires Python 3.9+ and [libheme ABI v1](../c/README.md). The wrapper uses standard-library `ctypes`. From the repository root after building the shared library, run the tests directly.

```sh
export HEME_LIB_PATH=/tmp/libheme.dylib
PYTHONPATH=bindings/python python3 -m unittest discover -s bindings/python/tests
```

Install with `python3 -m pip install ./bindings/python` or put `bindings/python` on `PYTHONPATH`. The loader checks the explicit library file in `HEME_LIB_PATH`, then the package directory, then the system library search path. Use `libheme.so` on Linux.

```python
from pathlib import Path
import heme

data = Path("input.jpg").read_bytes()
print(heme.probe(data))
rgba = heme.render_rgba(data, "orient,resize:800x0")
assert len(rgba.data) == rgba.width * rgba.height * 4
png = heme.transcode(data, "png", palette=True, strip_metadata=True)
thumb = (heme.HemeImage.from_bytes(data)
         .resize(800, 600).smartcrop(400, 400).sharpen_lab()
         .to_webp(quality=85))
Path("thumb.webp").write_bytes(thumb)
```

The builder appends operations in place. Use `image.transcode(format, **options)` for any supported encoder. Options are `quality` (1–100, default 85), `lossless`, `progressive`, `palette`, `trellis`, `deringing` and `strip_metadata`. Native failures raise `heme.HemeError`. The wrapper copies the result into Python-owned bytes and releases the native buffer on both success and failure.
