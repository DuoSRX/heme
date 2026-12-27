package heme_test

import (
	"image/color"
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
