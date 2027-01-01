//! In-memory image processing with libheme ABI v1.
use serde::Deserialize;
use std::fmt;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Error(String);

impl fmt::Display for Error {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.0)
    }
}

impl std::error::Error for Error {}

#[derive(Debug, Deserialize, PartialEq, Eq)]
pub struct Metadata {
    pub format: String,
    pub width: u32,
    pub height: u32,
    pub channels: u8,
    pub color_space: String,
    pub orientation: u8,
    /// Whether an embedded ICC profile was present.
    pub icc: bool,
}

#[derive(Debug, PartialEq, Eq)]
pub struct Rgba {
    /// Tightly packed straight-alpha sRGB pixels in row-major order.
    pub data: Vec<u8>,
    pub width: u32,
    pub height: u32,
}

#[derive(Debug, Clone, Copy)]
pub struct Options {
    /// 1 to 100, defaults to 85.
    pub quality: u8,
    pub lossless: bool,
    pub progressive: bool,
    pub palette: bool,
    pub trellis: bool,
    pub deringing: bool,
    pub strip_metadata: bool,
    pub strict_color: bool,
}

impl Default for Options {
    fn default() -> Self {
        Self {
            quality: 85,
            lossless: false,
            progressive: false,
            palette: false,
            trellis: false,
            deringing: false,
            strip_metadata: false,
            strict_color: false,
        }
    }
}

impl Options {
    fn flags(self) -> u32 {
        u32::from(self.lossless)
            | (u32::from(self.progressive) << 1)
            | (u32::from(self.palette) << 2)
            | (u32::from(self.trellis) << 3)
            | (u32::from(self.deringing) << 4)
            | (u32::from(self.strip_metadata) << 5)
            | (u32::from(self.strict_color) << 6)
    }
}

// Matches bindings/c/heme.h. Only this module constructs native buffers.
mod ffi {
    use super::{Error, Options};
    use std::slice;

    #[repr(C)]
    pub(super) struct Buffer {
        data: *mut u8,
        len: usize,
        pub(super) width: u32,
        pub(super) height: u32,
        status: i32,
    }

    extern "C" {
        fn heme_abi_version() -> u32;
        fn heme_buffer_free(data: *mut u8);
        fn heme_probe(input: *const u8, len: usize) -> Buffer;
        fn heme_render_rgba(input: *const u8, len: usize, ops: *const u8, ops_len: usize)
            -> Buffer;
        fn heme_render_rgba_flags(
            input: *const u8,
            len: usize,
            ops: *const u8,
            ops_len: usize,
            flags: u32,
        ) -> Buffer;
        fn heme_transcode(
            input: *const u8,
            len: usize,
            ops: *const u8,
            ops_len: usize,
            format: *const u8,
            format_len: usize,
            quality: u8,
            flags: u32,
        ) -> Buffer;
    }

    impl Drop for Buffer {
        fn drop(&mut self) {
            // SAFETY: Buffer uniquely owns the allocation, including on errors.
            unsafe { heme_buffer_free(self.data) }
        }
    }

    impl Buffer {
        pub(super) fn bytes(&self) -> Result<&[u8], Error> {
            if self.data.is_null() {
                let message = if self.status == -2 {
                    "allocation failed"
                } else {
                    "libheme runtime trap"
                };
                return Err(Error(message.into()));
            }
            // SAFETY: libheme returned len initialized bytes, valid until Drop.
            // The borrow cannot outlive the owning buffer.
            let bytes = unsafe { slice::from_raw_parts(self.data, self.len) };
            if self.status != 1 {
                return Err(Error(String::from_utf8_lossy(bytes).into_owned()));
            }
            Ok(bytes)
        }
    }

    fn check_abi() -> Result<(), Error> {
        // SAFETY: no parameters or initialization required.
        if unsafe { heme_abi_version() } != 1 {
            return Err(Error("libheme ABI v1 required".into()));
        }
        Ok(())
    }

