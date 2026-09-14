import { almostEqual, normalizeDegrees } from '../../geometry/angle'
import { rotatePoint, subtractPoints } from '../../geometry/point'
import type { Key, KeyboardLayout, TomlRunDirection, TomlRunHint } from '../../model/layout'

function fits(keys: readonly Key[], direction: TomlRunDirection): boolean {
  if (keys.length < 3) return false
  const rotation = normalizeDegrees(keys[0].rotation)
  const horizontal = direction === 'row' || direction === '-row'
  const sign = direction.startsWith('-') ? -1 : 1
  const local = keys.map(key => rotatePoint(subtractPoints(key.position, keys[0].position), -rotation))
  if (local.some(point => !almostEqual(horizontal ? point.y : point.x, 0))) return false
  const steps = local.slice(1).map((point, index) => sign * (horizontal ? point.x - local[index].x : point.y - local[index].y))
  if (steps.some(step => !Number.isFinite(step) || step <= 0)) return false
  const adjacent = steps.every((step, index) => {
    const size = keys[sign < 0 ? index + 1 : index].shape.primary
    return almostEqual(step, horizontal ? size.width : size.height)
  })
  return adjacent || steps.every(step => almostEqual(step, steps[0]))
}

function orderedKeys(layout: KeyboardLayout, hint: TomlRunHint): Key[] | undefined {
  if (new Set(hint.keyIds).size !== hint.keyIds.length) return undefined
  const start = layout.keys.findIndex(key => key.id === hint.keyIds[0])
  if (start < 0 || hint.keyIds.some((id, index) => layout.keys[start + index]?.id !== id)) return undefined
  return layout.keys.slice(start, start + hint.keyIds.length)
}

function validSegments(keys: readonly Key[], direction: TomlRunDirection): Key[][] {
  const result: Key[][] = []
  let start = 0
  while (start <= keys.length - 3) {
    let accepted: Key[] | undefined
    for (let end = keys.length; end >= start + 3; end--) {
      const candidate = keys.slice(start, end)
      if (fits(candidate, direction)) { accepted = candidate; break }
    }
    if (accepted) {
      result.push(accepted)
      start += accepted.length
    } else start++
  }
  return result
}

/** Revalidates only affected hints; valid whole runs survive and valid 3+ Key subsequences may split. */
export function revalidateTomlRunHints(layout: KeyboardLayout, affectedKeyIds: readonly string[]): TomlRunHint[] | undefined {
  if (layout.tomlRunHints === undefined) return undefined
  const affected = new Set(affectedKeyIds)
  const next: TomlRunHint[] = []
  for (const hint of layout.tomlRunHints) {
    if (!hint.keyIds.some(id => affected.has(id))) { next.push(hint); continue }
    const keys = orderedKeys(layout, hint)
    if (keys === undefined) continue
    if (fits(keys, hint.direction)) { next.push(hint); continue }
    for (const segment of validSegments(keys, hint.direction)) {
      next.push({ ...hint, keyIds: segment.map(key => key.id) })
    }
  }
  return next.length === 0 ? undefined : next
}
