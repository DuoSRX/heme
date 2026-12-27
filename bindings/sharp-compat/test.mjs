import register from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from './index.mjs'

// Unlike Node, Bun requires its test runner even for an explicit script path.
function test(name, run) {
  try {
    register(name, run)
  } catch (error) {
    if (typeof Bun === 'undefined' || !error.message.includes('outside of the test runner')) throw error
    const result = Bun.spawnSync([process.execPath, 'test', import.meta.path], {
      stdout: 'inherit', stderr: 'inherit'
    })
    process.exit(result.exitCode)
  }
}

// Literal QOI pixels, independent of the encoder under test.
const pixels = Array.from({ length: 32 }, (_, i) => [i * 8, 255 - i * 7, i * 3])
const rgb = Buffer.from([
  ...Buffer.from('716f696600000008000000040300', 'hex'),
  ...pixels.flatMap(p => [254, ...p]), 0, 0, 0, 0, 0, 0, 0, 1
])
const rgba = Buffer.from('716f696600000002000000010400ff12345600ffabcdef800000000000000001', 'hex')
const withInfo = { resolveWithObject: true }
const dimensions = ({ width, height }) => [width, height]

test('animated WebP metadata, raw pixels and encoded output use the red first frame', async () => {
  // Lossless 2x1 red frame followed by blue.
  const webp = Buffer.from(
    'UklGRoQAAABXRUJQVlA4WAoAAAACAAAAAQAAAAAAQU5JTQYAAAD/////AABBTk1GKAAAAAAAAAAAAAEAAAAAAGQAAAJWUDhMDwAA' +
    'AC8BAAAABxD9j/4HIqL/AQBBTk1GKAAAAAAAAAAAAAEAAAAAAGQAAABWUDhMDwAAAC8BAAAABxDR//4HIqL/AQA=', 'base64')
  const red = Buffer.from('ff0000ffff0000ff', 'hex')
  assert.deepEqual(dimensions(await sharp(webp).metadata()), [2, 1])
  assert.deepEqual(await sharp(webp).raw().toBuffer(), red)
  const png = await sharp(webp).png().toBuffer()
  assert.deepEqual(await sharp(png).raw().toBuffer(), red)
})

test('default output converts Display P3 and CMYK to sRGB before stripping metadata', async () => {
  // Two Display P3 pixels with source RGB (128, 64, 32), and two red YCCK pixels.
  const p3 = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAAjWlDQ1BQMwAAeJxjYGDUYAACFgYICHJ3UoiIjFJgQAKJycUFDLQD' +
    'bEVAC4H0GSAWSYewH4DYSRD2FxC7KCTImYGBkQPIVkhHYichsRHubr7PwGC7/////7sRYl77GRg2mjMwcO1EiGlYMDAIcjMwnNhZ' +
    'kFiUCBZiBmKmtDQGhk/LGRh4IxkYhC8A9UQDAGhQI6517DcRAAAADUlEQVR4nGNocFAAIgAG5wHBU4xUgwAAAABJRU5ErkJggg==', 'base64')
  const cmyk = Buffer.from(
    '/9j/7gAOQWRvYmUAZAAAAAAC/9sAQwABAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEB' +
    'AQEBAQEBAQEBAQEB/9sAQwEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEB' +
    'AQEBAQEB/8AAFAgAAQACBAERAAIRAQMRAQQRAP/EABUAAQEAAAAAAAAAAAAAAAAAAAkK/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/E' +
    'ABUBAQEAAAAAAAAAAAAAAAAAAAkL/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAA4EAQACEQMRBAAAPwBmCsJ/6/h//9k=', 'base64')
  assert.equal((await sharp(cmyk).metadata()).space, 'cmyk')
  assert.equal((await sharp(p3).metadata()).hasProfile, true)
  for (const [input, pixel] of [[p3, '8a3b15ff'], [cmyk, 'ff0000ff']]) {
    const png = await sharp(input).png().toBuffer()
    const meta = await sharp(png).metadata()
    assert.equal(meta.space, 'srgb')
    assert.equal(meta.hasProfile, false)
    assert.deepEqual(await sharp(png).raw().toBuffer(), Buffer.from(pixel.repeat(2), 'hex'))
  }
  const retained = await sharp(p3).keepMetadata().png().toBuffer()
  assert.equal((await sharp(retained).metadata()).hasProfile, true)
  assert.deepEqual(await sharp(retained).raw().toBuffer(), await sharp(p3).raw().toBuffer())
  const qoi = await sharp(p3).keepMetadata().toFormat('qoi').toBuffer()
  assert.deepEqual(await sharp(qoi).raw().toBuffer(), await sharp(p3).raw().toBuffer())
  const jpeg = await sharp(cmyk).resize(1).jpeg().toBuffer()
  assert.equal((await sharp(jpeg).metadata()).space, 'srgb')
})

