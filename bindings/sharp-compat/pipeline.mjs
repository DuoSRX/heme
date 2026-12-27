import { pngOptions, rgbaPng } from './png.mjs'

const kernels = {
  lanczos3: 'lanczos3', lanczos2: 'lanczos2', mitchell: 'mitchell',
  cubic: 'bicubic', linear: 'bilinear', nearest: 'nearest'
}
const positions = ['centre', 'center', 'attention', 'entropy']
const fits = ['cover', 'contain', 'fill', 'inside', 'outside']
const borders = { copy: 'clamp', repeat: 'wrap', mirror: 'mirror' }
const formats = ['jpeg', 'png', 'webp', 'avif', 'jxl', 'tiff', 'gif', 'qoi', 'bmp', 'ico', 'tga', 'raw']
const aliases = { jpg: 'jpeg', jpe: 'jpeg', tif: 'tiff' }
const names = {
  black: '000000', white: 'ffffff', red: 'ff0000', green: '008000', blue: '0000ff',
  yellow: 'ffff00', cyan: '00ffff', magenta: 'ff00ff', transparent: '00000000'
}

export function number(value, name, min = -Infinity, max = Infinity) {
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new RangeError(`invalid ${name}: ${value}`)
  }
  return value
}

export function integer(value, name, min = 0, max = 1_000_000) {
  if (!Number.isInteger(value)) throw new TypeError(`${name} must be an integer`)
  return number(value, name, min, max)
}

function choice(value, allowed, name) {
  if (!allowed.includes(value)) throw new TypeError(`unsupported ${name}: ${value}`)
  return value
}

export function color(value = 'black') {
  if (typeof value === 'string') {
    const key = value.trim().toLowerCase()
    let hex = Object.hasOwn(names, key) ? names[key] : key.replace(/^#/, '')
    if (/^[\da-f]{3,4}$/.test(hex)) hex = [...hex].map(c => c + c).join('')
    if (/^[\da-f]{6}([\da-f]{2})?$/.test(hex)) return hex.padEnd(8, 'f')
    const match = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)$/.exec(key)
    if (!match) throw new TypeError('invalid background colour')
    value = { r: +match[1], g: +match[2], b: +match[3], alpha: Number(match[4] ?? 1) }
  }
  const { r, g, b, alpha = 1 } = value
  const rgb = [r, g, b].map(c => integer(c, 'RGB component', 0, 255))
  return Buffer.from([...rgb, Math.round(number(alpha, 'alpha', 0, 1) * 255)]).toString('hex')
}

export function resize(width, height, options = {}) {
  if (width && typeof width === 'object') {
    options = width
    width = options.width
    height = options.height
  } else if (height && typeof height === 'object') {
    options = height
    height = options.height
  }
  const w = width == null ? 0 : integer(width, 'width', 1)
  const h = height == null ? 0 : integer(height, 'height', 1)
  if (!w && !h) throw new RangeError('resize requires a width or height')
  const fit = choice(options.fit ?? 'cover', fits, 'fit')
  const position = choice(options.position ?? 'centre', positions, 'position')
  const kernel = kernels[choice(options.kernel ?? 'lanczos3', Object.keys(kernels), 'kernel')]
  const { withoutEnlargement = false, withoutReduction = false } = options
  if (typeof withoutEnlargement !== 'boolean') throw new TypeError('withoutEnlargement must be a boolean')
  if (typeof withoutReduction !== 'boolean') throw new TypeError('withoutReduction must be a boolean')
  const background = w && h && fit === 'contain' ? color(options.background) : undefined
  const step = {
    kind: 'resize', w, h, fit: w && h ? fit : 'inside', kernel, position, background, withoutEnlargement, withoutReduction
  }
  return withoutEnlargement || withoutReduction || step.fit === 'outside' ? step : planResize(step)
}

// Bounds apply to the dimensions at this point in the chain. Keep a missing
// dimension at zero so the native resize still derives it from the aspect ratio.
function planResize({ w, h, fit, kernel, position, background, withoutEnlargement, withoutReduction }, size) {
  if (withoutEnlargement || withoutReduction) {
    const limit = (target, current) => {
      if (!target) return 0
      if ((withoutEnlargement && target > current) || (withoutReduction && target < current)) return current
      return target
    }
    w = limit(w, size.width)
    h = limit(h, size.height)
    if ((!w || w === size.width) && (!h || h === size.height)) return null
  }
  if (fit === 'outside') {
    // Heme's 'cover' crops. Scale only the axis which meets the box last.
    if (w * size.height >= h * size.width) h = 0
    else w = 0
  }
  if (fit === 'inside' || fit === 'outside') return `resize:${w}x${h}:fit:${kernel}`
  if (fit === 'fill') return `resize:${w}x${h}:force:${kernel}`
  if (fit === 'cover') return `smartcrop:${w}x${h}:${position === 'center' ? 'centre' : position}:${kernel}`
  return { kind: fit, w, h, kernel, background }
}

