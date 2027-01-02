import { describe, expect, it } from 'vitest'
import { importToml } from '../../core/io/toml/import'
import { importKle } from '../../core/io/kle/import'
import { keyWorldVertices } from '../../core/geometry/selection'
import type { Key } from '../../core/model/layout'
import { TOML_GUIDE_EXAMPLES, TOML_GUIDE_FRAGMENTS, type TomlGuideExample, type TomlGuideExampleId,
  type TomlGuideFragment } from './tomlGuideExamples'

const IDS = Object.keys(TOML_GUIDE_EXAMPLES) as TomlGuideExampleId[]

function imported(id: TomlGuideExampleId) {
  const result = importToml(TOML_GUIDE_EXAMPLES[id].toml)
  if (!result.ok) throw new Error(id + ': ' + JSON.stringify(result.issues))
  return result
}

function position(id: TomlGuideExampleId, legend: string) {
  const key = imported(id).layout.keys.find(item => item.legend.text.center === legend
    || item.legend.text['top-left'] === legend)
  if (key === undefined) throw new Error(`${id}: no key ${legend}`)
  return { ...key.position, rotation: key.rotation }
}

/** Legends and world outline of every key, independent of key order and ids. */
function placedKeys(keys: readonly Key[]) {
  return keys.map(key => ({
    legend: JSON.stringify(Object.entries(key.legend.text).sort()),
    color: key.legend.colors,
    vertices: keyWorldVertices(key),
  })).sort((a, b) => a.legend.localeCompare(b.legend))
}

