import { parseMillimetres, parseSignedMillimetres, spacingInU, spacingUnit } from './measurement'
import { normalizeDegrees } from '../../geometry/angle'
import { LEGEND_POSITIONS, PART_KINDS } from '../../model/layout'
import { BOARD_DEFAULTS, ENCODER_DEFAULTS, TRACKBALL_DEFAULTS } from '../../model/defaults'
import { trackballHasBase } from '../../model/partSizes'
import type { Board, Encoder, Key, KeyboardLayout, KeycapStyle, PartKind, Trackball } from '../../model/layout'
import { canonicalDirection, expandRun } from './run'
import type { Positions, RawBoard, RawCommon, RawDocument, RawEncoder, RawTrackball, RawEntity, RawKey, RawPositions, RawLegendPosition, TomlImportIssue } from './types'
import type { DiagnosticValue } from '../../diagnostic'

const STANDARD_COLOR = '#F5F3ED'
function error(issues: TomlImportIssue[], code: string, path: string, message: string,
  values?: Readonly<Record<string, DiagnosticValue>>) {
  issues.push({ severity: 'error', code: `toml.${code}`, path, message,
    ...(values === undefined ? {} : { values }) })
}
function mapPositions<T>(raw: RawPositions<T> | undefined): Positions<T> {
  const result: Positions<T> = {}
  for (const position of LEGEND_POSITIONS) {
    const value = raw?.[position.replaceAll('-', '_') as RawLegendPosition]
    if (value !== undefined) result[position] = value
  }
  return result
}
function inherit(scopes: readonly RawCommon[], path: string, issues: TomlImportIssue[]): RawCommon {
  let effective: RawCommon = { size: [1, 1], stepped: false, profile: 'DSA', color: STANDARD_COLOR, tags: [] }
  for (const scope of scopes) {
    if (scope.profile !== undefined && (scope.profile === 'JEWEL') !== (effective.profile === 'JEWEL')) {
      // A branch change drops inherited colors belonging to the old branch.
      const rest = { ...effective }
      delete rest.color
      delete rest.base_color
      delete rest.stone_color
      effective = scope.profile === 'JEWEL' ? rest : { ...rest, color: STANDARD_COLOR }
    }
    const profile = scope.profile ?? effective.profile
    if ((profile === 'JEWEL' && scope.color !== undefined) || (profile !== 'JEWEL' && (scope.base_color !== undefined || scope.stone_color !== undefined))) {
      error(issues, 'style_conflict', path, 'Color attributes do not match the effective profile in this scope.')
    }
    effective = { ...effective, ...scope }
  }
  return effective
}
function makeKey(id: string, scopes: readonly RawCommon[], raw: RawKey, rotation: number, path: string, issues: TomlImportIssue[]): Key {
  const value = inherit(scopes, path, issues)
  let keycapStyle: KeycapStyle
  if (value.profile === 'JEWEL') {
    if (value.base_color === undefined || value.stone_color === undefined) error(issues, 'jewel_colors_required', path, 'JEWEL requires both base_color and stone_color.')
    keycapStyle = { profile: 'JEWEL', baseColor: value.base_color ?? '', stoneColor: value.stone_color ?? '' }
  } else keycapStyle = { profile: value.profile ?? 'DSA', color: value.color ?? STANDARD_COLOR }
  if (value.profile_row !== undefined) keycapStyle.profileRow = value.profile_row
  const text = mapPositions(typeof value.legend === 'string' ? { center: value.legend } : value.legend)
  for (const position of LEGEND_POSITIONS) if (text[position] === '') delete text[position]
  const size = value.size ?? [1, 1]
  const secondary = value.secondary
  const key: Key = {
    id, position: { x: raw.position?.[0] ?? 0, y: raw.position?.[1] ?? 0 }, rotation: normalizeDegrees(rotation),
    shape: { primary: { width: size[0], height: size[1] }, stepped: value.stepped ?? false,
      ...(secondary === undefined ? {} : { secondary: { offsetX: secondary.offset[0], offsetY: secondary.offset[1], width: secondary.size[0], height: secondary.size[1] } }) },
    keycapStyle, legend: { text, colors: mapPositions(value.legend_colors), sizes: mapPositions(value.legend_sizes) }, tagIds: [...(value.tags ?? [])],
  }
  if (value.legend_color !== undefined) key.legend.defaultColor = value.legend_color
  if (value.legend_size !== undefined) key.legend.defaultSize = value.legend_size
  if (value.switch_mount !== undefined) key.switchMount = value.switch_mount
  if (value.group !== undefined) key.groupId = value.group
  if (raw.kle !== undefined) {
    const { nub, ghost, decal, switch_brand, switch_type, legend_html } = raw.kle
    key.kleSemantic = {
      ...(nub === undefined ? {} : { nub }), ...(ghost === undefined ? {} : { ghost }), ...(decal === undefined ? {} : { decal }),
      ...(switch_brand === undefined ? {} : { switchBrand: switch_brand }), ...(switch_type === undefined ? {} : { switchType: switch_type }),
    }
    if (legend_html !== undefined) key.legend.kleHtml = mapPositions(legend_html)
  }
  return key
}
const inU = (value: number | string) => typeof value === 'string' ? parseMillimetres(value)! : value
/** What every part has. `width` and `height` are those of a footprint that is not written. */
function makePart(id: string, raw: RawEncoder | RawTrackball | RawBoard, width: number, height: number) {
  const size = raw.size ?? [width, height]
  return {
    id, position: { x: raw.position[0], y: raw.position[1] }, rotation: normalizeDegrees(raw.rotation ?? 0),
    shape: { primary: { width: inU(size[0]), height: inU(size[1]) }, stepped: false },
    ...(raw.group === undefined ? {} : { groupId: raw.group }), tagIds: [...(raw.tags ?? [])],
  }
}
function makeEncoder(id: string, raw: RawEncoder): Encoder {
  const { width, height, diameter, push, color } = ENCODER_DEFAULTS
  return { kind: 'encoder', ...makePart(id, raw, width, height), circle: { diameter: inU(raw.diameter ?? diameter) },
    push: raw.push ?? push, color: raw.color ?? color }
}
function makeTrackball(id: string, raw: RawTrackball): Trackball {
  const diameter = inU(raw.diameter ?? TRACKBALL_DEFAULTS.diameter)
  const [x, y] = (raw.ball_offset ?? [0, 0]).map(value => typeof value === 'string' ? parseSignedMillimetres(value)! : value)
  const trackball: Trackball = { kind: 'trackball', ...makePart(id, raw, diameter, diameter), circle: { diameter, offset: { x, y } },
    color: raw.color ?? TRACKBALL_DEFAULTS.color, baseColor: TRACKBALL_DEFAULTS.baseColor }
  // Written for a ball without a base, the color has nothing to go to.
  return raw.base_color !== undefined && trackballHasBase(trackball) ? { ...trackball, baseColor: raw.base_color } : trackball
}
function makeBoard(id: string, raw: RawBoard): Board {
  return { kind: 'board', ...makePart(id, raw, BOARD_DEFAULTS.width, BOARD_DEFAULTS.height), ...(raw.label ? { label: raw.label } : {}) }
}
type IdKind = 'key' | PartKind | 'group' | 'tag'
/** One set of IDs; each kind is numbered on its own. */
function assignIds(items: readonly { id?: string; path: string; kind: IdKind }[], issues: TomlImportIssue[]): string[] {
  const reserved = new Set<string>()
  for (const item of items) {
    if (item.id === undefined) continue
    if (reserved.has(item.id)) error(issues, 'duplicate_id', `${item.path}.id`, `Duplicate ${item.kind} ID: ${item.id}`,
      { kind: item.kind, id: item.id })
    reserved.add(item.id)
  }
  const last = new Map<IdKind, number>()
  return items.map(({ id: given, kind }) => {
    if (given !== undefined) return given
    let next = (last.get(kind) ?? 0) + 1
    while (reserved.has(`${kind}-${next}`)) next++
    last.set(kind, next)
    const id = `${kind}-${next}`
    reserved.add(id)
    return id
  })
}
function entities(items: readonly RawEntity[], kind: 'group' | 'tag', color: string, issues: TomlImportIssue[]) {
  const ids = assignIds(items.map((item, i) => ({ id: item.id, path: `${kind}[${i}]`, kind })), issues)
  return items.map((item, i) => ({ id: ids[i], name: item.name ?? ids[i], color: item.color ?? color }))
}

