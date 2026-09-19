import { expect, it } from 'vitest'
import { exportKle } from '../../../core/io/kle/export'
import { exportToml } from '../../../core/io/toml/export'
import { EXPORT_SHOWCASE_LAYOUTS } from './exportShowcaseFixtures'

function named(name: string) {
  const item = EXPORT_SHOWCASE_LAYOUTS.find(value => value.name === name)
  if (!item) throw new Error(`missing fixture ${name}`)
  return structuredClone(item.layout)
}

it('keeps twelve separate Export starting layouts', () => {
  expect(EXPORT_SHOWCASE_LAYOUTS).toHaveLength(12)
  expect(new Set(EXPORT_SHOWCASE_LAYOUTS.map(value => value.name)).size).toBe(12)
})

it('provides normal TOML/KLE and measurement-only acceptance cases', () => {
  expect(exportToml(named('Normal TOML · Run / Entities / mm')).ok).toBe(true)
  const source = exportKle(named('Normal KLE · source reuse'))
  expect(source.ok).toBe(true)
  expect(source.issues.some(issue => issue.code === 'kle.export.unknown_source_loss')).toBe(false)
  const measurement = exportKle(named('measurementUnit only'))
  expect(measurement.ok).toBe(true)
  expect(measurement.issues.filter(issue => issue.code.startsWith('kle.export.'))).toEqual([])
})

it('provides combined KLE loss and entity-only loss cases', () => {
  const codes = exportKle(named('KLE loss collection')).issues.map(issue => issue.code)
  expect(codes).toEqual(expect.arrayContaining([
    'kle.export.groups_loss', 'kle.export.tags_loss', 'kle.export.editor_settings_loss',
    'kle.export.jewel_loss', 'kle.export.switch_mount_loss', 'kle.export.channel_mount_loss',
    'kle.export.legend_html_loss', 'kle.export.unknown_source_loss',
  ]))
  const entity = exportKle(named('Entities without keys'))
  expect(entity.ok).toBe(true)
  expect(entity.issues.map(issue => issue.code)).toEqual(expect.arrayContaining(['kle.export.groups_loss', 'kle.export.tags_loss']))
})

it.each([
  ['KLE Error · Legend LF', 'kle.export.legend_newline_unrepresentable'],
  ['KLE Error · defaultSize 0', 'kle.export.legend_default_size_unrepresentable'],
  ['KLE Error · defaultColor LF', 'kle.export.legend_default_color_unrepresentable'],
  ['KLE Error · unsafe profileRow', 'kle.export.profile_row_unrepresentable'],
])('%s exercises %s without output text', (name, code) => {
  const result = exportKle(named(name))
  expect(result.ok).toBe(false)
  expect(result).not.toHaveProperty('text')
  expect(result.issues.map(issue => issue.code)).toContain(code)
})

it('provides a TOML-only format Error and valid empty layout', () => {
  const toml = exportToml(named('TOML Error · Legend size 10'))
  expect(toml.ok).toBe(false)
  expect(toml.issues.map(issue => issue.code)).toContain('toml.export.legend_size')
  expect(exportToml(named('Empty layout')).ok).toBe(true)
  expect(exportKle(named('Empty layout')).ok).toBe(true)
})
