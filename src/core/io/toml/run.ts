import type { Point } from '../../model/geometry'
import type { Key, TomlRunDirection } from '../../model/layout'
import { addPoints } from '../../geometry/point'
import { normalizeDegrees } from '../../geometry/angle'
import { rotateKeyAroundPivot } from '../../geometry/rotation'
import type { RawKey, RawRun } from './types'

export function canonicalDirection(direction: RawRun['direction']): TomlRunDirection {
  switch (direction) {
    case 'x': case 'row': case undefined: return 'row'
    case '-x': case '-row': return '-row'
    case 'y': case 'column': return 'column'
    case '-y': case '-column': return '-column'
  }
}

/** Effective sizes are already resolved. Offsets never feed the next base position. */
export function expandRun(run: Omit<RawRun, 'pitch'> & { pitch?: number }, keys: readonly Key[], items: readonly RawKey[]): Key[] {
  const direction = canonicalDirection(run.direction)
  const horizontal = direction === 'row' || direction === '-row'
  const negative = direction.startsWith('-')
  const start = { x: run.start[0], y: run.start[1] }
  const origin = run.rotation_origin ?? 'start'
  const pivot = origin === 'start' ? start : addPoints(start, origin === 'start-right'
    ? { x: keys[0].shape.primary.width, y: 0 }
    : { x: origin[0], y: origin[1] })
  let base: Point = start
  return keys.map((key, index) => {
    if (index > 0) {
      const size = keys[negative ? index : index - 1].shape.primary
      const step = (run.pitch ?? (horizontal ? size.width : size.height)) * (negative ? -1 : 1)
      base = addPoints(base, horizontal ? { x: step, y: 0 } : { x: 0, y: step })
    }
    const offset = items[index].offset ?? [0, 0]
    const positioned = { ...key, position: addPoints(base, { x: offset[0], y: offset[1] }) }
    const rotated = rotateKeyAroundPivot(positioned, pivot, run.rotation ?? 0)
    return { ...key, position: rotated.position, rotation: normalizeDegrees(rotated.rotation + (items[index].rotation_offset ?? 0)) }
  })
}
