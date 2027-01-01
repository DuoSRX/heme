"""In-memory image processing with libheme ABI v1."""

import ctypes as ct
from ctypes.util import find_library
import json
import os
from pathlib import Path
import sys
from typing import NamedTuple


class HemeError(Exception):
    """An image, operation, or encoder was rejected by libheme."""


class RGBA(NamedTuple):
    data: bytes
    width: int
    height: int


class _Buffer(ct.Structure):
    _fields_ = [
        ("data", ct.c_void_p), ("len", ct.c_size_t),
        ("width", ct.c_uint32), ("height", ct.c_uint32), ("status", ct.c_int32),
    ]


def _load():
    explicit = os.environ.get("HEME_LIB_PATH")
    if explicit:
        return ct.CDLL(explicit)
    name = {"darwin": "libheme.dylib", "win32": "heme.dll"}.get(sys.platform, "libheme.so")
    local = Path(__file__).resolve().with_name(name)
    return ct.CDLL(str(local) if local.is_file() else find_library("heme") or name)


_lib = _load()
_lib.heme_abi_version.argtypes = []
_lib.heme_abi_version.restype = ct.c_uint32
if _lib.heme_abi_version() != 1:
    raise ImportError("libheme ABI v1 required")
_lib.heme_version_string.argtypes = []
_lib.heme_version_string.restype = ct.c_char_p
__version__ = _lib.heme_version_string().decode("ascii")
_lib.heme_buffer_free.argtypes = [ct.c_void_p]
_lib.heme_buffer_free.restype = None
_slice = [ct.c_char_p, ct.c_size_t]
_lib.heme_probe.argtypes = _slice
_lib.heme_render_rgba.argtypes = _slice * 2
_lib.heme_render_rgba_flags.argtypes = _slice * 2 + [ct.c_uint32]
_lib.heme_transcode.argtypes = _slice * 3 + [ct.c_uint8, ct.c_uint32]
for _fn in (_lib.heme_probe, _lib.heme_render_rgba, _lib.heme_render_rgba_flags, _lib.heme_transcode):
    _fn.restype = _Buffer


def _take(buf):
    try:
        if not buf.data:
            raise HemeError("allocation failed" if buf.status == -2 else "libheme runtime trap")
        payload = ct.string_at(buf.data, buf.len)
        if buf.status != 1:
            raise HemeError(payload.decode("utf-8", "replace"))
        return payload
    finally:
        _lib.heme_buffer_free(buf.data)


def _bytes(data):
    if isinstance(data, bytes):
        return data
    return memoryview(data).tobytes()


def probe(data: bytes) -> dict:
    """Return source metadata. The icc field indicates an embedded profile."""
    data = _bytes(data)
    return json.loads(_take(_lib.heme_probe(data, len(data))))


def render_rgba(data: bytes, ops: str = "", *, strict_color: bool = False) -> RGBA:
    """Render tightly packed row-major, straight-alpha sRGB pixels."""
    if not isinstance(strict_color, bool):
        raise TypeError("strict_color must be a bool")
    data, spec = _bytes(data), ops.encode()
    flags = (1 << 6) if strict_color else 0
    buf = _lib.heme_render_rgba_flags(data, len(data), spec, len(spec), flags)
    return RGBA(_take(buf), buf.width, buf.height)


def transcode(data: bytes, format: str, ops: str = "", *, quality: int = 85,
              lossless: bool = False, progressive: bool = False, palette: bool = False,
              trellis: bool = False, deringing: bool = False, strip_metadata: bool = False,
              strict_color: bool = False) -> bytes:
    """Apply the operations in order and encode to the requested format."""
    if type(quality) is not int or not 1 <= quality <= 100:
        raise ValueError("quality must be an integer in 1..100")
    options = (lossless, progressive, palette, trellis, deringing, strip_metadata, strict_color)
    if not all(isinstance(enabled, bool) for enabled in options):
        raise TypeError("encoder flags must be booleans")
    flags = sum(1 << bit for bit, enabled in enumerate(options) if enabled)
    data, spec, fmt = _bytes(data), ops.encode(), format.encode()
    return _take(_lib.heme_transcode(data, len(data), spec, len(spec),
                                     fmt, len(fmt), quality, flags))


class HemeImage:
    """Build a pipeline without changing the input bytes."""

    def __init__(self, data: bytes):
        self._data = _bytes(data)
        self._ops = []

    @classmethod
    def from_bytes(cls, data: bytes) -> "HemeImage":
        return cls(data)

    def probe(self) -> dict:
        return probe(self._data)

    def resize(self, width: int, height: int = 0, fit: str = "fit") -> "HemeImage":
        self._ops.append(f"resize:{width}x{height}:{fit}")
        return self

    def smartcrop(self, width: int, height: int, mode: str = "attention") -> "HemeImage":
        self._ops.append(f"smartcrop:{width}x{height}:{mode}")
        return self

    def sharpen(self, sigma=1.0, amount=1.0, threshold=0.0) -> "HemeImage":
        self._ops.append(f"sharpen:{sigma}:{amount}:{threshold}")
        return self

    def sharpen_lab(self, sigma=1.0, amount=1.0, threshold=0.0) -> "HemeImage":
        self._ops.append(f"sharpen_lab:{sigma}:{amount}:{threshold}")
        return self

    def render_rgba(self) -> RGBA:
        return render_rgba(self._data, ",".join(self._ops))

    def transcode(self, format: str, **options) -> bytes:
        return transcode(self._data, format, ",".join(self._ops), **options)

    def to_webp(self, **options) -> bytes:
        return self.transcode("webp", **options)

    def to_jpeg(self, **options) -> bytes:
        return self.transcode("jpeg", **options)

    def to_png(self, **options) -> bytes:
        return self.transcode("png", **options)

    def to_avif(self, **options) -> bytes:
        return self.transcode("avif", **options)

    def to_jxl(self, **options) -> bytes:
        return self.transcode("jxl", **options)
