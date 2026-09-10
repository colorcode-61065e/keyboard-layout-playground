import { expect, it, vi } from 'vitest'
import { createDefaultKey, createDefaultLayout } from '../../model/defaults'
import type { KeyboardLayout } from '../../model/layout'
import { mmToU } from '../../units/measurement'
import { importToml } from './import'
import { exportToml } from './export'
import { parseMillimetres, measurementNumber, projectMeasurement } from './measurement'
import { serializeNumber } from './number'
import { normalizeToml } from './normalize'
import { validateTomlSchema } from './schema'
import { parseTomlValues } from './parser'
import { importKle } from '../kle/import'
import { exportKle } from '../kle/export'
import * as serializer from './serialize'

function imported(text: string): KeyboardLayout {
  const result = importToml(text)
  if (!result.ok) throw new Error(JSON.stringify(result.issues))
  return result.layout
}
function stable(layout: KeyboardLayout) {
  const before = structuredClone(layout)
  const result = exportToml(layout)
  if (!result.ok) throw new Error(JSON.stringify(result.issues))
  const after = imported(result.text)
  expect(exportToml(after)).toEqual(result)
  expect(exportToml(layout)).toEqual(result)
  expect(after.keys.map(k => k.id)).toEqual(layout.keys.map(k => k.id))
  expect(layout).toEqual(before)
  return { text: result.text, after }
}
function run(pitch: string, y = 0) {
  return `\n[[run]]\nstart = [0,${y}]\ndirection = "row"\npitch = ${pitch}\nkeys = ["A", "B", "C"]\n`
}
it.each(['16mm', '17mm', '18mm', '17.5mm', '16.8mm', '17.25mm'])('accepts %s as positive decimal millimetres', literal => {
  expect(parseMillimetres(literal)).toBe(mmToU(Number(literal.slice(0, -2))))
  const layout = imported(`version = 1\n[editor]\ngrid_spacing = "${literal}"` + run(`"${literal}"`))
  expect(layout.editor.gridSpacing).toEqual({ x: parseMillimetres(literal), y: parseMillimetres(literal) })
  expect(layout.editor.measurementUnit).toBe('mm')
  expect(layout.keys[1].position.x).toBe(parseMillimetres(literal))
  expect(layout.tomlRunHints?.[0].pitchUnit).toBe('mm')
  const { text } = stable(layout)
  expect(text).toContain(`pitch = "${literal}"`)
})
it.each(['0mm', '-17mm', '17 mm', '17MM', '17cm', '1.7e1mm', 'abcmm', '', '.5mm', '17.mm', '+17mm', ' 17mm', '17mm\n', '9'.repeat(310) + 'mm'])('rejects invalid mm literal %j as a Result', literal => {
  expect(parseMillimetres(literal)).toBeUndefined()
  for (const source of [`version = 1\n[editor]\ngrid_spacing = ${JSON.stringify(literal)}`, 'version = 1' + run(JSON.stringify(literal))]) {
    expect(importToml(source)).toMatchObject({ ok: false, issues: expect.arrayContaining([expect.objectContaining({ severity: 'error' })]) })
  }
})
it.each([
  ['0.25', { x: .25, y: .25 }, 'u'], ['[0.25, 0.125]', { x: .25, y: .125 }, 'u'],
  ['"17mm"', { x: mmToU(17), y: mmToU(17) }, 'mm'], ['["18mm", "17mm"]', { x: mmToU(18), y: mmToU(17) }, 'mm'],
] as const)('imports/exports grid_spacing %s with stable canonical bytes', (literal, expected, unit) => {
  const layout = imported(`version = 1\n[editor]\ngrid_spacing = ${literal}`)
  expect(layout.editor.gridSpacing).toEqual(expected)
  expect(layout.editor.measurementUnit).toBe(unit)
  const { text, after } = stable(layout)
  expect(text).toContain(`grid_spacing = ${literal}`)
  expect(after.editor).toEqual(layout.editor)
})
it.each(['[0.9, "17mm"]', '["18mm", 0.9]', '[]', '[0.25]', '[1,2,3]', 'true', '{}', '["17mm", "0mm"]'])('rejects invalid grid structure %s', literal => {
  expect(importToml(`version = 1\n[editor]\ngrid_spacing = ${literal}`).ok).toBe(false)
})
it('rejects legacy grid_size without an alias', () => {
  expect(importToml('version = 1\n[editor]\ngrid_size = 0.25')).toMatchObject({ ok: false, issues: [expect.objectContaining({ code: 'toml.unknown_field', path: 'editor.grid_size' })] })
})
it('rejects unknown measurement_unit at the schema boundary', () => {
  expect(importToml('version = 1\n[editor]\nmeasurement_unit = "cm"')).toMatchObject({ ok: false })
})
it('explicit preference overrides inference but never changes literal meaning', () => {
  const a = imported('version = 1\n[editor]\nmeasurement_unit = "mm"\ngrid_spacing = 0.25')
  expect(a.editor.gridSpacing).toEqual({ x: .25, y: .25 })
  expect(stable(a).text).toContain('grid_spacing = "4.7625mm"')
  const b = imported('version = 1\n[editor]\nmeasurement_unit = "u"\ngrid_spacing = "17mm"')
  expect(b.editor.gridSpacing.x).toBe(mmToU(17))
  expect(stable(b).text).toContain('grid_spacing = ' + serializeNumber(mmToU(17)))
})
it('mm pitch does not infer the layout preference and omitted pitch has no hint unit', () => {
  const layout = imported('version = 1' + run('"17mm"') + '\n[[run]]\nstart = [0,3]\nkeys = ["D","E","F"]')
  expect(layout.editor.measurementUnit).toBe('u')
  expect(layout.tomlRunHints?.map(h => h.pitchUnit)).toEqual(['mm', undefined])
})
it('grid lower bound applies after conversion, but pitch has no grid lower bound', () => {
  const source = 'version = 1\n[editor]\ngrid_spacing = "0.01mm"'
  expect(importToml(source)).toMatchObject({ ok: false, issues: expect.arrayContaining([expect.objectContaining({ code: 'editor.invalid_grid_spacing' })]) })
  const layout = imported('version = 1' + run('"0.01mm"'))
  expect(layout.keys[1].position.x).toBe(mmToU(.01))
  expect(stable(layout).text).toContain('pitch = "0.01mm"')
})
it.each(['position', 'size'])('does not accept mm for independent %s', field => {
  expect(importToml(`version = 1\n[[key]]\n${field === 'size' ? 'position = [0,0]\n' : ''}${field} = ["17mm",1]`).ok).toBe(false)
})
it.each(['start', 'offset', 'secondary', 'rotation_origin'])('does not broaden mm syntax to %s', field => {
  const source = field === 'start' ? 'start = ["17mm",0]\nkeys = ["A"]'
    : field === 'rotation_origin' ? 'start = [0,0]\nrotation_origin = ["17mm",0]\nkeys = ["A"]'
      : field === 'secondary' ? 'start = [0,0]\nkeys = [{ secondary = { offset = ["17mm",0], size = [1,1] } }]'
        : 'start = [0,0]\nkeys = [{ offset = ["17mm",0] }]'
  expect(importToml('version = 1\n[[run]]\n' + source).ok).toBe(false)
})
it.each(['u', 'mm'] as const)('honors mixed Run hint units before %s layout preference', measurementUnit => {
  const layout = imported(`version = 1\n[editor]\nmeasurement_unit = "${measurementUnit}"` + run('0.9') + run('"17mm"', 2))
  const { text, after } = stable(layout)
  expect(text).toContain('pitch = 0.9')
  expect(text).toContain('pitch = "17mm"')
  expect(after.tomlRunHints?.map(h => h.pitchUnit)).toEqual(['u', 'mm'])
  expect(after.keys[4].position.x).toBe(mmToU(17))
})
it.each(['u', 'mm'] as const)('uses %s preference when Hint is absent or has no pitchUnit', measurementUnit => {
  const layout = createDefaultLayout({ name: '' })
  layout.editor.measurementUnit = measurementUnit
  layout.keys = [0, 1, 2].map(i => createDefaultKey({ id: String(i), position: { x: i * mmToU(17), y: 0 }, primary: { width: .85, height: 1 } }))
  // u rounding may require independent fallback; use a u-exact pitch for the u case.
  if (measurementUnit === 'u') layout.keys.forEach((key, i) => { key.position.x = i * .9 })
  for (const hinted of [false, true]) {
    if (hinted) layout.tomlRunHints = [{ keyIds: ['0','1','2'], direction: 'row', sourceOrder: 0 }]
    expect(stable(layout).text).toContain(measurementUnit === 'mm' ? 'pitch = "17mm"' : 'pitch = 0.9')
  }
})
it('does not reuse stale pitch geometry or reorder fallback keys', () => {
  const layout = imported('version = 1' + run('"17mm"'))
  layout.keys[1].position.y = 4
  const { text, after } = stable(layout)
  expect(text).not.toContain('[[run]]')
  expect(after.keys[1].position.y).toBe(4)
  expect(layout.tomlRunHints?.[0].pitchUnit).toBe('mm')
})
it.each(['u', 'mm'] as const)('uses %s canonical representation to collapse equal grid axes', unit => {
  const layout = createDefaultLayout({ name: '' })
  layout.editor.measurementUnit = unit
  layout.editor.gridSpacing = unit === 'u' ? { x: .25000001, y: .25000002 } : { x: mmToU(17.00000001), y: mmToU(17.00000002) }
  expect(stable(layout).text).toContain(unit === 'u' ? 'grid_spacing = 0.25\n' : 'grid_spacing = "17mm"\n')
})
it.each([[17, '17'], [17.5, '17.5'], [16.875, '16.875'], [17.1234564, '17.123456']])('formats %s mm as %s without artifacts', (mm, expected) => {
  expect(measurementNumber(mmToU(Number(mm)), 'mm')).toBe(expected)
})
it('compares mm pitch after mm projection instead of rounding the original u pitch', () => {
  const pitch = mmToU(17.1234564)
  expect(projectMeasurement(pitch, 'mm')).toBe(mmToU(17.123456))
  expect(projectMeasurement(pitch, 'mm')).not.toBe(Number(serializeNumber(pitch)))
  const layout = imported('version = 1' + run('"17.1234564mm"'))
  const { text, after } = stable(layout)
  expect(text).toContain('pitch = "17.123456mm"')
  expect(after.keys[1].position.x).toBe(mmToU(17.123456))
  expect(after.keys[2].position.x).toBe(2 * mmToU(17.123456))
})
it.each(['row', '-row', 'column', '-column'])('mm %s rotated run crosses actual Import and preserves IDs/attributes', direction => {
  const layout = imported('version = 1' + run('"17mm"').replace('"row"', `"${direction}"`).replace('keys =', 'rotation = 15\nkeys ='))
  const { text, after } = stable(layout)
  expect(text).toContain('[[run]]')
  expect(text).toContain('pitch = "17mm"')
  after.keys.forEach((key, i) => {
    expect(key.position.x).toBeCloseTo(layout.keys[i].position.x, 12)
    expect(key.position.y).toBeCloseTo(layout.keys[i].position.y, 12)
    expect({ ...key, position: undefined }).toEqual({ ...layout.keys[i], position: undefined })
  })
})
it('keeps rotation rounding rejection independent of mm pitch projection', () => {
  const layout = imported('version = 1' + run('"17000mm"').replace('keys =', 'rotation = 0.00000049\nkeys ='))
  expect(stable(layout).text).not.toContain('[[run]]')
})
it('normalization does not mutate schema output or share spacing with later imports', () => {
  const raw = validateTomlSchema(parseTomlValues('version = 1\n[editor]\ngrid_spacing = ["18mm","17mm"]' + run('"17mm"'))).document!
  const before = structuredClone(raw)
  const a = normalizeToml(raw).layout, b = normalizeToml(raw).layout
  a.editor.gridSpacing.x = 4
  a.tomlRunHints![0].pitchUnit = 'u'
  expect(b.editor.gridSpacing.x).toBe(mmToU(18))
  expect(b.tomlRunHints![0].pitchUnit).toBe('mm')
  expect(raw).toEqual(before)
})
it('measurement preference alone neither prevents KLE source reuse nor adds editor loss', () => {
  const result = importKle('[["A","B"]]')
  if (!result.ok) throw new Error('KLE import')
  const layout = result.layout
  expect(layout.editor.gridSpacing).toEqual({ x: .25, y: .25 })
  expect(layout.editor.measurementUnit).toBe('u')
  const baseline = exportKle(layout)
  layout.editor.measurementUnit = 'mm'
  expect(exportKle(layout)).toEqual(baseline)
  layout.editor.gridSpacing.y = mmToU(17)
  const changed = exportKle(layout)
  expect(changed.ok).toBe(true)
  expect(changed.issues.some(i => i.code === 'kle.export.editor_settings_loss')).toBe(true)
  if (baseline.ok && changed.ok) expect(changed.text).toBe(baseline.text)
})
it('mm TOML geometry crosses KLE as fractional u and KLE to TOML defaults to u', () => {
  const layout = imported('version = 1' + run('"17mm"'))
  const kle = exportKle(layout)
  if (!kle.ok) throw new Error(JSON.stringify(kle.issues))
  const result = importKle(kle.text)
  if (!result.ok) throw new Error(JSON.stringify(result.issues))
  expect(result.layout.keys[1].position.x).toBeCloseTo(mmToU(17), 12)
  expect(result.layout.editor.measurementUnit).toBe('u')
  expect(stable(result.layout).text).toContain('measurement_unit = "u"')
  result.layout.editor.measurementUnit = 'mm'
  expect(stable(result.layout).text).toContain('pitch = "17mm"')
})
it('final whole-document verifier catches omitted spacing and wrong unit independently of serializer', () => {
  const layout = imported('version = 1\n[editor]\ngrid_spacing = ["18mm","17mm"]')
  const original = serializer.serializeLayout
  const spy = vi.spyOn(serializer, 'serializeLayout').mockImplementation((...args) => original(...args).replace(/grid_spacing = .*\n/, ''))
  try { expect(exportToml(layout)).toMatchObject({ ok: false }) } finally { spy.mockRestore() }
})
it('mm pitch that rounds to zero falls back instead of emitting invalid mm', () => {
  const layout = imported('version = 1' + run('"0.0000001mm"'))
  const { text } = stable(layout)
  expect(text).not.toContain('[[run]]')
  expect(text).not.toContain('"0mm"')
})
it('round-trips the minimum grid in canonical mm', () => {
  const minimum = createDefaultLayout({ name: '' })
  minimum.editor = { ...minimum.editor, gridSpacing: { x: .05, y: .05 }, measurementUnit: 'mm' }
  const { text, after } = stable(minimum)
  expect(text).toContain('grid_spacing = "0.9525mm"')
  expect(after.editor.gridSpacing).toEqual({ x: .05, y: .05 })
})
it('emits large finite millimetres without exponent syntax', () => {
  const large = createDefaultLayout({ name: '' })
  large.editor = { ...large.editor, gridSpacing: { x: mmToU(1e21), y: mmToU(1e21) }, measurementUnit: 'mm' }
  expect(stable(large).text).toContain('grid_spacing = "1000000000000000000000mm"')
})
it.each(['spacing', 'preference', 'pitch'])('final document verifier rejects serializer corruption of %s', field => {
  const layout = imported('version = 1\n[editor]\ngrid_spacing = ["18mm","17mm"]' + run('"17mm"'))
  const original = serializer.serializeLayout
  const spy = vi.spyOn(serializer, 'serializeLayout').mockImplementation((...args) => {
    const text = original(...args)
    if (field === 'spacing') return text.replace('grid_spacing = ["18mm", "17mm"]', 'grid_spacing = "17mm"')
    if (field === 'preference') return text.replace('measurement_unit = "mm"', 'measurement_unit = "u"')
    return text.replace('pitch = "17mm"', 'pitch = "18mm"')
  })
  try {
    const result = exportToml(layout)
    expect(result.ok).toBe(false)
    expect(result).not.toHaveProperty('text')
  } finally { spy.mockRestore() }
})

