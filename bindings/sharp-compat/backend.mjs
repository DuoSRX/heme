import { createRequire } from 'node:module'
import { resolve } from 'node:path'

function nodeBackend() {
  const path = process.env.HEME_NODE_ADDON
  const require = createRequire(import.meta.url)
  let addon
  try {
    addon = require(path ? resolve(path) : '../node/build/Release/heme.node')
  } catch (cause) {
    throw new Error(`Cannot load the Heme Node-API addon. Set HEME_NODE_ADDON to heme.node. ${cause.message}`, { cause })
  }
  return {
    async probe(input) {
      const { data } = await addon.run(input)
      return JSON.parse(data.toString('utf8'))
    },
    renderRgba: (input, ops) => addon.run(input, Buffer.from(ops)),
    transcode: (input, ops, format, quality, flags) =>
      addon.run(input, Buffer.from(ops), Buffer.from(format), quality, flags)
  }
}

async function bunBackend() {
  const { dlopen, cc, toBuffer } = await import('bun:ffi')
  const name = { darwin: 'libheme.dylib', win32: 'heme.dll' }[process.platform] ?? 'libheme.so'
  const lib = dlopen(process.env.HEME_LIB_PATH || name, {
    heme_abi_version: { returns: 'u32' },
    heme_buffer_free: { args: ['ptr'] },
    // Resolve the addresses only. These three return heme_buffer by value.
    heme_probe: {}, heme_render_rgba: {}, heme_transcode: {}
  })
  const api = lib.symbols
  if (api.heme_abi_version() !== 1) {
    lib.close()
    throw new Error('expected libheme ABI v1')
  }
  // Older Bun releases expose a JSC wrapper instead of a native function
  // address. Never pass those values to the C calling convention.
  const functions = [api.heme_probe, api.heme_render_rgba, api.heme_transcode]
  if (functions.some(fn => !Number.isSafeInteger(fn.ptr) || fn.ptr <= 0)) {
    lib.close()
    throw new Error('Bun must expose native FFI function pointers. Upgrade to Bun 1.4.5 or newer.')
  }
  const args = ['buffer', 'ptr', 'buffer', 'usize']
  let bridge
  try {
    bridge = cc({
      source: new URL('./bun.c', import.meta.url),
      symbols: {
        probe: { args },
        render: { args: [...args, 'buffer', 'usize'] },
        transcode: { args: [...args, 'buffer', 'usize', 'buffer', 'usize', 'u8', 'u32'] }
      }
    })
  } catch (error) {
    lib.close()
    throw error
  }

  function call(fn, symbol, ...args) {
    const out = Buffer.alloc(32)
    fn(out, symbol.ptr, ...args)
    const ptr = Number(out.readBigUInt64LE(0))
    try {
      const status = out.readInt32LE(24)
      if (status === 0) throw new Error('libheme runtime trap')
      if (!ptr || status === -2) throw new Error('allocation failed')
      const bytes = toBuffer(ptr, 0, Number(out.readBigUInt64LE(8)))
      if (status !== 1) throw new Error(bytes.toString('utf8'))
      return { data: Buffer.from(bytes), width: out.readUInt32LE(16), height: out.readUInt32LE(20) }
    } finally {
      if (ptr) lib.symbols.heme_buffer_free(ptr)
    }
  }

  return {
    probe(input) {
      const { data } = call(bridge.symbols.probe, api.heme_probe, input, input.length)
      return JSON.parse(data.toString('utf8'))
    },
    renderRgba(input, ops) {
      const spec = Buffer.from(ops)
      return call(bridge.symbols.render, api.heme_render_rgba, input, input.length, spec, spec.length)
    },
    transcode(input, ops, format, quality, flags) {
      const spec = Buffer.from(ops)
      const fmt = Buffer.from(format)
      return call(bridge.symbols.transcode, api.heme_transcode, input, input.length,
        spec, spec.length, fmt, fmt.length, quality, flags)
    }
  }
}

let backend
export function getBackend() {
  return backend ??= typeof globalThis.Bun !== 'undefined' ? bunBackend() : nodeBackend()
}