test('metadata describes the original bytes, including Uint8Array subviews', async () => {
  const larger = new Uint8Array(rgb.length + 3)
  larger.set(rgb, 1)
  assert.deepEqual(await sharp(larger.subarray(1, -2)).resize(2).metadata(), {
    format: 'qoi', width: 8, height: 4, channels: 3, space: 'srgb', hasProfile: false,
    hasAlpha: false, orientation: 1, size: rgb.length
  })
  assert.equal((await sharp(rgba).metadata()).hasAlpha, true)
  assert.equal((await sharp(await sharp(rgb).toBuffer()).metadata()).format, 'qoi')
})

test('raw RGBA is owned, row-major and independent of subsequent native calls', async () => {
  const { data, info } = await sharp(rgb).raw().toBuffer(withInfo)
  assert.ok(Buffer.isBuffer(data))
  assert.deepEqual(info, { format: 'raw', width: 8, height: 4, channels: 4, size: 128 })
  for (let i = 0; i < 10; i++) await sharp(rgba).resize(8, 4).raw().toBuffer()
  assert.deepEqual(data, Buffer.from(pixels.flatMap(p => [...p, 255])))
})

test('cover uses smartcrop with every requested kernel and position', async () => {
  for (const [i, kernel] of Object.values(sharp.kernel).entries()) {
    const position = ['attention', 'entropy', 'centre', 'center'][i % 4]
    const image = sharp(rgb).resize({ width: 3, height: 3, fit: sharp.fit.cover, position, kernel })
    const { data, info } = await image.raw().toBuffer(withInfo)
    assert.deepEqual(dimensions(info), [3, 3])
    assert.deepEqual(data, await sharp(rgb).smartcrop(3, 3, position, kernel).raw().toBuffer())
  }
})

test('aspect-preserving, stretched, padded and uncropped resize modes', async () => {
  for (const [args, expected] of [
    [[4], [4, 2]], [[null, 2], [4, 2]], [[5, 4, { fit: 'fill' }], [5, 4]],
    [[6, 6, { fit: 'inside' }], [6, 3]], [[6, 6, { fit: 'outside' }], [12, 6]]
  ]) {
    const { info } = await sharp(rgb).resize(...args).raw().toBuffer(withInfo)
    assert.deepEqual(dimensions(info), expected)
  }
  const rotated = await sharp(rgb).rotate(90).resize(6, 6, { fit: 'outside' }).raw().toBuffer(withInfo)
  assert.deepEqual(dimensions(rotated.info), [6, 12])
  const { data, info } = await sharp(rgb).resize(8, 8, { fit: 'contain', background: '#fa0' }).raw().toBuffer(withInfo)
  assert.deepEqual(dimensions(info), [8, 8])
  assert.deepEqual(data.subarray(0, 64), Buffer.from('ffaa00ff'.repeat(16), 'hex'))
  assert.deepEqual(data.subarray(64, -64), await sharp(rgb).raw().toBuffer())
})