    pub(super) fn probe(data: &[u8]) -> Result<Buffer, Error> {
        check_abi()?;
        // SAFETY: the call borrows data only for the duration of the call.
        Ok(unsafe { heme_probe(data.as_ptr(), data.len()) })
    }

    pub(super) fn render(data: &[u8], ops: &str, strict_color: bool) -> Result<Buffer, Error> {
        check_abi()?;
        let flags = u32::from(strict_color) << 6;
        // SAFETY: both immutable input slices remain valid until return.
        Ok(unsafe {
            heme_render_rgba_flags(data.as_ptr(), data.len(), ops.as_ptr(), ops.len(), flags)
        })
    }

    pub(super) fn transcode(
        data: &[u8],
        ops: &str,
        format: &str,
        options: Options,
    ) -> Result<Buffer, Error> {
        check_abi()?;
        // SAFETY: all three immutable input slices remain valid until return.
        Ok(unsafe {
            heme_transcode(
                data.as_ptr(),
                data.len(),
                ops.as_ptr(),
                ops.len(),
                format.as_ptr(),
                format.len(),
                options.quality,
                options.flags(),
            )
        })
    }
}

/// Decode source metadata.
pub fn probe(data: &[u8]) -> Result<Metadata, Error> {
    serde_json::from_slice(ffi::probe(data)?.bytes()?).map_err(|e| Error(e.to_string()))
}

/// Render comma-separated operations to an owned pixel buffer.
pub fn render_rgba(data: &[u8], ops: &str) -> Result<Rgba, Error> {
    render_rgba_with_options(data, ops, false)
}

/// Render comma-separated operations with optional strict ICC color management.
pub fn render_rgba_with_options(data: &[u8], ops: &str, strict_color: bool) -> Result<Rgba, Error> {
    let buf = ffi::render(data, ops, strict_color)?;
    Ok(Rgba {
        data: buf.bytes()?.to_vec(),
        width: buf.width,
        height: buf.height,
    })
}

/// Encode in the requested format after applying the operations.
pub fn transcode(data: &[u8], ops: &str, format: &str, options: Options) -> Result<Vec<u8>, Error> {
    Ok(ffi::transcode(data, ops, format, options)?
        .bytes()?
        .to_vec())
}

/// A reusable pipeline that borrows its encoded source.
#[derive(Debug, Clone)]
pub struct HemeImage<'a> {
    data: &'a [u8],
    ops: String,
}

impl<'a> HemeImage<'a> {
    pub fn from_bytes(data: &'a [u8]) -> Self {
        Self {
            data,
            ops: String::new(),
        }
    }

    pub fn probe(&self) -> Result<Metadata, Error> {
        probe(self.data)
    }

    #[must_use]
    pub fn operation(mut self, spec: &str) -> Self {
        if !self.ops.is_empty() {
            self.ops.push(',');
        }
        self.ops.push_str(spec);
        self
    }

    #[must_use]
    pub fn resize(self, width: u32, height: u32) -> Self {
        self.operation(&format!("resize:{width}x{height}"))
    }

    #[must_use]
    pub fn smartcrop(self, width: u32, height: u32) -> Self {
        self.operation(&format!("smartcrop:{width}x{height}"))
    }

    #[must_use]
    pub fn sharpen(self, sigma: f32, amount: f32, threshold: f32) -> Self {
        self.operation(&format!("sharpen:{sigma}:{amount}:{threshold}"))
    }

    #[must_use]
    pub fn sharpen_lab(self, sigma: f32, amount: f32, threshold: f32) -> Self {
        self.operation(&format!("sharpen_lab:{sigma}:{amount}:{threshold}"))
    }

    pub fn render_rgba(&self) -> Result<Rgba, Error> {
        render_rgba(self.data, &self.ops)
    }

    pub fn transcode(&self, format: &str, options: Options) -> Result<Vec<u8>, Error> {
        transcode(self.data, &self.ops, format, options)
    }

    pub fn to_webp(&self, quality: u8) -> Result<Vec<u8>, Error> {
        self.transcode(
            "webp",
            Options {
                quality,
                ..Options::default()
            },
        )
    }
}
