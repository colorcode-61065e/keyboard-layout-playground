/// <reference types="node" />
import { existsSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import woff2 from 'wawoff2'
import { LEGEND_FONT_PRESETS } from './registry'
import { legendFontSliceSet } from './slices'

/** Ascent and descent as browsers read them: of OS/2, the typo values if the font asks for them, else the win values. */
async function verticalMetrics(file: string) {
  const data = Buffer.from(await woff2.decompress(readFileSync(file))), tables = new Map<string, number>()
  for (let i = 0; i < data.readUInt16BE(4); i++) tables.set(data.toString('latin1', 12 + i * 16, 16 + i * 16), data.readUInt32BE(20 + i * 16))
  const os2 = tables.get('OS/2')!, unitsPerEm = data.readUInt16BE(tables.get('head')! + 18), typo = (data.readUInt16BE(os2 + 62) & 1 << 7) !== 0
  return typo ? { ascentEm: data.readInt16BE(os2 + 68) / unitsPerEm, descentEm: -data.readInt16BE(os2 + 70) / unitsPerEm }
    : { ascentEm: data.readUInt16BE(os2 + 74) / unitsPerEm, descentEm: data.readUInt16BE(os2 + 76) / unitsPerEm }
}

// The baseline of a legend is computed from the registry: a PNG may hold any of the files.
it.each(['neutral', 'modern', 'kawaii', 'gothic', 'starlight', 'pixel', 'electric'] as const)('%s: every file has the vertical metrics the registry says', async id => {
  const { ascentEm, descentEm } = LEGEND_FONT_PRESETS.find(item => item.id === id)!
  const files = (await legendFontSliceSet(id))!.files.filter(file => existsSync('public' + file.url))
  expect(files.length).toBeGreaterThan(0)
  for (const file of files) expect(await verticalMetrics('public' + file.url), file.url).toEqual({ ascentEm, descentEm })
}, 60_000)