test('resize bounds use current dimensions and respect fit, single dimensions and hints', async () => {
  const cap = { withoutEnlargement: true, fastShrinkOnLoad: false }
  const floor = { withoutReduction: true }
  for (const [args, expected] of [
    [[16, cap], [8, 4]], [[null, 2, floor], [8, 4]],
    [[{ width: 16, height: 16, ...cap }], [8, 4]], [[4, 2, floor], [8, 4]],
    [[4, cap], [4, 2]], [[null, 8, floor], [16, 8]],
    [[4, 8, { fit: 'fill', ...cap }], [4, 4]], [[4, 8, { fit: 'fill', ...floor }], [8, 8]],
    [[4, 8, { fit: 'inside', ...cap }], [4, 2]], [[4, 8, { fit: 'outside', ...cap }], [8, 4]],
    [[4, 8, { fit: 'contain', ...cap }], [4, 4]], [[4, 8, { ...cap, ...floor }], [8, 4]]
  ]) {
    const { info } = await sharp(rgb).resize(...args).raw().toBuffer(withInfo)
    assert.deepEqual(dimensions(info), expected)
  }
  const rotated = await sharp(rgb).rotate(90).resize(6, cap).raw().toBuffer(withInfo)
  assert.deepEqual(dimensions(rotated.info), [4, 8])
  const padded = await sharp(rgb).extend({ left: 2 }).resize(9, floor).png().toBuffer(withInfo)
  assert.deepEqual(dimensions(padded.info), [10, 4])
})

test('crop, flip, flop and clockwise 90 degree rotation move the expected pixels', async () => {
  const base = sharp(rgb).extract({ left: 1, top: 1, width: 2, height: 1 })
  assert.deepEqual(await base.clone().flop().flip().raw().toBuffer(), Buffer.from([...pixels[10], 255, ...pixels[9], 255]))
  const { data, info } = await base.rotate(90).raw().toBuffer(withInfo)
  assert.deepEqual(dimensions(info), [1, 2])
  assert.deepEqual(data, Buffer.from([...pixels[9], 255, ...pixels[10], 255]))
})

test('rotate() honors EXIF, and metadata flags retain, strip or normalize orientation', async () => {
  const jpeg = await sharp(rgb).jpeg().toBuffer()
  const app1 = Buffer.from('ffe1002245786966000049492a0008000000010012010300010000000600000000000000', 'hex')
  const tagged = Buffer.concat([jpeg.subarray(0, 2), app1, jpeg.subarray(2)])
  const image = sharp(tagged)
  assert.equal((await image.metadata()).orientation, 6)
  const auto = await image.clone().rotate().raw().toBuffer(withInfo)
  assert.deepEqual(dimensions(auto.info), [4, 8])
  assert.deepEqual(auto.data, await image.clone().rotate(90).raw().toBuffer())
  for (const stage of [
    image.clone().extend({ left: 2 }),
    image.clone().resize(8, 6, { fit: 'contain' }),
    image.clone().toColorspace('srgb')
  ]) {
    const rotated = await stage.clone().rotate().raw().toBuffer(withInfo)
    assert.deepEqual(rotated, await stage.clone().rotate(90).raw().toBuffer(withInfo))
    assert.equal((await sharp(await stage.clone().png().toBuffer()).metadata()).orientation, 1)
    assert.equal((await sharp(await stage.clone().keepMetadata().png().toBuffer()).metadata()).orientation, 6)
  }
  const once = await image.clone().rotate().extend({ top: 2 }).rotate().raw().toBuffer(withInfo)
  assert.deepEqual(dimensions(once.info), [4, 10])
  assert.equal((await sharp(await image.clone().jpeg().toBuffer()).metadata()).orientation, 1)
  for (const method of ['withMetadata', 'keepMetadata']) {
    const copy = image.clone()[method]().jpeg()
    assert.equal((await sharp(await copy.toBuffer()).metadata()).orientation, 6)
    assert.equal((await sharp(await copy.rotate().toBuffer()).metadata()).orientation, 1)
  }
})

test('flatten composites on the requested RGB background', async () => {
  const { data, info } = await sharp(rgba).flatten({ background: { r: 255, g: 0, b: 51 } }).raw().toBuffer(withInfo)
  assert.deepEqual(dimensions(info), [2, 1])
  assert.deepEqual([...data], [255, 0, 51, 255, 213, 103, 145, 255])
  const black = await sharp(rgba).flatten(true).raw().toBuffer()
  assert.deepEqual([...black.subarray(0, 4)], [0, 0, 0, 255])
})

