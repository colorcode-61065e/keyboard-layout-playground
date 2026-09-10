import { afterEach, describe, expect, it, vi } from 'vitest'
import { createDefaultKey, createDefaultLayout } from '../../model/defaults'
import { exportKle } from './export'
import * as serializer from './serialize'
import * as importer from './import'

function fixture() {
  const input = createDefaultLayout({ name: 'N', author: 'A', description: 'D' })
  input.kleSemantic = { background: 'B', radii: '4px' }
  input.keys = ['one', 'two'].map((id, x) => ({ ...createDefaultKey({ id, position: { x, y: 0 }, primary: { width: 1.25, height: 2 } }),
    keycapStyle: { profile: 'SA' as const, profileRow: 3, color: '#F5F3ED' },
    legend: { text: { center: id }, defaultColor: '#112233', defaultSize: 4, colors: { center: '#ABCDEF' }, sizes: { center: 9 } },
    kleSemantic: { nub: true, ghost: true, decal: true, switchBrand: 'Cherry', switchType: 'Brown' },
  }))
  return input
}

afterEach(() => vi.restoreAllMocks())

describe('independent final document safety net', () => {
  it.each(['w', 'h', 'r', 'rx', 'ry', 'p', 'c', 'sm', 'sb', 'st', 'g', 'n', 'd', 't', 'f', 'fa'])('detects emitted %s corruption', field => {
    const original = serializer.serializeKle
    vi.spyOn(serializer, 'serializeKle').mockImplementation((layout, issues) => {
      const encoded = original(layout, issues)
      const row = encoded.data[1] as [Record<string, unknown>, string]
      if (field === 'r' || field === 'rx' || field === 'ry') row[0][field] = 20
      else delete row[0][field]
      return encoded
    })
    const result = exportKle(fixture())
    expect(result.ok).toBe(false)
    expect(result).not.toHaveProperty('text')
    expect(result.issues.map(i => i.code)).toContain('kle.export.round_trip')
  })
  it.each(['name', 'author', 'notes', 'backcolor', 'background', 'radii'])('detects metadata %s omission', field => {
    const original = serializer.serializeKle
    vi.spyOn(serializer, 'serializeKle').mockImplementation((layout, issues) => {
      const encoded = original(layout, issues)
      delete (encoded.data[0] as Record<string, unknown>)[field]
      return encoded
    })
    const result = exportKle(fixture())
    expect(result.ok).toBe(false)
    expect(result.issues.map(i => i.code)).toContain('kle.export.round_trip')
  })
  it('rejects serializer key reordering', () => {
    const original = serializer.serializeKle
    vi.spyOn(serializer, 'serializeKle').mockImplementation((layout, issues) => {
      const encoded = original(layout, issues)
      ;[encoded.data[1], encoded.data[2]] = [encoded.data[2], encoded.data[1]]
      return encoded
    })
    expect(exportKle(fixture()).issues.map(i => i.code)).toContain('kle.export.round_trip')
  })
  it('rejects label corruption', () => {
    const original = serializer.serializeKle
    vi.spyOn(serializer, 'serializeKle').mockImplementation((layout, issues) => {
      const encoded = original(layout, issues)
      ;(encoded.data[1] as unknown[])[1] = 'wrong'
      return encoded
    })
    expect(exportKle(fixture()).issues.map(i => i.code)).toContain('kle.export.round_trip')
  })
  it('returns a stable failure when the generated document cannot be reImported', () => {
    vi.spyOn(importer, 'importKle').mockReturnValue({ ok: false, issues: [] })
    const result = exportKle(fixture())
    expect(result.ok).toBe(false); expect(result).not.toHaveProperty('text')
    expect(result.issues.map(i => i.code)).toContain('kle.export.reimport')
  })
  it('also reImports the final whole-source document after baseline comparison', () => {
    const text = JSON.stringify([['A']])
    const imported = importer.importKle(text)
    if (!imported.ok) throw new Error('fixture import failed')
    const spy = vi.spyOn(importer, 'importKle').mockReturnValueOnce(imported).mockReturnValueOnce({ ok: false, issues: [] })
    const result = exportKle(imported.layout)
    expect(spy).toHaveBeenCalledTimes(2)
    expect(spy.mock.calls[0][0]).toBe(spy.mock.calls[1][0])
    expect(result.ok).toBe(false)
    expect(result.issues.map(i => i.code)).toContain('kle.export.reimport')
  })
})


it('does not normalize away an unexpected unsupported switch on actual reImport', () => {
  const input = fixture(); input.keys.forEach(k => { k.switchMount = undefined })
  const original = serializer.serializeKle
  vi.spyOn(serializer, 'serializeKle').mockImplementation((layout, issues) => {
    const result = original(layout, issues)
    ;(result.data[1] as Record<string, unknown>[])[0].sm = 'unexpected'
    return result
  })
  expect(exportKle(input).issues.map(i => i.code)).toContain('kle.export.round_trip')
})

it('detects Secondary and stepped loss in final output', () => {
  const input = fixture()
  input.keys[0] = { ...input.keys[0], shape: { ...input.keys[0].shape, stepped: true,
    secondary: { offsetX: -0.25, offsetY: 0.5, width: 2, height: 1 } } }
  const original = serializer.serializeKle
  vi.spyOn(serializer, 'serializeKle').mockImplementation((layout, issues) => {
    const result = original(layout, issues)
    const props = (result.data[1] as Record<string, unknown>[])[0]
    delete props.l; delete props.x2; delete props.y2; delete props.w2; delete props.h2
    return result
  })
  expect(exportKle(input).issues.map(i => i.code)).toContain('kle.export.round_trip')
})
