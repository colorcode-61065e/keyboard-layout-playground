import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { importKle } from './import'
import { normalizeKle } from './normalize'
import { deserializeKleSerializedData } from './deserializer'
import rawOracle from './oracle-fixtures.json?raw'
import type { KeyboardLayout } from '../../model/layout'
import { LEGEND_POSITIONS } from '../../model/layout'
import { createDefaultLayout } from '../../model/defaults'
import { normalizeDegrees } from '../../geometry/angle'
import { addPoints, subtractPoints, rotatePoint } from '../../geometry/point'
import { localToWorld } from '../../geometry/transform'
import { localShapeBounds } from '../../geometry/keyShape'
import { keyWorldBounds } from '../../geometry/selection'
import { previewMove, previewRotation } from '../../editor/preview'
import { snapshotGeometry } from '../../editor/history'
import { exportToml } from '../toml/export'
import { importToml } from '../toml/import'
import { serializeNumber, serializedRotation } from '../toml/serialize'

function imported(data: unknown): KeyboardLayout {
  const result = importKle(JSON.stringify(data))
  if (!result.ok) throw new Error(JSON.stringify(result.issues))
  return result.layout
}
function freeze(value: unknown): void {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze)
    Object.freeze(value)
  }
}
function projected(layout: KeyboardLayout): KeyboardLayout {
  const result = structuredClone(layout)
  delete result.kleRoundTrip
  delete result.tomlRunHints
  const n = (value: number) => Number(serializeNumber(value))
  result.keys = result.keys.map(key => {
    delete key.kleRoundTrip
    // TOML may materialize an empty semantic container for legend_html. Its fields are unchanged.
    key.kleSemantic ??= {}
    const s = key.shape.secondary
    return { ...key, position: { x: n(key.position.x), y: n(key.position.y) }, rotation: Number(serializedRotation(key.rotation)),
      shape: { stepped: key.shape.stepped, primary: { width: n(key.shape.primary.width), height: n(key.shape.primary.height) },
        ...(s ? { secondary: { offsetX: n(s.offsetX), offsetY: n(s.offsetY), width: n(s.width), height: n(s.height) } } : {}),
      },
    }
  })
  return result
}