describe('KLP TOML guide examples', () => {
  // The guide tells readers that omitting switch_mount gives one Warning and nothing else.
  it.each(IDS.filter(id => !TOML_GUIDE_EXAMPLES[id].toml.includes('switch_mount')))(
    '%s TOML imports with a single Warning for the omitted switch_mount', id => {
      const { layout, issues } = imported(id)
      expect(issues).toHaveLength(1)
      expect(issues[0]).toMatchObject({ severity: 'warning', code: 'switch.missing', values: { count: layout.keys.length } })
    })

  it('keeps switch_mount only where it is the topic of the example', () => {
    const withSwitch = IDS.filter(id => TOML_GUIDE_EXAMPLES[id].toml.includes('switch_mount'))
    expect(withSwitch).toEqual(['units', 'defaults'])
    expect(imported('units').issues).toEqual([])
    expect(imported('defaults').issues).toEqual([])
    expect(TOML_GUIDE_EXAMPLES.units.toml).not.toContain('[editor]')
  })

  it.each(IDS)('%s KLE JSON places the same keys as the TOML', id => {
    const kle = importKle(TOML_GUIDE_EXAMPLES[id].kle)
    if (!kle.ok) throw new Error(id + ': ' + JSON.stringify(kle.issues))
    const expected = placedKeys(imported(id).layout.keys)
    const actual = placedKeys(kle.layout.keys)
    expect(actual.map(key => key.legend)).toEqual(expected.map(key => key.legend))
    actual.forEach((key, index) => {
      key.vertices.forEach((vertex, corner) => {
        expect(vertex.x).toBeCloseTo(expected[index].vertices[corner].x, 5)
        expect(vertex.y).toBeCloseTo(expected[index].vertices[corner].y, 5)
      })
    })
  })

  it('has the same knob in both formats, but for what KLE JSON cannot hold', () => {
    const kle = importKle(TOML_GUIDE_EXAMPLES.encoder.kle)
    if (!kle.ok) throw new Error('kle')
    const [knob] = imported('encoder').layout.parts
    expect(knob).toMatchObject({ position: { x: 2, y: 0 }, push: true })
    expect(kle.layout.parts).toEqual([knob])
  })

  it('places sized keys next to each other in a row', () => {
    expect(position('rows', 'Tab')).toMatchObject({ x: 0, y: 1 })
    expect(position('rows', 'Q')).toMatchObject({ x: 1.5, y: 1 })
  })

  it('stacks column runs downwards from each start', () => {
    expect(position('columns', 'Z')).toMatchObject({ x: 0, y: 2.5 })
    expect(position('columns', 'C')).toMatchObject({ x: 2, y: 2 })
  })

  it('applies offset to one key without moving the following keys', () => {
    expect(position('offset', 'D')).toMatchObject({ x: 2, y: -0.375 })
    expect(position('offset', 'G')).toMatchObject({ x: 4, y: 0 })
  })

  it('rotates a run around its start and keeps an independent key rotation', () => {
    expect(position('rotation', 'Space')).toMatchObject({ x: 3.25, y: 0.5, rotation: 15 })
    expect(position('rotation', 'Enter').rotation).toBe(15)
    expect(position('rotation', 'Fn')).toMatchObject({ x: 6.5, y: 1.75, rotation: 30 })
  })

  it('rotates one key of a run around its own top-left corner', () => {
    expect(position('rotationOffset', 'X')).toMatchObject({ x: 1, y: 0, rotation: 0 })
    expect(position('rotationOffset', 'C')).toMatchObject({ x: 2, y: 0, rotation: 15 })
  })

  it('moves the run rotation centre with rotation_origin', () => {
    // start: the first key keeps its top-left corner. start-right: it keeps its top-right corner.
    expect(position('rotationOrigin', '1')).toMatchObject({ x: 0, y: 0, rotation: 20 })
    const four = imported('rotationOrigin').layout.keys.find(key => key.legend.text.center === '4')!
    const topRight = keyWorldVertices(four)[1]
    expect(topRight.x).toBeCloseTo(1, 12)
    expect(topRight.y).toBeCloseTo(2.5, 12)
  })

  it('marks pivots that are real rotation centres of the example', () => {
    expect(TOML_GUIDE_EXAMPLES.rotationOffset.pivots).toEqual([[2, 0]])
    expect(TOML_GUIDE_EXAMPLES.rotationOrigin.pivots).toEqual([[0, 0], [1, 2.5]])
  })

  it('opens the guide with a split half whose KLE JSON needs far more rows than the TOML has runs', () => {
    const runs = TOML_GUIDE_EXAMPLES.split.toml.match(/^\[\[run\]\]$/gm)!.length
    const rows = (JSON.parse(TOML_GUIDE_EXAMPLES.split.kle) as unknown[]).length
    expect(imported('split').layout.keys).toHaveLength(18)
    expect([runs, rows]).toEqual([6, 13])
    expect(position('split', 'Alt')).toMatchObject({ x: 2.75, y: 3.625, rotation: 15 })
  })

  it.each(IDS.filter(id => (TOML_GUIDE_EXAMPLES[id] as TomlGuideExample).unrotated))(
    '%s outlines its turned keys where they are with every rotation set to 0', id => {
      const flat = importToml(TOML_GUIDE_EXAMPLES[id].toml.replace(/\b(rotation(?:_offset)?) = \d+/g, (_, name: string) => name + ' = 0'))
      if (!flat.ok) throw new Error(JSON.stringify(flat.issues))
      const turned = imported(id).layout.keys.filter(key => key.rotation !== 0).map(key => key.id)
      const outlines = flat.layout.keys.filter(key => turned.includes(key.id))
        .map(key => [key.position.x, key.position.y, key.shape.primary.width, key.shape.primary.height])
      expect(outlines).toEqual((TOML_GUIDE_EXAMPLES[id] as TomlGuideExample).unrotated)
    })

  it.each(Object.entries(TOML_GUIDE_FRAGMENTS) as [string, TomlGuideFragment][])('%s piece gives the result the guide states', (_, fragment) => {
    const result = importToml('version = 1\n\n' + fragment.toml)
    if (fragment.error !== undefined) {
      expect(result.ok).toBe(false)
      expect(result.issues.map(issue => issue.code)).toContain(fragment.error)
    } else {
      if (!result.ok) throw new Error(JSON.stringify(result.issues))
      expect(fragment.pivots === undefined && fragment.unrotated === undefined || fragment.preview).toBe(true)
      expect(result.issues.map(issue => issue.code)).toEqual(fragment.toml.includes('switch_mount') || result.layout.keys.length === 0 ? [] : ['switch.missing'])
    }
    expect(fragment.error !== undefined && fragment.preview).toBeFalsy()
  })

  it.each(Object.entries(TOML_GUIDE_FRAGMENTS).filter(([, fragment]) => (fragment as TomlGuideFragment).unrotated) as [string, TomlGuideFragment][])(
    '%s piece outlines its turned keys where they are with every rotation set to 0', (_, fragment) => {
      const turnedToml = 'version = 1\n\n' + fragment.toml
      const flat = importToml(turnedToml.replace(/\b(rotation(?:_offset)?) = \d+/g, (_, name: string) => name + ' = 0'))
      const turned = importToml(turnedToml)
      if (!flat.ok || !turned.ok) throw new Error('piece does not import')
      const ids = turned.layout.keys.filter(key => key.rotation !== 0).map(key => key.id)
      expect(flat.layout.keys.filter(key => ids.includes(key.id))
        .map(key => [key.position.x, key.position.y, key.shape.primary.width, key.shape.primary.height])).toEqual(fragment.unrotated)
    })

  it('places the pieces as the text says', () => {
    const keys = (fragment: keyof typeof TOML_GUIDE_FRAGMENTS) => {
      const result = importToml('version = 1\n\n' + TOML_GUIDE_FRAGMENTS[fragment].toml)
      if (!result.ok) throw new Error(fragment)
      return Object.fromEntries(result.layout.keys.map(key => [key.legend.text.center, [key.position.x, key.position.y]]))
    }
    expect(keys('columnDirection')).toEqual({ Q: [0, 0], A: [0, 1], Z: [0, 2] })
    expect(keys('columnUpwards')).toEqual(keys('columnDirection'))
    expect(keys('columnStagger')).toMatchObject({ Q: [0, 0.5], W: [1, 0] })
    expect(keys('rowsWideKey')).toEqual({ Tab: [0, 0], Q: [1.5, 0], W: [2.5, 0] })
    expect(keys('offsetOneKey')).toEqual({ A: [0, 0], S: [1, -0.25], D: [2, 0] })
    expect(keys('unitsPitch').W[0]).toBeCloseTo(18 / 19.05, 12)
  })

  it('replaces a run legend table as a whole in the defaults piece', () => {
    const result = importToml('version = 1\n\n' + TOML_GUIDE_FRAGMENTS.defaultsReplace.toml)
    if (!result.ok) throw new Error('defaultsReplace')
    expect(result.layout.keys.map(key => key.legend.text)).toEqual([{ 'top-left': 'Fn', center: '1' }, { center: '2' }])
  })

  it('resolves defaults, run and key attributes from the least to the most specific', () => {
    const keys = imported('defaults').layout.keys
    const color = (legend: string) => keys.find(key => key.legend.text.center === legend)?.keycapStyle
    expect(color('Q')).toMatchObject({ color: '#F5F3ED' })
    expect(color('A')).toMatchObject({ color: '#D8E6F3' })
    expect(color('D')).toMatchObject({ color: '#F2C94C' })
  })

  it('converts a millimetre pitch to u', () => {
    expect(position('units', 'W').x).toBeCloseTo(18 / 19.05, 12)
  })
})
