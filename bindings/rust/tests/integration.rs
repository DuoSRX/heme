use heme::{probe, render_rgba, transcode, HemeImage, Options};

const INPUT: &[u8] = b"qoif\0\0\0\x08\0\0\0\x08\x03\0\xfe\x12\x34\x56\xfd\xc0\0\0\0\0\0\0\0\x01";

#[test]
fn metadata_and_pixels() {
    let m = probe(INPUT).unwrap();
    assert_eq!(m.format, "qoi");
    assert_eq!(m.color_space, "srgb");
    assert_eq!(
        (m.width, m.height, m.channels, m.orientation, m.icc),
        (8, 8, 3, 1, false)
    );
    let pixels = render_rgba(INPUT, "resize:4x4").unwrap();
    assert_eq!((pixels.width, pixels.height), (4, 4));
    assert_eq!(pixels.data, [0x12, 0x34, 0x56, 0xff].repeat(16));
}

#[test]
fn pipeline_round_trip() {
    let image = HemeImage::from_bytes(INPUT)
        .resize(24, 24)
        .smartcrop(8, 6)
        .sharpen_lab(1.0, 0.8, 0.0);
    let options = Options {
        quality: 85,
        lossless: true,
        ..Options::default()
    };
    for format in ["png", "jpeg", "webp", "avif", "jxl"] {
        let buf = image.transcode(format, options).unwrap();
        let meta = probe(&buf).unwrap();
        assert_eq!(meta.format, format);
        assert_eq!((meta.width, meta.height), (8, 6));
    }
    assert_eq!(image.render_rgba().unwrap().data.len(), 8 * 6 * 4);
}

#[test]
fn errors_are_owned() {
    let error = probe(&[]).unwrap_err();
    assert!(render_rgba(INPUT, "resize:0x0").is_err());
    assert!(transcode(INPUT, "", "unknown", Options::default()).is_err());
    assert!(error.to_string().contains("magic"));
}
