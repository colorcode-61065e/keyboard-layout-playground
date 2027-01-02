import { parseMillimetres, parseSignedMillimetres } from './measurement'
import type { RawDocument, TomlImportIssue } from './types'
import type { DiagnosticValue } from '../../diagnostic'

/** Small, format-specific field checks; TOML grammar is handled by the parser adapter. */
type Check = (value: unknown, path: string, issues: TomlImportIssue[]) => void
const issue = (issues: TomlImportIssue[], path: string, code: string, message: string,
  values?: Readonly<Record<string, DiagnosticValue>>) => {
  issues.push({ severity: 'error', code: `toml.${code}`, path, message,
    ...(values === undefined ? {} : { values }) })
}
const string: Check = (v, p, out) => { if (typeof v !== 'string') issue(out, p, 'type', 'Expected a string.', { expected: 'string' }) }
const boolean: Check = (v, p, out) => { if (typeof v !== 'boolean') issue(out, p, 'type', 'Expected a boolean.', { expected: 'boolean' }) }
const number: Check = (v, p, out) => {
  if (typeof v !== 'number' && typeof v !== 'bigint') issue(out, p, 'type', 'Expected a number.', { expected: 'number' })
  else if (typeof v === 'bigint' && !Number.isSafeInteger(Number(v))) issue(out, p, 'integer_range', 'Integer cannot be represented exactly in the Internal Model.')
  else if (!Number.isFinite(Number(v))) issue(out, p, 'non_finite', 'Expected a finite number.')
}
const integer: Check = (v, p, out) => {
  if (typeof v !== 'bigint') issue(out, p, 'type', 'Expected a TOML integer.', { expected: 'TOML integer' })
  else if (!Number.isSafeInteger(Number(v))) issue(out, p, 'integer_range', 'Integer cannot be represented exactly in the Internal Model.')
}
const legendSize: Check = (v, p, out) => {
  integer(v, p, out)
  if (typeof v === 'bigint' && (v < 1n || v > 9n)) issue(out, p, 'legend_size', 'Legend size must be an integer from 1 to 9.', { minimum: 1, maximum: 9 })
}
const enumeration = (values: readonly string[]): Check => (v, p, out) => {
  if (typeof v !== 'string' || !values.includes(v)) issue(out, p, 'enum', `Expected one of: ${values.join(', ')}.`, { allowed: values.join(', ') })
}
const array = (item: Check): Check => (v, p, out) => {
  if (!Array.isArray(v)) issue(out, p, 'type', 'Expected an array.', { expected: 'array' })
  else v.forEach((entry, i) => item(entry, `${p}[${i}]`, out))
}
const pair: Check = (v, p, out) => {
  if (!Array.isArray(v) || v.length !== 2) issue(out, p, 'pair', 'Expected an array of exactly two numbers.', { length: 2 })
  else v.forEach((entry, i) => number(entry, `${p}[${i}]`, out))
}
function isTable(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && Object.prototype.toString.call(v) === '[object Object]'
}
const table = (fields: Record<string, Check>, required: readonly string[] = []): Check => (v, p, out) => {
  if (!isTable(v)) { issue(out, p, 'type', 'Expected a table.', { expected: 'table' }); return }
  // Sorting only diagnostic field names never changes entity or key ordering.
  for (const field of Object.keys(v).sort()) {
    if (!Object.hasOwn(fields, field)) issue(out, p ? `${p}.${field}` : field, 'unknown_field', 'Unknown or forbidden attribute.')
  }
  for (const [field, check] of Object.entries(fields)) {
    const path = p ? `${p}.${field}` : field
    if (Object.hasOwn(v, field)) check(v[field], path, out)
    else if (required.includes(field)) issue(out, path, 'required', 'Required attribute is missing.')
  }
}
const positions = ['top_left', 'top_center', 'top_right', 'center_left', 'center', 'center_right', 'bottom_left', 'bottom_center', 'bottom_right', 'front_left', 'front_center', 'front_right']
const positionTable = (check: Check) => table(Object.fromEntries(positions.map(p => [p, check])))
const legend: Check = (v, p, out) => typeof v === 'string' ? undefined : positionTable(string)(v, p, out)
const kle = table({ nub: boolean, ghost: boolean, decal: boolean, switch_brand: string, switch_type: string, legend_html: positionTable(string) })
const common = {
  legend, legend_color: string, legend_size: legendSize, legend_colors: positionTable(string), legend_sizes: positionTable(legendSize),
  size: pair, secondary: table({ offset: pair, size: pair }, ['offset', 'size']), stepped: boolean,
  profile: enumeration(['SA', 'DSA', 'DCS', 'OEM', 'CHICKLET', 'FLAT', 'DOYS', 'LAK', 'LCK', 'JEWEL']),
  profile_row: integer, color: string, base_color: string, stone_color: string,
  switch_mount: enumeration(['mx', 'choc-v1', 'choc-v2', 'alps', 'other']), group: string, tags: array(string),
}
const styleScope = (check: Check): Check => (v, p, out) => {
  check(v, p, out)
  if (!isTable(v)) return
  const jewel = v.profile === 'JEWEL'
  const standard = typeof v.profile === 'string' && !jewel
  if ((jewel && Object.hasOwn(v, 'color')) || (standard && (Object.hasOwn(v, 'base_color') || Object.hasOwn(v, 'stone_color'))) ||
      (Object.hasOwn(v, 'color') && (Object.hasOwn(v, 'base_color') || Object.hasOwn(v, 'stone_color')))) {
    issue(out, p, 'style_conflict', 'Standard and JEWEL color attributes cannot coexist in the same scope.')
  }
}
const runItem = styleScope(table({ ...common, id: string, offset: pair, rotation_offset: number, kle }))
const shorthand: Check = (v, p, out) => { if (typeof v !== 'string') runItem(v, p, out) }
const pitch: Check = (v, p, out) => {
  if (typeof v === 'string') {
    if (parseMillimetres(v) === undefined) issue(out, p, 'mm_literal', 'Expected positive finite decimal millimetres.')
    return
  }
  number(v, p, out)
  if ((typeof v === 'number' || typeof v === 'bigint') && Number(v) <= 0) issue(out, p, 'pitch', 'Pitch must be positive.')
}
/** A number of u, or "15mm". Semantic Validation checks the sign of a number, as it does for a key's size. */
const measurement: Check = (value, path, issues) => typeof value === 'string' ? pitch(value, path, issues) : number(value, path, issues)
/** The same with zero and negative millimetres. */
const signedMeasurement: Check = (value, path, issues) => {
  if (typeof value !== 'string') number(value, path, issues)
  else if (parseSignedMillimetres(value) === undefined) issue(issues, path, 'signed_mm_literal', 'Expected finite decimal millimetres.')
}
const measurementPair = (v: readonly unknown[], p: string, out: TomlImportIssue[], subject: string, axis = measurement) => {
  if (v.length !== 2) { issue(out, p, 'pair', `${subject} requires exactly two axes.`, { length: 2 }); return }
  if ((typeof v[0] === 'string') !== (typeof v[1] === 'string')) issue(out, p, 'mixed_units', `${subject} axes must use the same unit.`)
  v.forEach((value, i) => axis(value, p + '[' + i + ']', out))
}
const gridSpacing: Check = (v, p, out) => {
  if (Array.isArray(v)) measurementPair(v, p, out, 'Grid spacing')
  else measurement(v, p, out)
}
const partSize: Check = (v, p, out) => {
  if (Array.isArray(v)) measurementPair(v, p, out, 'Size')
  else pair(v, p, out)
}
const ballOffset: Check = (v, p, out) => {
  if (Array.isArray(v)) measurementPair(v, p, out, 'Ball offset', signedMeasurement)
  else pair(v, p, out)
}
const origin: Check = (v, p, out) => {
  if (typeof v === 'string') enumeration(['start', 'start-right'])(v, p, out)
  else pair(v, p, out)
}
const version: Check = (v, p, out) => {
  integer(v, p, out)
  if (typeof v === 'bigint' && v !== 1n) issue(out, p, 'version', 'Only version 1 is supported.', { supported: 1 })
}
const part = { id: string, position: pair, size: partSize, rotation: number, group: string, tags: array(string) }
const document = table({
  version,
  metadata: table({ name: string, author: string, description: string }),
  appearance: table({ background_color: string }),
  editor: table({ grid_spacing: gridSpacing, measurement_unit: enumeration(['u', 'mm']), snap_mode: enumeration(['grid', 'relative-grid', 'free']), show_grid: boolean, show_groups: boolean, group_opacity: number }),
  defaults: table({ key: styleScope(table({ ...common, rotation: number })), group: table({ color: string }), tag: table({ color: string }) }),
  group: array(table({ id: string, name: string, color: string })),
  tag: array(table({ id: string, name: string, color: string })),
  run: array(styleScope(table({ ...common, start: pair, direction: enumeration(['row', '-row', 'column', '-column', 'x', '-x', 'y', '-y']), pitch, rotation: number, rotation_origin: origin, keys: array(shorthand) }, ['start', 'keys']))),
  key: array(styleScope(table({ ...common, id: string, position: pair, rotation: number, kle }, ['position']))),
  encoder: array(table({ ...part, diameter: measurement, push: boolean, color: string }, ['position'])),
  trackball: array(table({ ...part, diameter: measurement, ball_offset: ballOffset, color: string, base_color: string }, ['position'])),
  board: array(table({ ...part, label: string }, ['position'])),
  kle: table({ background: string, radii: string }),
}, ['version'])

function numbersForModel(value: unknown): unknown {
  if (typeof value === 'bigint') return Number(value)
  if (Array.isArray(value)) return value.map(numbersForModel)
  if (isTable(value)) return Object.fromEntries(Object.entries(value).map(([key, v]) => [key, numbersForModel(v)]))
  return value
}
export function validateTomlSchema(value: unknown): { document?: RawDocument; issues: TomlImportIssue[] } {
  const issues: TomlImportIssue[] = []
  document(value, '', issues)
  // The assertion is confined to this fully checked parser boundary.
  return issues.length ? { issues } : { document: numbersForModel(value) as RawDocument, issues }
}
