import { rotateKeyAroundPivot } from '../../../core/geometry/rotation'
import { createDefaultEncoder, createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import type { KeyShape, Point } from '../../../core/model/geometry'
import type { KeyboardLayout } from '../../../core/model/layout'
import { scaleToPitch } from '../palette/keyPitch'
import type { KeyPitch } from '../palette/keyPitch'
import { KEY_PALETTE_PRESETS } from '../palette/presets'
import { atPitch, withStraightRuns } from './templateParts'

/** A 1u key, a key of another size, or a number: room without a key. */
type Cell = string | readonly [label: string, width: number, height?: number] | number
interface Row { readonly y: number; readonly x?: number; readonly cells: readonly Cell[] }

const ISO_ENTER = KEY_PALETTE_PRESETS.find(preset => preset.id === 'iso-enter')!.shape
/** What the lower half of ISO Enter takes of the row below. */
const ISO_ENTER_BELOW = ISO_ENTER.primary.width
const isoEnter: Cell = ['ISO Enter', ISO_ENTER.secondary!.width]

const chars = (text: string) => text.split('')
const functionKeys = Array.from({ length: 12 }, (_, index) => `F${index + 1}`)
const digits = chars('1234567890')
const top = chars('QWERTYUIOP'), home = chars('ASDFGHJKL'), bottom = chars('ZXCVBNM')
/** As in the generic Japanese template. */
const HANKAKU = '半角/\n全角'

function add(layout: KeyboardLayout, label: string, position: Point, shape: KeyShape, rotation = 0) {
  const key = { ...createDefaultKey({ id: `key-${layout.keys.length + 1}`, position, ...shape }), rotation }
  if (label) key.legend.text.center = label
  layout.keys.push(key)
}

/** 1u wide and high, with a push switch. */
function addKnobs(layout: KeyboardLayout, positions: readonly Point[]): KeyboardLayout {
  layout.parts = positions.map((position, index) => ({ ...createDefaultEncoder({ id: `encoder-${index + 1}`, position }), push: true }))
  return layout
}

/** All sizes and positions are in u at the 1u pitch. */
function rowsLayout(rows: readonly Row[]): KeyboardLayout {
  const layout = createDefaultLayout({ name: '' })
  for (const { y, x: start = 0, cells } of rows) {
    let x = start
    for (const cell of cells) {
      if (typeof cell === 'number') { x += cell; continue }
      const [label, width, height = 1] = typeof cell === 'string' ? [cell, 1] : cell
      // The position of ISO Enter is that of its tall part, which begins further right than the wide one.
      if (cell === isoEnter) add(layout, 'Enter', { x: x - ISO_ENTER.secondary!.offsetX, y }, ISO_ENTER)
      else add(layout, label, { x, y }, { primary: { width, height }, stepped: false })
      x += width
    }
  }
  return layout
}

const hhkbAnsi: readonly Row[] = [
  { y: 0, cells: ['Esc', ...digits, '-', '=', '\\', '~'] },
  { y: 1, cells: [['Tab', 1.5], ...top, '[', ']', ['Delete', 1.5]] },
  { y: 2, cells: [['Control', 1.75], ...home, ';', "'", ['Return', 2.25]] },
  { y: 3, cells: [['Shift', 2.25], ...bottom, ',', '.', '/', ['Shift', 1.75], 'Fn'] },
  { y: 4, x: 1.5, cells: ['Alt', ['◇', 1.5], ['', 6], ['◇', 1.5], 'Alt'] },
]

const hhkbJis: readonly Row[] = [
  { y: 0, cells: ['Esc', ...digits, '-', '^', '¥', 'BS'] },
  { y: 1, cells: [['Tab', 1.5], ...top, '@', '[', isoEnter] },
  { y: 2, cells: [['Control', 1.75], ...home, ';', ':', ']'] },
  { y: 3, cells: [['Shift', 2], ...bottom, ',', '.', '/', '\\', '↑', 'Shift'] },
  { y: 4, cells: ['Fn', .25, HANKAKU, '◇', 'Alt', '無変換', ['', 2.5], '変換', 'かな', 'Alt', 'Fn', .25, '←', '↓', '→'] },
]

/** The Lofree boards of one language share their typing block: the 100 has a keypad where the 84 has a column of keys. */
function lofree(size: '84' | '100', language: 'ansi' | 'jis'): readonly Row[] {
  const wide = size === '100', jis = language === 'jis'
  const right = (column: string, keypad: readonly Cell[]) => wide ? keypad : [column]
  return [
    { y: 0, cells: ['Esc', ...functionKeys, 'PrtSc', ...(wide ? ['Del', 'Home', 'End', 'PgUp', 'PgDn'] : ['Ins', 'Del'])] },
    { y: 1, cells: [...(jis ? [HANKAKU, ...digits, '-', '^', '¥', '←'] : ['~', ...digits, '-', '=', ['←', 2] as const]),
      ...right('Home', ['Num', '/', '*', '-'])] },
    { y: 2, cells: [['Tab', 1.5], ...top, ...(jis ? ['@', '[', isoEnter] : ['[', ']', ['\\', 1.5] as const]),
      ...right('End', ['7', '8', '9', ['+', 1, 2]])] },
    { y: 3, cells: [['Caps', 1.75], ...home, ';', ...(jis ? [':', ']', ISO_ENTER_BELOW] : ["'", ['Enter', 2.25] as const]),
      ...right('PgUp', ['4', '5', '6'])] },
    { y: 4, cells: [['Shift', jis ? 2 : 2.25], ...bottom, ',', '.', '/', ...(jis ? ['\\', 'Shift'] : [['Shift', 1.75] as const]), '↑',
      ...right('PgDn', ['1', '2', '3', ['Enter', 1, 2]])] },
    { y: 5, cells: [...(jis
      ? [['Ctrl', 1.25], 'Win', ['Alt', 1.25], '無変換', ['', 2.25], ['', 2.25], '変換', 'かな', 'Ctrl', 'Fn'] as const
      : [['Ctrl', 1.25], ['Win', 1.25], ['Alt', 1.25], ['', 6.25], 'Alt', 'Fn', 'Ctrl'] as const),
    '←', '↓', '→', ...(wide ? ['0', '.'] : [])] },
  ]
}

/** Wider than the .75u of the product's definition: the stagger brings the halves .5u closer, and each is to get its own case at every pitch. */
const JIFFY_SPLIT = 2.5
/** Above Esc and above Home. */
const jiffyKnobs: readonly Point[] = [{ x: 0, y: 0 }, { x: 18.5, y: 0 }]
const jiffy75: readonly Row[] = [
  { y: 1, cells: ['Esc', '~', ...chars('123456'), JIFFY_SPLIT, ...chars('7890'), '-', '=', ['Delete', 2], 'Home'] },
  { y: 2, cells: ['F1', ['Tab', 1.5], ...chars('QWERT'), JIFFY_SPLIT, ...chars('YUIOP'), '[', ']', ['\\', 1.5], 'PgUp'] },
  { y: 3, cells: ['F2', ['Caps', 1.75], ...chars('ASDFG'), JIFFY_SPLIT, ...chars('HJKL'), ';', "'", ['Return', 2.25], 'PgDn'] },
  { y: 4, cells: ['F3', ['Shift', 2.25], ...chars('ZXCVB'), JIFFY_SPLIT, 'N', 'M', ',', '.', '/', ['Shift', 1.75], '↑', 'End'] },
  { y: 5, cells: ['F4', ['Control', 1.25], ['Option', 1.25], ['Cmd', 1.25], 7 + JIFFY_SPLIT, 'Alt', ['Control', 1.25], '←', '↓', '→'] },
  { y: 5.25, x: 5, cells: ['', ['', 2.25], JIFFY_SPLIT, ['', 2.25], ''] },
]

/** Columns from left to right, each from top to bottom: they are the runs. In u from the left edge of the keys. */
const cornixColumns: readonly (readonly [x: number, y: number, labels: readonly string[]])[] = [
  [0, .375, ['Tab', 'Caps', 'Shift', 'Ctrl']], [1, .375, ['Q', 'A', 'Z', 'Win']], [2, .125, ['W', 'S', 'X', 'Alt']],
  [3, 0, ['E', 'D', 'C']], [4, .125, ['R', 'F', 'V']], [5, .25, ['T', 'G', 'B']],
  [12.5, .25, ['Y', 'H', 'N']], [13.5, .125, ['U', 'J', 'M']], [14.5, 0, ['I', 'K', ',']],
  [15.5, .125, ['O', 'L', '.', '←']], [16.5, .375, ['P', ';', '↑', '↓']], [17.5, .375, ['Back', 'Enter', '/', '→']],
]
/** As the firmware has them: the top-left corner before the key turns clockwise by `angle` around the pivot. */
const cornixThumbs: readonly { label: string; x: number; y: number; angle?: number; pivot?: Point }[] = [
  { label: '', x: 3.667, y: 3.425 },
  { label: 'Lower', x: 4.72, y: 3.43, angle: 8, pivot: { x: 4.72, y: 4.43 } },
  { label: '', x: 5.77, y: 3.58, angle: 16, pivot: { x: 5.77, y: 4.6 } },
  { label: '', x: 11.73, y: 3.58, angle: -16, pivot: { x: 12.73, y: 4.6 } },
  { label: 'Raise', x: 12.78, y: 3.43, angle: -8, pivot: { x: 13.78, y: 4.43 } },
  { label: '', x: 13.833, y: 3.425 },
]

/** On the inner side of each half. */
const cornixKnobs: readonly Point[] = [{ x: 6.2, y: 2 }, { x: 11.3, y: 2 }]

function createCornixLayout(): KeyboardLayout {
  const layout = createDefaultLayout({ name: '' })
  const shape: KeyShape = { primary: { width: 1, height: 1 }, stepped: false }
  for (const [x, y, labels] of cornixColumns) labels.forEach((label, row) => add(layout, label, { x, y: y + row }, shape))
  for (const { label, x, y, angle, pivot } of cornixThumbs) {
    if (!angle || !pivot) { add(layout, label, { x, y }, shape); continue }
    // The model keeps where the top-left corner ends up and the angle, not the pivot.
    const { position, rotation } = rotateKeyAroundPivot({ id: '', position: { x, y }, rotation: 0, shape }, pivot, angle)
    add(layout, label, { x: scaleToPitch(position.x, '1u'), y: scaleToPitch(position.y, '1u') }, shape, rotation)
  }
  return addKnobs(layout, cornixKnobs)
}

const made = (create: () => KeyboardLayout) => (pitch: KeyPitch) => withStraightRuns(atPitch(create(), pitch))

/** Unofficial: after the positions of the keys and knobs of each product, not its case or real pitch. */
export const PRODUCT_TEMPLATES = [
  { id: 'hhkb-ansi', label: 'HHKB 英語配列', labelKey: 'document.templates.hhkbAnsi', createLayout: made(() => rowsLayout(hhkbAnsi)) },
  { id: 'hhkb-jis', label: 'HHKB 日本語配列', labelKey: 'document.templates.hhkbJis', createLayout: made(() => rowsLayout(hhkbJis)) },
  { id: 'lofree-flow-lite2-84-ansi', label: 'Lofree Flow Lite2 84 ANSI', createLayout: made(() => rowsLayout(lofree('84', 'ansi'))) },
  { id: 'lofree-flow-lite2-84-jis', label: 'Lofree Flow Lite2 84 JIS', createLayout: made(() => rowsLayout(lofree('84', 'jis'))) },
  { id: 'lofree-flow-lite2-100-ansi', label: 'Lofree Flow Lite2 100 ANSI', createLayout: made(() => rowsLayout(lofree('100', 'ansi'))) },
  { id: 'lofree-flow-lite2-100-jis', label: 'Lofree Flow Lite2 100 JIS', createLayout: made(() => rowsLayout(lofree('100', 'jis'))) },
  { id: 'jiffy75-lp', label: 'Jiffy75 LP', createLayout: made(() => addKnobs(rowsLayout(jiffy75), jiffyKnobs)) },
  { id: 'cornix-lp', label: 'Cornix LP', createLayout: made(createCornixLayout) },
] as const