it('imports exact minimum mm spacing directly', () => {
  const layout = imported('version = 1\n[editor]\ngrid_spacing = "0.9525mm"\nmeasurement_unit = "mm"')
  expect(layout.editor.gridSpacing).toEqual({ x: .05, y: .05 })
  stable(layout)
})
it.each(['x', 'y'] as const)('round-trips the minimum on only the %s axis', axis => {
  const layout = createDefaultLayout({ name: '' })
  layout.editor.measurementUnit = 'mm'
  layout.editor.gridSpacing = { x: 17 / 19.05, y: 17 / 19.05 }
  layout.editor.gridSpacing[axis] = .05
  const { text, after } = stable(layout)
  expect(text).toContain(axis === 'x' ? 'grid_spacing = ["0.9525mm", "17mm"]' : 'grid_spacing = ["17mm", "0.9525mm"]')
  expect(after.editor.gridSpacing[axis]).toBe(.05)
  expect(after.editor.gridSpacing[axis === 'x' ? 'y' : 'x']).toBe(mmToU(17))
})
it.each(['"0.9524mm"', '0.049999', '"0.9524999999999998mm"'])('continues rejecting genuinely subminimum grid %s', literal => {
  const result = importToml('version = 1\n[editor]\ngrid_spacing = ' + literal)
  expect(result).toMatchObject({ ok: false, issues: expect.arrayContaining([expect.objectContaining({ code: 'editor.invalid_grid_spacing' })]) })
})
it('19.05mm remains one u through Run expansion and canonical round-trip', () => {
  const layout = imported('version = 1' + run('"19.05mm"'))
  expect(layout.keys.map(key => key.position.x)).toEqual([0, 1, 2])
  expect(stable(layout).after.keys).toEqual(layout.keys)
})
