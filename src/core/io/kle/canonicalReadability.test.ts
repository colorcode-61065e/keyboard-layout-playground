import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { createDefaultKey, createDefaultLayout } from '../../model/defaults'
import { LEGEND_POSITIONS } from '../../model/layout'
import type { Key, KeyboardLayout, LegendPosition } from '../../model/layout'
import { exportKle } from './export'
import { importKle } from './import'

function key(id: string, label = id): Key {
  const result = createDefaultKey({ id, position: { x: Number(id.replace(/\D/g, '')) || 0, y: 0 }, primary: { width: 1, height: 1 } })
  result.legend.text.center = label
  return result
}

function layout(keys: Key[]): KeyboardLayout {
  return { ...createDefaultLayout({ name: 'Canonical readability' }), keys }
}

function exported(input: KeyboardLayout) {
  const result = exportKle(input)
  if (!result.ok) throw new Error(JSON.stringify(result.issues))
  const imported = importKle(result.text)
  if (!imported.ok) throw new Error(JSON.stringify(imported.issues))
  return { result, imported: imported.layout, data: JSON.parse(result.text) as unknown[] }
}

function properties(data: unknown[], index: number): Record<string, unknown> {
  return (data[index + 1] as [Record<string, unknown>, string])[0]
}

describe('readable Canonical KLE legends', () => {
  it('uses a short centered label and carries unchanged defaults and channels', () => {
    const keys = ['A', 'B', 'C'].map((label, index) => key(String(index + 1), label))
    const { data, imported } = exported(layout(keys))
    expect((data[1] as unknown[])[1]).toBe('A')
    expect(properties(data, 0)).toMatchObject({ a: 7, f: 5, p: 'DSA', c: '#F5F3ED', sm: 'cherry' })
    expect(properties(data, 0)).not.toHaveProperty('t')
    expect(properties(data, 0)).not.toHaveProperty('fa')
    for (const index of [1, 2]) {
      for (const field of ['a', 't', 'f', 'fa', 'p', 'c', 'sm', 'g']) expect(properties(data, index)).not.toHaveProperty(field)
    }
    expect(imported.keys.map(item => item.legend.text.center)).toEqual(['A', 'B', 'C'])
    expect(imported.keys.map(item => item.legend.defaultSize)).toEqual([5, 5, 5])
  })

  it.each(LEGEND_POSITIONS)('retains the named %s position through the selected alignment', position => {
    const input = key('1', '')
    input.legend.text = { [position]: '位置' }
    expect(exported(layout([input])).imported.keys[0].legend.text).toEqual({ [position]: '位置' })
  })

  it('retains multiple, all twelve, and front-face positions', () => {
    const multiple = key('1', '')
    multiple.legend.text = { 'top-left': 'TL', center: 'C', 'bottom-right': 'BR' }
    const all = key('2', '')
    all.legend.text = Object.fromEntries(LEGEND_POSITIONS.map((position, index) => [position, String(index)]))
    const front = key('3', '')
    front.legend.text = { 'front-left': 'FL', 'front-center': 'FC', 'front-right': 'FR' }
    const { imported } = exported(layout([multiple, all, front]))
    expect(imported.keys.map(item => item.legend.text)).toEqual([multiple.legend.text, all.legend.text, front.legend.text])
  })

  it.each([' 日本語  ', 'two  spaces', ' ', '\t', '<b>literal</b>', String.raw`literal\nsequence`])('preserves payload %j without trimming or interpretation', payload => {
    const input = key('1', payload)
    const { data, imported } = exported(layout([input]))
    expect((data[1] as unknown[])[1]).toBe(payload)
    expect(imported.keys[0].legend.text.center).toBe(payload)
  })

  it('keeps HTML compatibility payload inert and Formal empty text authoritative', () => {
    const html = key('1', '')
    html.legend.text = {}; html.legend.kleHtml = { center: '<i>compat</i>' }
    expect(exported(layout([html])).imported.keys[0].legend.text.center).toBe('<i>compat</i>')
    html.legend.text.center = ''
    expect(exported(layout([html])).imported.keys[0].legend.text).toEqual({})
  })

  it('keeps a default/slot-zero color conflict out of slot zero', () => {
    const input = key('1', 'A')
    input.legend.defaultColor = '#000000'; input.legend.colors.center = '#FF0000'
    const { data, imported, result } = exported(layout([input]))
    const props = properties(data, 0)
    expect(String(props.t).split('\n')[0]).toBe('#000000')
    expect(imported.keys[0].legend.colors.center).toBe('#FF0000')
    expect(result.issues.map(issue => issue.code)).not.toContain('kle.export.legend_colors_loss')
  })

  it('emits the resets needed for color and size override to default transitions', () => {
    const a = key('1', 'A'); const b = key('2', 'B')
    a.legend.defaultSize = 5; a.legend.sizes.center = 7
    b.legend.defaultSize = 5
    a.legend.defaultColor = '#000000'; a.legend.colors.center = '#FF0000'
    b.legend.defaultColor = '#000000'
    const { data, imported } = exported(layout([a, b]))
    expect(properties(data, 0)).toHaveProperty('fa')
    expect(properties(data, 1)).toMatchObject({ f: 5, t: '#000000' })
    expect(imported.keys[1].legend.sizes).toEqual({})
    expect(imported.keys[1].legend.colors).toEqual({})
  })

  it('retains default 5 → 3 → 5 and alignment round trips', () => {
    const a = key('1', 'A'); a.legend.defaultSize = 5
    const b = key('2', ''); b.legend.text = { 'top-left': 'TL', 'bottom-right': 'BR' }; b.legend.defaultSize = 3
    const c = key('3', 'C'); c.legend.defaultSize = 5
    const { data, imported } = exported(layout([a, b, c]))
    expect([properties(data, 0).f, properties(data, 1).f, properties(data, 2).f]).toEqual([5, 3, 5])
    expect(imported.keys.map(item => item.legend.defaultSize)).toEqual([5, 3, 5])
    expect(imported.keys.map(item => item.legend.text)).toEqual([a.legend.text, b.legend.text, c.legend.text])
  })

  it('keeps style on a position without text as declared loss instead of inventing a label', () => {
    const input = key('1', '')
    input.legend.text = {}; input.legend.colors['top-left'] = '#FF0000'; input.legend.sizes['front-right'] = 7
    const { result, imported } = exported(layout([input]))
    expect(result.issues.map(issue => issue.code)).toEqual(expect.arrayContaining([
      'kle.export.legend_colors_loss', 'kle.export.legend_sizes_loss',
    ]))
    expect(imported.keys[0].legend.text).toEqual({})
  })

  it('rejects an actual LF while preserving a literal backslash-n', () => {
    const actual = key('1', 'A\nB')
    expect(exportKle(layout([actual]))).toMatchObject({ ok: false,
      issues: expect.arrayContaining([expect.objectContaining({ code: 'kle.export.legend_newline_unrepresentable' })]) })
    const literal = key('1', String.raw`A\nB`)
    expect(exported(layout([literal])).imported.keys[0].legend.text.center).toBe(String.raw`A\nB`)
  })
})

