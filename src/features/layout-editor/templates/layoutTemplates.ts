import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { almostEqual } from '../../../core/geometry/angle'
import type { Key, KeyboardLayout, TomlRunDirection } from '../../../core/model/layout'
import { KEY_PALETTE_PRESETS, KEY_PITCH_17MM } from '../palette/presets'

export type LayoutTemplateCategory = '1u' | '16mm' | '17mm'
export const LAYOUT_TEMPLATE_CATEGORIES: readonly LayoutTemplateCategory[] = ['1u', '16mm', '17mm']

export interface LayoutTemplate {
  readonly id: string
  readonly label: string
  readonly category: LayoutTemplateCategory
  readonly labelKey?: string
  createLayout(): KeyboardLayout
}

type KeySpec = string | readonly [label: string, width: number]
const wide = (label: string, width: number): KeySpec => [label, width]

interface TemplateRunBlock { keys: Key[]; direction: TomlRunDirection }

/** Put lossless Run candidates before unavoidable standalone keys, as TOML v1 imports all Runs first. */
function withRunBlocks(layout: KeyboardLayout, blocks: readonly TemplateRunBlock[]): KeyboardLayout {
  const hinted = new Set(blocks.flatMap(block => block.keys.map(key => key.id)))
  layout.keys = [...blocks.flatMap(block => block.keys), ...layout.keys.filter(key => !hinted.has(key.id))]
  layout.tomlRunHints = blocks.map((block, sourceOrder) => ({
    keyIds: block.keys.map(key => key.id), direction: block.direction, sourceOrder,
  }))
  return layout
}

/** Collect only directly adjacent, collinear 3+ Key spans from the existing fixture order. */
function withStraightRuns(layout: KeyboardLayout): KeyboardLayout {
  const blocks: TemplateRunBlock[] = []
  for (let start = 0; start < layout.keys.length;) {
    const lengths = (['row', 'column'] as const).map(direction => {
      let end = start + 1
      while (end < layout.keys.length) {
        const previous = layout.keys[end - 1], next = layout.keys[end]
        const adjacent = direction === 'row'
          ? almostEqual(previous.position.y, next.position.y) && almostEqual(previous.position.x + previous.shape.primary.width, next.position.x)
          : almostEqual(previous.position.x, next.position.x) && almostEqual(previous.position.y + previous.shape.primary.height, next.position.y)
        if (!adjacent) break
        end++
      }
      return { direction, length: end - start }
    })
    const best = lengths[0].length >= lengths[1].length ? lengths[0] : lengths[1]
    if (best.length >= 3) {
      blocks.push({ keys: layout.keys.slice(start, start + best.length), direction: best.direction })
      start += best.length
    } else start++
  }
  return withRunBlocks(layout, blocks)
}

/** One consistent ANSI reference per size, not a claim that these categories have one canonical arrangement. */
function createAnsiLayout(size: '60' | '65' | '75' | 'tkl' | 'full'): KeyboardLayout {
  const layout = createDefaultLayout({ name: '' })
  let index = 0
  const add = (label: string, x: number, y: number, width = 1, height = 1) => {
    const key = createDefaultKey({ id: `key-${++index}`, position: { x, y }, primary: { width, height } })
    if (label) key.legend.text.center = label
    layout.keys.push(key)
  }
  const row = (y: number, specs: readonly KeySpec[]) => {
    let x = 0
    for (const spec of specs) {
      const [label, width] = typeof spec === 'string' ? [spec, 1] : spec
      add(label, x, y, width)
      x += width
    }
  }
  const functionRow = size === '75' || size === 'tkl' || size === 'full'
  const offset = functionRow ? 1 : 0
  if (size === '75') {
    add('Esc', 0, 0)
    for (let n = 1; n <= 12; n++) add(`F${n}`, n + (n > 4 ? .25 : 0) + (n > 8 ? .25 : 0), 0)
    ;['PrtSc', 'Del', 'Home'].forEach((label, n) => add(label, 15 + n, 0))
  } else if (functionRow) {
    add('Esc', 0, 0)
    for (let n = 1; n <= 12; n++) add(`F${n}`, n + 1 + (n > 4 ? .5 : 0) + (n > 8 ? 1 : 0), 0)
    ;['PrtSc', 'Scroll', 'Pause'].forEach((label, n) => add(label, 16 + n, 0))
  }
  row(offset, ['~', ...'1234567890'.split(''), '-', '=', wide('Backspace', 2)])
  row(offset + 1, [wide('Tab', 1.5), ...'QWERTYUIOP'.split(''), '[', ']', wide('\\', 1.5)])
  row(offset + 2, [wide('Caps', 1.75), ...'ASDFGHJKL'.split(''), ';', "'", wide('Enter', 2.25)])
  row(offset + 3, [wide('Shift', 2.25), ...'ZXCVBNM'.split(''), ',', '.', '/', wide('Shift', 2.75)])
  row(offset + 4, [wide('Ctrl', 1.25), wide('Win', 1.25), wide('Alt', 1.25), wide('', 6.25),
    wide('Alt', 1.25), wide('Win', 1.25), wide('Menu', 1.25), wide('Ctrl', 1.25)])
  if (size === '65' || size === '75') {
    const navY = size === '65' ? 0 : 1
    ;['Del', 'PgUp', 'PgDn'].forEach((label, n) => add(label, 16, navY + n))
    add('↑', 16, navY + 3)
    ;['←', '↓', '→'].forEach((label, n) => add(label, 15 + n, navY + 4))
  }
  if (size === 'tkl' || size === 'full') {
    ;['Insert', 'Home', 'PgUp'].forEach((label, n) => add(label, 16 + n, 2))
    ;['Delete', 'End', 'PgDn'].forEach((label, n) => add(label, 16 + n, 3))
    add('↑', 17, 4)
    ;['←', '↓', '→'].forEach((label, n) => add(label, 16 + n, 5))
  }
  if (size === 'full') {
    ;['Num', '/', '*', '-'].forEach((label, n) => add(label, 20 + n, 1))
    ;['7', '8', '9'].forEach((label, n) => add(label, 20 + n, 2))
    add('+', 23, 2, 1, 2)
    ;['4', '5', '6'].forEach((label, n) => add(label, 20 + n, 3))
    ;['1', '2', '3'].forEach((label, n) => add(label, 20 + n, 4))
    add('Enter', 23, 4, 1, 2)
    add('0', 20, 5, 2)
    add('.', 22, 5)
  }
  return layout
}

