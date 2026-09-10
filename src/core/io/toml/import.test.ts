import { describe, expect, it } from 'vitest'
import spec from '../../../../docs/specs/03-keyboard-layout-builder-toml-spec.md?raw'
import { parseTomlValues } from './parser'
import { importToml } from './import'
import { normalizeToml } from './normalize'
import { validateTomlSchema } from './schema'
import { LEGEND_POSITIONS } from '../../model/layout'
import { nextEntityId } from '../../model/id'

function success(text: string) {
  const result = importToml(text)
  expect(result.ok, JSON.stringify(result.issues)).toBe(true)
  if (!result.ok) throw new Error('Expected successful import')
  return result
}
const keyDoc = (attributes = '') => `version = 1\n[[key]]\nposition = [0, 0]\n${attributes}`

it.each(['version = ', 'version = 1\n[metadata]\nname = "unclosed', 'version = 1\n[[key]'])('returns parse errors for %s', text => {
  const result = importToml(text)
  expect(result.ok).toBe(false)
  expect(result).not.toHaveProperty('layout')
  expect(result.issues[0]).toMatchObject({ severity: 'parse-error', code: 'toml.syntax', path: '' })
})

describe('strict schema', () => {
  it.each([
    ['', 'version'], ['version = 2', 'version'], ['version = "1"', 'version'], ['version = 1.0', 'version'], ['version = true', 'version'],
    ['version = 1\nunknown = 1', 'unknown'], ['version = 1\n[unknown]', 'unknown'],
    ['version = 1\n[metadata]\nwrong = 1', 'metadata.wrong'],
    ['version = 1\n[editor]\nwrong = 1', 'editor.wrong'],
    ['version = 1\n[appearance]\nwrong = 1', 'appearance.wrong'],
    ['version = 1\n[defaults.run]', 'defaults.run'],
    ['version = 1\n[defaults.key]\nposition = [0,0]', 'defaults.key.position'],
    ['version = 1\n[defaults.group]\nname = "x"', 'defaults.group.name'],
    ['version = 1\n[defaults.tag]\nid = "x"', 'defaults.tag.id'],
    [keyDoc('wrong = 1'), 'key[0].wrong'],
    ['version = 1\n[[run]]\nstart = [0,0]\nkeys = []\nwrong = 1', 'run[0].wrong'],
    ['version = 1\n[[group]]\nwrong = 1', 'group[0].wrong'],
    ['version = 1\n[[tag]]\nwrong = 1', 'tag[0].wrong'],
    ['version = 1\n[kle]\nwrong = 1', 'kle.wrong'],
    [keyDoc('[key.kle]\nwrong = 1'), 'key[0].kle.wrong'],
    [keyDoc('profile = "unknown"'), 'key[0].profile'],
    [keyDoc('switch_mount = "unknown"'), 'key[0].switch_mount'],
    ['version = 1\n[editor]\nsnap_mode = "unknown"', 'editor.snap_mode'],
    ['version = 1\n[[key]]', 'key[0].position'],
    [keyDoc('offset = [1,1]'), 'key[0].offset'], [keyDoc('rotation_offset = 10'), 'key[0].rotation_offset'],
    ...['position = [0,0]', 'id = "x"', 'offset = [0,0]', 'rotation_offset = 1', 'kle = {}'].map(field => [`version = 1\n[[run]]\nstart = [0,0]\nkeys = []\n${field}`, `run[0].${field.split(' ')[0]}`]),
    ['version = 1\n[[run]]\nstart = [0,0]\nkeys = [{rotation = 1}]', 'run[0].keys[0].rotation'],
    ['version = 1\n[[run]]\nstart = [0,0]', 'run[0].keys'],
    ['version = 1\n[[run]]\nkeys = []', 'run[0].start'],
    ...['0', '-1', 'inf', 'nan'].map(pitch => [`version = 1\n[[run]]\nstart = [0,0]\nkeys = []\npitch = ${pitch}`, 'run[0].pitch']),
    ['version = 1\n[[run]]\nstart = [0,0]\nkeys = []\nrotation_origin = "center"', 'run[0].rotation_origin'],
    ['version = 1\n[[run]]\nstart = [0,0]\nkeys = []\ndirection = "diagonal"', 'run[0].direction'],
    [keyDoc('profile = "JEWEL"\ncolor = "#FFFFFF"'), 'key[0]'],
    [keyDoc('profile = "DSA"\nbase_color = "#FFFFFF"'), 'key[0]'],
    [keyDoc('legend = { middle = "A" }'), 'key[0].legend.middle'],
    [keyDoc('label = "A"'), 'key[0].label'],
    ...['0', '10', '3.0', '"3"'].map(size => [keyDoc(`legend_size = ${size}`), 'key[0].legend_size']),
    [keyDoc('legend_sizes = { center = 10 }'), 'key[0].legend_sizes.center'],
    [keyDoc('profile_row = 1.0'), 'key[0].profile_row'],
    [keyDoc('secondary = { size = [1,1] }'), 'key[0].secondary.offset'],
    [keyDoc('secondary = { offset = [0,0] }'), 'key[0].secondary.size'],
    [keyDoc('secondary = { offset = [0,0], size = [1,1], wrong = 1 }'), 'key[0].secondary.wrong'],
  ])('rejects %s at %s', (text, path) => {
    const result = importToml(text)
    expect(result.ok).toBe(false)
    expect(result).not.toHaveProperty('layout')
    expect(result.issues).toContainEqual(expect.objectContaining({ severity: 'error', path }))
  })
  it.each(['"bad"', 'true', '[1]', '[1,2,3]', '[1,"a"]', '1979-05-27', '{}'])('rejects invalid position type %s', position => {
    expect(importToml(`version = 1\n[[key]]\nposition = ${position}`).ok).toBe(false)
  })
  it.each(['metadata = []', 'group = {}', 'key = {}', 'editor = 1979-05-27', 'run = ["A"]', 'defaults = false'])('rejects wrong table/array shape %s', field => {
    expect(importToml(`version = 1\n${field}`).ok).toBe(false)
  })
})

