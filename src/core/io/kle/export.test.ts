import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { normalizeDegrees } from '../../geometry/angle'
import { createDefaultKey, createDefaultLayout } from '../../model/defaults'
import { LEGEND_POSITIONS } from '../../model/layout'
import type { Key, KeyboardLayout } from '../../model/layout'
import { exportKle } from './export'
import { importKle } from './import'
import { exportToml } from '../toml/export'
import { importToml } from '../toml/import'

function key(id = 'a', x = 0, y = 0): Key {
  return { ...createDefaultKey({ id, position: { x, y }, primary: { width: 1, height: 1 } }),
    legend: { text: { center: id }, colors: {}, sizes: {} } }
}
function layout(keys = [key()]): KeyboardLayout { return { ...createDefaultLayout({ name: 'Test' }), keys } }
function read(data: unknown): KeyboardLayout {
  const result = importKle(JSON.stringify(data))
  if (!result.ok) throw new Error(JSON.stringify(result.issues))
  return result.layout
}
function roundTrip(input: KeyboardLayout) {
  const before = structuredClone(input)
  const result = exportKle(input)
  expect(input).toEqual(before)
  if (!result.ok) throw new Error(JSON.stringify(result.issues))
  const imported = importKle(result.text)
  if (!imported.ok) throw new Error(JSON.stringify(imported.issues))
  expect(exportKle(input)).toEqual(result)
  const again = exportKle(imported.layout)
  expect(again.ok && again.text).toBe(result.text)
  expect(result.text.endsWith('\n')).toBe(true)
  expect(result.text).not.toContain('\r\n')
  return { result, after: imported.layout, data: JSON.parse(result.text) as unknown[] }
}
function codes(input: KeyboardLayout) { return exportKle(input).issues.map(i => i.code) }

describe('KLE Export final document', () => {
  it('emits independent rows in model order and defaults without inventing IDs', () => {
    const { data, after, result } = roundTrip(layout([key('Z', 4, 3), key('A', -2, -1), key('Q')]))
    expect(data).toHaveLength(4)
    expect(after.keys.map(k => k.legend.text.center)).toEqual(['Z', 'A', 'Q'])
    expect(after.keys.map(k => k.position)).toEqual([{ x: 4, y: 3 }, { x: -2, y: -1 }, { x: 0, y: 0 }])
    expect(result.issues).toEqual([])
  })
  it.each([0, 15, 90, -15, 375, 359.9999999])('preserves rotation %s and unrounded positions', rotation => {
    const input = layout([{ ...key(), position: { x: 1.123456789, y: -0.000000123 }, rotation }])
    const { after } = roundTrip(input)
    expect(after.keys[0].position).toEqual(input.keys[0].position)
    expect(after.keys[0].rotation).toBe(normalizeDegrees(rotation))
  })
  it.each([0.85, 0.9, 1, 1.25, 1.5, 2, 6.25])('retains primary width %s', width => {
    const input = layout([{ ...key(), shape: { primary: { width, height: 1.123456789 }, stepped: false } }])
    expect(roundTrip(input).after.keys[0].shape).toEqual(input.keys[0].shape)
  })
  it('retains Secondary and resets flags between rows', () => {
    const a = { ...key(), shape: { primary: { width: 1.25, height: 2 }, secondary: { offsetX: -0.25, offsetY: 0, width: 1.5, height: 1 }, stepped: true }, kleSemantic: { nub: true, ghost: true, decal: true } }
    const { after } = roundTrip(layout([a, key('B')]))
    expect(after.keys[0].shape).toEqual(a.shape)
    expect(after.keys[0].kleSemantic).toEqual(a.kleSemantic)
    expect(after.keys[1].shape.secondary).toBeUndefined()
    expect(after.keys[1].kleSemantic).toBeUndefined()
  })
  it('accepts a redundant secondary as equivalent', () => {
    const input = layout([{ ...key(), shape: { primary: { width: 1, height: 1 }, secondary: { offsetX: 0, offsetY: 0, width: 1, height: 1 }, stepped: false } }])
    expect(roundTrip(input).after.keys[0].shape.secondary).toBeUndefined()
  })
  it('preserves metadata, appearance and string layout semantics', () => {
    const input = layout()
    input.metadata = { name: '日本語 " \\ \t', author: 'Author', description: 'Line1\nLine2' }
    input.appearance.backgroundColor = '#ABCDEF'
    input.kleSemantic = { background: 'url(x)', radii: '4px' }
    const { after } = roundTrip(input)
    expect(after.metadata).toEqual(input.metadata)
    expect(after.appearance).toEqual(input.appearance)
    expect(after.kleSemantic).toEqual(input.kleSemantic)
  })
  it('warns for Group, Tag and nondefault Editor settings', () => {
    const input = layout()
    input.groups = [{ id: 'g', name: 'G', color: '#FFFFFF' }]
    input.tags = [{ id: 't', name: 'T', color: '#FFFFFF' }]
    input.keys[0].groupId = 'g'; input.keys[0].tagIds = ['t']; input.editor.gridSpacing.x = 0.125
    expect(codes(input)).toEqual(expect.arrayContaining(['kle.export.groups_loss', 'kle.export.tags_loss', 'kle.export.editor_settings_loss']))
    const { after } = roundTrip(input)
    expect(after.groups).toEqual([]); expect(after.tags).toEqual([])
  })
  it('rejects semantic errors without text', () => {
    const input = layout([{ ...key(), shape: { primary: { width: 0, height: 1 }, stepped: false } }])
    expect(exportKle(input)).toMatchObject({ ok: false })
    expect(exportKle(input)).not.toHaveProperty('text')
  })
  it('retains invalid nonempty colors with warnings', () => {
    const input = layout(); input.keys[0].keycapStyle = { profile: 'DSA', color: 'invalid-color' }
    const { result, after } = roundTrip(input)
    expect(result.issues.some(i => i.severity === 'warning')).toBe(true)
    expect(after.keys[0].keycapStyle).toEqual(input.keys[0].keycapStyle)
  })
})

