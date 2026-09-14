import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { createDefaultGroup, createDefaultJewelStyle, createDefaultKey, createDefaultLayout, createDefaultTag } from '../model/defaults'
import { LEGEND_POSITIONS } from '../model/layout'
import type { Key, KeyboardLayout } from '../model/layout'
import { hasValidationErrors, isCanonicalColor, validateKeyboardLayout } from './layout'

function model(): KeyboardLayout {
  const layout = createDefaultLayout({ name: 'Test' })
  layout.keys.push(createDefaultKey({ id: 'k', position: { x: -2, y: -3 }, primary: { width: 1.25, height: 2 }, secondary: { offsetX: -0.25, offsetY: -0.1, width: 1.5, height: 1 }, stepped: true }))
  layout.groups.push(createDefaultGroup('g', 'Group'))
  layout.tags.push(createDefaultTag('t', 'Tag'))
  return layout
}
const geometryFields: [string, (key: Key, value: number) => Key][] = [
  ['position.x', (k, v) => ({ ...k, position: { ...k.position, x: v } })],
  ['position.y', (k, v) => ({ ...k, position: { ...k.position, y: v } })],
  ['rotation', (k, v) => ({ ...k, rotation: v })],
  ...(['width', 'height'] as const).map(field => [`shape.primary.${field}`, (k: Key, v: number) => ({ ...k, shape: { ...k.shape, primary: { ...k.shape.primary, [field]: v } } })] as [string, (k: Key, v: number) => Key]),
  ...(['offsetX', 'offsetY', 'width', 'height'] as const).map(field => [`shape.secondary.${field}`, (k: Key, v: number) => ({ ...k, shape: { ...k.shape, secondary: { ...k.shape.secondary!, [field]: v } } })] as [string, (k: Key, v: number) => Key]),
]

describe('Semantic Errors', () => {
  it.each(['keys', 'groups', 'tags'] as const)('rejects duplicate IDs in %s with a distinct code', collection => {
    const layout = model()
    if (collection === 'keys') layout.keys.push({ ...layout.keys[0] })
    else if (collection === 'groups') layout.groups.push({ ...layout.groups[0] })
    else layout.tags.push({ ...layout.tags[0] })
    const kind = { keys: 'key', groups: 'group', tags: 'tag' }[collection]
    expect(validateKeyboardLayout(layout)).toEqual([expect.objectContaining({ severity: 'error', code: `id.duplicate_${kind}`, path: `${collection}[1].id` })])
  })
  it('allows identical strings across separate ID namespaces', () => {
    const layout = model()
    layout.groups[0].id = 'k'
    layout.tags[0].id = 'k'
    layout.keys[0].groupId = 'k'
    layout.keys[0].tagIds = ['k']
    expect(validateKeyboardLayout(layout)).toEqual([])
  })
  describe.each([NaN, Infinity, -Infinity])('non-finite Geometry: %s', value => {
    it.each(geometryFields)('reports %s', (path, replace) => {
      const layout = model()
      layout.keys[0] = replace(layout.keys[0], value)
      expect(validateKeyboardLayout(layout)).toContainEqual(expect.objectContaining({ severity: 'error', code: 'number.non_finite', path: `keys[0].${path}`, entityId: 'k' }))
    })
  })
  describe.each([0, -0.1])('non-positive size: %s', value => {
    it.each(geometryFields.filter(([path]) => path.endsWith('width') || path.endsWith('height')))('rejects %s', (path, replace) => {
      const layout = model()
      layout.keys[0] = replace(layout.keys[0], value)
      expect(validateKeyboardLayout(layout)).toContainEqual(expect.objectContaining({ severity: 'error', code: 'geometry.non_positive_size', path: `keys[0].${path}` }))
    })
  })
  it.each([0.049, -1, NaN, Infinity, -Infinity])('rejects invalid grid size %s', value => {
    const layout = model()
    layout.editor.gridSpacing.x = value
    expect(validateKeyboardLayout(layout)).toContainEqual(expect.objectContaining({ severity: 'error', path: 'editor.gridSpacing.x' }))
  })
  it.each([-0.1, 1.1, NaN, Infinity, -Infinity])('rejects invalid group opacity %s', value => {
    const layout = model()
    layout.editor.groupOpacity = value
    expect(validateKeyboardLayout(layout)).toContainEqual(expect.objectContaining({ severity: 'error', path: 'editor.groupOpacity' }))
  })
  it.each([-20, 360, 1440])('accepts finite rotation %s, negative geometry and grid 0.125 without normalization', rotation => {
    const layout = model()
    layout.keys[0] = { ...layout.keys[0], rotation }
    layout.editor.gridSpacing.x = 0.125
    for (const opacity of [0, 1]) {
      layout.editor.groupOpacity = opacity
      expect(validateKeyboardLayout(layout)).toEqual([])
    }
    expect(layout.keys[0].rotation).toBe(rotation)
    expect(layout.keys[0].position.x).toBe(-2)
    expect(layout.keys[0].shape.secondary!.offsetX).toBe(-0.25)
    layout.editor.gridSpacing.x = 0.05
    expect(validateKeyboardLayout(layout)).toEqual([])
  })
  it('checks optional non-finite numeric style/legend values and profile row support', () => {
    const layout = model()
    layout.keys[0].keycapStyle.profileRow = NaN
    layout.keys[0].legend.defaultSize = Infinity
    layout.keys[0].legend.sizes['front-right'] = -Infinity
    expect(validateKeyboardLayout(layout).map(issue => [issue.code, issue.path])).toEqual([
      ['number.non_finite', 'keys[0].keycapStyle.profileRow'], ['number.non_finite', 'keys[0].legend.defaultSize'], ['number.non_finite', 'keys[0].legend.sizes.front-right'],
    ])
    layout.keys[0].keycapStyle.profileRow = 100
    layout.keys[0].legend.defaultSize = 3
    layout.keys[0].legend.sizes['front-right'] = 4
    expect(validateKeyboardLayout(layout)).toEqual([expect.objectContaining({
      code: 'profile_row.ignored', severity: 'warning', path: 'keys[0].keycapStyle.profileRow',
    })])
  })
})

