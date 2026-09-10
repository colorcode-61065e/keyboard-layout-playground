import { LEGEND_POSITIONS } from '../../model/layout'
import type { Key } from '../../model/layout'
import { alignKleSlots } from './alignment'
import { deserializeKleSerializedData } from './deserializer'
import { normalizeKle } from './normalize'
import { kleLegendProjection } from './projection'
import type { KleExportIssue, KleLegendLoss } from './types'

function sameColor(a: string, b: string): boolean {
  return a === b || (/^#[0-9a-fA-F]{6}$/.test(a) && /^#[0-9a-fA-F]{6}$/.test(b) && a.toUpperCase() === b.toUpperCase())
}

export interface EncodedLegend {
  a: number; t: string; f: number; fa: number[]; label: string; loss: KleLegendLoss
}

/** Search a fixed alignment order. Loss is restricted to declared, unrepresentable overrides. */
export function encodeKleLegend(key: Key, index: number, issues: KleExportIssue[]): EncodedLegend {
  const legend = key.legend
  const labels = LEGEND_POSITIONS.map(p => legend.text[p] ?? legend.kleHtml?.[p] ?? '')
  const defaultColor = legend.defaultColor ?? '#000000'
  const defaultSize = legend.defaultSize ?? 3
  if (defaultColor.includes('\n') || defaultSize === 0) throw new RangeError('KLE cannot encode this legend default color/size')
  for (const allowLoss of [false, true]) {
    for (let a = 0; a < 8; a++) {
      const mapping = alignKleSlots(Array.from({ length: 12 }, (_, i) => i), a)
      if (labels.some((text, i) => text !== '' && mapping[i] === null)) continue
      const serializedLabels: string[] = Array(12).fill('')
      const colors: string[] = Array(12).fill(defaultColor)
      const sizes: number[] = Array(12).fill(defaultSize)
      const loss = { colors: [] as number[], sizes: [] as number[] }
      for (let i = 0; i < 12; i++) {
        const slot = mapping[i]
        const p = LEGEND_POSITIONS[i]
        if (slot !== null) serializedLabels[slot] = labels[i]
        const c = legend.colors[p]
        const s = legend.sizes[p]
        if (c !== undefined && !sameColor(c, defaultColor)) {
          if (!labels[i] || slot === null || slot === 0 || c.includes('\n')) loss.colors.push(i)
          else colors[slot] = c
        }
        if (s !== undefined && s !== defaultSize) {
          if (!labels[i] || slot === null) loss.sizes.push(i)
          else sizes[slot] = s
        }
      }
      if (!allowLoss && (loss.colors.length || loss.sizes.length)) continue
      while (serializedLabels.at(-1) === '') serializedLabels.pop()
      const label = serializedLabels.join('\n')
      const t = colors.join('\n')
      const f = defaultSize
      const fa = sizes
      const decoded = normalizeKle(deserializeKleSerializedData([[{ a, t, f, fa }, label]])).layout.keys[0]
      if (JSON.stringify(kleLegendProjection(decoded.legend)) !== JSON.stringify(kleLegendProjection(legend, loss))) continue
      for (const field of ['colors', 'sizes'] as const) {
        for (const slot of loss[field]) issues.push({ severity: 'warning', code: `kle.export.legend_${field}_loss`,
          path: `keys[${index}].legend.${field}.${LEGEND_POSITIONS[slot]}`, entityId: key.id,
          message: 'This position override cannot be represented by KLE and is omitted.' })
      }
      return { a, t, f, fa, label, loss }
    }
  }
  throw new RangeError('No KLE legend encoding preserves the declared legend semantics')
}
