import type { Buffer } from 'node:buffer'

export type Format = 'png' | 'jpg' | 'jpeg' | 'webp' | 'avif' | 'jxl' | 'gif' | 'tiff' | 'qoi' | 'bmp'
export interface Metadata {
  format: Exclude<Format, 'jpg'> | 'svg'
  width: number
  height: number
  channels: number
  color_space: string
  orientation: number
  icc: boolean
}
export interface RawRgba {
  data: Buffer
  width: number
  height: number
}
export interface EncodeOptions {
  quality?: number
  lossless?: boolean
  progressive?: boolean
  palette?: boolean
  trellis?: boolean
  deringing?: boolean
  stripMetadata?: boolean
  strictColor?: boolean
}

export function probe(input: Buffer): Promise<Metadata>
export default function heme(input: Buffer): HemeImage

export class HemeImage {
  constructor(input: Buffer)
  probe(): Promise<Metadata>
  resize(width: number, height?: number, fit?: 'fit' | 'contain' | 'cover' | 'fill' | 'force'): this
  smartcrop(width: number, height: number, mode?: 'attention' | 'entropy' | 'centre' | 'center'): this
  sharpen(sigma?: number, amount?: number, threshold?: number): this
  sharpenLab(sigma?: number, amount?: number, threshold?: number): this
  operation(spec: string): this
  toFormat(format: Format, options?: EncodeOptions): this
  png(options?: EncodeOptions): this
  jpeg(options?: EncodeOptions): this
  webp(options?: EncodeOptions): this
  avif(options?: EncodeOptions): this
  jxl(options?: EncodeOptions): this
  gif(options?: EncodeOptions): this
  tiff(options?: EncodeOptions): this
  qoi(options?: EncodeOptions): this
  bmp(options?: EncodeOptions): this
  toRawRgba(options?: { strictColor?: boolean }): Promise<RawRgba>
  toBuffer(): Promise<Buffer>
}