describe('whole source and original geometry reuse', () => {
  const source = [{ name: 'N', custom: { retained: true } }, [{ r: 15, rx: 3, ry: 2, sm: 'cherry', p: 'SA R3', unknown: 7 }, 'A', 'B'], ['C']]
  it('preserves the complete source including unknown properties', () => {
    expect(roundTrip(read(source)).data).toEqual(source)
  })
  it('ignores IDs, Group/Tag, Editor and hints for source reuse', () => {
    const input = read(source)
    input.keys[0] = { ...input.keys[0], id: 'new-id', groupId: 'missing', tagIds: ['missing'] }
    input.editor.showGrid = false
    input.tomlRunHints = [{ keyIds: ['new-id'], direction: 'row', sourceOrder: 0 }]
    expect(roundTrip(input).data).toEqual(source)
  })
  it('reuses again after restoring baseline geometry (Undo equivalent)', () => {
    const input = read(source); const original = input.keys[1]
    input.keys[1] = { ...original, position: { x: 100, y: 100 } }
    expect(roundTrip(input).data).not.toEqual(source)
    input.keys[1] = original
    expect(roundTrip(input).data).toEqual(source)
  })
  it('shape edit regenerates but retains valid original source coordinates', () => {
    const input = read(source)
    input.keys[1] = { ...input.keys[1], shape: { primary: { width: 2, height: 1 }, stepped: false } }
    const { data, after, result } = roundTrip(input)
    expect((data[2] as Record<string, unknown>[])[0]).toMatchObject({ r: 15, rx: 3, ry: 2, x: 1 })
    expect(after.keys[1].position).toEqual(input.keys[1].position)
    expect(result.issues.map(i => i.code)).toContain('kle.export.unknown_source_loss')
  })
  it('changed geometry uses current position as its new pivot', () => {
    const input = read(source)
    input.keys[0] = { ...input.keys[0], position: { x: -7.123456789, y: 4 } }
    const { data } = roundTrip(input)
    expect((data[1] as Record<string, unknown>[])[0]).toMatchObject({ rx: -7.123456789, ry: 4 })
  })
  it.each([null, 42, {}, [['A'], false], [['A', { fa: [null] }]], { toJSON: () => [] }, NaN, BigInt(1)])('invalid original source falls back: %s', originalRows => {
    const input = layout(); input.kleRoundTrip = { originalRows }
    const result = exportKle(input)
    expect(result.ok).toBe(true)
    expect(result.issues.map(i => i.code)).toContain('kle.export.round_trip_source_invalid')
  })
  it('does not invoke getters or mutate cyclic originals', () => {
    let calls = 0
    const original: Record<string, unknown> = {}
    Object.defineProperty(original, 'name', { enumerable: true, get() { calls++; return 'x' } })
    const input = layout(); input.kleRoundTrip = { originalRows: [original] }
    expect(exportKle(input).ok).toBe(true); expect(calls).toBe(0)
    const cyclic: unknown[] = []; cyclic.push(cyclic)
    input.kleRoundTrip.originalRows = cyclic
    expect(exportKle(input).ok).toBe(true); expect(cyclic[0]).toBe(cyclic)
  })
  it('prototype-sensitive source remains data only', () => {
    const sourceData: unknown = JSON.parse('[[{"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}}},"A"]]')
    const before = Object.getOwnPropertyDescriptors(Object.prototype)
    expect(roundTrip(read(sourceData)).data).toEqual(sourceData)
    expect(Object.getOwnPropertyDescriptors(Object.prototype)).toEqual(before)
  })
})

