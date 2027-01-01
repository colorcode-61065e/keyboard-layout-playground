import { describe, expect, it } from 'vitest'
import { computeSelectionBounds } from '../../../core/geometry/selection'
import { createAppI18n } from '../../../shared/i18n/i18n'
import { BLANK_SET_MAX, createKeySet, DEFAULT_KEY_SET_SETTINGS, KEY_SET_IDS, keySetKeys } from './keySets'
import type { KeySetId } from './keySets'
import { KEY_PITCHES } from './keyPitch'
import type { KeyPitch } from './keyPitch'
import { keySetDetail, keySetPlacing } from './keySetText'

const blank = (columns: number, rows: number, pitch: KeyPitch = '1u') => createKeySet('blank', { ...DEFAULT_KEY_SET_SETTINGS, columns, rows, pitch })
const scales = { '1u': 1, '17mm': .8924, '16mm': .84 } as const

describe('blank set', () => {
  it.each([[1, 1], [2, 5], [5, 5], [20, 1], [1, 20], [BLANK_SET_MAX, BLANK_SET_MAX]])('%i × %i has one key without a legend in every cell', (columns, rows) => {
    const set = blank(columns, rows)
    expect(set.keys).toHaveLength(columns * rows)
    expect(new Set(set.keys.map(key => `${key.position.x},${key.position.y}`)))
      .toEqual(new Set(Array.from({ length: columns * rows }, (_, i) => `${i % columns},${Math.floor(i / columns)}`)))
    expect(set).toMatchObject({ width: columns, height: rows })
    expect(set.keys.every(key => Object.keys(key.legend.text).length === 0 && key.groupId === undefined)).toBe(true)
  })

  it.each([[5, 3, ['row', 'row', 'row']], [2, 5, ['column', 'column']], [1, 3, ['column']], [2, 2, []], [3, 1, ['row']]] as const)(
    '%i × %i is made of runs where three keys follow each other', (columns, rows, directions) => {
      const set = blank(columns, rows)
      expect(set.runs.map(run => run.direction)).toEqual(directions)
    })
})

describe.each(KEY_SET_IDS)('%s at every pitch', id => {
  it.each(KEY_PITCHES)('%s scales positions and sizes, and gives every key the kind of the pitch', pitch => {
    const base = createKeySet(id, DEFAULT_KEY_SET_SETTINGS), set = createKeySet(id, { ...DEFAULT_KEY_SET_SETTINGS, pitch })
    set.keys.forEach((key, index) => {
      const source = base.keys[index]
      expect(key.position.x).toBeCloseTo(source.position.x * scales[pitch], 9)
      expect(key.position.y).toBeCloseTo(source.position.y * scales[pitch], 9)
      expect(key.shape.primary.width).toBeCloseTo(source.shape.primary.width * scales[pitch], 9)
      expect(key.shape.primary.height).toBeCloseTo(source.shape.primary.height * scales[pitch], 9)
      expect(key.keycapStyle.profile).toBe(pitch === '1u' ? 'DSA' : 'LAK')
      expect(key.switchMount).toBe(pitch === '1u' ? 'mx' : 'choc-v2')
    })
    expect(set.runs).toEqual(base.runs)
    const bounds = computeSelectionBounds(set.keys)!
    expect(bounds.minX).toBe(0)
    expect(bounds.minY).toBe(0)
    expect(set.width).toBeCloseTo(bounds.maxX, 12)
    expect(set.height).toBeCloseTo(bounds.maxY, 12)
  })
})

it('tells the name, the number of keys and the size with the pitch applied', () => {
  const ja = createAppI18n('ja').t, en = createAppI18n('en').t
  expect(keySetPlacing(blank(5, 2), ja)).toBe('無刻印 5 × 2（キー10個）を配置中・Escで取り消し')
  expect(keySetPlacing(blank(1, 1), en)).toBe('Placing Blank 1 × 1 (1 key) · Esc to cancel')
  expect(keySetDetail(blank(2, 5), ja)).toBe('DSA／MX／キー10個／2 × 5u（38.1 × 95.3mm）')
  expect(keySetDetail(blank(2, 5, '17mm'), ja)).toBe('LAK／Choc V2／キー10個／1.78 × 4.46u（34.0 × 85.0mm）')
  expect(keySetDetail(blank(2, 5, '16mm'), ja)).toBe('LAK／Choc V2／キー10個／1.68 × 4.2u（32.0 × 80.0mm）')
})

const settings = DEFAULT_KEY_SET_SETTINGS
/** The rows of a set as text: a legend per key, with its width when it is not 1, and its height when that is not 1. */
const describeRows = (id: KeySetId) => {
  const rows = new Map<number, string[]>()
  for (const { x, y, width, height, legend } of [...keySetKeys(id, settings)].sort((a, b) => a.y - b.y || a.x - b.x))
    rows.set(y, [...rows.get(y) ?? [], `${legend ?? '(none)'}@${x}${width === 1 && height === 1 ? '' : `:${width}x${height}`}`])
  return [...rows.values()].map(keys => keys.join(' '))
}

