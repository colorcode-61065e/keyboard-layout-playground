import { describe, expect, it } from 'vitest'
import { computeSelectionBounds } from '../../../core/geometry/selection'
import { createAppI18n } from '../../../shared/i18n/i18n'
import { BLANK_SET_MAX, createKeySet, DEFAULT_KEY_SET_SETTINGS, KEY_SET_IDS, KEY_SET_PITCHES } from './keySets'
import type { KeySetPitch } from './keySets'
import { keySetDetail, keySetPlacing } from './keySetText'

const blank = (columns: number, rows: number, pitch: KeySetPitch = '1u') => createKeySet('blank', { ...DEFAULT_KEY_SET_SETTINGS, columns, rows, pitch })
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
  it.each(KEY_SET_PITCHES)('%s scales positions and sizes, and gives every key the kind of the pitch', pitch => {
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