export function extend({ left = 0, top = 0, right = 0, bottom = 0, extendWith = 'background', background }) {
  const pad = [left, top, right, bottom].map(n => integer(n, 'padding'))
  if (extendWith === 'background') return { kind: 'extend', left, top, right, bottom, background: color(background) }
  const mode = choice(extendWith, Object.keys(borders), 'extendWith')
  return `extend:${pad.join(',')}:${borders[mode]}`
}

export function formatName(name) {
  const key = name.toLowerCase().replace(/^\./, '')
  return choice(Object.hasOwn(aliases, key) ? aliases[key] : key, formats, 'output format')
}

// Bit positions in enum heme_flags, excluding STRIP_METADATA (set at execution).
const flags = ['lossless', 'progressive', 'palette', 'trellisQuantisation', 'overshootDeringing']
export function encoder(name, options = {}) {
  const format = formatName(name)
  let quality = integer(options.quality ?? 85, 'quality', 1, 100)
  let mask = 0
  flags.forEach((key, bit) => {
    if (options[key] === undefined) return
    if (typeof options[key] !== 'boolean') throw new TypeError(`${key} must be a boolean`)
    if (options[key]) mask |= 1 << bit
  })
  if (format === 'jpeg' && options.chromaSubsampling !== undefined) {
    const sampling = choice(options.chromaSubsampling, ['4:4:4', '4:2:0'], 'chromaSubsampling')
    // ABI v1 selects sampling by quality. Use the nearest compatible quality.
    quality = sampling === '4:4:4' ? Math.max(95, quality) : Math.min(94, quality)
  }
  const result = { format, quality, mask }
  if (format === 'png') {
    const colours = options.colours ?? options.colors
    if (colours !== undefined) {
      result.colours = integer(colours, 'colours', 2, 256)
      result.mask |= 4
    }
    if (options.compressionLevel !== undefined) {
      result.compressionLevel = integer(options.compressionLevel, 'compressionLevel', 0, 9)
    }
  }
  return result
}

function pad(frame, step) {
  const { data, width, height } = frame
  const w = step.w ?? width + step.left + step.right
  const h = step.h ?? height + step.top + step.bottom
  if (w === width && h === height) return frame
  if (w > 1_000_000 || h > 1_000_000 || w * h > 268_435_456) throw new RangeError('extended image too large')
  const x = step.left ?? Math.floor((w - width) / 2)
  const y = step.top ?? Math.floor((h - height) / 2)
  const padded = Buffer.alloc(w * h * 4, Buffer.from(step.background, 'hex'))
  for (let row = 0; row < height; row++) {
    data.copy(padded, ((y + row) * w + x) * 4, row * width * 4, (row + 1) * width * 4)
  }
  return { data: padded, width: w, height: h }
}

// Keep ordinary pipelines in one native call. Only materialize a stage when
// ABI v1 cannot express the operation (coloured padding or explicit sRGB).
export async function run(backend, input, steps, output, keep, needInfo) {
  let source = output ? undefined : await backend.probe(input)
  const format = output?.format ?? (formats.includes(source.format) && source.format !== 'raw' ? source.format : 'png')
  const raw = format === 'raw'
  const ops = []
  for (const queued of steps) {
    let step = queued
    if (step.kind === 'resize') {
      const size = ops.length ? await backend.renderRgba(input, ops.join(',')) : source ?? await backend.probe(input)
      step = planResize(step, size)
      if (!step) continue
    }
    if (typeof step === 'string') {
      ops.push(step)
    } else {
      if (step.kind === 'contain') ops.push(`resize:${step.w}x${step.h}:fit:${step.kernel}`)
      const spec = ops.join(',')
      let frame = await backend.renderRgba(input, spec)
      if (step.kind !== 'srgb') frame = pad(frame, step)
      if (raw && queued === steps.at(-1)) return result(frame, 'raw', 4, needInfo)
      // A later rotate() still needs the current EXIF orientation.
      const metadata = (await backend.transcode(input, spec, 'png', 85, 0)).data
      input = await rgbaPng(frame, metadata)
      source = { width: frame.width, height: frame.height }
      ops.length = 0
    }
  }
  const spec = ops.join(',')
  if (raw) return result(await backend.renderRgba(input, spec), format, 4, needInfo)
  // libheme converts profiled pixels to sRGB before stripping metadata.
  const flags = (output?.mask ?? 0) | (keep ? 0 : 32)
  const encoded = await backend.transcode(input, spec, format, output?.quality ?? 85, flags)
  if (format === 'png' && output) encoded.data = await pngOptions(encoded.data, output)
  // Channel counts can change during encoding, especially for palette and
  // grayscale output. Avoid the extra probe for a plain toBuffer() call.
  const channels = needInfo ? (await backend.probe(encoded.data)).channels : undefined
  return result(encoded, format, channels, needInfo)
}

function result({ data, width, height }, format, channels, needInfo) {
  return needInfo ? { data, info: { format, width, height, channels, size: data.length } } : data
}
