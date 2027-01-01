import concurrent.futures
import struct
import unittest
import zlib

import heme


# Solid 8x8 RGB QOI (one explicit sample followed by runs of 62 and 1).
IMAGE = b"qoif\0\0\0\x08\0\0\0\x08\x03\0\xfe\x12\x34\x56\xfd\xc0" + bytes(7) + b"\1"


class TestHeme(unittest.TestCase):
    def test_probe(self):
        self.assertEqual(heme.probe(IMAGE), dict(format="qoi", width=8, height=8,
                         channels=3, color_space="srgb", orientation=1, icc=False))

    def test_raw(self):
        pixels = heme.render_rgba(memoryview(IMAGE), "resize:4x4")
        self.assertEqual((pixels.width, pixels.height), (4, 4))
        self.assertEqual(pixels.data, b"\x12\x34\x56\xff" * 16)

    def test_builder(self):
        image = heme.HemeImage.from_bytes(bytearray(IMAGE)).resize(16, 16).smartcrop(6, 4)
        output = image.sharpen().sharpen_lab().to_webp(quality=85, lossless=True)
        self.assertEqual(heme.probe(output)["width"], 6)
        self.assertEqual(image.render_rgba().height, 4)
        self.assertEqual(image.probe()["width"], 8)

    def test_encoders(self):
        for fmt, options in [
            ("png", dict(palette=True)), ("jpeg", dict(progressive=True, trellis=True, deringing=True)),
            ("avif", dict(strip_metadata=True)), ("jxl", dict(lossless=True)),
            ("gif", {}), ("tiff", {}), ("bmp", {}), ("qoi", {}),
        ]:
            with self.subTest(format=fmt):
                self.assertEqual(heme.probe(heme.transcode(IMAGE, fmt, **options))["format"], fmt)

    def test_icc_preservation_and_stripping(self):
        png = heme.transcode(IMAGE, "png")
        payload = b"ICC\x00\x00" + zlib.compress(b"0000000000000000RGB sRGB profile")
        body = b"iCCP" + payload
        chunk = struct.pack(">I", len(payload)) + body + struct.pack(">I", zlib.crc32(body))
        tagged = png[:33] + chunk + png[33:]  # after IHDR
        self.assertTrue(heme.probe(tagged)["icc"])
        self.assertTrue(heme.probe(heme.transcode(tagged, "png"))["icc"])
        stripped = heme.transcode(tagged, "png", strip_metadata=True)
        self.assertFalse(heme.probe(stripped)["icc"])
        # Strict color management rejects malformed ICC profiles rather than silently discarding them.
        with self.assertRaises(heme.HemeError):
            heme.transcode(tagged, "png", strict_color=True)
        with self.assertRaises(heme.HemeError):
            heme.transcode(tagged, "png", strip_metadata=True, strict_color=True)
        with self.assertRaises(heme.HemeError):
            heme.render_rgba(tagged, "", strict_color=True)

    def test_linear_gray_icc_flatten_pixels(self):
        def png_chunk(tag, data):
            return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xffffffff)

        icc = bytearray(156)
        struct.pack_into(">I", icc, 0, 156)
        icc[8] = 4
        struct.pack_into(">I", icc, 16, 0x47524159)  # GRAY
        struct.pack_into(">I", icc, 20, 0x58595A20)  # XYZ
        struct.pack_into(">I", icc, 36, 0x61637370)  # acsp
        struct.pack_into(">I", icc, 128, 1)
        struct.pack_into(">I", icc, 132, 0x6B545243)  # kTRC
        struct.pack_into(">I", icc, 136, 144)
        struct.pack_into(">I", icc, 140, 12)
        struct.pack_into(">I", icc, 144, 0x63757276)  # curv identity
        ihdr = struct.pack(">IIBBBBB", 1, 1, 8, 4, 0, 0, 0)
        png = (b"\x89PNG\r\n\x1a\n"
               + png_chunk(b"IHDR", ihdr)
               + png_chunk(b"iCCP", b"ICC\x00\x00" + zlib.compress(bytes(icc)))
               + png_chunk(b"IDAT", zlib.compress(b"\x00\x80\x4d"))
               + png_chunk(b"IEND", b""))
        self.assertEqual(list(heme.render_rgba(png, "", strict_color=True).data), [188, 188, 188, 77])
        flat_red = heme.transcode(png, "png", "flatten:#ff0000", strict_color=True)
        self.assertFalse(heme.probe(flat_red)["icc"])
        self.assertEqual(list(heme.render_rgba(flat_red).data), [235, 57, 57, 255])
        flat_white = heme.transcode(png, "png", "flatten:white", strict_color=True)
        self.assertFalse(heme.probe(flat_white)["icc"])
        self.assertEqual(heme.probe(flat_white)["channels"], 1)
        self.assertEqual(list(heme.render_rgba(flat_white).data), [235, 235, 235, 255])
        flat_mid = heme.transcode(png, "png", "flatten:#808080", strict_color=True)
        self.assertEqual(list(heme.render_rgba(flat_mid).data), [146, 146, 146, 255])

    def test_errors(self):
        with self.assertRaisesRegex(heme.HemeError, "magic"):
            heme.probe(b"bad")
        with self.assertRaises(heme.HemeError):
            heme.render_rgba(IMAGE, "oops")
        with self.assertRaises(heme.HemeError):
            heme.transcode(IMAGE, "bogus")
        for quality in [True, -1, 0, 257]:
            with self.assertRaises(ValueError):
                heme.transcode(IMAGE, "png", quality=quality)

    def test_threads(self):
        with concurrent.futures.ThreadPoolExecutor(4) as pool:
            results = list(pool.map(heme.render_rgba, [IMAGE] * 20))
        self.assertTrue(all(r.data == results[0].data for r in results))