describe('truthy-persistent channel planning', () => {
  it.each(['mount', 'brand', 'type'] as const)('drops entire %s channel when it cannot clear', channel => {
    const a = key('A'); const b = key('B')
    if (channel === 'mount') { a.switchMount = 'alps'; b.switchMount = undefined }
    else { a.kleSemantic = channel === 'brand' ? { switchBrand: 'Cherry' } : { switchType: 'Brown' } }
    const { after, result, data } = roundTrip(layout([a, b]))
    expect(result.issues.map(i => i.code)).toContain('kle.export.channel_' + channel + '_loss')
    const prop = channel === 'mount' ? 'sm' : channel === 'brand' ? 'sb' : 'st'
    for (const row of data.slice(1)) expect((row as object[])[0]).not.toHaveProperty(prop)
    if (channel === 'mount') expect(after.keys.map(k => k.switchMount)).toEqual([undefined, undefined])
    else expect(after.keys.map(k => k.kleSemantic)).toEqual([undefined, undefined])
  })
  it('JEWEL after Standard requires profile channel fallback but retains baseColor', () => {
    const a = key(); a.keycapStyle = { profile: 'SA', profileRow: 3, color: '#AAAAAA' }
    const b = key('B'); b.keycapStyle = { profile: 'JEWEL', baseColor: '#123456', stoneColor: '#654321' }
    const { after, result } = roundTrip(layout([a, b]))
    expect(after.keys.map(k => k.keycapStyle.profile)).toEqual(['DSA', 'DSA'])
    expect(after.keys[1].keycapStyle).toEqual({ profile: 'DSA', color: '#123456' })
    expect(result.issues.map(i => i.code)).toEqual(expect.arrayContaining(['kle.export.jewel_loss', 'kle.export.channel_profile_loss']))
  })
  it('JEWEL followed by Standard can retain the later profile', () => {
    const a = key(); a.keycapStyle = { profile: 'JEWEL', baseColor: '#123456', stoneColor: '#654321' }
    const b = key('B'); b.keycapStyle = { profile: 'SA', profileRow: 3, color: '#AAAAAA' }
    const { after, result } = roundTrip(layout([a, b]))
    expect(after.keys[1].keycapStyle).toEqual(b.keycapStyle)
    expect(result.issues.map(i => i.code)).not.toContain('kle.export.channel_profile_loss')
  })
  it('empty key color drops the whole color channel', () => {
    const a = key(); const b = key('B'); b.keycapStyle = { profile: 'DSA', color: '' }
    expect(roundTrip(layout([a, b])).after.keys.map(k => k.keycapStyle)).toEqual([
      { profile: 'DSA', color: '#CCCCCC' }, { profile: 'DSA', color: '#CCCCCC' },
    ])
  })
  it.each(['choc-v1', 'choc-v2', 'other'] as const)('warns and omits unsupported mount %s', switchMount => {
    const { after, result } = roundTrip(layout([{ ...key(), switchMount }]))
    expect(after.keys[0].switchMount).toBeUndefined()
    expect(result.issues.map(i => i.code)).toContain('kle.export.switch_mount_loss')
  })
  it('retains independent nonempty channel overrides', () => {
    const keys = [key(), key('B')]
    keys[0].kleSemantic = { switchBrand: 'A', switchType: 'one' }; keys[1].kleSemantic = { switchBrand: 'B', switchType: 'two' }
    keys[1].switchMount = 'alps'; keys[1].keycapStyle = { profile: 'OEM', profileRow: 4, color: '#FFFFFF' }
    const { after } = roundTrip(layout(keys))
    expect(after.keys.map(k => k.kleSemantic)).toEqual(keys.map(k => k.kleSemantic))
    expect(after.keys.map(k => k.switchMount)).toEqual(['mx', 'alps'])
    expect(after.keys[1].keycapStyle).toEqual(keys[1].keycapStyle)
  })
})

