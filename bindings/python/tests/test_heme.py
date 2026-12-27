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