const splitLeft = [
  ['Esc', '1', '2', '3', '4', '5'],
  ['Tab', 'Q', 'W', 'E', 'R', 'T'],
  ['Caps', 'A', 'S', 'D', 'F', 'G'],
  ['Shift', 'Z', 'X', 'C', 'V', 'B'],
  ['Ctrl', 'Alt', 'Fn', '←', '↓', '↑'],
] as const
const splitRight = [
  ['6', '7', '8', '9', '0', 'Back'],
  ['Y', 'U', 'I', 'O', 'P', '\\'],
  ['H', 'J', 'K', 'L', ';', 'Enter'],
  ['N', 'M', ',', '.', '/', 'Shift'],
  ['→', 'Home', 'PgUp', 'PgDn', 'Del', 'Ctrl'],
] as const
const splitLeftQuarters = [0, -1, -2, -1, 0, 1] as const
const splitRightQuarters = [1, 0, -1, -2, -1, 0] as const
const orthoRows = [
  ['Esc', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', 'Back'],
  ['Tab', 'Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P', '[', ']'],
  ['Caps', 'A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', ';', "'", 'Enter'],
  ['Shift', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', ',', '.', '/', '↑', 'Shift'],
  ['Ctrl', 'Win', 'Alt', 'Fn', 'Space', 'Space', 'Space', 'Lower', 'Raise', '←', '↓', '→', 'Del'],
] as const

/** The two small topology fixtures are reused unchanged across all three pitches. */
function createMatrixLayout(kind: 'split' | 'ortho', pitch: number): KeyboardLayout {
  const layout = createDefaultLayout({ name: '' })
  const quarter = pitch / 4
  layout.editor.gridSpacing = { x: quarter, y: quarter }
  const add = (label: string, x: number, y: number) => {
    const key = createDefaultKey({ id: `key-${layout.keys.length + 1}`,
      position: { x: x * pitch, y: y * pitch }, primary: { width: pitch, height: pitch } })
    key.legend.text.center = label
    layout.keys.push(key)
  }
  if (kind === 'ortho') {
    orthoRows.forEach((row, y) => row.forEach((label, x) => add(label, x, y)))
  } else {
    splitLeft.forEach((row, y) => row.forEach((label, x) => add(label, x, y + splitLeftQuarters[x] / 4)))
    splitRight.forEach((row, y) => row.forEach((label, x) => add(label, 8 + x, y + splitRightQuarters[x] / 4)))
    ;['Win', 'Space', 'Lower'].forEach((label, x) => add(label, 3 + x, 5.75))
    ;['Raise', 'Space', 'Alt'].forEach((label, x) => add(label, 8 + x, 5.75))
    const keys = layout.keys
    const blocks: TemplateRunBlock[] = []
    for (let column = 0; column < 6; column++) {
      blocks.push({ keys: Array.from({ length: 5 }, (_, row) => keys[row * 6 + column]), direction: 'column' })
    }
    for (let column = 0; column < 6; column++) {
      blocks.push({ keys: Array.from({ length: 5 }, (_, row) => keys[30 + row * 6 + column]), direction: 'column' })
    }
    blocks.push({ keys: keys.slice(60, 63), direction: 'row' }, { keys: keys.slice(63, 66), direction: 'row' })
    return withRunBlocks(layout, blocks)
  }
  return withStraightRuns(layout)
}

const japaneseKana: Readonly<Record<string, string>> = {
  '1': 'ぬ', '2': 'ふ', '3': 'あ', '4': 'う', '5': 'え', '6': 'お', '7': 'や', '8': 'ゆ', '9': 'よ', '0': 'わ',
  Q: 'た', W: 'て', E: 'い', R: 'す', T: 'か', Y: 'ん', U: 'な', I: 'に', O: 'ら', P: 'せ',
  A: 'ち', S: 'と', D: 'し', F: 'は', G: 'き', H: 'く', J: 'ま', K: 'の', L: 'り',
  Z: 'つ', X: 'さ', C: 'そ', V: 'ひ', B: 'こ', N: 'み', M: 'も',
  '-': 'ほ', '^': 'へ', '@': '゛', '[': '゜', ';': 'れ', ':': 'け', ',': 'ね', '.': 'る', '/': 'め',
}

/** Representative Japanese-style typing block on the unchanged full-size outer clusters. */
function createFullIsoJpLayout(): KeyboardLayout {
  const layout = createAnsiLayout('full')
  layout.keys = layout.keys.filter(key => !(
    (key.position.y === 2 && key.position.x === 13.5) || // ANSI backslash
    (key.position.y === 3 && key.position.x === 12.75) || // ANSI Enter
    (key.position.y === 4 && key.position.x === 12.25) || // right Shift
    (key.position.y === 5 && key.position.x < 15) // bottom row
  ))
  const add = (label: string, x: number, y: number, width = 1, height = 1, secondary?: { offsetX: number; offsetY: number; width: number; height: number }) => {
    const key = createDefaultKey({ id: '', position: { x, y }, primary: { width, height }, ...(secondary ? { secondary } : {}) })
    if (label) key.legend.text.center = label
    layout.keys.push(key)
  }
  const isoShape = KEY_PALETTE_PRESETS.find(preset => preset.id === 'iso-enter')!.shape
  add('#', 12.75, 3)
  add('Enter', 13.75, 2, isoShape.primary.width, isoShape.primary.height, isoShape.secondary)
  add('ろ', 12.25, 4)
  add('Shift', 13.25, 4, 1.75)
  let x = 0
  for (const [label, width] of [
    ['Ctrl', 1.25], ['Win', 1.25], ['Alt', 1.25], ['無変換', 1], ['', 4], ['変換', 1],
    ['カタカナ\nひらがな', 1.5], ['Alt', 1.25], ['Menu', 1.25], ['Ctrl', 1.25],
  ] as const) { add(label, x, 5, width); x += width }
  for (const key of layout.keys) {
    if (key.position.x >= 15) continue
    let label = key.legend.text.center
    if (key.position.y === 1 && key.position.x === 0) label = '半角/\n全角'
    else if (key.position.y === 1 && key.position.x === 12) label = '^'
    else if (key.position.y === 2 && key.position.x === 11.5) label = '@'
    else if (key.position.y === 2 && key.position.x === 12.5) label = '['
    else if (key.position.y === 3 && key.position.x === 11.75) label = ':'
    if (label === undefined) continue
    if (japaneseKana[label]) {
      key.legend.text = { 'top-left': label, 'bottom-right': japaneseKana[label] }
      key.legend.sizes['bottom-right'] = 3
    } else key.legend.text.center = label
  }
  layout.keys = layout.keys.map((key, index) => ({ ...key, id: `key-${index + 1}` }))
  return withStraightRuns(layout)
}

export const LAYOUT_TEMPLATES: readonly LayoutTemplate[] = [
  { id: 'ansi-60', label: '60% ANSI', category: '1u', createLayout: () => withStraightRuns(createAnsiLayout('60')) },
  { id: 'ansi-65', label: '65% ANSI', category: '1u', createLayout: () => withStraightRuns(createAnsiLayout('65')) },
  { id: 'ansi-75', label: '75% ANSI', category: '1u', createLayout: () => withStraightRuns(createAnsiLayout('75')) },
  { id: 'ansi-tkl', label: 'TKL ANSI', category: '1u', createLayout: () => withStraightRuns(createAnsiLayout('tkl')) },
  { id: 'ansi-full', label: 'Full-size ANSI', category: '1u', createLayout: () => withStraightRuns(createAnsiLayout('full')) },
  { id: 'iso-jp-full', label: 'Full-size ISO (JP)', labelKey: 'document.templates.isoJp', category: '1u', createLayout: createFullIsoJpLayout },
  { id: 'split-65-1u', label: '65% Split column-staggered', category: '1u', createLayout: () => createMatrixLayout('split', 1) },
  { id: 'ortho-65-1u', label: '65% Ortholinear', category: '1u', createLayout: () => createMatrixLayout('ortho', 1) },
  { id: 'split-65-16mm', label: '65% Split column-staggered', category: '16mm', createLayout: () => createMatrixLayout('split', .84) },
  { id: 'ortho-65-16mm', label: '65% Ortholinear', category: '16mm', createLayout: () => createMatrixLayout('ortho', .84) },
  { id: 'split-65-17mm', label: '65% Split column-staggered', category: '17mm', createLayout: () => createMatrixLayout('split', KEY_PITCH_17MM) },
  { id: 'ortho-65-17mm', label: '65% Ortholinear', category: '17mm', createLayout: () => createMatrixLayout('ortho', KEY_PITCH_17MM) },
]
