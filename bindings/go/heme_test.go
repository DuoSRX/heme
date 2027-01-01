package heme_test

import (
	"bytes"
	"compress/zlib"
	"encoding/base64"
	"encoding/binary"
	"hash/crc32"
	"image/color"
	"image/png"
	"strings"
	"testing"

	heme "github.com/DuoSRX/heme/bindings/go"
)

var input = []byte("qoif\x00\x00\x00\x08\x00\x00\x00\x08\x03\x00\xfe\x12\x34\x56\xfd\xc0\x00\x00\x00\x00\x00\x00\x00\x01")

func TestProbeAndRender(t *testing.T) {
	m, err := heme.Probe(input)
	if err != nil || m.Format != "qoi" || m.Width != 8 || m.Height != 8 ||
		m.Channels != 3 || m.ColorSpace != "srgb" || m.Orientation != 1 || m.ICC {
		t.Fatalf("metadata: %+v (%v)", m, err)
	}
	img, err := heme.RenderRGBA(input, "")
	if err != nil {
		t.Fatal(err)
	}
	if img.NRGBAAt(0, 0) != (color.NRGBA{0x12, 0x34, 0x56, 0xff}) {
		t.Fatal("wrong pixel")
	}
}

func TestPipeline(t *testing.T) {
	p := heme.New(input).Resize(24, 24).SmartCrop(8, 6).SharpenLab(1, 0.8, 0)
	raw, err := p.RenderRGBA()
	if err != nil || len(raw.Pix) != 8*6*4 {
		t.Fatalf("render: %v", err)
	}
	for _, format := range []string{"png", "webp", "jpeg", "avif", "jxl"} {
		format := format
		t.Run(format, func(t *testing.T) {
			t.Parallel()
			buf, err := p.Transcode(format, heme.Options{Quality: 85, Lossless: true, Progressive: true})
			if err != nil {
				t.Fatal(err)
			}
			m, err := heme.Probe(buf)
			if err != nil || m.Width != 8 || m.Height != 6 || m.Format != format {
				t.Fatalf("round trip: %+v (%v)", m, err)
			}
		})
	}
}

func TestErrors(t *testing.T) {
	if _, err := heme.Probe(nil); err == nil || !strings.Contains(err.Error(), "magic") {
		t.Fatal(err)
	}
	if _, err := heme.RenderRGBA(input, "resize:0x0"); err == nil {
		t.Fatal("bad ops accepted")
	}
	if _, err := heme.Transcode(input, "", "png", heme.Options{Quality: 257}); err == nil {
		t.Fatal("bad quality accepted")
	}
	if _, err := heme.Transcode(input, "", "bad", heme.Options{}); err == nil {
		t.Fatal("bad format accepted")
	}
}

func pngChunk(tag string, payload []byte) []byte {
	var buf bytes.Buffer
	_ = binary.Write(&buf, binary.BigEndian, uint32(len(payload)))
	buf.WriteString(tag)
	buf.Write(payload)
	crc := crc32.ChecksumIEEE(append([]byte(tag), payload...))
	_ = binary.Write(&buf, binary.BigEndian, crc)
	return buf.Bytes()
}

func zlibCompress(data []byte) []byte {
	var buf bytes.Buffer
	w := zlib.NewWriter(&buf)
	_, _ = w.Write(data)
	_ = w.Close()
	return buf.Bytes()
}

func makeICCColorPNG(w, h uint32, colorType byte, row []byte, icc []byte) []byte {
	var out bytes.Buffer
	out.Write([]byte{137, 80, 78, 71, 13, 10, 26, 10})
	ihdr := make([]byte, 13)
	binary.BigEndian.PutUint32(ihdr[0:4], w)
	binary.BigEndian.PutUint32(ihdr[4:8], h)
	ihdr[8] = 8
	ihdr[9] = colorType
	out.Write(pngChunk("IHDR", ihdr))
	if len(icc) > 0 {
		iccp := append([]byte("ICC\x00\x00"), zlibCompress(icc)...)
		out.Write(pngChunk("iCCP", iccp))
	}
	scanline := append([]byte{0}, row...)
	out.Write(pngChunk("IDAT", zlibCompress(scanline)))
	out.Write(pngChunk("IEND", nil))
	return out.Bytes()
}

func linearGrayICC() []byte {
	icc := make([]byte, 156)
	binary.BigEndian.PutUint32(icc[0:4], 156)
	icc[8] = 4
	binary.BigEndian.PutUint32(icc[16:20], 0x47524159) // GRAY
	binary.BigEndian.PutUint32(icc[20:24], 0x58595a20) // XYZ
	binary.BigEndian.PutUint32(icc[36:40], 0x61637370) // acsp
	binary.BigEndian.PutUint32(icc[128:132], 1)
	binary.BigEndian.PutUint32(icc[132:136], 0x6b545243) // kTRC
	binary.BigEndian.PutUint32(icc[136:140], 144)
	binary.BigEndian.PutUint32(icc[140:144], 12)
	binary.BigEndian.PutUint32(icc[144:148], 0x63757276) // curv identity
	return icc
}

func decodePNGPixel(t *testing.T, data []byte) color.NRGBA {
	t.Helper()
	img, err := png.Decode(bytes.NewReader(data))
	if err != nil {
		t.Fatalf("png.Decode: %v", err)
	}
	return color.NRGBAModel.Convert(img.At(0, 0)).(color.NRGBA)
}

