import { expect, it } from 'vitest'
import { TINY_PNG } from './fixtures/tinyPng'
import { withPngPixelsPerMetre } from './pngDensity'

const IHDR_END = 8 + 12 + 13
const hex = (bytes: Uint8Array) => [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('')
const types = (png: Uint8Array) => {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength), found: string[] = []
  for (let offset = 8; offset < png.length; offset += 12 + view.getUint32(offset)) found.push(String.fromCharCode(...png.subarray(offset + 4, offset + 8)))
  return found
}

it('writes the pixels per metre right after IHDR, with the CRC zlib gives, and keeps every other byte', () => {
  const result = withPngPixelsPerMetre(TINY_PNG, 5906)!
  expect(types(result)).toEqual(['IHDR', 'pHYs', 'IDAT', 'IEND'])
  expect(hex(result.subarray(IHDR_END, IHDR_END + 21))).toBe('0000000970485973000017120000171201679fd252')
  expect(hex(result.subarray(0, IHDR_END)) + hex(result.subarray(IHDR_END + 21))).toBe(hex(TINY_PNG))
})

it('replaces the pHYs an encoder wrote instead of adding a second one', () => {
  const once = withPngPixelsPerMetre(TINY_PNG, 2835)!
  expect(withPngPixelsPerMetre(once, 11811)).toEqual(withPngPixelsPerMetre(TINY_PNG, 11811))
})

it('reads bytes that start inside a larger buffer', () => {
  const buffer = new Uint8Array(TINY_PNG.length + 5)
  buffer.set(TINY_PNG, 5)
  expect(withPngPixelsPerMetre(buffer.subarray(5), 5906)).toEqual(withPngPixelsPerMetre(TINY_PNG, 5906))
})

it('gives nothing for bytes that are not a PNG, or one cut before its image data', () => {
  expect(withPngPixelsPerMetre(new Uint8Array(), 5906)).toBeUndefined()
  expect(withPngPixelsPerMetre(new TextEncoder().encode('not a PNG file at all'), 5906)).toBeUndefined()
  for (const length of [8, 20, IHDR_END, IHDR_END + 6]) expect(withPngPixelsPerMetre(TINY_PNG.subarray(0, length), 5906)).toBeUndefined()
})

it('states no resolution when none is given, not even the one an encoder wrote', () => {
  const stated = withPngPixelsPerMetre(TINY_PNG, 5906)!
  expect(types(withPngPixelsPerMetre(stated, undefined)!)).toEqual(['IHDR', 'IDAT', 'IEND'])
})