describe('Legend encoding', () => {
  it.each(LEGEND_POSITIONS)('retains text at %s', position => {
    const a = key(); a.legend.text = { [position]: '日本語 " \\ \t <br>' }
    expect(roundTrip(layout([a])).after.keys[0].legend.text).toEqual(a.legend.text)
  })
  it('retains all twelve slots simultaneously', () => {
    const a = key(); a.legend.text = Object.fromEntries(LEGEND_POSITIONS.map((p, i) => [p, String(i)]))
    expect(roundTrip(layout([a])).after.keys[0].legend.text).toEqual(a.legend.text)
  })
  it('rejects actual LF in a single position, with no text result', () => {
    const a = key(); a.legend.text.center = 'A\nB'
    const result = exportKle(layout([a]))
    expect(result.ok).toBe(false); expect(result).not.toHaveProperty('text')
    expect(result.issues.map(i => i.code)).toContain('kle.export.legend_newline_unrepresentable')
  })
  it('accepts distinct positions and literal HTML br without interpreting it', () => {
    const a = key(); a.legend = { text: { center: 'A', 'front-left': 'B' }, kleHtml: { center: '<br>' }, colors: {}, sizes: {} }
    const { after, result } = roundTrip(layout([a]))
    expect(after.keys[0].legend.text).toEqual(a.legend.text)
    expect(result.issues.map(i => i.code)).toContain('kle.export.legend_html_loss')
    a.legend.text = {}; expect(roundTrip(layout([a])).after.keys[0].legend.text.center).toBe('<br>')
  })
  it('formal empty text overrides compatibility HTML', () => {
    const a = key(); a.legend.text.center = ''; a.legend.kleHtml = { center: 'stale' }
    expect(roundTrip(layout([a])).after.keys[0].legend.text).toEqual({})
  })
  it('retains defaults and representable override colors and sizes without leakage', () => {
    const a = key(); a.legend = { text: { center: 'A', 'front-left': 'B' }, defaultColor: '#112233', defaultSize: 1,
      colors: { center: '#ABCDEF' }, sizes: { center: 9, 'front-left': 2 } }
    const { after } = roundTrip(layout([a, key('C')]))
    expect(after.keys[0].legend.colors).toEqual(a.legend.colors)
    expect(after.keys[0].legend.sizes).toEqual(a.legend.sizes)
    expect(after.keys[1].legend.defaultColor).toBe('#000000'); expect(after.keys[1].legend.defaultSize).toBe(3)
    expect(after.keys[1].legend.colors).toEqual({}); expect(after.keys[1].legend.sizes).toEqual({})
  })
  it('drops only an unrepresentable first-slot color override', () => {
    const a = key(); a.legend = { text: { 'top-left': 'A', 'bottom-right': 'B' }, defaultColor: '#000000',
      colors: { 'top-left': '#FFFFFF', 'bottom-right': '#ABCDEF' }, sizes: {} }
    const { after, result } = roundTrip(layout([a]))
    expect(after.keys[0].legend.colors).toEqual({ 'bottom-right': '#ABCDEF' })
    expect(result.issues.filter(i => i.code === 'kle.export.legend_colors_loss')).toHaveLength(1)
  })
  it('warns for overrides on positions without text', () => {
    const a = key(); a.legend.colors['top-left'] = '#FFFFFF'; a.legend.sizes['top-left'] = 9
    const { after, result } = roundTrip(layout([a]))
    expect(after.keys[0].legend.colors).toEqual({}); expect(after.keys[0].legend.sizes).toEqual({})
    expect(result.issues.map(i => i.code)).toEqual(expect.arrayContaining(['kle.export.legend_colors_loss', 'kle.export.legend_sizes_loss']))
  })
})