it('uses TOML builtins without UI switch-mount or small-key defaults', () => {
  const { layout, issues } = success(keyDoc())
  expect(layout.metadata).toEqual({ name: '' })
  expect(layout.appearance.backgroundColor).toBe('#E8E8E8')
  expect(layout.editor).toEqual({ gridSpacing: { x: 0.25, y: 0.25 }, measurementUnit: 'u', snapMode: 'grid', showGrid: true, showGroups: true, groupOpacity: 0.25 })
  expect(layout.keys[0]).toEqual({ id: 'key-1', position: { x: 0, y: 0 }, rotation: 0, shape: { primary: { width: 1, height: 1 }, stepped: false }, keycapStyle: { profile: 'DSA', color: '#F5F3ED' }, tagIds: [], legend: { text: {}, colors: {}, sizes: {} } })
  expect(issues.map(i => i.code)).toEqual(['switch.missing'])
  const small = success(keyDoc('size = [0.85,1]')).layout.keys[0]
  expect(small.keycapStyle.profile).toBe('DSA')
  expect(small.switchMount).toBeUndefined()
  expect(success('version = 1').layout.keys).toEqual([])
})

it('replaces scalar, arrays and complete objects at each inheritance level', () => {
  const { layout } = success(`version = 1
[defaults.key]
size = [2,2]
rotation = 10
profile = "SA"
profile_row = 2
tags = ["default"]
legend = { top_left = "D", center = "D" }
legend_colors = { top_left = "#111111", center = "#111111" }
legend_sizes = { top_left = 1 }
secondary = { offset = [-1,0], size = [3,2] }
[[run]]
start = [0,0]
size = [1.5,1]
tags = ["run"]
legend = { center = "R" }
legend_colors = { center = "#222222" }
secondary = { offset = [0,0], size = [2,1] }
keys = [{}, { size = [1,1], tags = ["item"], legend = { front_center = "I" }, legend_colors = { front_center = "#333333" }, legend_sizes = {}, secondary = { offset = [-0.25,0], size = [1.25,1] } }]
[[key]]
position = [5,5]
legend = "independent"
tags = []`)
  const [run, item, independent] = layout.keys
  expect(run.shape.primary).toEqual({ width: 1.5, height: 1 })
  expect(run.legend.text).toEqual({ center: 'R' })
  expect(run.legend.colors).toEqual({ center: '#222222' })
  expect(run.tagIds).toEqual(['run'])
  expect(item.legend.text).toEqual({ 'front-center': 'I' })
  expect(item.legend.colors).toEqual({ 'front-center': '#333333' })
  expect(item.legend.sizes).toEqual({})
  expect(item.tagIds).toEqual(['item'])
  expect(item.shape.secondary).toEqual({ offsetX: -0.25, offsetY: 0, width: 1.25, height: 1 })
  expect(independent.tagIds).toEqual([])
  expect(independent.legend.text).toEqual({ center: 'independent' })
  expect(independent.shape.primary).toEqual({ width: 2, height: 2 })
  expect(layout.keys.map(k => k.rotation)).toEqual([10, 10, 10])
})