describe('KLE Import layout and shape', () => {
  it('imports a simple 2x2 with deterministic order, KLE defaults and existing editor defaults', () => {
    const layout = imported([['A', 'B'], ['C', 'D']])
    expect(layout.version).toBe(1)
    expect(layout.keys.map(key => key.id)).toEqual(['key-1', 'key-2', 'key-3', 'key-4'])
    expect(layout.keys.map(key => key.position)).toEqual([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }])
    expect(layout.keys.map(key => key.legend.text['top-left'])).toEqual(['A', 'B', 'C', 'D'])
    expect(layout.groups).toEqual([])
    expect(layout.tags).toEqual([])
    expect(layout.tomlRunHints).toBeUndefined()
    expect(layout.editor).toEqual(createDefaultLayout({ name: '' }).editor)
    expect(layout.appearance.backgroundColor).toBe('#EEEEEE')
    expect(layout.metadata).toEqual({ name: '' })
    for (const key of layout.keys) {
      expect(key.rotation).toBe(0)
      expect(key.shape).toEqual({ primary: { width: 1, height: 1 }, stepped: false })
      expect(key.keycapStyle).toEqual({ profile: 'DSA', color: '#CCCCCC' })
      expect(key.switchMount).toBeUndefined()
      expect(key.tagIds).toEqual([])
    }
  })
  it.each([[], [{}], [[], []]].map(data => ({ data })))('allows empty Serialized Data $data', ({ data }) => {
    expect(imported(data).keys).toEqual([])
  })
  it.each([0.85, 0.9, 1, 1.25, 1.5, 2, 6.25, 1.123456789])('preserves Primary size %s without UI defaults or rounding', width => {
    const key = imported([[{ w: width, h: 1.123456789 }, 'A']]).keys[0]
    expect(key.shape.primary).toEqual({ width, height: 1.123456789 })
    expect(key.keycapStyle.profile).toBe('DSA')
    expect(key.switchMount).toBeUndefined()
  })
  it('retains relative placement precision and negative coordinates', () => {
    const keys = imported([[{ x: -1.123456789, y: -0.000000123 }, 'A', { x: .125, y: .25 }, 'B'], ['C']]).keys
    expect(keys[0].position).toEqual({ x: -1.123456789, y: -0.000000123 })
    expect(keys[1].position.x).toBe(-1.123456789 + 1 + .125)
    expect(keys[2].position).toEqual({ x: 0, y: -0.000000123 + .25 + 1 })
  })
  it('imports ISO Enter and resets secondary state for the next Key', () => {
    const [iso, next] = imported([[{ w: 1.25, h: 2, x2: -.25, w2: 1.5, h2: 1, l: true }, 'Enter', 'B']]).keys
    expect(iso.shape).toEqual({ primary: { width: 1.25, height: 2 }, secondary: { offsetX: -.25, offsetY: 0, width: 1.5, height: 1 }, stepped: true })
    expect(localShapeBounds(iso.shape)).toEqual({ minX: -.25, minY: 0, maxX: 1.25, maxY: 2 })
    expect(next.shape.secondary).toBeUndefined()
    expect(next.shape.stepped).toBe(false)
  })
  it('uses exact equality to remove redundant Secondary', () => {
    expect(imported([[{ w: 2, h: 2, w2: 2, h2: 2 }, 'A']]).keys[0].shape.secondary).toBeUndefined()
    expect(imported([[{ x2: 1e-12 }, 'A']]).keys[0].shape.secondary?.offsetX).toBe(1e-12)
  })
  it('preserves stepped without Secondary as a semantic warning', () => {
    const result = importKle('[[{"l":true},"A"]]')
    expect(result.ok).toBe(true)
    expect(result.issues.some(issue => issue.code === 'shape.stepped_without_secondary')).toBe(true)
  })
  it.each(['w', 'h', 'w2', 'h2'])('rejects negative effective %s through Semantic Validation', property => {
    const result = importKle(JSON.stringify([[{ [property]: -1 }, 'A']]))
    expect(result.ok).toBe(false)
    expect(result).not.toHaveProperty('layout')
    expect(result.issues).toContainEqual(expect.objectContaining({ severity: 'error', code: 'geometry.non_positive_size' }))
  })
  it('does not replace deserializer zero-value no-op semantics with raw shape validation', () => {
    expect(imported([[{ w: 0 }, 'A']]).keys[0].shape.primary.width).toBe(1)
  })
})

