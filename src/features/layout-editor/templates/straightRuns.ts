import { almostEqual } from '../../../core/geometry/angle'
import type { Key, TomlRunDirection } from '../../../core/model/layout'

export interface RunBlock { readonly keys: Key[]; readonly direction: TomlRunDirection }

/** Collect only directly adjacent, collinear 3+ Key spans from the given key order. */
export function straightRuns(keys: readonly Key[]): RunBlock[] {
  const blocks: RunBlock[] = []
  for (let start = 0; start < keys.length;) {
    const lengths = (['row', 'column'] as const).map(direction => {
      let end = start + 1
      while (end < keys.length) {
        const previous = keys[end - 1], next = keys[end]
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
      blocks.push({ keys: keys.slice(start, start + best.length), direction: best.direction })
      start += best.length
    } else start++
  }
  return blocks
}
