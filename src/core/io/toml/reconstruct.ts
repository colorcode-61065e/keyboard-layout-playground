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

/** Re-import verification is injected so reconstruction cannot bypass the canonical boundary. */
export function reconstructRuns(layout: KeyboardLayout, accepts: (text: string, keys: readonly Key[], boundary: RunBoundary) => boolean): { runs: string[]; prefixLength: number } {
  const keys = layout.keys
  const hints: { start: number; length: number; text: string }[] = []
  for (const hint of [...(layout.tomlRunHints ?? [])].sort((a, b) => a.sourceOrder - b.sourceOrder)) {
    if (!DIRECTIONS.includes(hint.direction) || hint.keyIds.length < 3 || new Set(hint.keyIds).size !== hint.keyIds.length) continue
    const start = keys.findIndex(key => key.id === hint.keyIds[0])
    if (start < 0 || hint.keyIds.some((id, i) => keys[start + i]?.id !== id)) continue
    if (hints.some(other => start < other.start + other.length && start + hint.keyIds.length > other.start)) continue
    const target = keys.slice(start, start + hint.keyIds.length)
    const candidate = fit(target, hint.direction, true, hint.pitchUnit ?? layout.editor.measurementUnit)
    if (!candidate) continue
    const text = tryEncode(candidate)
    if (text !== undefined && accepts(text, target, candidate)) hints.push({ start, length: target.length, text })
  }
  const runs: string[] = []
  let cursor = 0
  while (cursor < keys.length) {
    const hint = hints.find(candidate => candidate.start === cursor)
    if (hint) {
      runs.push(hint.text)
      cursor += hint.length
      continue
    }
    // Reserve valid later hints. Import puts all runs first, so stop at the first fallback.
    const end = Math.min(keys.length, ...hints.filter(candidate => candidate.start > cursor).map(candidate => candidate.start))
    let groupEnd = cursor
    if (keys[cursor].groupId !== undefined) {
      while (groupEnd < end && keys[groupEnd].groupId === keys[cursor].groupId) groupEnd++
    }
    let accepted: { text: string; length: number } | undefined
    for (const limit of [groupEnd, end]) {
      for (let length = limit - cursor; length >= 3 && !accepted; length--) {
        const target = keys.slice(cursor, cursor + length)
        for (const direction of DIRECTIONS) {
          const candidate = fit(target, direction, false, layout.editor.measurementUnit)
          if (!candidate) continue
          const text = tryEncode(candidate)
          if (text !== undefined && accepts(text, target, candidate)) { accepted = { text, length }; break }
        }
      }
      if (accepted) break
    }
    if (!accepted) break
    runs.push(accepted.text)
    cursor += accepted.length
  }
  return { runs, prefixLength: cursor }
}