it.each(['key', 'group', 'tag'] as const)('reserves explicit %s IDs before assigning smallest available numbers', kind => {
  const entity = (id?: string) => `[[${kind}]]\n${id === undefined ? '' : `id = "${id}"\n`}${kind === 'key' ? 'position = [0,0]\n' : ''}`
  const { layout } = success(`version = 1\n${entity()}${entity(`${kind}-5`)}${entity('esc')}${entity()}${entity(`${kind}-1`)}`)
  const collection = kind === 'key' ? layout.keys : kind === 'group' ? layout.groups : layout.tags
  expect(collection.map(e => e.id)).toEqual([`${kind}-2`, `${kind}-5`, 'esc', `${kind}-3`, `${kind}-1`])
  expect(nextEntityId([`${kind}-5`], kind)).toBe(`${kind}-6`)
  if (kind !== 'key') expect(collection.map(e => 'name' in e ? e.name : '')).toEqual(collection.map(e => e.id))
  const duplicate = importToml(`version = 1\n${entity('esc')}${entity('esc')}`)
  expect(duplicate.ok).toBe(false)
  expect(duplicate.issues[0].code).toBe('toml.duplicate_id')
})

it('reserves IDs across runs and independent keys and keeps run/item order', () => {
  const { layout } = success(`version = 1
[[run]]
start = [0,0]
keys = ["A", { id = "key-5", legend = "B" }, "C"]
[[run]]
start = [0,1]
keys = ["D"]
[[key]]
id = "key-1"
position = [0,2]`)
  expect(layout.keys.map(k => k.id)).toEqual(['key-2', 'key-5', 'key-3', 'key-4', 'key-1'])
  expect(layout.tomlRunHints).toEqual([{ keyIds: ['key-2', 'key-5', 'key-3'], direction: 'row', sourceOrder: 0 }, { keyIds: ['key-4'], direction: 'row', sourceOrder: 1 }])
})

it('applies group/tag defaults, metadata, editor and resolves references after IDs', () => {
  const { layout, issues } = success(`version = 1
[metadata]
name = "N"
author = "A"
description = "D"
[appearance]
background_color = "#ABCDEF"
[editor]
grid_spacing = 0.125
snap_mode = "relative-grid"
show_grid = false
show_groups = false
group_opacity = 0.5
[defaults.group]
color = "#111111"
[defaults.tag]
color = "#222222"
[[group]]
[[tag]]
[[key]]
position = [0,0]
group = "group-1"
tags = ["tag-1"]
switch_mount = "mx"`)
  expect(issues).toEqual([])
  expect(layout.metadata).toEqual({ name: 'N', author: 'A', description: 'D' })
  expect(layout.editor).toEqual({ gridSpacing: { x: 0.125, y: 0.125 }, measurementUnit: 'u', snapMode: 'relative-grid', showGrid: false, showGroups: false, groupOpacity: 0.5 })
  expect(layout.groups[0]).toEqual({ id: 'group-1', name: 'group-1', color: '#111111' })
  expect(layout.tags[0]).toEqual({ id: 'tag-1', name: 'tag-1', color: '#222222' })
})