describe('KLE rotation normalization', () => {
  const oracle = JSON.parse(rawOracle) as { cases: { name: string; input: unknown; expected: { keys: { x: number; y: number; rotationX: number; rotationY: number; rotationAngle: number }[] } }[] }
  it.each(oracle.cases.filter(c => ['rotation both', 'rotation rx', 'rotation ry', 'cluster lifecycle'].includes(c.name)))('converts oracle pre-rotation coordinates: $name', ({ input, expected }) => {
    const keys = imported(input).keys
    keys.forEach((key, index) => {
      const original = expected.keys[index]
      const pivot = { x: original.rotationX, y: original.rotationY }
      const source = { x: original.x, y: original.y }
      expect(key.position).toEqual(addPoints(pivot, rotatePoint(subtractPoints(source, pivot), original.rotationAngle)))
      expect(key.rotation).toBe(normalizeDegrees(original.rotationAngle))
      expect(key.kleRoundTrip).toEqual({ originalPosition: source, originalRotation: { ...pivot, angle: original.rotationAngle } })
      const local = { x: .75, y: .25 }
      const expectedWorld = addPoints(pivot, rotatePoint(subtractPoints(addPoints(source, local), pivot), original.rotationAngle))
      const actualWorld = localToWorld(local, key.position, key.rotation)
      expect(actualWorld.x).toBeCloseTo(expectedWorld.x, 10)
      expect(actualWorld.y).toBeCloseTo(expectedWorld.y, 10)
    })
  })
  it.each([-15, 360, 375, 15.123456789])('normalizes angle %s and retains original angle', angle => {
    const key = imported([[{ r: angle, rx: 3, ry: 2, x: 1 }, 'A']]).keys[0]
    expect(key.rotation).toBe(normalizeDegrees(angle))
    expect(key.kleRoundTrip?.originalRotation?.angle).toBe(angle)
    expect(key.kleRoundTrip?.originalPosition).toEqual({ x: 4, y: 2 })
  })
  it('preserves unrounded World precision separately from original geometry', () => {
    const key = imported([[{ r: 15, rx: 3, ry: 2 }, 'A', 'B']]).keys[1]
    expect(key.position).toEqual({ x: 3 + Math.cos(Math.PI / 12), y: 2 + Math.sin(Math.PI / 12) })
    expect(key.position).not.toEqual(key.kleRoundTrip?.originalPosition)
    expect(key.position.x).not.toBe(Number(key.position.x.toFixed(6)))
  })
  it('satisfies the World transform property for finite source/pivot/angle', () => {
    const finite = fc.double({ min: -1000, max: 1000, noNaN: true, noDefaultInfinity: true })
    const point = fc.record({ x: finite, y: finite })
    fc.assert(fc.property(point, point, fc.double({ min: -1440, max: 1440, noNaN: true, noDefaultInfinity: true }), (source, pivot, angle) => {
      const intermediate = deserializeKleSerializedData([['A']])
      Object.assign(intermediate.keys[0], source, { rotationX: pivot.x, rotationY: pivot.y, rotationAngle: angle })
      freeze(intermediate)
      const key = normalizeKle(intermediate).layout.keys[0]
      expect(key.position).toEqual(addPoints(pivot, rotatePoint(subtractPoints(source, pivot), angle)))
      expect(key.rotation).toBe(normalizeDegrees(angle))
      expect(key.kleRoundTrip?.originalPosition).toEqual(source)
    }), { numRuns: 200, seed: 702609 })
  })
})