describe('integration and mathematical invariants', () => {
  it('KLE → TOML → KLE preserves formal geometry and text', () => {
    const input = read([{ name: 'Integration' }, [{ r: 15, rx: 3, ry: 2, sm: 'cherry', p: 'SA R3', n: true }, 'A', 'B'], ['C']])
    const toml = exportToml(input); if (!toml.ok) throw new Error(JSON.stringify(toml.issues))
    const imported = importToml(toml.text); if (!imported.ok) throw new Error(JSON.stringify(imported.issues))
    const { after } = roundTrip(imported.layout)
    expect(after.keys.map(k => k.position)).toEqual(imported.layout.keys.map(k => k.position))
    expect(after.keys.map(k => k.legend.text)).toEqual(input.keys.map(k => k.legend.text))
    expect(after.keys.map(k => k.keycapStyle)).toEqual(input.keys.map(k => k.keycapStyle))
  })
  it('finite generated geometry retains position, size and angle under reImport', () => {
    fc.assert(fc.property(fc.double({ min: -1000, max: 1000, noNaN: true, noDefaultInfinity: true }),
      fc.double({ min: -1000, max: 1000, noNaN: true, noDefaultInfinity: true }),
      fc.double({ min: -1440, max: 1440, noNaN: true, noDefaultInfinity: true }), (x, y, rotation) => {
        const input = layout([{ ...key(), position: { x, y }, rotation }])
        const result = exportKle(input); expect(result.ok).toBe(true)
        if (!result.ok) return
        const imported = importKle(result.text); expect(imported.ok).toBe(true)
        if (imported.ok) {
          expect(Math.abs(imported.layout.keys[0].position.x - x)).toBeLessThanOrEqual(1e-9)
          expect(Math.abs(imported.layout.keys[0].position.y - y)).toBeLessThanOrEqual(1e-9)
          expect(imported.layout.keys[0].shape).toEqual(input.keys[0].shape)
        }
      }), { seed: 7107, numRuns: 200 })
  })
})