it('maps all twelve Legend positions, sizes/colors and HTML without interpreting Unicode or HTML', () => {
  const fields = LEGEND_POSITIONS.map(p => p.replaceAll('-', '_'))
  const text = fields.map(p => `${p} = "日本語\\n◆"`).join(', ')
  const colors = fields.map(p => `${p} = "#123456"`).join(', ')
  const sizes = fields.map(p => `${p} = 9`).join(', ')
  const html = fields.map(p => `${p} = "<b>F</b>"`).join(', ')
  const key = success(keyDoc(`legend = { ${text} }\nlegend_color = "#ABCDEF"\nlegend_size = 3\nlegend_colors = { ${colors} }\nlegend_sizes = { ${sizes} }\n[key.kle]\nlegend_html = { ${html} }`)).layout.keys[0]
  expect(key.legend.defaultColor).toBe('#ABCDEF')
  expect(key.legend.defaultSize).toBe(3)
  for (const position of LEGEND_POSITIONS) {
    expect(key.legend.text[position]).toBe('日本語\n◆')
    expect(key.legend.colors[position]).toBe('#123456')
    expect(key.legend.sizes[position]).toBe(9)
    expect(key.legend.kleHtml?.[position]).toBe('<b>F</b>')
  }
})
it.each(['""', '{ center = "", top_left = "" }'])('omits empty Legend %s', value => {
  expect(success(keyDoc(`legend = ${value}`)).layout.keys[0].legend.text).toEqual({})
})

it.each([
  ['profile = "JEWEL"\nbase_color = "#303034"\nstone_color = "#8A63A8"', true],
  ['profile = "JEWEL"\nbase_color = "#303034"', false],
  ['profile = "JEWEL"', false],
])('handles explicit JEWEL and missing colors: %s', (style, valid) => {
  expect(importToml(keyDoc(style)).ok).toBe(valid)
})
it('switches Standard to JEWEL without inheriting Standard color', () => {
  const key = success(`version = 1\n[defaults.key]\nprofile = "DSA"\ncolor = "#FFFFFF"\n[[key]]\nposition = [0,0]\nprofile = "JEWEL"\nbase_color = "#303034"\nstone_color = "purple"`).layout.keys[0]
  expect(key.keycapStyle).toEqual({ profile: 'JEWEL', baseColor: '#303034', stoneColor: 'purple' })
})
it('switches JEWEL to Standard without inheriting JEWEL colors', () => {
  const key = success(`version = 1\n[defaults.key]\nprofile = "JEWEL"\nbase_color = "#303034"\nstone_color = "#8A63A8"\n[[key]]\nposition = [0,0]\nprofile = "SA"`).layout.keys[0]
  expect(key.keycapStyle).toEqual({ profile: 'SA', color: '#F5F3ED' })
})
it('rejects an incompatible color-only override under an inherited JEWEL profile', () => {
  expect(importToml(`version = 1\n[defaults.key]\nprofile = "JEWEL"\nbase_color = "#303034"\nstone_color = "#8A63A8"\n[[key]]\nposition = [0,0]\ncolor = "#FFFFFF"`).ok).toBe(false)
})

it('maps independent Secondary, KLE key/layout data without Round-trip state', () => {
  const { layout } = success(`version = 1
[kle]
background = "image"
radii = "6px"
[[key]]
position = [-1,-2]
size = [1.25,2]
stepped = true
[key.secondary]
offset = [-0.25,-0.1]
size = [1.5,1]
[key.kle]
nub = true
ghost = false
decal = false
switch_brand = "Cherry"
switch_type = "MX Brown"
legend_html = { center = "<b>F</b>" }`)
  expect(layout.kleSemantic).toEqual({ background: 'image', radii: '6px' })
  expect(layout.keys[0].kleSemantic).toEqual({ nub: true, ghost: false, decal: false, switchBrand: 'Cherry', switchType: 'MX Brown' })
  expect(layout.keys[0].shape.secondary).toEqual({ offsetX: -0.25, offsetY: -0.1, width: 1.5, height: 1 })
  expect(layout).not.toHaveProperty('kleRoundTrip')
  expect(layout.keys[0]).not.toHaveProperty('kleRoundTrip')
})

