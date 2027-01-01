import { createRequire } from 'node:module'

const native = createRequire(import.meta.url)('./build/Release/heme.node')
const flags = ['lossless', 'progressive', 'palette', 'trellis', 'deringing', 'stripMetadata', 'strictColor']

function inputBuffer(input) {
  if (!Buffer.isBuffer(input)) throw new TypeError('expected a Buffer')
  return input
}

export async function probe(input) {
  const { data } = await native.run(inputBuffer(input))
  return JSON.parse(data.toString('utf8'))
}

export class HemeImage {
  #input
  #ops = []
  #format = 'png'
  #quality = 85
  #flags = 0

  constructor(input) {
    this.#input = inputBuffer(input)
  }

  probe() { return probe(this.#input) }

  resize(width, height = 0, fit = 'fit') {
    return this.operation(`resize:${width}x${height}:${fit}`)
  }

  smartcrop(width, height, mode = 'attention') {
    return this.operation(`smartcrop:${width}x${height}:${mode}`)
  }

  sharpen(sigma = 1, amount = 1, threshold = 0) {
    return this.operation(`sharpen:${sigma}:${amount}:${threshold}`)
  }

  sharpenLab(sigma = 1, amount = 1, threshold = 0) {
    return this.operation(`sharpen_lab:${sigma}:${amount}:${threshold}`)
  }

  operation(spec) {
    if (typeof spec !== 'string') throw new TypeError('expected an operation string')
    this.#ops.push(spec)
    return this
  }

  toFormat(format, options = {}) {
    if (typeof format !== 'string') throw new TypeError('expected a format string')
    const { quality = 85 } = options
    if (!Number.isInteger(quality) || quality < 1 || quality > 100) {
      throw new RangeError('quality must be an integer in 1..100')
    }
    let mask = 0
    for (const [key, value] of Object.entries(options)) {
      if (key === 'quality') continue
      const bit = flags.indexOf(key)
      if (bit === -1 || typeof value !== 'boolean') {
        throw new TypeError(`invalid encoder option ${key}`)
      }
      if (value) mask |= 1 << bit
    }
    this.#format = format
    this.#quality = quality
    this.#flags = mask
    return this
  }

  png(options) { return this.toFormat('png', options) }
  jpeg(options) { return this.toFormat('jpeg', options) }
  webp(options) { return this.toFormat('webp', options) }
  avif(options) { return this.toFormat('avif', options) }
  jxl(options) { return this.toFormat('jxl', options) }
  gif(options) { return this.toFormat('gif', options) }
  tiff(options) { return this.toFormat('tiff', options) }
  qoi(options) { return this.toFormat('qoi', options) }
  bmp(options) { return this.toFormat('bmp', options) }

  async toRawRgba(options = {}) {
    const strictColor = Boolean(options && options.strictColor)
    if (strictColor) return native.run(this.#input, Buffer.from(this.#ops.join(',')), 64)
    return native.run(this.#input, Buffer.from(this.#ops.join(',')))
  }

  async toBuffer() {
    const output = await native.run(this.#input, Buffer.from(this.#ops.join(',')),
      Buffer.from(this.#format), this.#quality, this.#flags)
    return output.data
  }
}

export default function heme(input) {
  return new HemeImage(input)
}
