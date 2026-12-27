// Helpers for options absent from ABI v1. Only parse PNGs just encoded by Heme.
import * as zlib from 'node:zlib'
import { promisify } from 'node:util'

const deflate = promisify(zlib.deflate)
const inflate = promisify(zlib.inflate)
const signature = Buffer.from('89504e470d0a1a0a', 'hex')

// node:zlib gained crc32 in Node 20.15 and 22.2.
const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = (n >>> 1) ^ (n & 1 ? 0xedb88320 : 0)
  return n
})

function checksum(bytes) {
  if (zlib.crc32) return zlib.crc32(bytes)
  let crc = 0xffffffff
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 255] ^ (crc >>> 8)
  return ~crc >>> 0
}

function chunk(type, bytes) {
  const result = Buffer.allocUnsafe(bytes.length + 12)
  result.writeUInt32BE(bytes.length)
  result.write(type, 4, 4, 'ascii')
  bytes.copy(result, 8)
  result.writeUInt32BE(checksum(result.subarray(4, -4)), result.length - 4)
  return result
}

function chunks(png) {
  const parts = []
  for (let i = 8; i < png.length;) {
    const end = i + png.readUInt32BE(i) + 12
    parts.push({
      type: png.toString('ascii', i + 4, i + 8),
      bytes: png.subarray(i + 8, end - 4),
      original: png.subarray(i, end)
    })
    i = end
  }
  return parts
}

// A lossless intermediate for returning straight sRGB RGBA8 to heme_transcode.
// The pixels have already been colour-managed, so don't attach a source ICC.
export async function rgbaPng({ data, width, height }, metadata) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 6
  const stride = width * 4
  const rows = Buffer.allocUnsafe((stride + 1) * height)
  for (let y = 0; y < height; y++) {
    const offset = y * (stride + 1)
    rows[offset] = 0
    data.copy(rows, offset + 1, y * stride, (y + 1) * stride)
  }
  const exif = metadata && chunks(metadata).find(part => part.type === 'eXIf')
  return Buffer.concat([
    signature, chunk('IHDR', header), ...(exif ? [exif.original] : []),
    chunk('IDAT', await deflate(rows, { level: 0 })), chunk('IEND', Buffer.alloc(0))
  ])
}

// Heme's indexed encoder emits up to 256 entries. Merge the nearest pairs
// in premultiplied RGBA and remap the packed indices once, preserving depth.
function reducePalette(rows, parts, limit) {
  const find = type => parts.find(part => part.type === type)
  const header = find('IHDR').bytes
  const width = header.readUInt32BE()
  const depth = header[8]
  const palette = find('PLTE')
  const alpha = find('tRNS')
  const colors = Array.from({ length: palette.bytes.length / 3 }, (_, i) => {
    const a = (alpha?.bytes[i] ?? 255) / 255
    const [r, g, b] = palette.bytes.subarray(i * 3, i * 3 + 3)
    return { values: [r * a, g * a, b * a, 255 * a], indices: [i] }
  })
  while (colors.length > limit) {
    let best = Infinity, left, right
    for (let i = 0; i < colors.length; i++) {
      for (let j = 0; j < i; j++) {
        let distance = 0
        for (let k = 0; k < 4; k++) distance += (colors[i].values[k] - colors[j].values[k]) ** 2
        if (distance < best) {
          best = distance
          left = colors[j]
          right = i
        }
      }
    }
    const [other] = colors.splice(right, 1)
    const weight = other.indices.length / (other.indices.length + left.indices.length)
    left.values = left.values.map((v, k) => v + (other.values[k] - v) * weight)
    left.indices.push(...other.indices)
  }

  const map = new Uint8Array(1 << depth)
  const rgb = Buffer.alloc(limit * 3)
  const opacity = Buffer.alloc(limit)
  colors.forEach(({ values, indices }, i) => {
    for (const index of indices) map[index] = i
    opacity[i] = Math.round(values[3])
    if (values[3]) {
      for (let k = 0; k < 3; k++) rgb[i * 3 + k] = Math.round(values[k] * 255 / values[3])
    }
  })
  palette.original = chunk('PLTE', rgb)
  if (alpha) alpha.original = chunk('tRNS', opacity)
  const stride = 1 + Math.ceil(width * depth / 8)
  const mask = map.length - 1
  for (let y = 0; y < rows.length; y += stride) {
    if (rows[y] !== 0) throw new Error('expected unfiltered Heme palette rows')
    for (let bit = 0; bit < width * depth; bit += depth) {
      const index = y + 1 + (bit >>> 3)
      const shift = 8 - depth - (bit & 7)
      const value = map[(rows[index] >>> shift) & mask]
      rows[index] = (rows[index] & ~(mask << shift)) | (value << shift)
    }
  }
}

export async function pngOptions(png, { compressionLevel, colours }) {
  if (compressionLevel === undefined && colours === undefined) return png
  const parts = chunks(png)
  const palette = parts.find(part => part.type === 'PLTE')
  const reduce = palette && palette.bytes.length > colours * 3
  if (!reduce && compressionLevel === undefined) return png
  const data = parts.filter(part => part.type === 'IDAT')
  const rows = await inflate(Buffer.concat(data.map(part => part.bytes)))
  if (reduce) reducePalette(rows, parts, colours)
  const compressed = await deflate(rows, { level: compressionLevel ?? 6 })
  const result = parts.filter(part => part.type !== 'IDAT' || part === data[0])
  data[0].original = chunk('IDAT', compressed)
  return Buffer.concat([signature, ...result.map(part => part.original)])
}