it('returns all semantic warnings with values and stable codes intact', () => {
  const { layout, issues } = success(keyDoc('size = [0.85,1]\ncolor = "red"\ngroup = "missing"\ntags = ["missing","missing"]\nstepped = true'))
  expect(issues.map(i => i.code)).toEqual(['reference.missing_group', 'reference.missing_tag', 'reference.missing_tag', 'reference.duplicate_tag', 'switch.missing', 'switch.incompatible_width', 'shape.stepped_without_secondary', 'color.non_canonical'])
  expect(issues.every(i => i.severity === 'warning')).toBe(true)
  expect(layout.keys[0].tagIds).toEqual(['missing', 'missing'])
  expect(layout.keys[0].keycapStyle.color).toBe('red')
  expect(success(keyDoc('size = [0.9,1]\nswitch_mount = "mx"')).issues.map(i => i.code)).toContain('switch.incompatible_width')
})
it.each([
  [keyDoc('size = [0,1]'), 'geometry.non_positive_size'],
  [keyDoc('secondary = { offset = [-1,0], size = [-1,1] }'), 'geometry.non_positive_size'],
  ['version = 1\n[editor]\ngrid_spacing = 0.04', 'editor.invalid_grid_spacing'],
  ['version = 1\n[editor]\ngroup_opacity = 2', 'editor.invalid_group_opacity'],
])('rejects Semantic Errors with Phase 5 codes: %s', (text, code) => {
  const result = importToml(text)
  expect(result.ok).toBe(false)
  expect(result).not.toHaveProperty('layout')
  expect(result.issues).toContainEqual(expect.objectContaining({ severity: 'error', code }))
})
it('keeps number precision, normalizes rotation and does not snap', () => {
  const key = success('version = 1\n[[key]]\nposition = [1.123456789,-0.000000123]\nsize = [0.876543219,1.123456789]\nrotation = -20').layout.keys[0]
  expect(key.position).toEqual({ x: 1.123456789, y: -0.000000123 })
  expect(key.shape.primary.width).toBe(0.876543219)
  expect(key.rotation).toBe(340)
})

it('imports the unchanged specification complete example deterministically', () => {
  const sample = spec.split('## 16. 完全例')[1].split('```toml')[1].split('```')[0]
  const first = success(sample)
  expect(importToml(sample)).toEqual(first)
  expect(first.issues).toEqual([])
  const { layout } = first
  expect(layout.keys.map(k => k.id)).toEqual(['esc', '1', '2', 'tab', 'q', 'w', 'iso-enter', 'jewel'])
  expect(layout.groups).toHaveLength(1)
  expect(layout.tags).toHaveLength(1)
  expect(layout.tomlRunHints).toHaveLength(2)
  expect(layout.keys[6].shape.secondary?.offsetX).toBe(-0.25)
  expect(layout.keys[7].keycapStyle.profile).toBe('JEWEL')
  expect(layout.keys[7].kleSemantic?.nub).toBe(true)
  expect(layout.keys[1].legend.text).toEqual({ 'top-left': '!', center: '1' })
  expect(layout.editor.gridSpacing.x).toBe(0.25)
})
it('does not mutate input or share inherited objects across keys/imports', () => {
  const text = `version = 1\n[defaults.key]\nlegend = { center = "A" }\ntags = ["x"]\nsecondary = { offset = [-1,0], size = [2,1] }\n[[run]]\nstart = [0,0]\nkeys = [{ kle = { nub = true } }, {}]`
  const raw = validateTomlSchema(parseTomlValues(text)).document!
  function freeze(value: unknown) { if (value !== null && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value) } }
  const before = structuredClone(raw)
  freeze(raw)
  const normalized = normalizeToml(raw)
  expect(raw).toEqual(before)
  const [a, b] = normalized.layout.keys
  a.legend.text.center = 'changed'
  a.tagIds.push('new')
  a.shape.secondary!.width = 99
  expect(b.legend.text.center).toBe('A')
  expect(b.tagIds).toEqual(['x'])
  expect(b.shape.secondary!.width).toBe(2)
  expect(importToml(text)).toEqual(importToml(text))
  expect(success(text).layout.keys[0].legend.text.center).toBe('A')
})

