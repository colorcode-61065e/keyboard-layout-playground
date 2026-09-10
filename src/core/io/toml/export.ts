import { measurementNumber, projectMeasurement } from './measurement'
import type { RunBoundary } from './reconstruct'
import { LEGEND_POSITIONS } from '../../model/layout'
import type { Key, KeyboardLayout } from '../../model/layout'
import { validateKeyboardLayout } from '../../validation/layout'
import { importToml } from './import'
import { reconstructRuns } from './reconstruct'
import { serializedRotation, serializeNumber, serializeLayout } from './serialize'
import type { TomlImportIssue } from './types'

export type TomlExportIssue = Pick<TomlImportIssue, 'severity' | 'code' | 'path' | 'message' | 'entityId'>
export type TomlExportResult =
  | { ok: true; text: string; issues: readonly TomlExportIssue[] }
  | { ok: false; issues: readonly TomlExportIssue[] }

function error(code: string, path: string, message: string): TomlExportIssue {
  return { severity: 'error', code: `toml.export.${code}`, path, message }
}

/** These integer-only format constraints are intentionally absent from Semantic Validation. */
function formatIssues(layout: KeyboardLayout): TomlExportIssue[] {
  const issues: TomlExportIssue[] = []
  layout.keys.forEach((key, index) => {
    const row = key.keycapStyle.profileRow
    if (row !== undefined && !Number.isSafeInteger(row)) issues.push(error('integer_required', `keys[${index}].keycapStyle.profileRow`, 'profile_row must be a safe integer.'))
    const sizes = [['defaultSize', key.legend.defaultSize], ...LEGEND_POSITIONS.map(position => [`sizes.${position}`, key.legend.sizes[position]] as const)] as const
    for (const [path, size] of sizes) {
      if (size !== undefined && (typeof size !== 'number' || !Number.isInteger(size) || size < 1 || size > 9)) {
        issues.push(error('legend_size', `keys[${index}].legend.${path}`, 'TOML legend sizes must be integers from 1 to 9.'))
      }
    }
  })
  return issues
}

// Compare model fields independently of TOML field emission, so a serializer omission
// cannot remove the same field from both the actual and expected comparison values.
function canonicalColor(value: string | undefined): string | undefined {
  return value !== undefined && value.length === 7 && /^#[0-9a-fA-F]{6}$/.test(value) ? value.toUpperCase() : value
}
function keyProjection(key: Key): unknown {
  const shape = key.shape
  const secondary = shape.secondary
  const style = key.keycapStyle
  const legend = key.legend
  const kle = key.kleSemantic
  return [
    key.id, serializeNumber(key.position.x), serializeNumber(key.position.y), serializedRotation(key.rotation),
    serializeNumber(shape.primary.width), serializeNumber(shape.primary.height), shape.stepped,
    secondary === undefined ? null : [serializeNumber(secondary.offsetX), serializeNumber(secondary.offsetY), serializeNumber(secondary.width), serializeNumber(secondary.height)],
    style.profile, style.profileRow,
    style.profile === 'JEWEL' ? [canonicalColor(style.baseColor), canonicalColor(style.stoneColor)] : canonicalColor(style.color),
    key.switchMount, key.groupId, key.tagIds,
    canonicalColor(legend.defaultColor), legend.defaultSize,
    LEGEND_POSITIONS.map(position => [
      legend.text[position] === '' ? undefined : legend.text[position],
      canonicalColor(legend.colors[position]), legend.sizes[position], legend.kleHtml?.[position],
    ]),
    [kle?.nub, kle?.ghost, kle?.decal, kle?.switchBrand, kle?.switchType],
  ]
}
function layoutProjection(layout: KeyboardLayout): string {
  const { metadata, editor } = layout
  return JSON.stringify([
    layout.version, [metadata.name, metadata.author, metadata.description], canonicalColor(layout.appearance.backgroundColor),
    [[measurementNumber(editor.gridSpacing.x, editor.measurementUnit), measurementNumber(editor.gridSpacing.y, editor.measurementUnit), editor.measurementUnit], editor.snapMode, editor.showGrid, editor.showGroups, serializeNumber(editor.groupOpacity)],
    layout.keys.map(keyProjection),
    layout.groups.map(group => [group.id, group.name, canonicalColor(group.color)]),
    layout.tags.map(tag => [tag.id, tag.name, canonicalColor(tag.color)]),
    [layout.kleSemantic?.background, layout.kleSemantic?.radii],
  ])
}
/** No extra error radius: geometry uses the agreed canonical numeric projection. */
function sameKeys(actual: readonly Key[], expected: readonly Key[]): boolean {
  return JSON.stringify(actual.map(keyProjection)) === JSON.stringify(expected.map(keyProjection))
}
/** Independently project original displacements through the chosen pitch representation.
 * Do not derive expected keys from encoded TOML or the Import expansion result.
 */