describe('KLE Legend and appearance', () => {
  it('maps all twelve resolved slots without implementing alignment again', () => {
    const key = imported([[{ a: 0 }, 'A\nB\nC\nD\nE\nF\nG\nH\nI\nJ\nK\nL']]).keys[0]
    const expected = ['A', 'I', 'C', 'G', 'J', 'H', 'B', 'K', 'D', 'E', 'L', 'F']
    expect(LEGEND_POSITIONS.map(p => key.legend.text[p])).toEqual(expected)
    expect(key.legend.kleHtml).toEqual(key.legend.text)
  })
  it.each([{ a: 1, position: 'top-center' }, { a: 2, position: 'center-left' }, { a: 3, position: 'center' }, { a: 7, position: 'center' }] as const)('uses resolved alignment $a', ({ a, position }) => {
    expect(imported([[{ a }, 'A']]).keys[0].legend.text).toEqual({ [position]: 'A' })
  })
  it('keeps default and explicit override colors/sizes separate, including sizes 1 and 9', () => {
    const key = imported([[{ a: 0, t: '#abcdef\n#123456', f: 1, fa: [1, 9] }, 'A\nB']]).keys[0]
    expect(key.legend.defaultColor).toBe('#ABCDEF')
    expect(key.legend.defaultSize).toBe(1)
    expect(key.legend.colors).toEqual({ 'bottom-left': '#123456' })
    expect(key.legend.sizes).toEqual({ 'bottom-left': 9 })
    const plain = imported([['A']]).keys[0].legend
    expect(plain.colors).toEqual({})
    expect(plain.sizes).toEqual({})
  })
  it.each(['<b>F</b>', '<img src=x onerror=alert(1)>', '<script>throw new Error("executed")</script>', '日本語😀\t\\'])('retains inert text and HTML exactly: %s', text => {
    const key = imported([[text]]).keys[0]
    expect(key.legend.text['top-left']).toBe(text)
    expect(key.legend.kleHtml?.['top-left']).toBe(text)
  })
  it('normalizes empty labels to unspecified and lets the deserializer resolve newline separators', () => {
    expect(imported([['']]).keys[0].legend.text).toEqual({})
    expect(imported([['']]).keys[0].legend.kleHtml).toBeUndefined()
    expect(imported([['A\nB']]).keys[0].legend.text).toEqual({ 'top-left': 'A', 'bottom-left': 'B' })
  })
  it.each(['#cccccc', '#ABCDEF', 'invalid-color', '#123456\n'])('normalizes only exact hex colors: %j', value => {
    const result = importKle(JSON.stringify([{ backcolor: value }, [{ a: 0, c: value, t: value }, 'A']]))
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const expected = /^#[0-9a-fA-F]{6}$/.test(value) && value.length === 7 ? value.toUpperCase() : value
    expect(result.layout.appearance.backgroundColor).toBe(expected)
    expect(result.layout.keys[0].keycapStyle.color).toBe(expected)
    if (!value.includes('\n')) expect(result.layout.keys[0].legend.defaultColor).toBe(expected)
    expect(result.issues.some(i => i.code === 'color.non_canonical')).toBe(value === 'invalid-color' || value.endsWith('\n'))
  })
})

describe('KLE profiles, switches and semantics', () => {
  it.each([
    ['', 'DSA', undefined], ['DSA', 'DSA', undefined], ['DCS R1', 'DCS', 1], ['OEM R4', 'OEM', 4], ['SA R3', 'SA', 3],
    ['LAK', 'LAK', undefined], ['LCK', 'LCK', undefined], ['DOYS', 'DOYS', undefined], ['CHICKLET', 'CHICKLET', undefined],
    ['FLAT', 'FLAT', undefined], ['sa r3', 'SA', 3], ['SA R-2', 'SA', -2],
  ])('maps profile %s', (input, profile, profileRow) => {
    const key = imported([[{ p: input }, 'A']]).keys[0]
    expect(key.keycapStyle).toEqual({ profile, ...(profileRow === undefined ? {} : { profileRow }), color: '#CCCCCC' })
  })
  it.each(['unknown-profile', 'JEWEL'])('warns and falls back for %s without guessing JEWEL', p => {
    const result = importKle(JSON.stringify([[{ p }, 'A']]))
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.layout.keys[0].keycapStyle).toEqual({ profile: 'DSA', color: '#CCCCCC' })
    expect(result.issues[0].code).toBe('kle.unknown_profile')
  })
  it.each(['SA SPACE', 'SA R9007199254740993'])('retains base profile and warns for unrepresentable row %s', p => {
    const result = importKle(JSON.stringify([[{ p }, 'A']]))
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.layout.keys[0].keycapStyle).toEqual({ profile: 'SA', color: '#CCCCCC' })
    expect(result.issues[0].code).toBe('kle.unsupported_profile_row')
  })
  it.each([['cherry', 'mx'], ['alps', 'alps'], ['', undefined], ['unknown', 'other']])('maps effective mount %s', (mount, expected) => {
    const layout = imported([{ switchMount: mount }, ['A']])
    expect(layout.keys[0].switchMount).toBe(expected)
  })
  it('resolves each switch field once with Key-state priority and empty-state inheritance', () => {
    const layout = imported([{ switchMount: 'cherry', switchBrand: 'Default brand', switchType: 'Default type' },
      ['A', { sm: 'alps', sb: 'Key brand' }, 'B', { sm: '', sb: '', st: 'Key type' }, 'C'], ['D']])
    expect(layout.keys.map(k => k.switchMount)).toEqual(['mx', 'alps', 'alps', 'alps'])
    expect(layout.keys.map(k => [k.kleSemantic?.switchBrand, k.kleSemantic?.switchType])).toEqual([
      ['Default brand', 'Default type'], ['Key brand', 'Default type'], ['Key brand', 'Key type'], ['Key brand', 'Key type'],
    ])
  })
  it('stores true flags semantically and omits default false flags', () => {
    const keys = imported([[{ n: true, d: true, g: true }, 'A', 'B', { g: false }, 'C']]).keys
    expect(keys.map(k => k.kleSemantic)).toEqual([{ nub: true, ghost: true, decal: true }, { ghost: true }, undefined])
    expect(keys[0].shape.stepped).toBe(false)
  })
  it('maps metadata strings without interpretation', () => {
    const metadata = { name: 'N', author: 'Author', notes: '# Markdown\n<b>notes</b>', backcolor: '#abcdef', radii: '6px', background: 'background: url(x)' }
    const layout = imported([metadata, ['A']])
    expect(layout.metadata).toEqual({ name: 'N', author: 'Author', description: '# Markdown\n<b>notes</b>' })
    expect(layout.appearance.backgroundColor).toBe('#ABCDEF')
    expect(layout.kleSemantic).toEqual({ radii: '6px', background: 'background: url(x)' })
    expect(layout.kleRoundTrip?.originalRows).toEqual([metadata, ['A']])
  })
  it('retains complex background only in originalRows and warns', () => {
    const source = [{ background: { name: 'Image', style: 'url(x)', future: { x: 1 } }, radii: '2px' }, ['A']]
    const result = importKle(JSON.stringify(source))
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.layout.kleSemantic).toEqual({ radii: '2px' })
      expect(result.layout.kleRoundTrip?.originalRows).toEqual(source)
    }
    expect(result.issues[0].code).toBe('kle.unsupported_background')
  })
})