it.each(['SA', 'DSA', 'DCS', 'OEM', 'CHICKLET', 'FLAT', 'DOYS', 'LAK', 'LCK'])('imports Standard Profile %s and integer profile_row without invented row limits', profile => {
  const key = success(keyDoc(`profile = "${profile}"\nprofile_row = 100`)).layout.keys[0]
  expect(key.keycapStyle).toEqual({ profile, profileRow: 100, color: '#F5F3ED' })
})
it.each([
  ['version = 1\n[appearance]\nbackground_color = "red"', 'appearance.backgroundColor'],
  [keyDoc('color = "#abcdef"'), 'keys[0].keycapStyle.color'],
  [keyDoc('profile = "JEWEL"\nbase_color = "red"\nstone_color = "#123456"'), 'keys[0].keycapStyle.baseColor'],
  [keyDoc('profile = "JEWEL"\nbase_color = "#123456"\nstone_color = "red"'), 'keys[0].keycapStyle.stoneColor'],
  ['version = 1\n[[group]]\ncolor = "red"', 'groups[0].color'],
  ['version = 1\n[[tag]]\ncolor = "red"', 'tags[0].color'],
  [keyDoc('legend_color = "red"'), 'keys[0].legend.defaultColor'],
  [keyDoc('legend_colors = { front_left = "red" }'), 'keys[0].legend.colors.front-left'],
])('preserves invalid string colors as semantic warnings: %s', (text, path) => {
  const { issues } = success(text)
  expect(issues).toContainEqual(expect.objectContaining({ severity: 'warning', code: 'color.non_canonical', path }))
})
it.each(['1979-05-27', '07:32:00', '1979-05-27T07:32:00', '1979-05-27T07:32:00Z'])('rejects TOML datetime %s where a string or table is expected', date => {
  expect(importToml(`version = 1\n[metadata]\nname = ${date}`)).toMatchObject({ ok: false, issues: [expect.objectContaining({ severity: 'error', path: 'metadata.name' })] })
  expect(importToml(`version = 1\nmetadata = ${date}`).ok).toBe(false)
})
it.each(['nan', 'inf', '-inf'])('rejects non-finite numeric values %s without throwing', number => {
  for (const text of [keyDoc(`rotation = ${number}`), keyDoc(`size = [${number},1]`), `version = 1\n[editor]\ngrid_spacing = ${number}`, `version = 1\n[editor]\ngroup_opacity = ${number}`]) {
    expect(importToml(text)).toMatchObject({ ok: false, issues: [expect.objectContaining({ severity: 'error', code: 'toml.non_finite' })] })
  }
})
it('preserves literal and multiline Unicode text and differentiates TOML syntax from custom version', () => {
  const { layout } = success(`version = 1\n[metadata]\ndescription = """\nfirst\n日本語\n"""\n[[key]]\nposition = [0,0]\nlegend = 'C:\\keys'`)
  expect(layout.metadata.description).toBe('first\n日本語\n')
  expect(layout.keys[0].legend.text.center).toBe('C:\\keys')
})
it('uses strict TOML 1.0 syntax without parser extensions', () => {
  for (const text of ['version = 1\n[[key]x', 'version = 1\n[key', 'version = 1\nmetadata = { name = "A", }', 'version = 1\nmetadata = null']) {
    expect(importToml(text)).toMatchObject({ ok: false, issues: [expect.objectContaining({ severity: 'parse-error' })] })
  }
})
it('reports unknown fields deterministically regardless of insertion order', () => {
  const first = importToml('version = 1\nz = 1\na = 1\n[metadata]\nz = 1\na = 1')
  const second = importToml('version = 1\na = 1\nz = 1\n[metadata]\na = 1\nz = 1')
  expect(first).toEqual(second)
  expect(first.issues.map(i => i.path)).toEqual(['a', 'z', 'metadata.a', 'metadata.z'])
})
it('keeps ID namespaces independent, including arbitrary strings', () => {
  const { layout } = success(`version = 1\n[[group]]\nid = "esc"\n[[tag]]\nid = "esc"\n[[key]]\nid = "esc"\nposition = [0,0]\ngroup = "esc"\ntags = ["esc"]`)
  expect(layout.keys[0].groupId).toBe('esc')
  expect(layout.keys[0].tagIds).toEqual(['esc'])
})
it('does not accept inherited id/kle/offset on defaults.key', () => {
  for (const attribute of ['id = "x"', 'kle = {}', 'offset = [0,0]', 'rotation_offset = 1']) {
    expect(importToml(`version = 1\n[defaults.key]\n${attribute}`).ok).toBe(false)
  }
})