function projectRun(keys: readonly Key[], boundary: RunBoundary): readonly Key[] {
  if (boundary.pitchUnit !== 'mm' || boundary.pitch === undefined) return keys
  const first = keys[0].position
  const ratio = projectMeasurement(boundary.pitch, 'mm') / boundary.pitch
  return keys.map(key => ({ ...key, position: {
    x: first.x + (key.position.x - first.x) * ratio,
    y: first.y + (key.position.y - first.y) * ratio,
  } }))
}
function generate(layout: KeyboardLayout): { text: string; expected: string } {
  const projected = new Map<string, Key>()
  const result = reconstructRuns(layout, (run, keys, boundary) => {
    const expected = projectRun(keys, boundary)
    const expanded = importToml(`version = 1\n\n${run}\n`)
    const accepted = expanded.ok && sameKeys(expanded.layout.keys, expected)
    if (accepted) expected.forEach(key => projected.set(key.id, key))
    return accepted
  })
  // Only selected prefix runs affect the representation; unused candidates cannot affect fallback keys.
  const expectedKeys = layout.keys.map((key, i) => i < result.prefixLength ? projected.get(key.id) ?? key : key)
  return { text: serializeLayout(layout, result.runs, result.prefixLength), expected: layoutProjection({ ...layout, keys: expectedKeys }) }
}

/** Pure canonical export. Every candidate and the final document cross the real Import API. */
export function exportToml(layout: KeyboardLayout): TomlExportResult {
  const issues: TomlExportIssue[] = [...validateKeyboardLayout(layout), ...formatIssues(layout)]
  if (issues.some(issue => issue.severity === 'error')) return { ok: false, issues }
  try {
    const generated = generate(layout)
    const expected = generated.expected
    let text = generated.text
    let imported = importToml(text)
    if (!imported.ok) return { ok: false, issues: [...issues, error('reimport', '', 'Generated TOML failed final Import validation.'), ...imported.issues] }
    if (layoutProjection(imported.layout) !== expected) {
      return { ok: false, issues: [...issues, error('round_trip', '', 'Canonical TOML did not preserve the document at six-decimal precision.')] }
    }
    // Canonicalization can make formerly distinct values identical (e.g. sizes rounded to 1).
    // Resolve that representational change once, then require an actual fixed point.
    const canonical = generate(imported.layout).text
    if (canonical !== text) {
      text = canonical
      imported = importToml(text)
      if (!imported.ok) return { ok: false, issues: [...issues, error('reimport', '', 'Generated TOML failed final Import validation.'), ...imported.issues] }
      if (layoutProjection(imported.layout) !== expected || generate(imported.layout).text !== text) {
        return { ok: false, issues: [...issues, error('unstable', '', 'A stable canonical representation could not be verified.')] }
      }
    }
    return { ok: true, text, issues }
  } catch (cause) {
    if (!(cause instanceof RangeError)) throw cause
    return { ok: false, issues: [...issues, error('unrepresentable', '', cause.message)] }
  }
}
