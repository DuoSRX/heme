// Package heme processes encoded images in memory using libheme ABI v1.
package heme

/*
#cgo CFLAGS: -I${SRCDIR}/../c
#cgo LDFLAGS: -lheme
#include "heme.h"
*/
import "C"

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"image"
	"strings"
	"unsafe"
)

// Metadata describes the input before any operations are applied.
type Metadata struct {
	Format      string `json:"format"`
	Width       int    `json:"width"`
	Height      int    `json:"height"`
	Channels    int    `json:"channels"`
	ColorSpace  string `json:"color_space"`
	Orientation int    `json:"orientation"`
	ICC         bool   `json:"icc"`
}

// Options selects codec features. Quality ranges from 1 to 100, or zero for 85.
type Options struct {
	Quality       int
	Lossless      bool
	Progressive   bool
	Palette       bool
	Trellis       bool
	Deringing     bool
	StripMetadata bool
	// StrictColor fails on malformed, mismatched or unconvertible ICC profiles
	// instead of silently discarding them.
	StrictColor bool
}

func (o Options) flags() C.uint32_t {
	var flags C.uint32_t
	if o.Lossless {
		flags |= C.HEME_LOSSLESS
	}
	if o.Progressive {
		flags |= C.HEME_PROGRESSIVE
	}
	if o.Palette {
		flags |= C.HEME_PALETTE
	}
	if o.Trellis {
		flags |= C.HEME_TRELLIS
	}
	if o.Deringing {
		flags |= C.HEME_DERINGING
	}
	if o.StripMetadata {
		flags |= C.HEME_STRIP_METADATA
	}
	if o.StrictColor {
		flags |= C.HEME_STRICT_COLOR
	}
	return flags
}

func checkABI() error {
	if C.heme_abi_version() != C.HEME_ABI_VERSION {
		return errors.New("heme: libheme ABI v1 required")
	}
	return nil
}

// The library only borrows Go memory for the duration of each cgo call.
func ptr(s []byte) *C.uint8_t {
	return (*C.uint8_t)(unsafe.Pointer(unsafe.SliceData(s)))
}

func take(b C.heme_buffer) ([]byte, error) {
	if b.data == nil {
		if b.status == C.HEME_OUT_OF_MEMORY {
			return nil, errors.New("heme: allocation failed")
		}
		return nil, errors.New("heme: libheme runtime trap")
	}
	defer C.heme_buffer_free(b.data)
	if int(b.len) < 0 {
		return nil, errors.New("heme: result too large")
	}
	// C.GoBytes takes a signed C int. Keep size_t precision for large outputs.
	data := unsafe.Slice((*byte)(unsafe.Pointer(b.data)), int(b.len))
	if b.status != C.HEME_OK {
		return nil, fmt.Errorf("heme: %s", data)
	}
	return bytes.Clone(data), nil
}

// Probe decodes metadata from an encoded image.
func Probe(data []byte) (Metadata, error) {
	var m Metadata
	if err := checkABI(); err != nil {
		return m, err
	}
	payload, err := take(C.heme_probe(ptr(data), C.size_t(len(data))))
	if err != nil {
		return m, err
	}
	err = json.Unmarshal(payload, &m)
	return m, err
}

// RenderRGBA applies comma-separated operations and returns straight-alpha sRGB.
func RenderRGBA(data []byte, ops string) (*image.NRGBA, error) {
	return RenderRGBAWithOptions(data, ops, false)
}

// RenderRGBAWithOptions renders straight-alpha sRGB pixels, optionally failing
// on malformed or unconvertible ICC profiles when strictColor is true.
func RenderRGBAWithOptions(data []byte, ops string, strictColor bool) (*image.NRGBA, error) {
	if err := checkABI(); err != nil {
		return nil, err
	}
	spec := []byte(ops)
	var flags C.uint32_t
	if strictColor {
		flags |= C.HEME_STRICT_COLOR
	}
	b := C.heme_render_rgba_flags(ptr(data), C.size_t(len(data)), ptr(spec), C.size_t(len(spec)), flags)
	pixels, err := take(b)
	if err != nil {
		return nil, err
	}
	w, h := int(b.width), int(b.height)
	return &image.NRGBA{Pix: pixels, Stride: 4 * w, Rect: image.Rect(0, 0, w, h)}, nil
}

// Transcode applies ops and encodes the result in format.
func Transcode(data []byte, ops, format string, options Options) ([]byte, error) {
	if err := checkABI(); err != nil {
		return nil, err
	}
	if options.Quality == 0 {
		options.Quality = 85
	}
	if options.Quality < 1 || options.Quality > 100 {
		return nil, errors.New("heme: quality must be 1..100")
	}
	spec, name := []byte(ops), []byte(format)
	return take(C.heme_transcode(ptr(data), C.size_t(len(data)), ptr(spec), C.size_t(len(spec)),
		ptr(name), C.size_t(len(name)), C.uint8_t(options.Quality), options.flags()))
}

// Pipeline collects operations in order. Build it before sharing across goroutines.
type Pipeline struct {
	data []byte
	ops  []string
}

// New borrows data. Keep its bytes unchanged until the pipeline is finished.
func New(data []byte) *Pipeline { return &Pipeline{data: data} }

// Operation appends a Heme operation string.
func (p *Pipeline) Operation(spec string) *Pipeline {
	p.ops = append(p.ops, spec)
	return p
}

// Resize fits inside the given bounds. One zero dimension preserves the aspect ratio.
func (p *Pipeline) Resize(w, h int) *Pipeline {
	return p.Operation(fmt.Sprintf("resize:%dx%d", w, h))
}

// SmartCrop chooses an attention-based crop and resizes it to the exact dimensions.
func (p *Pipeline) SmartCrop(w, h int) *Pipeline {
	return p.Operation(fmt.Sprintf("smartcrop:%dx%d", w, h))
}

// Sharpen applies an unsharp mask.
func (p *Pipeline) Sharpen(sigma, amount, threshold float64) *Pipeline {
	return p.Operation(fmt.Sprintf("sharpen:%g:%g:%g", sigma, amount, threshold))
}

// SharpenLab sharpens Lab lightness.
func (p *Pipeline) SharpenLab(sigma, amount, threshold float64) *Pipeline {
	return p.Operation(fmt.Sprintf("sharpen_lab:%g:%g:%g", sigma, amount, threshold))
}

// Flatten composites alpha onto an sRGB hex color or white/black.
func (p *Pipeline) Flatten(color string) *Pipeline {
	return p.Operation("flatten:" + color)
}

// Grayscale converts the image to single-channel grayscale.
func (p *Pipeline) Grayscale() *Pipeline {
	return p.Operation("grayscale")
}

// RenderRGBA renders the current pipeline to a Go-owned image.
func (p *Pipeline) RenderRGBA() (*image.NRGBA, error) {
	return RenderRGBA(p.data, strings.Join(p.ops, ","))
}

// RenderRGBAWithOptions renders the current pipeline with optional strict color management.
func (p *Pipeline) RenderRGBAWithOptions(strictColor bool) (*image.NRGBA, error) {
	return RenderRGBAWithOptions(p.data, strings.Join(p.ops, ","), strictColor)
}

// Transcode runs the pipeline and returns encoded bytes.
func (p *Pipeline) Transcode(format string, options Options) ([]byte, error) {
	return Transcode(p.data, strings.Join(p.ops, ","), format, options)
}