describe('Semantic Warnings', () => {
  it.each([
    ['DSA', 4, 'profile_row.ignored'], ['JEWEL', 2.5, 'profile_row.ignored'],
    ['DCS', 7, 'profile_row.unsupported'], ['DCS', 2.5, 'profile_row.unsupported'],
    ['OEM', 5, 'profile_row.unsupported'], ['SA', 0, 'profile_row.unsupported'],
  ] as const)('retains %s row %s with %s', (profile, row, code) => {
    const layout = model()
    layout.keys[0].keycapStyle = profile === 'JEWEL'
      ? { ...createDefaultJewelStyle(), profileRow: row }
      : { profile, profileRow: row, color: '#F5F3ED' }
    const before = structuredClone(layout)
    expect(validateKeyboardLayout(layout)).toEqual([expect.objectContaining({ code, severity: 'warning' })])
    expect(layout).toEqual(before)
  })
  it.each([
    ['reference.missing_group', (l: KeyboardLayout) => { l.keys[0].groupId = 'missing' }],
    ['reference.missing_tag', (l: KeyboardLayout) => { l.keys[0].tagIds = ['missing'] }],
    ['reference.duplicate_tag', (l: KeyboardLayout) => { l.keys[0].tagIds = ['t', 't'] }],
    ['switch.missing', (l: KeyboardLayout) => { delete l.keys[0].switchMount }],
    ['shape.stepped_without_secondary', (l: KeyboardLayout) => { delete l.keys[0].shape.secondary }],
  ] as const)('reports %s without rejecting or changing the model', (code, change) => {
    const layout = model()
    change(layout)
    const before = structuredClone(layout)
    const issues = validateKeyboardLayout(layout)
    expect(issues).toEqual([expect.objectContaining({ code, severity: 'warning', entityId: 'k' })])
    expect(hasValidationErrors(issues)).toBe(false)
    expect(layout).toEqual(before)
  })
  describe.each([0.85, 1, 2])('width %s', width => {
    it.each(['mx', 'alps', 'other', 'choc-v1', 'choc-v2'] as const)('checks mount %s', mount => {
      const layout = model()
      layout.keys[0].shape.primary.width = width
      layout.keys[0].switchMount = mount
      const issues = validateKeyboardLayout(layout)
      if (width < 1 && mount !== 'choc-v1' && mount !== 'choc-v2') expect(issues).toEqual([expect.objectContaining({ code: 'switch.incompatible_width', severity: 'warning' })])
      else expect(issues).toEqual([])
    })
  })
  it('reports both unspecified and incompatible mount for a sub-unit key', () => {
    const layout = model()
    layout.keys[0].shape.primary.width = 0.9
    delete layout.keys[0].switchMount
    expect(validateKeyboardLayout(layout).map(issue => issue.code)).toEqual(['switch.missing', 'switch.incompatible_width'])
  })
  it.each([
    ['appearance.backgroundColor', (l: KeyboardLayout) => { l.appearance.backgroundColor = 'red' }],
    ['keys[0].keycapStyle.color', (l: KeyboardLayout) => { l.keys[0].keycapStyle = { profile: 'DSA', color: '#fff' } }],
    ['keys[0].keycapStyle.baseColor', (l: KeyboardLayout) => { l.keys[0].keycapStyle = { ...createDefaultJewelStyle(), baseColor: '#aaaaaa' } }],
    ['keys[0].keycapStyle.stoneColor', (l: KeyboardLayout) => { l.keys[0].keycapStyle = { ...createDefaultJewelStyle(), stoneColor: 'purple' } }],
    ['groups[0].color', (l: KeyboardLayout) => { l.groups[0].color = '#12345' }],
    ['tags[0].color', (l: KeyboardLayout) => { l.tags[0].color = '#FFFFFF00' }],
    ['keys[0].legend.defaultColor', (l: KeyboardLayout) => { l.keys[0].legend.defaultColor = 'black' }],
    ['keys[0].legend.colors.front-left', (l: KeyboardLayout) => { l.keys[0].legend.colors['front-left'] = '#000000\n' }],
  ] as const)('reports non-canonical color at %s', (path, change) => {
    const layout = model()
    change(layout)
    const before = structuredClone(layout)
    expect(validateKeyboardLayout(layout)).toEqual([expect.objectContaining({ severity: 'warning', code: 'color.non_canonical', path })])
    expect(layout).toEqual(before)
  })
  it.each([['#ABCDEF', true], ['#012345', true], ['#abcdef', false], ['#AbC123', false], ['#ABC', false], [' #ABCDEF', false], ['#ABCDEG', false], ['#ABCDEF\n', false]] as const)('canonical color %s: %s', (value, expected) => {
    expect(isCanonicalColor(value)).toBe(expected)
  })
})