describe('KLE Import errors and safety', () => {
  it.each(['', '[', "[['A']]", '[["A",]]', 'not JSON'])('returns a parse issue for %j', text => {
    const result = importKle(text)
    expect(result).toMatchObject({ ok: false, issues: [{ severity: 'parse-error', code: 'kle.json_syntax', path: '', message: expect.any(String) }] })
    expect(result).not.toHaveProperty('layout')
  })
  it.each(['{}', 'null', '42', '"A"', '[null]', '[[1]]', '[[[]]]', '[[],{}]', '[[{"w":"2"},"A"]]',
    '[[{"fa":[null]},"A"]]', '[[{"a":8},"A"]]', '[[{"x":1e400},"A"]]', '[[{"x":-1e400},"A"]]',
    '[[{"x":1.7976931348623157e308},{"x":1.7976931348623157e308},"A"]]',
  ])('returns a stable format issue, not a thrown exception: %s', text => {
    const result = importKle(text)
    expect(result).toMatchObject({ ok: false, issues: [{ severity: 'error', code: 'kle.invalid_data', path: '', message: expect.any(String) }] })
    expect(result).not.toHaveProperty('layout')
    expect(result.issues[0]).not.toBeInstanceOf(Error)
  })
  it('rejects non-finite geometry created by World transform through Semantic Validation', () => {
    const result = importKle('[[{"r":45,"rx":1e308},"A"],[{"x":-1e308},{"x":-1e308},"B"]]')
    expect(result.ok).toBe(false)
    expect(result.issues.some(i => i.code === 'number.non_finite')).toBe(true)
    expect(result).not.toHaveProperty('layout')
  })
  it.each([
    { properties: { p: 'unknown-profile' }, code: 'kle.unknown_profile' },
    { properties: { p: 'SA SPACE' }, code: 'kle.unsupported_profile_row' },
    { properties: { sm: 'unknown' }, code: 'kle.unknown_switch_mount' },
    { properties: { c: 'invalid-color' }, code: 'color.non_canonical' },
    { properties: {}, code: 'switch.missing' },
    { properties: { w: .85, sm: 'cherry' }, code: 'switch.incompatible_width' },
  ])('keeps warning-only input editable: $code', ({ properties, code }) => {
    const result = importKle(JSON.stringify([[properties, 'A']]))
    expect(result.ok).toBe(true)
    expect(result.issues).toContainEqual(expect.objectContaining({ severity: 'warning', code }))
  })
  it('orders adapter issues by Key then layout, followed by Semantic Validation, deterministically', () => {
    const text = JSON.stringify([{ background: { style: 'x' } }, [{ p: 'unknown', sm: 'unknown', c: 'bad' }, 'A', { p: 'SA SPACE' }, 'B']])
    const result = importKle(text)
    expect(result.ok).toBe(true)
    expect(result.issues.map(i => i.code)).toEqual([
      'kle.unknown_profile', 'kle.unknown_switch_mount', 'kle.unsupported_profile_row', 'kle.unknown_switch_mount',
      'kle.unsupported_background', 'color.non_canonical', 'color.non_canonical',
    ])
    expect(importKle(text)).toEqual(result)
  })
  it('owns source independently from Formal Model and separate imports', () => {
    const input = [{ name: 'Original', background: { style: 'image' }, future: { value: [1, 2] } },
      [{ r: 15, rx: 3, ry: 2, p: 'SA R3' }, 'A', 'B']]
    const baseline = structuredClone(input)
    const text = JSON.stringify(input)
    const layout = imported(input)
    const other = imported(input)
    expect(layout.kleRoundTrip?.originalRows).toEqual(input)
    const raw = layout.kleRoundTrip!.originalRows as typeof input
    expect(raw).not.toBe(input)
    layout.keys[1].position.x = 999
    layout.keys[1].legend.text['top-left'] = 'changed'
    layout.metadata.name = 'changed'
    expect(raw).toEqual(baseline)
    const formal = structuredClone(layout.keys)
    raw.splice(0, raw.length)
    expect(layout.keys).toEqual(formal)
    expect(input).toEqual(baseline)
    expect(other).toEqual(imported(JSON.parse(text)))
    expect(layout.keys[1].kleRoundTrip?.originalPosition).toEqual({ x: 4, y: 2 })
  })
  it('normalization neither mutates nor shares mutable intermediate values', () => {
    const intermediate = deserializeKleSerializedData([{ switchMount: 'cherry', background: { style: 'x' } }, [{ p: 'SA R3' }, 'A', 'B']])
    const before = structuredClone(intermediate)
    freeze(intermediate)
    const a = normalizeKle(intermediate).layout
    const b = normalizeKle(intermediate).layout
    a.keys[0].position.x = 8
    a.keys[0].shape.primary.width = 8
    a.keys[0].legend.text['top-left'] = 'changed'
    a.editor.gridSpacing.x = .125
    expect(intermediate).toEqual(before)
    expect(a.keys[1].legend.text['top-left']).toBe('B')
    expect(b).toEqual(normalizeKle(intermediate).layout)
    expect(createDefaultLayout({ name: '' }).editor.gridSpacing.x).toBe(.25)
  })
  it.each(['__proto__', 'constructor', 'prototype'])('preserves unknown %s only in originalRows without prototype pollution', name => {
    const field = JSON.stringify(name)
    const text = `[{${field}:{"polluted":true}},[{${field}:{"prototype":{"polluted":true}}},"A"]]`
    const prototypes = [Object.prototype, Array.prototype, Function.prototype]
    const before = prototypes.map(p => Object.getOwnPropertyDescriptors(p))
    const result = importKle(text)
    const after = prototypes.map(p => Object.getOwnPropertyDescriptors(p))
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.layout.kleRoundTrip?.originalRows).toEqual(JSON.parse(text))
    after.forEach((descriptors, index) => {
      expect(Reflect.ownKeys(descriptors)).toEqual(Reflect.ownKeys(before[index]))
      for (const key of Reflect.ownKeys(descriptors)) {
        const old = Reflect.get(before[index], key) as PropertyDescriptor
        const current = Reflect.get(descriptors, key) as PropertyDescriptor
        for (const f of ['value', 'get', 'set', 'writable', 'enumerable', 'configurable'] as const) expect(current[f]).toBe(old[f])
      }
    })
  })
})