func TestICCFlatteningAndColorManagement(t *testing.T) {
	linearPNG := makeICCColorPNG(1, 1, 4, []byte{128, 77}, linearGrayICC())

	// Direct RenderRGBA must apply the linear gray ICC curve: 128 -> 188, alpha 77.
	preview, err := heme.RenderRGBA(linearPNG, "")
	if err != nil {
		t.Fatal(err)
	}
	if got, want := preview.NRGBAAt(0, 0), (color.NRGBA{188, 188, 188, 77}); got != want {
		t.Fatalf("RenderRGBA linear gray: got %v, want %v", got, want)
	}

	// Transcode with flatten:#ff0000 must composite sRGB 188 (not raw 128) onto red -> RGB(235, 57, 57).
	redPNG, err := heme.New(linearPNG).Flatten("#ff0000").Transcode("png", heme.Options{StrictColor: true})
	if err != nil {
		t.Fatal(err)
	}
	meta, err := heme.Probe(redPNG)
	if err != nil || meta.ICC || meta.Channels != 3 {
		t.Fatalf("flattened red metadata: %+v (%v)", meta, err)
	}
	if got, want := decodePNGPixel(t, redPNG), (color.NRGBA{235, 57, 57, 255}); got != want {
		t.Fatalf("flattened red pixel: got %v, want %v", got, want)
	}

	// Neutral gray flattens preserve 1-channel GraySrgb with ICC applied before compositing.
	whitePNG, err := heme.New(linearPNG).Flatten("white").Transcode("png", heme.Options{StrictColor: true})
	if err != nil {
		t.Fatal(err)
	}
	whiteMeta, err := heme.Probe(whitePNG)
	if err != nil || whiteMeta.ICC || whiteMeta.Channels != 1 {
		t.Fatalf("flattened white metadata: %+v (%v)", whiteMeta, err)
	}
	if got, want := decodePNGPixel(t, whitePNG), (color.NRGBA{235, 235, 235, 255}); got != want {
		t.Fatalf("flattened white pixel: got %v, want %v", got, want)
	}

	midPNG, err := heme.New(linearPNG).Flatten("#808080").Transcode("png", heme.Options{StrictColor: true})
	if err != nil {
		t.Fatal(err)
	}
	if got, want := decodePNGPixel(t, midPNG), (color.NRGBA{146, 146, 146, 255}); got != want {
		t.Fatalf("flattened #808080 pixel: got %v, want %v", got, want)
	}

	// Display P3 RGB -> grayscale must apply P3 ICC before computing luma (83, not 82).
	p3PNG, err := base64.StdEncoding.DecodeString("iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAAjWlDQ1BQMwAAeJxjYGDUYAACFgYICHJ3UoiIjFJgQAKJycUFDLQDbEVAC4H0GSAWSYewH4DYSRD2FxC7KCTImYGBkQPIVkhHYichsRHubr7PwGC7/////7sRYl77GRg2mjMwcO1EiGlYMDAIcjMwnNhZkFiUCBZiBmKmtDQGhk/LGRh4IxkYhC8A9UQDAGhQI6517DcRAAAADUlEQVR4nGNocFAAIgAG5wHBU4xUgwAAAABJRU5ErkJggg==")
	if err != nil {
		t.Fatal(err)
	}
	p3Gray, err := heme.New(p3PNG).Grayscale().Transcode("png", heme.Options{StrictColor: true})
	if err != nil {
		t.Fatal(err)
	}
	if got, want := decodePNGPixel(t, p3Gray), (color.NRGBA{83, 83, 83, 255}); got != want {
		t.Fatalf("Display P3 grayscale pixel: got %v, want %v", got, want)
	}
}

func TestStrictColorModeRejectsMalformedICC(t *testing.T) {
	badPNG := makeICCColorPNG(1, 1, 6, []byte{128, 64, 32, 77}, []byte{1, 2, 3, 4})

	// Lenient default discards malformed profile when flattening or stripping.
	if _, err := heme.Transcode(badPNG, "flatten:#ff0000", "png", heme.Options{StripMetadata: true}); err != nil {
		t.Fatalf("default lenient mode failed: %v", err)
	}
	if _, err := heme.RenderRGBA(badPNG, ""); err != nil {
		t.Fatalf("default RenderRGBA failed: %v", err)
	}

	// StrictColor surfaces malformed ICC across passthrough, flatten, strip, and RenderRGBA.
	for _, tc := range []struct {
		name string
		ops  string
		opts heme.Options
	}{
		{"passthrough", "", heme.Options{StrictColor: true}},
		{"flatten", "flatten:#ff0000", heme.Options{StrictColor: true}},
		{"strip", "", heme.Options{StripMetadata: true, StrictColor: true}},
		{"grayscale", "grayscale", heme.Options{StrictColor: true}},
	} {
		if _, err := heme.Transcode(badPNG, tc.ops, "png", tc.opts); err == nil {
			t.Fatalf("StrictColor %s accepted malformed ICC", tc.name)
		}
	}
	if _, err := heme.RenderRGBAWithOptions(badPNG, "", true); err == nil {
		t.Fatal("RenderRGBAWithOptions(strictColor=true) accepted malformed ICC")
	}
}