it('collects simultaneous issues in stable field/entity order, independent of Legend object insertion', () => {
  const layout = model()
  layout.appearance.backgroundColor = 'bad'
  const key = layout.keys[0]
  key.groupId = 'missing'
  key.tagIds = ['missing', 'missing']
  delete key.switchMount
  key.keycapStyle = { profile: 'DSA', color: 'bad' }
  key.legend.colors = { 'front-right': 'bad', 'top-left': 'bad' }
  layout.groups[0].color = 'bad'
  layout.tags[0].color = 'bad'
  const issues = validateKeyboardLayout(layout)
  expect(issues.map(issue => issue.path)).toEqual([
    'appearance.backgroundColor', 'keys[0].groupId', 'keys[0].tagIds[0]', 'keys[0].tagIds[1]', 'keys[0].tagIds[1]',
    'keys[0].switchMount', 'keys[0].keycapStyle.color', 'keys[0].legend.colors.top-left', 'keys[0].legend.colors.front-right', 'groups[0].color', 'tags[0].color',
  ])
  expect(issues.map(issue => issue.code)).toEqual(['color.non_canonical', 'reference.missing_group', 'reference.missing_tag', 'reference.missing_tag', 'reference.duplicate_tag', 'switch.missing', 'color.non_canonical', 'color.non_canonical', 'color.non_canonical', 'color.non_canonical', 'color.non_canonical'])
  expect(validateKeyboardLayout(layout)).toEqual(issues)
  key.legend.colors = { 'top-left': 'bad', 'front-right': 'bad' }
  expect(validateKeyboardLayout(layout)).toEqual(issues)
  expect(hasValidationErrors(issues)).toBe(false)
  layout.editor.gridSpacing.x = NaN
  expect(hasValidationErrors(validateKeyboardLayout(layout))).toBe(true)
})

it('traverses all twelve Legend color positions in spec order', () => {
  const layout = model()
  for (const position of [...LEGEND_POSITIONS].reverse()) layout.keys[0].legend.colors[position] = 'bad'
  expect(validateKeyboardLayout(layout).map(issue => issue.path)).toEqual(LEGEND_POSITIONS.map(p => `keys[0].legend.colors.${p}`))
})

it('never mutates a deeply frozen model, references, Unicode, compatibility data or hints', () => {
  const layout = model()
  layout.keys[0] = { ...layout.keys[0], rotation: -20 }
  layout.keys[0].tagIds = ['missing', 'missing']
  layout.keys[0].legend.text = { center: '日本語\n◆', 'front-right': '' }
  layout.keys[0].legend.kleHtml = { center: '<b>HTML</b>' }
  layout.keys[0].kleSemantic = { nub: true, switchBrand: 'Brand' }
  layout.keys[0].kleRoundTrip = { originalPosition: { x: 0, y: 0 }, originalRotation: { x: 0, y: 0, angle: 15 } }
  layout.kleSemantic = { background: 'image', radii: '6px' }
  layout.kleRoundTrip = { originalRows: [['A']] }
  layout.tomlRunHints = [{ keyIds: ['missing'], direction: '-column', sourceOrder: 0 }]
  function freeze(value: unknown) {
    if (typeof value === 'object' && value !== null) { Object.values(value).forEach(freeze); Object.freeze(value) }
  }
  const before = structuredClone(layout)
  freeze(layout)
  expect(validateKeyboardLayout(layout).map(issue => issue.code)).toEqual(['reference.missing_tag', 'reference.missing_tag', 'reference.duplicate_tag'])
  expect(layout).toEqual(before)
})

it('valid finite Geometry produces no Geometry Errors (fast-check)', () => {
  const finite = (min: number, max: number) => fc.double({ min, max, noNaN: true, noDefaultInfinity: true })
  const coordinate = finite(-1000, 1000)
  const size = fc.record({ width: finite(0.1, 10), height: finite(0.1, 10) })
  fc.assert(fc.property(fc.record({ x: coordinate, y: coordinate }), size, size, coordinate, coordinate, finite(-1440, 1440), (position, primary, secondarySize, offsetX, offsetY, rotation) => {
    const layout = model()
    layout.keys[0] = { ...createDefaultKey({ id: 'k', position, primary, secondary: { ...secondarySize, offsetX, offsetY } }), rotation }
    expect(validateKeyboardLayout(layout)).toEqual([])
  }), { seed: 20260909, numRuns: 1000 })
})