/** No shared mutable defaults or inherited arrays/objects are retained in the model. */
export function normalizeToml(raw: RawDocument): { layout: KeyboardLayout; issues: TomlImportIssue[] } {
  const issues: TomlImportIssue[] = []
  const defaults = raw.defaults?.key ?? {}
  const runs = (raw.run ?? []).map(run => ({ run, items: run.keys.map(item => typeof item === 'string' ? { legend: item } : item) }))
  // TOML v1 §2.4: canonical key order is independent of source interleaving.
  // Preserve each array's order, with expanded runs preceding independent keys.
  const all = [
    ...runs.flatMap(({ items }, r) => items.map((item, i) => ({ id: item.id, path: `run[${r}].keys[${i}]`, kind: 'key' as const }))),
    ...(raw.key ?? []).map((item, i) => ({ id: item.id, path: `key[${i}]`, kind: 'key' as const })),
    ...PART_KINDS.flatMap(kind => (raw[kind] ?? []).map((item, i) => ({ id: item.id, path: `${kind}[${i}]`, kind }))),
  ]
  const ids = assignIds(all, issues)
  const layout: KeyboardLayout = {
    version: 1, metadata: { name: '', ...raw.metadata }, appearance: { backgroundColor: raw.appearance?.background_color ?? '#E8E8E8' },
    editor: { gridSpacing: spacingInU(raw.editor?.grid_spacing), measurementUnit: raw.editor?.measurement_unit ?? spacingUnit(raw.editor?.grid_spacing), snapMode: raw.editor?.snap_mode ?? 'grid', showGrid: raw.editor?.show_grid ?? true, showGroups: raw.editor?.show_groups ?? true, groupOpacity: raw.editor?.group_opacity ?? 0.25 },
    keys: [], parts: [], groups: entities(raw.group ?? [], 'group', raw.defaults?.group?.color ?? '#C9B5DD', issues),
    tags: entities(raw.tag ?? [], 'tag', raw.defaults?.tag?.color ?? '#FFFFFF', issues),
  }
  let cursor = 0
  runs.forEach(({ run, items }, sourceOrder) => {
    const keys = items.map(item => {
      const index = cursor++
      return makeKey(ids[index], [defaults, run, item], item, defaults.rotation ?? 0, all[index].path, issues)
    })
    if (keys.length === 0 && run.rotation_origin === 'start-right') {
      error(issues, 'origin_requires_key', `run[${sourceOrder}].rotation_origin`, 'start-right requires a first key.')
      return
    }
    layout.keys.push(...expandRun({ ...run, pitch: typeof run.pitch === 'string' ? parseMillimetres(run.pitch)! : run.pitch }, keys, items))
    layout.tomlRunHints ??= []
    layout.tomlRunHints.push({ keyIds: keys.map(key => key.id), direction: canonicalDirection(run.direction), sourceOrder, ...(run.pitch === undefined ? {} : { pitchUnit: typeof run.pitch === 'string' ? 'mm' : 'u' }) })
  })
  for (const rawKey of raw.key ?? []) {
    const index = cursor++
    layout.keys.push(makeKey(ids[index], [defaults, rawKey], rawKey, rawKey.rotation ?? defaults.rotation ?? 0, all[index].path, issues))
  }
  // In the order of PART_KINDS, like their IDs.
  for (const encoder of raw.encoder ?? []) layout.parts.push(makeEncoder(ids[cursor++], encoder))
  for (const trackball of raw.trackball ?? []) layout.parts.push(makeTrackball(ids[cursor++], trackball))
  for (const board of raw.board ?? []) layout.parts.push(makeBoard(ids[cursor++], board))
  if (raw.kle !== undefined) layout.kleSemantic = { ...raw.kle }
  return { layout, issues }
}