test('extend preserves interior alpha, supports Heme border modes and composes with trim', async () => {
  const padded = sharp(rgba).extend({ left: 1, top: 1, bottom: 1, right: 1, background: '#1234' })
  const png = await padded.clone().png().toBuffer()
  const { data, info } = await sharp(png).raw().toBuffer(withInfo)
  assert.deepEqual(dimensions(info), [4, 3])
  assert.deepEqual([...data.subarray(0, 4)], [17, 34, 51, 68])
  assert.deepEqual([...data.subarray(20, 28)], [18, 52, 86, 0, 171, 205, 239, 128])
  assert.deepEqual(await padded.trim({ threshold: 5 }).raw().toBuffer(), await sharp(rgba).raw().toBuffer())
  for (const extendWith of ['copy', 'repeat', 'mirror']) {
    const output = await sharp(rgb).extend({ right: 2, top: 1, extendWith }).raw().toBuffer(withInfo)
    assert.deepEqual(dimensions(output.info), [10, 5])
  }
})

test('filters, Lab sharpening, grayscale aliases and colour spaces', async () => {
  const base = sharp(rgb)
  const blurred = await base.clone().blur().raw().toBuffer()
  assert.deepEqual(blurred, await base.clone().blur(true).raw().toBuffer())
  assert.notDeepEqual(blurred, await base.clone().raw().toBuffer())
  for (const value of [undefined, 1.1, { sigma: 1.2 }, { sigma: 1, lab: false }]) {
    const data = await base.clone().blur(0.8).sharpen(value).gamma(2).modulate({ brightness: 1.5, saturation: 0.8, hue: 45 })
      .normalize().negate().grayscale().raw().toBuffer()
    assert.equal(data.length, 128)
    assert.equal(data[0], data[1])
    assert.equal(data[1], data[2])
  }
  const grey = await base.clone().greyscale().raw().toBuffer()
  assert.deepEqual(grey, await base.clone().toColorspace('b-w').raw().toBuffer())
  const binary = await base.clone().normalise().threshold(100).toColorspace('srgb').raw().toBuffer()
  assert.ok(binary.every(v => v === 0 || v === 255))
  const png = await base.clone().grayscale().toColourspace('srgb').png().toBuffer()
  assert.equal((await sharp(png).metadata()).space, 'srgb')
})

test('all encoders produce decodable images and accurate info', async () => {
  const formats = {
    jpeg: { quality: 86, trellisQuantisation: true, progressive: true, overshootDeringing: true, chromaSubsampling: '4:4:4' },
    png: { palette: true }, webp: { quality: 80, lossless: true },
    avif: { quality: 70, lossless: false }, jxl: { quality: 90, lossless: true }, tiff: { quality: 80 }, gif: {}
  }
  for (const [format, options] of Object.entries(formats)) {
    const { data, info } = await sharp(rgb)[format](options).toBuffer(withInfo)
    const meta = await sharp(data).metadata()
    assert.equal(meta.format, format)
    assert.deepEqual(info, { format, width: 8, height: 4, channels: meta.channels, size: data.length })
    if (format === 'png') assert.equal(data[25], 3)
    if (format === 'jpeg') {
      const sof = data.indexOf(Buffer.from([255, 194]))
      assert.ok(sof > 0)
      assert.equal(data[sof + 11], 0x11)
    }
  }
})

test('palette limits, both spellings, and PNG compression preserve valid rows', async () => {
  for (const [key, colours] of [['colors', 2], ['colours', 8]]) {
    const png = await sharp(rgb).toFormat('png', { [key]: colours, compressionLevel: 9 }).toBuffer()
    assert.equal(png[25], 3)
    assert.equal(png.readUInt32BE(png.indexOf('PLTE') - 4), colours * 3)
    assert.deepEqual(dimensions(await sharp(png).metadata()), [8, 4])
  }
  const png = await sharp(rgb).png({ compressionLevel: 0 }).toBuffer()
  assert.deepEqual(await sharp(png).raw().toBuffer(), await sharp(rgb).raw().toBuffer())
})

