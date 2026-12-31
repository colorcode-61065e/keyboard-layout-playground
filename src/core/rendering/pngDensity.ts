/** Reads and writes PNG chunks: https://www.w3.org/TR/png-3/#5Chunk-layout */
const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
/** Length, type and CRC around the data of a chunk. */
const CHUNK_OVERHEAD = 12
const PHYS_DATA_LENGTH = 9
const UNIT_METRE = 1

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff
  for (const byte of bytes) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit += 1) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1
  }
  return (crc ^ 0xffffffff) >>> 0
}

function physChunk(pixelsPerMetre: number): Uint8Array {
  const chunk = new Uint8Array(PHYS_DATA_LENGTH + CHUNK_OVERHEAD)
  const view = new DataView(chunk.buffer)
  view.setUint32(0, PHYS_DATA_LENGTH)
  chunk.set([0x70, 0x48, 0x59, 0x73], 4) // pHYs
  view.setUint32(8, pixelsPerMetre)
  view.setUint32(12, pixelsPerMetre)
  chunk[16] = UNIT_METRE
  view.setUint32(17, crc32(chunk.subarray(4, 17)))
  return chunk
}

/**
 * The same PNG saying how many pixels make a metre, so that it is placed and printed at its real size.
 * The pHYs chunk goes right after IHDR, in place of any the encoder wrote; every other byte stays.
 * Without `pixelsPerMetre` the file says nothing about it. Undefined when the bytes are not a PNG with its header and image data.
 */
export function withPngPixelsPerMetre(png: Uint8Array, pixelsPerMetre: number | undefined): Uint8Array<ArrayBuffer> | undefined {
  if (SIGNATURE.some((byte, index) => png[index] !== byte)) return undefined
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength)
  const parts: Uint8Array[] = [png.subarray(0, SIGNATURE.length)]
  let offset = SIGNATURE.length
  for (let first = true; ; first = false) {
    if (offset + CHUNK_OVERHEAD > png.length) return undefined
    const end = offset + CHUNK_OVERHEAD + view.getUint32(offset)
    if (end > png.length) return undefined
    const type = String.fromCharCode(...png.subarray(offset + 4, offset + 8))
    if (first !== (type === 'IHDR')) return undefined
    // pHYs is only allowed before the image data: from there on the file is copied as it is.
    if (type === 'IDAT') break
    if (type !== 'pHYs') parts.push(png.subarray(offset, end))
    if (first && pixelsPerMetre !== undefined) parts.push(physChunk(pixelsPerMetre))
    offset = end
  }
  parts.push(png.subarray(offset))
  const result = new Uint8Array(parts.reduce((length, part) => length + part.length, 0))
  let position = 0
  for (const part of parts) { result.set(part, position); position += part.length }
  return result
}
