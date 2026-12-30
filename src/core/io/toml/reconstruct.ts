import type { MeasurementUnit } from '../../units/measurement'
import { serializeMeasurement } from './measurement'
import { almostEqual, anglesAlmostEqual, normalizeDegrees } from '../../geometry/angle'
import { rotatePoint, subtractPoints } from '../../geometry/point'
import type { Key, KeyboardLayout, TomlRunDirection } from '../../model/layout'
import { inline, keyFields, pair, serializedRotation, serializeString, table } from './serialize'
import type { Fields } from './serialize'

export interface RunBoundary {
  rotation: number
  pitch?: number
  pitchUnit: MeasurementUnit
}
interface Candidate extends RunBoundary {
  keys: readonly Key[]
  direction: TomlRunDirection
}
const DIRECTIONS: readonly TomlRunDirection[] = ['row', '-row', 'column', '-column']

/** Fit only an actual straight column/row. No arbitrary residual offsets or origin search. */
function fit(keys: readonly Key[], direction: TomlRunDirection, hinted: boolean, pitchUnit: MeasurementUnit): Candidate | undefined {
  if (keys.length < 3) return undefined
  const rotation = normalizeDegrees(keys[0].rotation)
  if (!hinted && keys.some(key => !anglesAlmostEqual(key.rotation, rotation))) return undefined
  const horizontal = direction === 'row' || direction === '-row'
  const sign = direction.startsWith('-') ? -1 : 1
  const local = keys.map(key => rotatePoint(subtractPoints(key.position, keys[0].position), -rotation))
  if (local.some(point => !almostEqual(horizontal ? point.y : point.x, 0))) return undefined
  const steps = local.slice(1).map((point, index) => sign * (horizontal ? point.x - local[index].x : point.y - local[index].y))
  if (steps.some(step => !Number.isFinite(step) || step <= 0)) return undefined
  const adjacent = steps.every((step, index) => {
    const size = keys[sign < 0 ? index + 1 : index].shape.primary
    return almostEqual(step, horizontal ? size.width : size.height)
  })
  if (!adjacent && !steps.every(step => almostEqual(step, steps[0]))) return undefined
  return { keys, direction, rotation, pitchUnit, ...(adjacent ? {} : { pitch: steps[0] }) }
}

function encode(candidate: Candidate): string {
  const { keys, direction, rotation, pitch, pitchUnit } = candidate
  const items = keys.map(keyFields)
  const common: [string, string][] = []
  const liftable = new Set(['size', 'stepped', 'profile', 'profile_row', 'color', 'base_color', 'stone_color', 'switch_mount', 'group', 'tags', 'secondary'])
  const sameProfile = keys.every(key => key.keycapStyle.profile === keys[0].keycapStyle.profile)
  for (const [name, value] of items[0]) {
    if (!liftable.has(name)) continue
    if (!sameProfile && ['profile', 'profile_row', 'color', 'base_color', 'stone_color'].includes(name)) continue
    // Require original attribute equality as well as equal text; never merge rounded differences.
    if (items.every(item => item.some(([otherName, otherValue]) => name === otherName && value === otherValue))
      && sameAttribute(keys, name)) common.push([name, value])
  }
  const shared = new Set(common.map(([name]) => name))
  const encodedItems = items.map((item, index) => {
    const fields: (readonly [string, string])[] = item.filter(([name]) => !shared.has(name))
    const offset = serializedRotation(keys[index].rotation - rotation)
    if (offset !== '0') fields.push(['rotation_offset', offset])
    return `  ${inline(fields)}`
  })
  const fields: Fields = [
    ['start', pair(keys[0].position.x, keys[0].position.y)], ['direction', serializeString(direction)],
    ...(pitch === undefined ? [] : [['pitch', serializeMeasurement(pitch, pitchUnit)] as const]),
    ...(serializedRotation(rotation) === '0' ? [] : [['rotation', serializedRotation(rotation)], ['rotation_origin', '"start"']] as const),
    ['keys', `[\n${encodedItems.join(',\n')}\n]`], ...common,
  ]
  return table('[[run]]', fields)
}

/** A candidate unrepresentable at the numeric boundary may still use independent keys. */
function tryEncode(candidate: Candidate): string | undefined {
  try { return encode(candidate) } catch (cause) {
    if (!(cause instanceof RangeError)) throw cause
    return undefined
  }
}

