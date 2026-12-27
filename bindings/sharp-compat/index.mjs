import { randomUUID } from 'node:crypto'
import { open, readFile, rename, unlink } from 'node:fs/promises'
import { dirname, extname, join, resolve } from 'node:path'
import { getBackend } from './backend.mjs'
import { color, encoder, extend, integer, number, resize, run } from './pipeline.mjs'

async function writeAtomic(path, data) {
  const temp = join(dirname(path), `.heme-${randomUUID()}.tmp`)
  const file = await open(temp, 'wx')
  try {
    try {
      await file.writeFile(data)
    } finally {
      await file.close()
    }
    await rename(temp, path)
  } catch (error) {
    await unlink(temp).catch(() => {})
    throw error
  }
}

function sigma(value) {
  return number(value === true ? 1 : value, 'sigma', 0.000001, 1000)
}

export class Sharp {
  #input
  #backend
  #steps = []
  #output
  #keep = false

  constructor(input, { backend } = {}) {
    if (typeof input === 'string' && input.length) this.#input = input
    else if (input instanceof Uint8Array) this.#input = Buffer.from(input)
    else throw new TypeError('expected a Buffer, Uint8Array or file path')
    this.#backend = backend
  }

  #read() {
    return typeof this.#input === 'string' ? readFile(this.#input) : this.#input
  }

  async metadata() {
    const backend = this.#backend ?? await getBackend()
    const input = await this.#read()
    const { format, width, height, channels, color_space, icc, orientation } = await backend.probe(input)
    const space = color_space.startsWith('gray-') ? 'b-w' : color_space
    const hasAlpha = channels === 2 || (channels === 4 && space !== 'cmyk')
    return { format, width, height, channels, space, hasProfile: icc, hasAlpha, orientation, size: input.length }
  }

  clone() {
    const copy = new Sharp(this.#input, { backend: this.#backend })
    copy.#steps = structuredClone(this.#steps)
    copy.#output = this.#output && { ...this.#output }
    copy.#keep = this.#keep
    return copy
  }

  #add(step) {
    this.#steps.push(step)
    return this
  }

  resize(width, height, options) { return this.#add(resize(width, height, options)) }
  smartcrop(width, height, position = 'attention', kernel) {
    return this.resize(width, height, { fit: 'cover', position, kernel })
  }

  extract({ left, top, width, height }) {
    const x = integer(left, 'left')
    const y = integer(top, 'top')
    const w = integer(width, 'width', 1)
    const h = integer(height, 'height', 1)
    return this.#add(`crop:${x},${y},${w},${h}`)
  }

  rotate(angle) { return this.#add(angle === undefined ? 'orient' : `rotate:${number(angle, 'angle')}`) }
  flip(enabled = true) { return enabled ? this.#add('flip') : this }
  flop(enabled = true) { return enabled ? this.#add('flop') : this }
  extend(options) { return this.#add(extend(options)) }
  trim({ threshold = 10 } = {}) { return this.#add(`trim:${number(threshold, 'threshold', 0, 255) / 255}`) }

  flatten(options = true) {
    if (options === false) return this
    return this.#add(`flatten:#${color(options.background).slice(0, 6)}`)
  }

  blur(value = true) { return value === false ? this : this.#add(`blur:${sigma(value)}`) }

  sharpen(value = true) {
    if (value === false) return this
    if (typeof value !== 'object') return this.#add(`sharpen:${sigma(value)}`)
    const { sigma: spread = 1, amount = 1, threshold = 0, lab = true } = value
    const name = lab ? 'sharpen_lab' : 'sharpen'
    return this.#add(`${name}:${sigma(spread)}:${number(amount, 'amount', 0)}:${number(threshold, 'threshold', 0)}`)
  }

  gamma(g = 2.2) { return this.#add(`gamma:${number(g, 'gamma', Number.MIN_VALUE)}`) }
  modulate({ brightness = 1, saturation = 1, hue = 0 } = {}) {
    const b = number(brightness, 'brightness', 0)
    const s = number(saturation, 'saturation', 0)
    return this.#add(`modulate:${b},${s},${number(hue, 'hue')}`)
  }

  grayscale(enabled = true) { return enabled ? this.#add('grayscale') : this }
  greyscale(enabled) { return this.grayscale(enabled) }
  negate(enabled = true) { return enabled ? this.#add('negate') : this }
  normalize() { return this.#add('normalize') }
  normalise() { return this.normalize() }
  threshold(t = 128) {
    const cutoff = integer(t, 'threshold', 0, 255) / 255
    return this.grayscale().#add(`threshold:${cutoff}`)
  }
  toColorspace(space) {
    if (space === 'b-w') return this.grayscale()
    if (space === 'srgb') return this.#add({ kind: 'srgb' })
    throw new TypeError(`unsupported colour space: ${space}`)
  }
  toColourspace(space) { return this.toColorspace(space) }

  toFormat(format, options) {
    this.#output = encoder(format, options)
    return this
  }

  jpeg(options) { return this.toFormat('jpeg', options) }
  png(options) { return this.toFormat('png', options) }
  webp(options) { return this.toFormat('webp', options) }
  avif(options) { return this.toFormat('avif', options) }
  jxl(options) { return this.toFormat('jxl', options) }
  tiff(options) { return this.toFormat('tiff', options) }
  gif() { return this.toFormat('gif') }
  raw() { return this.toFormat('raw') }
  keepMetadata() {
    this.#keep = true
    return this
  }
  withMetadata() { return this.keepMetadata() }

  async #render(output, needInfo) {
    // Snapshot before the first await, including for lazy paths and Bun imports.
    const steps = this.#steps.slice()
    const keep = this.#keep
    const backend = this.#backend ?? await getBackend()
    return run(backend, await this.#read(), steps, output, keep, needInfo)
  }

  toBuffer({ resolveWithObject = false } = {}) {
    return this.#render(this.#output, resolveWithObject)
  }

  async toFile(path) {
    if (typeof path !== 'string' || !path) throw new TypeError('expected an output path')
    if (typeof this.#input === 'string' && resolve(this.#input) === resolve(path)) {
      throw new Error('input and output paths must differ')
    }
    const { data, info } = await this.#render(this.#output ?? encoder(extname(path)), true)
    await writeAtomic(path, data)
    return info
  }
}

export default function sharp(input, options) {
  return new Sharp(input, options)
}

function constants(...keys) {
  return Object.freeze(Object.fromEntries(keys.map(key => [key, key])))
}

sharp.fit = constants('cover', 'contain', 'fill', 'inside', 'outside')
sharp.strategy = constants('attention', 'entropy')
sharp.position = constants('centre', 'center')
sharp.kernel = constants('lanczos3', 'lanczos2', 'mitchell', 'cubic', 'linear', 'nearest')
