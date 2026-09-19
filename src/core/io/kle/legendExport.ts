import { LEGEND_POSITIONS } from '../../model/layout'
import type { Key, KeyLegend } from '../../model/layout'
import { alignKleSlots } from './alignment'
import { kleLegendProjection } from './projection'
import type { KleExportIssue, KleLegendLoss } from './types'

function sameColor(a: string, b: string): boolean {
  return a === b || (/^#[0-9a-fA-F]{6}$/.test(a) && /^#[0-9a-fA-F]{6}$/.test(b) && a.toUpperCase() === b.toUpperCase())
}

export interface KleLegendState {
  alignment: number
  defaultColor: string
  colorSlots: readonly (string | null)[]
  defaultSize: number
  fontSlots: readonly number[]
}

export interface KleLegendProperties {
  a?: number
  t?: string
  f?: number
  fa?: number[]
}

export interface EncodedLegend {
  properties: KleLegendProperties
  label: string
  loss: KleLegendLoss
  state: KleLegendState
}

export function initialKleLegendState(): KleLegendState {
  return { alignment: 4, defaultColor: '#000000', colorSlots: Array(12).fill(null), defaultSize: 3, fontSlots: [] }
}

function applyProperties(state: KleLegendState, properties: KleLegendProperties): KleLegendState {
  const alignment = properties.a ?? state.alignment
  let defaultColor = state.defaultColor
  let colorSlots = [...state.colorSlots]
  let defaultSize = state.defaultSize
  let fontSlots = [...state.fontSlots]
  if (properties.t) {
    const values = properties.t.split('\n')
    defaultColor = values[0]
    colorSlots = alignKleSlots(values, alignment)
  }
  if (properties.f) {
    defaultSize = properties.f
    fontSlots = []
  }
  if (properties.fa !== undefined) fontSlots = [...properties.fa]
  return { alignment, defaultColor, colorSlots, defaultSize, fontSlots }
}

function decodedLegend(state: KleLegendState, label: string): KeyLegend {
  const result: KeyLegend = { text: {}, colors: {}, sizes: {},
    defaultColor: state.defaultColor, defaultSize: state.defaultSize }
  const labels = alignKleSlots(label.split('\n'), state.alignment)
  const sizes = alignKleSlots(state.fontSlots, state.alignment)
  LEGEND_POSITIONS.forEach((position, index) => {
    const payload = labels[index]
    if (!payload) return
    result.text[position] = payload
    const color = state.colorSlots[index]
    const size = sizes[index]
    if (color !== null && !sameColor(color, state.defaultColor)) result.colors[position] = color
    if (size !== null && size !== state.defaultSize) result.sizes[position] = size
  })
  return result
}

function sameLegend(actual: KeyLegend, expected: KeyLegend, loss: KleLegendLoss): boolean {
  return JSON.stringify(kleLegendProjection(actual)) === JSON.stringify(kleLegendProjection(expected, loss))
}

function slotByPosition(alignment: number): readonly (number | null)[] {
  return alignKleSlots(Array.from({ length: 12 }, (_, index) => index), alignment)
}

function labelForAlignment(labels: readonly string[], slots: readonly (number | null)[]): string {
  const serialized: string[] = Array(12).fill('')
  labels.forEach((label, index) => {
    const slot = slots[index]
    if (slot !== null) serialized[slot] = label
  })
  while (serialized.at(-1) === '') serialized.pop()
  return serialized.join('\n')
}

function colorProperty(legend: KeyLegend, labels: readonly string[], slots: readonly (number | null)[], loss: KleLegendLoss): string {
  const defaultColor = legend.defaultColor ?? '#000000'
  let last = 0
  slots.forEach((slot, index) => {
    if (slot !== null && labels[index] && !loss.colors.includes(index)
      && legend.colors[LEGEND_POSITIONS[index]] !== undefined
      && !sameColor(legend.colors[LEGEND_POSITIONS[index]]!, defaultColor)) last = Math.max(last, slot)
  })
  const values = Array.from({ length: last + 1 }, () => '')
  values[0] = defaultColor
  slots.forEach((slot, index) => {
    if (slot === null || slot > last || !labels[index]) return
    const color = legend.colors[LEGEND_POSITIONS[index]]
    values[slot] = color !== undefined && !loss.colors.includes(index) && !sameColor(color, defaultColor)
      ? color : defaultColor
  })
  const value = values.join('\n')
  return value === '' ? '\n' : value
}

function fontProperty(legend: KeyLegend, labels: readonly string[], slots: readonly (number | null)[], loss: KleLegendLoss): number[] {
  const defaultSize = legend.defaultSize ?? 3
  let last = -1
  slots.forEach((slot, index) => {
    if (slot !== null && labels[index] && !loss.sizes.includes(index)) {
      const size = legend.sizes[LEGEND_POSITIONS[index]]
      if (size !== undefined && size !== defaultSize) last = Math.max(last, slot)
    }
  })
  if (last < 0) return []
  const values = Array.from({ length: last + 1 }, () => defaultSize)
  slots.forEach((slot, index) => {
    if (slot === null || slot > last || !labels[index] || loss.sizes.includes(index)) return
    values[slot] = legend.sizes[LEGEND_POSITIONS[index]] ?? defaultSize
  })
  return values
}

function lossForAlignment(legend: KeyLegend, labels: readonly string[], slots: readonly (number | null)[]): KleLegendLoss | undefined {
  const defaultColor = legend.defaultColor ?? '#000000'
  const defaultSize = legend.defaultSize ?? 3
  const loss: { colors: number[]; sizes: number[] } = { colors: [], sizes: [] }
  for (let index = 0; index < 12; index++) {
    const slot = slots[index]
    if (labels[index] && slot === null) return undefined
    const position = LEGEND_POSITIONS[index]
    const color = legend.colors[position]
    const size = legend.sizes[position]
    if (color !== undefined && !sameColor(color, defaultColor)
      && (!labels[index] || slot === null || slot === 0 || color.includes('\n'))) loss.colors.push(index)
    if (size !== undefined && size !== defaultSize && (!labels[index] || slot === null)) loss.sizes.push(index)
  }
  return loss
}

function chooseSizeProperties(state: KleLegendState, base: KleLegendProperties, label: string,
  legend: KeyLegend, loss: KleLegendLoss, desiredFa: number[]): { properties: KleLegendProperties; state: KleLegendState } | undefined {
  const defaultSize = legend.defaultSize ?? 3
  const mustClearOverrides = desiredFa.length === 0 && state.fontSlots.length > 0
  const attempts: KleLegendProperties[] = [
    ...(!mustClearOverrides ? [base] : []),
    { ...base, f: defaultSize },
    ...(desiredFa.length ? [{ ...base, fa: desiredFa }] : []),
    ...(desiredFa.length ? [{ ...base, f: defaultSize, fa: desiredFa }] : []),
  ]
  const valid = attempts.map(properties => ({ properties, state: applyProperties(state, properties) }))
    .filter(candidate => sameLegend(decodedLegend(candidate.state, label), legend, loss))
  valid.sort((left, right) => JSON.stringify(left.properties).length - JSON.stringify(right.properties).length)
  return valid[0]
}

interface Candidate extends EncodedLegend {
  cost: number
  alignment: number
}

const ALIGNMENT_PRIORITY = [7, 5, 6, 4, 3, 1, 2, 0] as const

/** Selects a deterministic local encoding while retaining the actual sticky KLE state. */
export function encodeKleLegend(key: Key, index: number, issues: KleExportIssue[], state: KleLegendState): EncodedLegend {
  const legend = key.legend
  const labels = LEGEND_POSITIONS.map(position => legend.text[position] ?? legend.kleHtml?.[position] ?? '')
  const defaultColor = legend.defaultColor ?? '#000000'
  const defaultSize = legend.defaultSize ?? 3
  if (defaultColor.includes('\n') || defaultSize === 0) throw new RangeError('KLE cannot encode this legend default color/size')
  const candidates: Candidate[] = []
  for (let alignment = 0; alignment < 8; alignment++) {
    const slots = slotByPosition(alignment)
    const loss = lossForAlignment(legend, labels, slots)
    if (loss === undefined) continue
    const label = labelForAlignment(labels, slots)
    const alignmentProperties: KleLegendProperties = alignment === state.alignment ? {} : { a: alignment }
    const colorCandidates: KleLegendProperties[] = [alignmentProperties,
      { ...alignmentProperties, t: colorProperty(legend, labels, slots, loss) }]
    for (const colorProperties of colorCandidates) {
      const afterColor = applyProperties(state, colorProperties)
      if (!sameColor(afterColor.defaultColor, defaultColor)) continue
      const sized = chooseSizeProperties(state, colorProperties, label, legend, loss, fontProperty(legend, labels, slots, loss))
      if (sized === undefined) continue
      candidates.push({ properties: sized.properties, label, loss, state: sized.state, alignment,
        cost: JSON.stringify(sized.properties).length + JSON.stringify(label).length })
    }
  }
  candidates.sort((left, right) => {
    const loss = left.loss.colors.length + left.loss.sizes.length - right.loss.colors.length - right.loss.sizes.length
    if (loss !== 0) return loss
    if (left.cost !== right.cost) return left.cost - right.cost
    const current = Number(left.alignment !== state.alignment) - Number(right.alignment !== state.alignment)
    if (current !== 0) return current
    return ALIGNMENT_PRIORITY.indexOf(left.alignment as typeof ALIGNMENT_PRIORITY[number])
      - ALIGNMENT_PRIORITY.indexOf(right.alignment as typeof ALIGNMENT_PRIORITY[number])
  })
  const selected = candidates[0]
  if (selected === undefined) throw new RangeError('No KLE legend encoding preserves the declared legend semantics')
  for (const field of ['colors', 'sizes'] as const) {
    for (const slot of selected.loss[field]) {
      issues.push({ severity: 'warning', code: `kle.export.legend_${field}_loss`,
        path: `keys[${index}].legend.${field}.${LEGEND_POSITIONS[slot]}`, entityId: key.id,
        message: 'This position override cannot be represented by KLE and is omitted.' })
    }
  }
  return selected
}
