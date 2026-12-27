import test from 'node:test'
import assert from 'node:assert/strict'
import heme, { probe } from './index.mjs'

const input = Buffer.from('716f696600000008000000080300fe123456fdc00000000000000001', 'hex')

test('probe and render raw sRGB pixels', async () => {
  assert.deepEqual(await heme(input).probe(), {
    format: 'qoi', width: 8, height: 8, channels: 3, color_space: 'srgb', orientation: 1, icc: false
  })
  const raw = await heme(input).resize(4).toRawRgba()
  assert.equal(raw.width, 4)
  assert.equal(raw.height, 4)
  assert.deepEqual(raw.data, Buffer.from('123456ff'.repeat(16), 'hex'))
})

test('compose operations and encode on a worker', async () => {
  const buf = await heme(input).resize(32, 24).smartcrop(10, 8, 'entropy')
    .sharpen().sharpenLab().webp({ quality: 85, lossless: true }).toBuffer()
  const meta = await probe(buf)
  assert.equal(meta.width, 10)
  assert.equal(meta.height, 8)
  assert.equal(meta.format, 'webp')
})

test('parallel encoding takes a snapshot before returning', async () => {
  const mutable = Buffer.from(input)
  const image = heme(mutable)
  const formats = {
    png: { palette: true }, jpeg: { progressive: true, trellis: true, deringing: true },
    avif: { stripMetadata: true }, jxl: { lossless: true }, gif: {}, tiff: {}, bmp: {}, qoi: {}
  }
  const outputs = Object.entries(formats).map(([fmt, options]) => image[fmt](options).toBuffer())
  mutable.fill(0)
  const buffers = await Promise.all(outputs)
  for (const [i, buf] of buffers.entries()) {
    assert.equal((await probe(buf)).format, Object.keys(formats)[i])
  }
  assert.equal(buffers[0][25], 3) // indexed PNG
  assert.ok(buffers[1].includes(Buffer.from([0xff, 0xc2]))) // progressive JPEG SOF2
})

test('errors reach the caller', async () => {
  assert.throws(() => heme('bad'), TypeError)
  assert.throws(() => heme(input).png({ quality: 257 }), RangeError)
  assert.throws(() => heme(input).png({ palette: 42 }), TypeError)
  await assert.rejects(probe(Buffer.from('bad')), /magic/)
  await assert.rejects(heme(input).resize(0, 0).toRawRgba(), /resize/)
  await assert.rejects(heme(input).toFormat('unknown').toBuffer(), /format/)
})