describe('KLE integration with existing Core', () => {
  const examples = [
    { name: 'regular rows', input: [{ name: 'Rows', switchMount: 'cherry' }, ['A', 'B', 'C'], ['D', 'E']] },
    { name: 'rotated ISO, profiles and semantics', input: [
      { name: 'N', author: 'Author', notes: 'Notes\n日本語', backcolor: '#abcdef', switchMount: 'cherry', switchBrand: 'Brand', switchType: 'Type', radii: '6px', background: 'background: image' },
      [{ r: 15, rx: 3, ry: 2, w: 1.25, h: 2, x2: -.25, w2: 1.5, h2: 1, l: true, n: true, p: 'DCS R1', a: 0,
        t: '#123456\n#abcdef', f: 1, fa: [1, 9] }, '<b>A</b>\n日本語', { p: 'SA R3', sm: 'alps', g: true }, 'B'],
      [{ r: -15, rx: -2, ry: 1, g: false, d: true }, 'C'],
    ] },
    { name: 'warning values and source-only background', input: [{ background: { style: 'x' } }, [{ p: 'unknown', sm: 'unknown', c: 'invalid-color', w: .85 }, 'A']] },
    { name: 'all legend slots', input: [[{ a: 0 }, 'A\nB\nC\nD\nE\nF\nG\nH\nI\nJ\nK\nL']] },
  ]
  it.each(examples)('preserves canonical model meaning through KLE -> TOML -> Import: $name', ({ input }) => {
    const before = imported(input)
    const unchanged = structuredClone(before)
    freeze(before)
    const exported = exportToml(before)
    if (!exported.ok) throw new Error(JSON.stringify(exported.issues))
    const result = importToml(exported.text)
    if (!result.ok) throw new Error(JSON.stringify(result.issues))
    expect(projected(result.layout)).toEqual(projected(before))
    expect(result.layout.kleRoundTrip).toBeUndefined()
    expect(result.layout.keys.every(k => k.kleRoundTrip === undefined)).toBe(true)
    expect(before).toEqual(unchanged)
    const second = exportToml(result.layout)
    expect(second.ok && second.text).toBe(exported.text)
  })
  it('uses imported formal geometry directly for bounds, previews and history snapshots', () => {
    const keys = imported([[{ r: 15, rx: 3, ry: 2 }, 'A', 'B']]).keys
    const baseline = structuredClone(keys)
    freeze(keys)
    const snapshots = snapshotGeometry(keys)
    expect(keyWorldBounds(snapshots[1])).toEqual(keyWorldBounds(keys[1]))
    expect(snapshots[1]).not.toHaveProperty('kleRoundTrip')
    const moved = previewMove(keys, { x: 0, y: 0 }, { x: .123456789, y: -.25 }, { snapMode: 'free', gridSpacing: { x: .25, y: .25 }, anchorKeyId: 'key-1' }).geometry
    expect(moved[1].position.x).toBe(keys[1].position.x + .123456789)
    const rotated = previewRotation(keys, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: 0 })
    expect(rotated[1].rotation).toBe(105)
    expect(rotated[1].position.x).toBeCloseTo(-keys[1].position.y, 10)
    expect(keys).toEqual(baseline)
  })
})
