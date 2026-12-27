import type { Buffer } from 'node:buffer'

export type Input = Buffer | Uint8Array | string
export type OutputFormat = 'jpeg' | 'png' | 'webp' | 'avif' | 'jxl' | 'tiff' | 'gif' | 'raw'
  | 'qoi' | 'bmp' | 'ico' | 'tga'
export type Format = OutputFormat | 'jpg' | 'jpe' | 'tif'
export type InputFormat = OutputFormat | 'svg' | 'heic' | 'psd'
export type Fit = 'cover' | 'contain' | 'inside' | 'outside' | 'fill'
export type Position = 'centre' | 'center' | 'attention' | 'entropy'
export type Kernel = 'lanczos3' | 'lanczos2' | 'mitchell' | 'cubic' | 'linear' | 'nearest'
export type Colourspace = 'srgb' | 'b-w'
export type Colorspace = Colourspace
export interface RGBA { r: number; g: number; b: number; alpha?: number }
export type Colour = string | RGBA
export type Color = Colour

export interface Metadata {
  format: InputFormat
  width: number
  height: number
  channels: number
  space: string
  hasProfile: boolean
  hasAlpha: boolean
  orientation: number
  size: number
}

export interface OutputInfo {
  format: OutputFormat
  width: number
  height: number
  channels: number
  size: number
}

export interface BufferResult { data: Buffer; info: OutputInfo }
export interface ToBufferOptions { resolveWithObject?: boolean }

export interface HemeMetadata {
  format: InputFormat
  width: number
  height: number
  channels: number
  color_space: string
  orientation: number
  icc: boolean
}

export interface HemeResult { data: Buffer; width: number; height: number }
type MaybePromise<T> = T | Promise<T>
export interface Backend {
  probe(input: Buffer): MaybePromise<HemeMetadata>
  renderRgba(input: Buffer, ops: string): MaybePromise<HemeResult>
  transcode(input: Buffer, ops: string, format: Exclude<OutputFormat, 'raw'>,
    quality: number, flags: number): MaybePromise<HemeResult>
}

export interface SharpOptions { backend?: Backend }
export interface ResizeOptions {
  width?: number | null
  height?: number | null
  fit?: Fit
  position?: Position
  kernel?: Kernel
  background?: Colour
  withoutEnlargement?: boolean
  withoutReduction?: boolean
  /** Accepted for compatibility. Heme selects JPEG shrink-on-load automatically. */
  fastShrinkOnLoad?: boolean
}
export interface Region { left: number; top: number; width: number; height: number }
export interface ExtendOptions {
  top?: number
  bottom?: number
  left?: number
  right?: number
  background?: Colour
  extendWith?: 'background' | 'copy' | 'repeat' | 'mirror'
}
export interface TrimOptions { threshold?: number }
export interface FlattenOptions { background?: Colour }
export interface SharpenOptions {
  sigma?: number
  amount?: number
  threshold?: number
  /** Object form defaults to Lab lightness sharpening. */
  lab?: boolean
}
export interface ModulateOptions { brightness?: number; saturation?: number; hue?: number }

export interface JpegOptions {
  quality?: number
  progressive?: boolean
  trellisQuantisation?: boolean
  overshootDeringing?: boolean
  /** ABI v1 selects 4:4:4 at quality >= 95 and 4:2:0 below it. */
  chromaSubsampling?: '4:4:4' | '4:2:0'
}
export interface PngOptions {
  compressionLevel?: number
  palette?: boolean
  colours?: number
  colors?: number
}
export interface WebpOptions { quality?: number; lossless?: boolean }
export interface AvifOptions { quality?: number; lossless?: boolean }
export interface JxlOptions { quality?: number; lossless?: boolean }
export interface TiffOptions { quality?: number }
export type FormatOptions<F extends Format> =
  F extends 'jpeg' | 'jpg' | 'jpe' ? JpegOptions :
  F extends 'png' ? PngOptions :
  F extends 'webp' ? WebpOptions :
  F extends 'avif' ? AvifOptions :
  F extends 'jxl' ? JxlOptions :
  F extends 'tiff' | 'tif' ? TiffOptions : Record<string, never>

export class Sharp {
  constructor(input: Input, options?: SharpOptions)
  metadata(): Promise<Metadata>
  clone(): Sharp
  resize(options: ResizeOptions): this
  resize(width: number | null, options: ResizeOptions): this
  resize(width?: number | null, height?: number | null, options?: ResizeOptions): this
  smartcrop(width: number, height: number, position?: Position, kernel?: Kernel): this
  extract(region: Region): this
  rotate(angle?: number): this
  flip(enabled?: boolean): this
  flop(enabled?: boolean): this
  extend(options: ExtendOptions): this
  trim(options?: TrimOptions): this
  flatten(options?: boolean | FlattenOptions): this
  blur(sigma?: number | boolean): this
  sharpen(sigmaOrOptions?: number | boolean | SharpenOptions): this
  gamma(g?: number): this
  modulate(options?: ModulateOptions): this
  grayscale(enabled?: boolean): this
  greyscale(enabled?: boolean): this
  negate(enabled?: boolean): this
  normalize(): this
  normalise(): this
  threshold(t?: number): this
  toColorspace(space: Colorspace): this
  toColourspace(space: Colourspace): this
  jpeg(options?: JpegOptions): this
  png(options?: PngOptions): this
  webp(options?: WebpOptions): this
  avif(options?: AvifOptions): this
  jxl(options?: JxlOptions): this
  tiff(options?: TiffOptions): this
  gif(): this
  toFormat<F extends Format>(format: F, options?: FormatOptions<F>): this
  /** Straight sRGB RGBA8, four bytes per pixel, row-major. */
  raw(): this
  keepMetadata(): this
  withMetadata(): this
  toBuffer(options: { resolveWithObject: true }): Promise<BufferResult>
  toBuffer(options?: { resolveWithObject?: false }): Promise<Buffer>
  toBuffer(options: ToBufferOptions): Promise<Buffer | BufferResult>
  toFile(path: string): Promise<OutputInfo>
}

type Constants<K extends string> = { readonly [P in K]: P }

declare function sharp(input: Input, options?: SharpOptions): Sharp
declare namespace sharp {
  export type {
    Input, Sharp, SharpOptions, Metadata, OutputInfo, Format, OutputFormat, Backend,
    Colour, Color, RGBA, Colourspace, Colorspace, Fit, Position, Kernel,
    ResizeOptions, Region, ExtendOptions, TrimOptions, FlattenOptions, SharpenOptions,
    ModulateOptions, JpegOptions, PngOptions, WebpOptions, AvifOptions, JxlOptions,
    TiffOptions, ToBufferOptions, BufferResult
  }
  export const fit: Constants<Fit>
  export const strategy: Constants<'attention' | 'entropy'>
  export const position: Constants<'centre' | 'center'>
  export const kernel: Constants<Kernel>
}

export default sharp