describe('readable Canonical KLE property state', () => {
  it('omits repeated sticky attributes but emits changes and ghost resets', () => {
    const a = key('1'); const b = key('2'); const c = key('3'); const d = key('4')
    for (const item of [a, b]) item.kleSemantic = { ghost: true, switchBrand: 'Brand', switchType: 'Type' }
    c.keycapStyle = { profile: 'SA', profileRow: 3, color: '#ABCDEF' }; c.switchMount = 'alps'
    c.kleSemantic = { switchBrand: 'Other', switchType: 'Linear' }
    d.keycapStyle = { profile: 'SA', profileRow: 3, color: '#ABCDEF' }; d.switchMount = 'alps'
    d.kleSemantic = { ghost: true, switchBrand: 'Other', switchType: 'Linear' }
    const { data, imported } = exported(layout([a, b, c, d]))
    expect(properties(data, 0)).toMatchObject({ g: true, p: 'DSA', c: '#F5F3ED', sm: 'cherry', sb: 'Brand', st: 'Type' })
    for (const field of ['g', 'p', 'c', 'sm', 'sb', 'st']) expect(properties(data, 1)).not.toHaveProperty(field)
    expect(properties(data, 2)).toMatchObject({ g: false, p: 'SA R3', c: '#ABCDEF', sm: 'alps', sb: 'Other', st: 'Linear' })
    expect(properties(data, 3)).toMatchObject({ g: true })
    for (const field of ['p', 'c', 'sm', 'sb', 'st']) expect(properties(data, 3)).not.toHaveProperty(field)
    expect(imported.keys.map(item => item.kleSemantic?.ghost ?? false)).toEqual([true, true, false, true])
  })

  it('does not leak sticky state between exports', () => {
    const first = key('1'); first.keycapStyle = { profile: 'SA', color: '#111111' }
    const second = key('2')
    exported(layout([first]))
    const { data } = exported(layout([second]))
    expect(properties(data, 0)).toMatchObject({ p: 'DSA', c: '#F5F3ED', sm: 'cherry' })
  })

  it('keeps Geometry independent while omitting only one-shot 1u defaults', () => {
    const a = { ...key('1'), position: { x: -0.125, y: 2.125 }, rotation: 15 }
    const b = { ...key('2'), position: { x: -0.125, y: 2.125 }, rotation: 15,
      shape: { primary: { width: 2, height: 1 }, stepped: false } }
    const c = { ...key('3'), position: { x: 4.5, y: -0.05 }, shape: { primary: { width: 1, height: 1 },
      secondary: { offsetX: -0.25, offsetY: 0, width: 1.5, height: 2 }, stepped: true } }
    const { data, imported } = exported(layout([a, b, c]))
    for (let index = 0; index < 3; index++) expect(properties(data, index)).toEqual(expect.objectContaining({
      r: expect.any(Number), rx: expect.any(Number), ry: expect.any(Number),
    }))
    expect(properties(data, 0)).not.toHaveProperty('w'); expect(properties(data, 0)).not.toHaveProperty('h')
    expect(properties(data, 1)).toMatchObject({ w: 2 }); expect(properties(data, 1)).not.toHaveProperty('h')
    expect(properties(data, 2)).toMatchObject({ w: 1, h: 1, x2: -0.25, y2: 0, w2: 1.5, h2: 2, l: true })
    expect(imported.keys.map(item => ({ position: item.position, rotation: item.rotation, shape: item.shape })))
      .toEqual([a, b, c].map(item => ({ position: item.position, rotation: item.rotation, shape: item.shape })))
  })

  it('preserves short deterministic multi-key legend sequences', () => {
    const position = fc.constantFrom<LegendPosition>(...LEGEND_POSITIONS)
    const arbitrary = fc.array(fc.record({ position, text: fc.constantFrom('A', '日本語', ' x ', '\t', '<b>'), size: fc.constantFrom(3, 5) }), { minLength: 1, maxLength: 6 })
    fc.assert(fc.property(arbitrary, values => {
      const keys = values.map((value, index) => {
        const item = key(String(index + 1), '')
        item.legend.text = { [value.position]: value.text }; item.legend.defaultSize = value.size
        return item
      })
      const first = exported(layout(keys))
      const second = exported(layout(keys))
      expect(first.result.text).toBe(second.result.text)
      expect(first.imported.keys.map(item => item.legend.text)).toEqual(keys.map(item => item.legend.text))
      expect(first.imported.keys.map(item => item.legend.defaultSize)).toEqual(keys.map(item => item.legend.defaultSize))
    }), { seed: 12012, numRuns: 80 })
  })
})