describe('the sets', () => {
  it.each([
    ['blank', 25, 5, 5], ['numpad', 17, 4, 5], ['alphas', 26, 10, 3], ['alphas-ortho', 30, 10, 3], ['numbers', 10, 10, 1], ['function-row', 13, 15, 1],
    ['bottom-row-625', 8, 15, 1], ['bottom-row-7', 7, 15, 1], ['modifiers-left', 4, 2.25, 4], ['modifiers-right', 13, 5.75, 4], ['arrows', 4, 3, 2], ['navigation', 6, 3, 2],
  ] as const)('%s has %i keys in %f × %f u', (id, count, width, height) => {
    const set = createKeySet(id, settings)
    expect(set.keys).toHaveLength(count)
    expect({ width: set.width, height: set.height }).toEqual({ width, height })
  })

  it('are twelve, in the order of the cards', () => {
    expect(KEY_SET_IDS).toHaveLength(12)
    const { t } = createAppI18n('ja')
    expect(KEY_SET_IDS.map(id => t(`palette.sets.cards.${id}`))).toEqual(['無刻印', 'テンキー', '英字', '英字（格子）', '数字', 'ファンクション',
      '下段（6.25u）', '下段（7u）', '修飾（左）', '修飾（右）', '矢印', 'ナビ'])
    expect(keySetPlacing(createKeySet('bottom-row-7', settings), t)).toBe('下段（7uスペースキー）（キー7個）を配置中・Escで取り消し')
  })

  it('have these keys', () => {
    expect(describeRows('numpad')).toEqual(['Num@0 /@1 *@2 -@3', '7@0 8@1 9@2 +@3:1x2', '4@0 5@1 6@2', '1@0 2@1 3@2 Enter@3:1x2', '0@0:2x1 .@2'])
    expect(describeRows('alphas')).toEqual(['Q@0 W@1 E@2 R@3 T@4 Y@5 U@6 I@7 O@8 P@9', 'A@0.25 S@1.25 D@2.25 F@3.25 G@4.25 H@5.25 J@6.25 K@7.25 L@8.25', 'Z@0.75 X@1.75 C@2.75 V@3.75 B@4.75 N@5.75 M@6.75'])
    expect(describeRows('alphas-ortho')[2]).toBe('Z@0 X@1 C@2 V@3 B@4 N@5 M@6 ,@7 .@8 /@9')
    expect(describeRows('function-row')).toEqual(['Esc@0 F1@2 F2@3 F3@4 F4@5 F5@6.5 F6@7.5 F7@8.5 F8@9.5 F9@11 F10@12 F11@13 F12@14'])
    expect(describeRows('bottom-row-625')).toEqual(['Ctrl@0:1.25x1 Win@1.25:1.25x1 Alt@2.5:1.25x1 (none)@3.75:6.25x1 Alt@10:1.25x1 Win@11.25:1.25x1 Menu@12.5:1.25x1 Ctrl@13.75:1.25x1'])
    expect(describeRows('bottom-row-7')).toEqual(['Ctrl@0:1.5x1 Win@1.5 Alt@2.5:1.5x1 (none)@4:7x1 Alt@11:1.5x1 Win@12.5 Ctrl@13.5:1.5x1'])
    expect(describeRows('modifiers-left')).toEqual(['~@0', 'Tab@0:1.5x1', 'Caps@0:1.75x1', 'Shift@0:2.25x1'])
    expect(describeRows('modifiers-right')).toEqual(['-@1.75 =@2.75 Backspace@3.75:2x1', '[@2.25 ]@3.25 \\@4.25:1.5x1', ";@1.5 '@2.5 Enter@3.5:2.25x1", ',@0 .@1 /@2 Shift@3:2.75x1'])
    expect(describeRows('arrows')).toEqual(['↑@1', '←@0 ↓@1 →@2'])
    expect(describeRows('navigation')).toEqual(['Insert@0 Home@1 PgUp@2', 'Delete@0 End@1 PgDn@2'])
  })

  it.each(KEY_SET_IDS)('%s has its legends in the centre, or none at all', id => {
    const labels = (legends: boolean) => createKeySet(id, { ...settings, legends }).keys.map(key => key.legend.text)
    expect(labels(false).every(text => Object.keys(text).length === 0)).toBe(true)
    const wanted = keySetKeys(id, settings).flatMap(key => key.legend ?? [])
    expect(labels(true).flatMap(text => text.center ?? []).sort()).toEqual([...wanted].sort())
    expect(labels(true).every(text => Object.keys(text).every(position => position === 'center'))).toBe(true)
  })

  it.each(KEY_PITCHES.flatMap(pitch => (['bottom-row-625', 'bottom-row-7'] as const).map(bottom => [pitch, bottom] as const)))(
    'fill a 60%% keyboard with no gap and no overlap at %s with %s', (pitch, bottom) => {
      const scale = scales[pitch]
      const parts = [['modifiers-left', 0, 0], ['numbers', 1, 0], ['alphas', 1.5, 1], ['modifiers-right', 9.25, 0], [bottom, 0, 4]] as const
      const rects = parts.flatMap(([id, x, y]) => createKeySet(id, { ...settings, pitch }).keys.map(key => ({
        left: key.position.x / scale + x, top: Math.round(key.position.y / scale + y), width: key.shape.primary.width / scale })))
      for (let rowIndex = 0; rowIndex < 5; rowIndex++) {
        const row = rects.filter(rect => rect.top === rowIndex).sort((a, b) => a.left - b.left)
        let edge = 0
        for (const rect of row) { expect(rect.left).toBeCloseTo(edge, 5); edge = rect.left + rect.width }
        expect(edge).toBeCloseTo(15, 5)
      }
      expect(rects).toHaveLength(4 + 10 + 26 + 13 + (bottom === 'bottom-row-7' ? 7 : 8))
    })
})