function sameAttribute(keys: readonly Key[], attribute: string): boolean {
  function value(key: Key): unknown {
    switch (attribute) {
      case 'size': return [key.shape.primary.width, key.shape.primary.height]
      case 'secondary': {
        const s = key.shape.secondary
        return s ? [s.offsetX, s.offsetY, s.width, s.height] : undefined
      }
      case 'stepped': return key.shape.stepped
      case 'switch_mount': return key.switchMount
      case 'group': return key.groupId
      case 'tags': return key.tagIds
      case 'profile': return key.keycapStyle.profile
      case 'profile_row': return key.keycapStyle.profileRow
      case 'color': return key.keycapStyle.color
      case 'base_color': return key.keycapStyle.baseColor
      case 'stone_color': return key.keycapStyle.stoneColor
    }
  }
  return keys.every(key => JSON.stringify(value(key)) === JSON.stringify(value(keys[0])))
}

type Accepts = (text: string, keys: readonly Key[], boundary: RunBoundary) => boolean

/** The longest straight run from the first of these keys. A longer one never fits where a shorter one does not. */
function reach(keys: readonly Key[], pitchUnit: MeasurementUnit): number {
  let longest = 0
  for (const direction of DIRECTIONS) {
    let length = 3
    while (length <= keys.length && fit(keys.slice(0, length), direction, false, pitchUnit)) length++
    if (length > 3) longest = Math.max(longest, length - 1)
  }
  return longest
}

/** The run that starts at the first of these keys, inside its group before past it. */
function detect(keys: readonly Key[], pitchUnit: MeasurementUnit, accepts: Accepts): { text: string; length: number } | undefined {
  const longest = reach(keys, pitchUnit)
  if (longest < 3) return undefined
  const { groupId } = keys[0]
  const outside = groupId === undefined ? 0 : keys.findIndex(key => key.groupId !== groupId)
  for (const limit of [outside < 0 ? keys.length : outside, keys.length]) {
    for (let length = Math.min(limit, longest); length >= 3; length--) {
      const target = keys.slice(0, length)
      for (const direction of DIRECTIONS) {
        const candidate = fit(target, direction, false, pitchUnit)
        const text = candidate && tryEncode(candidate)
        if (candidate && text !== undefined && accepts(text, target, candidate)) return { text, length }
      }
    }
  }
  return undefined
}

/**
 * The runs, and the keys in the order Import gives them back: every run first, by the place of its first key in the
 * layout, then the keys in no run, in their own order. The layout itself keeps its order.
 * Re-import verification is injected so reconstruction cannot bypass the canonical boundary.
 */
export function reconstructRuns(layout: KeyboardLayout, accepts: Accepts): { runs: string[]; keys: readonly Key[]; prefixLength: number } {
  const keys = layout.keys
  const unit = layout.editor.measurementUnit
  const found: { start: number; keys: readonly Key[]; text: string }[] = []
  for (const hint of [...(layout.tomlRunHints ?? [])].sort((a, b) => a.sourceOrder - b.sourceOrder)) {
    if (!DIRECTIONS.includes(hint.direction) || hint.keyIds.length < 3 || new Set(hint.keyIds).size !== hint.keyIds.length) continue
    const start = keys.findIndex(key => key.id === hint.keyIds[0])
    if (start < 0 || hint.keyIds.some((id, i) => keys[start + i]?.id !== id)) continue
    if (found.some(other => start < other.start + other.keys.length && start + hint.keyIds.length > other.start)) continue
    const target = keys.slice(start, start + hint.keyIds.length)
    const candidate = fit(target, hint.direction, true, hint.pitchUnit ?? unit)
    if (!candidate) continue
    const text = tryEncode(candidate)
    if (text !== undefined && accepts(text, target, candidate)) found.push({ start, keys: target, text })
  }
  // The stretches of keys between the hinted runs, then what is left of them, as neighbours: Import puts those keys next
  // to each other, so a run they make only then has to be found now, or a second export would differ.
  const place = new Map(keys.map((key, index) => [key, index]))
  const hinted = new Set(found.flatMap(run => run.keys))
  let stretches: Key[][] = [[]]
  for (const key of keys) {
    if (!hinted.has(key)) stretches[stretches.length - 1].push(key)
    else if (stretches[stretches.length - 1].length > 0) stretches.push([])
  }
  let rest: Key[]
  for (;;) {
    rest = []
    const before = found.length
    for (const stretch of stretches) {
      let cursor = 0
      while (cursor < stretch.length) {
        const run = detect(stretch.slice(cursor), unit, accepts)
        if (!run) { rest.push(stretch[cursor++]); continue }
        found.push({ start: place.get(stretch[cursor])!, keys: stretch.slice(cursor, cursor + run.length), text: run.text })
        cursor += run.length
      }
    }
    if (found.length === before && stretches.length === 1) break
    stretches = [rest]
  }
  found.sort((a, b) => a.start - b.start)
  const inRuns = found.flatMap(run => run.keys)
  return { runs: found.map(run => run.text), keys: [...inRuns, ...rest], prefixLength: inRuns.length }
}
