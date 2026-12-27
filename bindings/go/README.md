# Heme for Go

Requires Go 1.20+, cgo and [libheme ABI v1](../c/README.md). After building the shared library, run from this directory.

```sh
export CGO_ENABLED=1
export CGO_LDFLAGS="-L/tmp"
go test -ldflags="-extldflags=-Wl,-rpath,/tmp" ./...
go vet ./...
go test -race -ldflags="-extldflags=-Wl,-rpath,/tmp" ./...
```

For production, use a trusted library path. In-tree builds include the sibling `bindings/c/heme.h`. For standalone use, install that header in the C compiler search path or set `CGO_CFLAGS=-I/path/to/headers`.

```go
import heme "github.com/DuoSRX/heme/bindings/go"

func thumbnail(input []byte) ([]byte, error) {
    return heme.New(input).Resize(800, 600).SmartCrop(400, 400).
        SharpenLab(1, 0.8, 0).Transcode("webp", heme.Options{Quality: 85})
}
```

`Probe(data)` returns typed metadata. `RenderRGBA(data, ops)` returns an `*image.NRGBA` with straight alpha. `Transcode(data, ops, format, options)` returns encoded bytes. A zero-value `Options` uses quality 85. The pipeline borrows the input and appends operations in place. Avoid mutating either during concurrent calls. Results are copied to Go memory before the native allocation is released.