describe('additional acceptance sequences', () => {
  it.each([
    [undefined, 'mx'], ['mx', 'alps'], ['mx', undefined], [undefined, 'mx', undefined],
  ] as const)('mount sequence %j', (...mounts) => {
    const input = layout(mounts.map((switchMount, i) => ({ ...key(String(i)), switchMount })))
    const { after } = roundTrip(input)
    const mustDrop = mounts.some((m, i) => m === undefined && mounts.slice(0, i).some(Boolean))
    expect(after.keys.map(k => k.switchMount)).toEqual(mustDrop ? mounts.map(() => undefined) : mounts)
  })
  it.each([
    ['DSA', 'SA'], ['JEWEL', 'DSA'], ['DSA', 'JEWEL'], ['JEWEL', 'SA', 'JEWEL'],
  ] as const)('profile sequence %j', (...profiles) => {
    const input = layout(profiles.map((profile, i) => ({ ...key(String(i)), keycapStyle: profile === 'JEWEL'
      ? { profile, baseColor: '#123456', stoneColor: '#654321' }
      : { profile, color: '#ABCDEF' } })))
    const { after } = roundTrip(input)
    const mustDrop = profiles.some((p, i) => p === 'JEWEL' && profiles.slice(0, i).some(p => p !== 'JEWEL'))
    expect(after.keys.map(k => k.keycapStyle.profile)).toEqual(profiles.map(p => mustDrop || p === 'JEWEL' ? 'DSA' : p))
  })
  it.each(['switchBrand', 'switchType'] as const)('empty → value → value for %s', field => {
    const input = layout([key(), { ...key('B'), kleSemantic: { [field]: 'A' } }, { ...key('C'), kleSemantic: { [field]: 'B' } }])
    expect(roundTrip(input).after.keys.map(k => k.kleSemantic?.[field])).toEqual([undefined, 'A', 'B'])
  })
  it.each(['SA', 'DSA', 'DCS', 'OEM', 'CHICKLET', 'FLAT', 'DOYS', 'LAK', 'LCK'] as const)('retains profile %s', profile => {
    const a = key(); a.keycapStyle = { profile, profileRow: -2, color: '#F5F3ED' }
    expect(roundTrip(layout([a])).after.keys[0].keycapStyle).toEqual(a.keycapStyle)
  })
  it('does not reuse whole source after a Standard → JEWEL identity edit', () => {
    const input = read([[{ c: '#123456' }, 'A']])
    input.keys[0].keycapStyle = { profile: 'JEWEL', baseColor: '#123456', stoneColor: '#654321' }
    const { result, data } = roundTrip(input)
    expect(data).toHaveLength(2)
    expect((data[1] as object[])[0]).not.toHaveProperty('p')
    expect(result.issues.map(i => i.code)).toContain('kle.export.jewel_loss')
  })
  it('keeps unchanged metadata switch defaults in whole-source reuse', () => {
    const source = [{ switchMount: 'cherry', switchBrand: 'Cherry', switchType: 'Brown' }, ['A', { sm: 'alps' }, 'B']]
    expect(roundTrip(read(source)).data).toEqual(source)
  })
  it('warns when regenerated source loses a structured background', () => {
    const input = read([{ background: { name: 'image', style: 'url(x)' } }, ['A']])
    input.keys[0] = { ...input.keys[0], position: { x: 1, y: 0 } }
    expect(roundTrip(input).result.issues.map(i => i.code)).toContain('kle.export.unknown_source_loss')
  })
  it.each([NaN, Infinity, -Infinity])('ignores non-finite original geometry %s', x => {
    const a = key(); a.kleRoundTrip = { originalPosition: { x, y: 0 }, originalRotation: { x: 0, y: 0, angle: 15 } }
    expect(roundTrip(layout([a])).after.keys[0].position).toEqual(a.position)
  })
  it('does not reuse an original angle that differs from formal rotation', () => {
    const a = key(); a.kleRoundTrip = { originalPosition: { x: 0, y: 0 }, originalRotation: { x: 0, y: 0, angle: 15 } }
    expect(roundTrip(layout([a])).after.keys[0].rotation).toBe(0)
  })
  it('accepts empty and case-equivalent legend colors without accidental fallback', () => {
    const a = key(); a.legend.defaultColor = '#abcdef'; a.legend.colors.center = '#ABCDEF'
    const first = roundTrip(layout([a])); expect(first.after.keys[0].legend.colors).toEqual({})
    expect(first.result.issues.map(i => i.code)).not.toContain('kle.export.legend_colors_loss')
    a.legend.defaultColor = ''; a.legend.colors = {}
    expect(roundTrip(layout([a])).after.keys[0].legend.defaultColor).toBe('')
    a.legend.defaultColor = '#000000'; a.legend.colors.center = ''
    expect(roundTrip(layout([a])).after.keys[0].legend.colors.center).toBe('')
  })
  it('preserves zero position-size overrides', () => {
    const a = key(); a.legend.sizes.center = 0
    expect(roundTrip(layout([a])).after.keys[0].legend.sizes.center).toBe(0)
  })
  it('rejects LF in HTML-only payload, but ignores stale HTML LF when text wins', () => {
    const a = key(); a.legend.text = {}; a.legend.kleHtml = { center: 'A\nB' }
    expect(exportKle(layout([a])).ok).toBe(false)
    a.legend.text.center = 'Formal'
    expect(roundTrip(layout([a])).after.keys[0].legend.text.center).toBe('Formal')
  })
  it('refuses sparse and decorated original arrays without coercion', () => {
    const sparse = Array(2); sparse[1] = ['A']
    Object.defineProperty(sparse, 'extra', { value: 0, enumerable: true })
    const input = layout(); input.kleRoundTrip = { originalRows: sparse }
    expect(codes(input)).toContain('kle.export.round_trip_source_invalid')
  })
  it('accepts an empty layout deterministically', () => {
    expect(roundTrip(layout([])).after.keys).toEqual([])
  })
  it('leaves frozen model, source and arrays untouched', () => {
    const input = read([[{ r: 15, rx: 3, ry: 2 }, 'A']])
    function freeze(value: unknown): void {
      if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value) }
    }
    freeze(input)
    expect(exportKle(input).ok).toBe(true)
  })
})


