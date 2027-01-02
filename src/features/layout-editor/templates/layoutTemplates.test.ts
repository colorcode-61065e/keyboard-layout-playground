import { describe, expect, it } from 'vitest'
import { createDefaultLayout } from '../../../core/model/defaults'
import { computeSelectionBounds } from '../../../core/geometry/selection'
import { validateKeyboardLayout } from '../../../core/validation/layout'
import { KEY_PALETTE_PRESETS } from '../palette/presets'
import { appI18n } from '../../../shared/i18n/i18n'
import { exportToml } from '../../../core/io/toml/export'
import { importToml } from '../../../core/io/toml/import'
import { serializeNumber } from '../../../core/io/toml/serialize'
import { exportKle } from '../../../core/io/kle/export'
import { importKle } from '../../../core/io/kle/import'
import type { Key } from '../../../core/model/layout'
import { revalidateTomlRunHints } from '../../../core/io/toml/runHints'
import { KEY_PITCH_SCALE } from '../palette/keyPitch'
import { LAYOUT_TEMPLATES, TEMPLATE_SECTIONS } from './layoutTemplates'
import { templateLayout, TEMPLATES_AT_PITCHES } from './templateFixture'

const expected = [
  ['ansi-60', 61, 15, 5],
  ['ansi-65', 68, 18, 5],
  ['ansi-75', 84, 18, 6],
  ['ansi-tkl', 87, 19, 6],
  ['ansi-full', 104, 24, 6],
] as const

/** They have 半角/全角 on two lines, which KLE cannot say. */
const MULTILINE = ['iso-jp-full', 'hhkb-jis', 'lofree-flow-lite2-84-jis', 'lofree-flow-lite2-100-jis']

const numericIds = (ids: readonly string[]) => ids.map(id => Number(id.slice(4))).sort((a, b) => a - b)