test('clones, pending terminals and mutable options have independent state', async () => {
  const opts = { width: 4, height: 4, fit: 'contain', background: { r: 10, g: 20, b: 30 } }
  const base = sharp(rgb).resize(opts).toFormat('jpg')
  const copy = base.clone()
  const first = base.toBuffer(withInfo)
  opts.background.r = 90
  const second = base.flip().resize(2).png().toBuffer(withInfo)
  const third = copy.raw().toBuffer(withInfo)
  const [a, b, c] = await Promise.all([first, second, third])
  assert.deepEqual([a.info.format, b.info.format, c.info.format], ['jpeg', 'png', 'raw'])
  assert.deepEqual([a.info.width, b.info.width, c.info.width], [4, 2, 4])
  assert.deepEqual([...c.data.subarray(0, 4)], [10, 20, 30, 255])
})

test('paths are lazy, file format is inferred and atomic writes clean up on failure', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'heme-sharp-'))
  try {
    const source = join(dir, 'source.qoi')
    const dest = join(dir, 'out.webp')
    const image = sharp(source).resize(4)
    await assert.rejects(image.metadata(), /ENOENT/)
    await writeFile(source, rgb)
    await writeFile(dest, 'old content')
    const info = await image.toFile(dest)
    const bytes = await readFile(dest)
    assert.equal(info.size, bytes.length)
    assert.equal(info.format, 'webp')
    assert.deepEqual(dimensions(await sharp(bytes).metadata()), [4, 2])
    await assert.rejects(image.toFile(source), /differ/)
    await assert.rejects(sharp(Buffer.from('bad')).toFile(dest), /magic/)
    assert.deepEqual(await readFile(dest), bytes)
    const blocked = join(dir, 'dir.png')
    await mkdir(blocked)
    await assert.rejects(image.toFile(blocked))
    assert.deepEqual((await readdir(dir)).sort(), ['dir.png', 'out.webp', 'source.qoi'])
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('backend injection exposes exact operations and flags without changing global state', async () => {
  const calls = []
  const backend = {
    transcode(...args) {
      calls.push(args.slice(1))
      return { data: rgb, width: 8, height: 4 }
    }
  }
  const image = sharp(rgb, { backend }).rotate().resize(2, 2, { position: 'attention', kernel: 'cubic' })
    .sharpen({ sigma: 2 }).jpeg({ quality: 72, progressive: true, trellisQuantisation: true, overshootDeringing: true })
  await image.toBuffer()
  await image.clone().keepMetadata().webp({ lossless: true }).toBuffer()
  const ops = 'orient,smartcrop:2x2:attention:bicubic,sharpen_lab:2:1:0'
  assert.deepEqual(calls, [[ops, 'jpeg', 72, 58], [ops, 'webp', 85, 1]])
})

test('invalid options throw synchronously and native failures reject with diagnostics', async () => {
  assert.throws(() => sharp(null), TypeError)
  assert.throws(() => sharp(rgb).resize(0, 2), RangeError)
  assert.throws(() => sharp(rgb).resize({ width: 1, kernel: 'bad' }), /kernel/)
  assert.throws(() => sharp(rgb).resize(1, { withoutEnlargement: 1 }), /withoutEnlargement/)
  assert.throws(() => sharp(rgb).resize(1, { withoutReduction: 'true' }), /withoutReduction/)
  assert.throws(() => sharp(rgb).jpeg({ quality: 101 }), RangeError)
  assert.throws(() => sharp(rgb).png({ palette: 1 }), TypeError)
  assert.throws(() => sharp(rgb).rotate('90,flip'), RangeError)
  assert.throws(() => sharp(rgb).flatten({ background: '#fff,negate' }), /colour/)
  await assert.rejects(sharp(Buffer.from('bad')).metadata(), /magic/)
  await assert.rejects(sharp(Buffer.alloc(0)).raw().toBuffer(), /magic/)
  await assert.rejects(sharp(rgb).extract({ left: 8, top: 0, width: 1, height: 1 }).jpeg().toBuffer(), /rect/i)
})