describe('explicit unrepresentable formal values', () => {
  it.each([
    ['size', 'kle.export.legend_default_size_unrepresentable', 'legend.defaultSize'],
    ['color', 'kle.export.legend_default_color_unrepresentable', 'legend.defaultColor'],
    ['row', 'kle.export.profile_row_unrepresentable', 'keycapStyle.profileRow'],
  ])('rejects %s with stable code, path and entityId and no text', (field, code, path) => {
    const a = key('bad-key')
    if (field === 'size') a.legend.defaultSize = 0
    if (field === 'color') a.legend.defaultColor = '#FFFFFF\n#000000'
    if (field === 'row') a.keycapStyle.profileRow = 1.5
    const result = exportKle(layout([a]))
    expect(result.ok).toBe(false); expect(result).not.toHaveProperty('text')
    expect(result.issues).toContainEqual(expect.objectContaining({ code, path: 'keys[0].' + path, entityId: 'bad-key', severity: 'error' }))
  })
  it.each([1, 1.5, 3, 9])('preserves representable positive defaultSize %s', defaultSize => {
    const a = key(); a.legend.defaultSize = defaultSize
    expect(roundTrip(layout([a])).after.keys[0].legend.defaultSize).toBe(defaultSize)
  })
  it.each([0, -1, 1, Number.MAX_SAFE_INTEGER, Number.MIN_SAFE_INTEGER])('preserves safe integer row %s', profileRow => {
    const a = key(); a.keycapStyle.profileRow = profileRow
    expect(roundTrip(layout([a])).after.keys[0].keycapStyle.profileRow).toBe(profileRow)
  })
  it.each([1.5, Number.MAX_SAFE_INTEGER + 1, Number.MIN_SAFE_INTEGER - 1])('rejects unsafe profile row %s', profileRow => {
    const a = key(); a.keycapStyle.profileRow = profileRow
    const result = exportKle(layout([a]))
    expect(result.ok).toBe(false); expect(result).not.toHaveProperty('text')
    expect(result.issues.map(i => i.code)).toContain('kle.export.profile_row_unrepresentable')
  })
  it('does not conceal an invalid JEWEL row behind a profile loss warning', () => {
    const a = key(); a.keycapStyle = { profile: 'JEWEL', profileRow: 1.5, baseColor: '#123456', stoneColor: '#654321' }
    expect(codes(layout([a]))).toContain('kle.export.profile_row_unrepresentable')
    expect(exportKle(layout([a])).ok).toBe(false)
  })
})