describe('Formal Layout Template factories', () => {
  it('registers the UI-only IDs in order, the generic ones first', () => {
    expect(LAYOUT_TEMPLATES.map(template => template.id)).toEqual([...expected.map(row => row[0]), 'iso-jp-full', 'split-65', 'ortho-65',
      'hhkb-ansi', 'hhkb-jis', 'lofree-flow-lite2-84-ansi', 'lofree-flow-lite2-84-jis', 'lofree-flow-lite2-100-ansi', 'lofree-flow-lite2-100-jis', 'jiffy75-lp', 'cornix-lp'])
    expect(TEMPLATE_SECTIONS.map(section => [section.id, section.templates.length])).toEqual([['generic', 8], ['products', 8]])
  })
  it.each(expected)('%s creates independent, valid %i-key ANSI geometry', (id, count, width, height) => {
    const layout = templateLayout(id)
    const second = templateLayout(id)
    expect(layout).not.toBe(second)
    expect(layout.keys[0]).not.toBe(second.keys[0])
    const firstPosition = { ...second.keys[0].position }
    layout.keys[0].position.x = 999
    expect(second.keys[0].position).toEqual(firstPosition)
    expect(second.keys).toHaveLength(count)
    expect(new Set(second.keys.map(key => key.id)).size).toBe(count)
    expect(numericIds(second.keys.map(key => key.id))).toEqual(Array.from({ length: count }, (_, n) => n + 1))
    expect(second.groups).toEqual([])
    expect(second.tags).toEqual([])
    expect(second.metadata).toEqual({ name: '' })
    expect(second.appearance).toEqual(createDefaultLayout({ name: '' }).appearance)
    expect(second.editor).toEqual(createDefaultLayout({ name: '' }).editor)
    expect(second).not.toHaveProperty('kleRoundTrip')
    expect(second).not.toHaveProperty('kleSemantic')
    expect(second.tomlRunHints?.length).toBeGreaterThan(0)
    expect(second).not.toHaveProperty('templateId')
    expect(validateKeyboardLayout(second)).toEqual([])
    expect(computeSelectionBounds(second.keys)).toMatchObject({ minX: 0, minY: 0, maxX: width, maxY: height })
    expect(second.keys.find(key => key.legend.text.center === 'Backspace')?.shape.primary.width).toBe(2)
    expect(second.keys.find(key => key.legend.text.center === 'Enter')?.shape.primary.width).toBe(2.25)
    expect(second.keys.find(key => key.shape.primary.width === 6.25)?.position.y).toBe(height - 1)
  })
  it('places the representative navigation, arrow and numpad clusters', () => {
    const [sixty, sixtyFive, seventyFive, tkl, full] = LAYOUT_TEMPLATES.map(template => template.createLayout('1u'))
    expect(sixty.keys.some(key => key.legend.text.center === 'PgUp')).toBe(false)
    expect(sixtyFive.keys.find(key => key.legend.text.center === 'PgUp')?.position).toEqual({ x: 16, y: 1 })
    expect(seventyFive.keys.find(key => key.legend.text.center === 'F12')?.position.y).toBe(0)
    expect(tkl.keys.find(key => key.legend.text.center === 'Insert')?.position).toEqual({ x: 16, y: 2 })
    expect(full.keys.find(key => key.legend.text.center === 'Num')?.position).toEqual({ x: 20, y: 1 })
    expect(full.keys.find(key => key.legend.text.center === '+')?.shape.primary).toEqual({ width: 1, height: 2 })
    expect(full.keys.find(key => key.legend.text.center === '0' && key.position.x === 20)?.shape.primary.width).toBe(2)
  })
  it.each(['split', 'ortho'] as const)('%s topology and legends remain identical across pitches', kind => {
    const variants = [
      ['1u', 1, .25], ['16mm', .84, .21], ['17mm', .8924, .2231],
    ] as const
    const layouts = variants.map(([name, pitch, grid]) => {
      const layout = templateLayout(`${kind}-65`, name)
      const second = templateLayout(`${kind}-65`, name)
      expect(layout).not.toBe(second)
      expect(layout.keys[0]).not.toBe(second.keys[0])
      expect(layout.metadata).toEqual({ name: '' })
      expect(layout.appearance).toEqual(createDefaultLayout({ name: '' }).appearance)
      expect(layout.editor).toEqual({ ...createDefaultLayout({ name: '' }).editor, gridSpacing: { x: grid, y: grid } })
      expect(layout.groups).toEqual([])
      expect(layout.tags).toEqual([])
      expect(layout).not.toHaveProperty('templateId')
      expect(layout).not.toHaveProperty('kleRoundTrip')
      expect(layout.tomlRunHints?.length).toBe(kind === 'split' ? 14 : 5)
      expect(validateKeyboardLayout(layout)).toEqual([])
      const bounds = computeSelectionBounds(layout.keys)!
      expect(bounds.minX).toBe(0)
      expect(bounds.minY).toBeCloseTo((kind === 'split' ? -.5 : 0) * pitch)
      expect(bounds.maxX).toBeCloseTo((kind === 'split' ? 14 : 13) * pitch)
      expect(bounds.maxY).toBeCloseTo((kind === 'split' ? 6.75 : 5) * pitch)
      expect(new Set(layout.keys.map(key => key.id)).size).toBe(layout.keys.length)
      expect(numericIds(layout.keys.map(key => key.id))).toEqual(Array.from({ length: layout.keys.length }, (_, i) => i + 1))
      for (const key of layout.keys) {
        expect(key.shape.primary).toEqual({ width: pitch, height: pitch })
        expect(key.shape.secondary).toBeUndefined()
        expect(key.tagIds).toEqual([])
        expect(key.groupId).toBeUndefined()
        expect(key.keycapStyle).toEqual({ profile: pitch < 1 ? 'LAK' : 'DSA', color: '#F5F3ED' })
        expect(key.switchMount).toBe(pitch < 1 ? 'choc-v2' : 'mx')
      }
      return { layout, pitch }
    })
    const reference = layouts[0].layout
    expect(reference.keys).toHaveLength(kind === 'split' ? 66 : 65)
    for (const { layout, pitch } of layouts.slice(1)) {
      expect(layout.keys.map(key => key.legend.text)).toEqual(reference.keys.map(key => key.legend.text))
      layout.keys.forEach((key, index) => {
        expect(key.position.x / pitch).toBeCloseTo(reference.keys[index].position.x)
        expect(key.position.y / pitch).toBeCloseTo(reference.keys[index].position.y)
      })
    }
    if (kind === 'split') {
      expect(computeSelectionBounds(reference.keys)).toMatchObject({ minX: 0, minY: -.5, maxX: 14, maxY: 6.75 })
      expect(reference.keys.some(key => key.position.x === 5 && key.position.y === .25)).toBe(true)
      expect(reference.keys.some(key => key.position.x === 8 && key.position.y === .25)).toBe(true)
      expect(reference.keys.filter(key => key.position.y === 5.75)).toHaveLength(6)
      expect(reference.keys.some(key => key.position.x >= 6 && key.position.x < 8)).toBe(false)
      expect(reference.tomlRunHints?.map(hint => [hint.direction, hint.keyIds.length])).toEqual([
        ...Array.from({ length: 12 }, () => ['column', 5]), ['row', 3], ['row', 3],
      ])
      const leftOffsets = [0, -.25, -.5, -.25, 0, .25]
      const rightOffsets = [.25, 0, -.25, -.5, -.25, 0]
      for (let column = 0; column < 6; column++) {
        const left = reference.tomlRunHints![column].keyIds.map(id => reference.keys.find(key => key.id === id)!)
        const right = reference.tomlRunHints![column + 6].keyIds.map(id => reference.keys.find(key => key.id === id)!)
        expect(left.map(key => key.position)).toEqual(Array.from({ length: 5 }, (_, row) => ({ x: column, y: row + leftOffsets[column] })))
        expect(right.map(key => key.position)).toEqual(Array.from({ length: 5 }, (_, row) => ({ x: column + 8, y: row + rightOffsets[column] })))
      }
      expect(reference.tomlRunHints!.slice(12).map(hint => hint.keyIds.map(id => reference.keys.find(key => key.id === id)!.position))).toEqual([
        [{ x: 3, y: 5.75 }, { x: 4, y: 5.75 }, { x: 5, y: 5.75 }],
        [{ x: 8, y: 5.75 }, { x: 9, y: 5.75 }, { x: 10, y: 5.75 }],
      ])
    } else {
      expect(computeSelectionBounds(reference.keys)).toMatchObject({ minX: 0, minY: 0, maxX: 13, maxY: 5 })
      expect(new Set(reference.keys.map(key => key.position.x)).size).toBe(13)
      expect(new Set(reference.keys.map(key => key.position.y)).size).toBe(5)
      expect(reference.keys.some(key => key.legend.text.center === '↑')).toBe(true)
    }
  })
  it('uses the Palette ISO Enter geometry in a locale-independent Japanese full-size fixture', async () => {
    await appI18n.changeLanguage('en')
    const first = templateLayout('iso-jp-full')
    await appI18n.changeLanguage('ja')
    const second = templateLayout('iso-jp-full')
    expect(first).not.toBe(second)
    expect(first).toEqual(second)
    expect(first.keys).toHaveLength(107)
    expect(new Set(first.keys.map(key => key.id)).size).toBe(107)
    expect(numericIds(first.keys.map(key => key.id))).toEqual(Array.from({ length: 107 }, (_, i) => i + 1))
    expect(computeSelectionBounds(first.keys)).toMatchObject({ minX: 0, minY: 0, maxX: 24, maxY: 6 })
    expect(validateKeyboardLayout(first)).toEqual([])
    expect(first.groups).toEqual([])
    expect(first.tags).toEqual([])
    expect(first.metadata).toEqual({ name: '' })
    expect(first.editor).toEqual(createDefaultLayout({ name: '' }).editor)
    expect(first.appearance).toEqual(createDefaultLayout({ name: '' }).appearance)
    expect(first).not.toHaveProperty('templateId')
    const iso = first.keys.find(key => key.position.x === 13.75 && key.position.y === 2)!
    expect(iso.shape).toEqual(KEY_PALETTE_PRESETS.find(preset => preset.id === 'iso-enter')!.shape)
    expect(first.keys.find(key => key.position.x === 20 && key.position.y === 1)?.legend.text.center).toBe('Num')
    expect(first.keys.find(key => key.position.x === 16 && key.position.y === 2)?.legend.text.center).toBe('Insert')
    expect(first.keys.find(key => key.position.x === 0 && key.position.y === 1)?.legend.text.center).toBe('半角/\n全角')
    expect(first.keys.some(key => key.legend.text.center === '無変換')).toBe(true)
    expect(first.keys.some(key => key.legend.text.center === '変換')).toBe(true)
    const kana = first.keys.find(key => key.position.x === 9.75 && key.position.y === 5)
    expect(kana?.shape.primary).toEqual({ width: 1.5, height: 1 })
    expect(kana?.legend.text.center).toBe('カタカナ\nひらがな')
    expect(first.keys.filter(key => Object.values(key.legend.text).some(text => text?.includes('\n')))
      .map(key => key.position)).toEqual([{ x: 0, y: 1 }, { x: 9.75, y: 5 }])
    expect(first.keys.find(key => key.legend.text['top-left'] === 'Q')?.legend.text['bottom-right']).toBe('た')
    expect(first.keys.find(key => key.legend.text['top-left'] === '1')?.legend.text['bottom-right']).toBe('ぬ')
  })
  it.each(TEMPLATES_AT_PITCHES)('$id at $pitch hints only consecutive 3+ Key blocks and round-trips canonical TOML', ({ createLayout }) => {
    const layout = createLayout()
    const hints = layout.tomlRunHints!
    expect(hints.length).toBeGreaterThan(0)
    const seen = new Set<string>()
    let previousEnd = 0
    hints.forEach((hint, sourceOrder) => {
      expect(hint.sourceOrder).toBe(sourceOrder)
      expect(['row', '-row', 'column', '-column']).toContain(hint.direction)
      expect(hint.keyIds.length).toBeGreaterThanOrEqual(3)
      expect(new Set(hint.keyIds).size).toBe(hint.keyIds.length)
      const start = layout.keys.findIndex(key => key.id === hint.keyIds[0])
      expect(start).toBe(previousEnd)
      expect(layout.keys.slice(start, start + hint.keyIds.length).map(key => key.id)).toEqual(hint.keyIds)
      hint.keyIds.forEach(id => { expect(seen.has(id)).toBe(false); seen.add(id) })
      previousEnd = start + hint.keyIds.length
    })
    const exported = exportToml(layout)
    expect(exported.ok).toBe(true)
    if (!exported.ok) return
    const runs = (exported.text.match(/^\[\[run\]\]$/gm) ?? []).length
    expect(runs).toBeGreaterThan(0)
    expect(runs).toBe(hints.length)
    const imported = importToml(exported.text)
    expect(imported.ok).toBe(true)
    if (!imported.ok) return
    expect(imported.layout.keys.map(key => ({ ...key, position: undefined }))).toEqual(layout.keys.map(key => ({ ...key, position: undefined })))
    imported.layout.keys.forEach((key, index) => {
      expect(serializeNumber(key.position.x)).toBe(serializeNumber(layout.keys[index].position.x))
      expect(serializeNumber(key.position.y)).toBe(serializeNumber(layout.keys[index].position.y))
    })
    expect(imported.layout.metadata).toEqual(layout.metadata)
    expect(imported.layout.appearance).toEqual(layout.appearance)
    expect(imported.layout.editor).toEqual(layout.editor)
    const again = exportToml(imported.layout)
    expect(again.ok).toBe(true)
    if (again.ok) expect(again.text).toBe(exported.text)
  })
  it('fixes canonical Run and standalone coverage, the same at every pitch', () => {
    const coverage = TEMPLATES_AT_PITCHES.map(({ id, createLayout }) => {
      const exported = exportToml(createLayout())
      expect(exported.ok).toBe(true)
      if (!exported.ok) return [id, -1, -1]
      return [id, (exported.text.match(/^\[\[run\]\]$/gm) ?? []).length,
        (exported.text.match(/^\[\[key\]\]$/gm) ?? []).length]
    })
    const each = [
      ['ansi-60', 5, 0], ['ansi-65', 7, 0], ['ansi-75', 11, 0],
      ['ansi-tkl', 12, 2], ['ansi-full', 16, 4], ['iso-jp-full', 16, 8],
      ['split-65', 14, 0], ['ortho-65', 5, 0],
      ['hhkb-ansi', 5, 0], ['hhkb-jis', 6, 2], ['lofree-flow-lite2-84-ansi', 6, 0], ['lofree-flow-lite2-84-jis', 6, 3],
      ['lofree-flow-lite2-100-ansi', 6, 0], ['lofree-flow-lite2-100-jis', 8, 0], ['jiffy75-lp', 10, 4], ['cornix-lp', 12, 6],
    ]
    expect(coverage).toEqual([...each, ...each, ...each])
  })
  it.each(['split-65', 'ortho-65'])('%s at 17mm: comes back from KLE JSON and TOML with every key in place, as large as the 17mm key of the list', id => {
    const layout = templateLayout(id, '17mm')
    const listed = KEY_PALETTE_PRESETS.find(preset => preset.id === '17mm-square')!.shape.primary
    for (const key of layout.keys) expect(key.shape.primary).toEqual(listed)
    const geometry = (keys: readonly Key[]) => keys.map(({ position: { x, y }, shape: { primary } }) =>
      [x, y, primary.width, primary.height].map(serializeNumber).join(' ')).sort()
    const kle = exportKle(layout)
    if (!kle.ok) throw new Error('KLE export')
    const fromKle = importKle(kle.text)
    if (!fromKle.ok) throw new Error('KLE import')
    expect(geometry(fromKle.layout.keys)).toEqual(geometry(layout.keys))
    const toml = exportToml(layout)
    if (!toml.ok) throw new Error('TOML export')
    // Nothing is rounded on the way out.
    expect(toml.text).toContain('0.8924')
    expect(toml.text).toMatch(/grid_spacing = 0\.2231\n/)
    const fromToml = importToml(toml.text)
    if (!fromToml.ok) throw new Error('TOML import')
    expect(geometry(fromToml.layout.keys)).toEqual(geometry(layout.keys))
  })
  it('keeps KLE export viable for reordered fixtures other than the deliberately multiline ISO legends', () => {
    for (const { id, pitch, createLayout } of TEMPLATES_AT_PITCHES) {
      const result = exportKle(createLayout())
      if (MULTILINE.includes(id)) {
        expect(result.ok).toBe(false)
        expect(result.issues.some(issue => issue.code === 'kle.export.legend_newline_unrepresentable')).toBe(true)
      } else expect(result.ok, `${id} ${pitch}`).toBe(true)
    }
  })
  describe.each([['17mm', .8924, .2231], ['16mm', .84, .21]] as const)('a row-staggered template at %s', (pitch, scale, grid) => {
    const geometry = (keys: readonly Key[]) => keys.map(({ position: { x, y }, shape: { primary, secondary } }) =>
      [x, y, primary.width, primary.height, ...(secondary ? [secondary.offsetX, secondary.offsetY, secondary.width, secondary.height] : [])]
        .map(serializeNumber).join(' '))
    it.each([...expected, ['iso-jp-full', 107, 24, 6]] as const)('%s is the 1u arrangement made smaller', (id, count, width, height) => {
      const layout = templateLayout(id, pitch), reference = templateLayout(id)
      expect(KEY_PITCH_SCALE[pitch]).toBe(scale)
      expect(layout.keys).toHaveLength(count)
      const bounds = computeSelectionBounds(layout.keys)!
      expect([bounds.minX, bounds.minY]).toEqual([0, 0])
      expect(bounds.maxX).toBeCloseTo(width * scale, 6)
      expect(bounds.maxY).toBeCloseTo(height * scale, 6)
      expect(validateKeyboardLayout(layout)).toEqual([])
      expect(layout.editor).toEqual({ ...reference.editor, gridSpacing: { x: grid, y: grid } })
      // The same keys in the same order and runs: only the geometry and the kind of key differ.
      expect({ ...layout, editor: 0, keys: layout.keys.map(key => ({ ...key, position: 0, shape: 0, keycapStyle: 0, switchMount: 0 })) })
        .toEqual({ ...reference, editor: 0, keys: reference.keys.map(key => ({ ...key, position: 0, shape: 0, keycapStyle: 0, switchMount: 0 })) })
      layout.keys.forEach((key, index) => {
        const { position, shape } = reference.keys[index]
        expect([key.keycapStyle, key.switchMount]).toEqual([{ profile: 'LAK', color: '#F5F3ED' }, 'choc-v2'])
        for (const [value, source] of [[key.position.x, position.x], [key.position.y, position.y],
          [key.shape.primary.width, shape.primary.width], [key.shape.primary.height, shape.primary.height]]) {
          expect(value).toBe(Number((source * scale).toFixed(6)))
          expect(value / grid).toBeCloseTo(Math.round(value / grid), 6)
        }
      })
      const toml = exportToml(layout)
      if (!toml.ok) throw new Error('TOML export')
      const fromToml = importToml(toml.text)
      if (!fromToml.ok) throw new Error('TOML import')
      expect(geometry(fromToml.layout.keys)).toEqual(geometry(layout.keys))
      const kle = exportKle(layout)
      expect(kle.ok).toBe(id !== 'iso-jp-full')
      if (!kle.ok) return
      const fromKle = importKle(kle.text)
      if (!fromKle.ok) throw new Error('KLE import')
      expect(geometry(fromKle.layout.keys).sort()).toEqual(geometry(layout.keys).sort())
    })
    it('shrinks both rectangles of ISO Enter alike', () => {
      const [iso, ...others] = templateLayout('iso-jp-full', pitch).keys.filter(key => key.shape.secondary)
      expect(others).toEqual([])
      const { primary, secondary } = KEY_PALETTE_PRESETS.find(preset => preset.id === 'iso-enter')!.shape
      for (const [value, source] of [[iso.shape.primary.width, primary.width], [iso.shape.primary.height, primary.height],
        [iso.shape.secondary!.offsetX, secondary!.offsetX], [iso.shape.secondary!.offsetY, secondary!.offsetY],
        [iso.shape.secondary!.width, secondary!.width], [iso.shape.secondary!.height, secondary!.height]]) expect(value).toBeCloseTo(source * scale, 9)
    })
  })
  it('lets edited Template hints split or fall back without forcing the old geometry', () => {
    const layout = templateLayout('split-65')
    const editedId = layout.keys[0].id
    layout.keys[0] = { ...layout.keys[0], position: { x: .1, y: layout.keys[0].position.y } }
    const nextHints = revalidateTomlRunHints(layout, [editedId])
    expect(nextHints?.[0].keyIds).toEqual(layout.tomlRunHints![0].keyIds.slice(1))
    layout.tomlRunHints = nextHints
    const exported = exportToml(layout)
    expect(exported.ok).toBe(true)
    if (!exported.ok) return
    const imported = importToml(exported.text)
    expect(imported.ok).toBe(true)
    // The moved key is in no run now, so it goes after them; the others keep their order.
    if (imported.ok) expect(imported.layout.keys.map(key => key.id)).toEqual([...layout.keys.slice(1), layout.keys[0]].map(key => key.id))
    expect(layout.keys[0].position.x).toBe(.1)
  })
})
