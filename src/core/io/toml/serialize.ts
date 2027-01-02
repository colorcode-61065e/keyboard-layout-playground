import { serializeNumber } from './number'
export { serializeNumber } from './number'
import { serializeMeasurement, serializeSpacing } from './measurement'
import { normalizeDegrees } from '../../geometry/angle'
import { LEGEND_POSITIONS } from '../../model/layout'
import { ENCODER_DEFAULTS } from '../../model/defaults'
import type { Encoder, Key, KeyboardLayout, LegendPosition } from '../../model/layout'

/** Ordered, already encoded fields. No user-controlled names are used as object properties. */
export type Fields = readonly (readonly [string, string])[]

/** TOML 1.0 basic strings: Unicode scalar values, with all forbidden controls escaped. */
export function serializeString(value: string): string {
  let result = '"'
  for (const character of value) {
    const code = character.codePointAt(0)!
    if (code >= 0xd800 && code <= 0xdfff) throw new RangeError('TOML strings cannot represent an unpaired UTF-16 surrogate')
    switch (character) {
      case '"': result += '\\"'; break
      case '\\': result += '\\\\'; break
      case '\b': result += '\\b'; break
      case '\t': result += '\\t'; break
      case '\n': result += '\\n'; break
      case '\f': result += '\\f'; break
      case '\r': result += '\\r'; break
      default: result += code < 0x20 || code === 0x7f
        ? `\\u${code.toString(16).toUpperCase().padStart(4, '0')}` : character
    }
  }
  return result + '"'
}

export function serializedRotation(value: number): string {
  return serializeNumber(normalizeDegrees(Number(serializeNumber(normalizeDegrees(value)))))
}

function name(value: string): string {
  return /^[A-Za-z0-9_-]+$/.test(value) ? value : serializeString(value)
}
export function inline(fields: Fields): string {
  return `{ ${fields.map(([key, value]) => `${name(key)} = ${value}`).join(', ')} }`
}
export function table(header: string, fields: Fields): string {
  return [header, ...fields.map(([key, value]) => `${name(key)} = ${value}`)].join('\n')
}
export function pair(x: number, y: number): string {
  return `[${serializeNumber(x)}, ${serializeNumber(y)}]`
}
function color(value: string): string {
  return serializeString(/^#[0-9a-fA-F]{6}$/.test(value) ? value.toUpperCase() : value)
}
function positions<T>(values: Partial<Record<LegendPosition, T>>, encode: (value: T) => string): Fields {
  return LEGEND_POSITIONS.flatMap(position => values[position] === undefined ? []
    : [[position.replaceAll('-', '_'), encode(values[position])] as const])
}

/** Includes every TOML-persistent key attribute; compatibility baselines are deliberately absent. */
export function keyFields(key: Key): Fields {
  const fields: [string, string][] = [['id', serializeString(key.id)]]
  const legend = key.legend
  const text = positions(legend.text, serializeString).filter(([, value]) => value !== '""')
  const colors = positions(legend.colors, color)
  const sizes = positions(legend.sizes, serializeNumber)
  const html = positions(legend.kleHtml ?? {}, serializeString)
  if (text.length) fields.push(['legend', text.length === 1 && text[0][0] === 'center'
    && !colors.length && !sizes.length && !html.length ? text[0][1] : inline(text)])
  if (legend.defaultColor !== undefined) fields.push(['legend_color', color(legend.defaultColor)])
  if (legend.defaultSize !== undefined) fields.push(['legend_size', serializeNumber(legend.defaultSize)])
  if (colors.length) fields.push(['legend_colors', inline(colors)])
  if (sizes.length) fields.push(['legend_sizes', inline(sizes)])
  fields.push(['size', pair(key.shape.primary.width, key.shape.primary.height)], ['stepped', String(key.shape.stepped)])
  const style = key.keycapStyle
  fields.push(['profile', serializeString(style.profile)])
  if (style.profileRow !== undefined) fields.push(['profile_row', serializeNumber(style.profileRow)])
  if (style.profile === 'JEWEL') fields.push(['base_color', color(style.baseColor)], ['stone_color', color(style.stoneColor)])
  else fields.push(['color', color(style.color)])
  if (key.switchMount !== undefined) fields.push(['switch_mount', serializeString(key.switchMount)])
  if (key.groupId !== undefined) fields.push(['group', serializeString(key.groupId)])
  fields.push(['tags', `[${key.tagIds.map(serializeString).join(', ')}]`])
  const secondary = key.shape.secondary
  if (secondary) fields.push(['secondary', inline([
    ['offset', pair(secondary.offsetX, secondary.offsetY)], ['size', pair(secondary.width, secondary.height)],
  ])])
  const kle: [string, string][] = []
  for (const flag of ['nub', 'ghost', 'decal'] as const) {
    const value = key.kleSemantic?.[flag]
    if (value !== undefined) kle.push([flag, String(value)])
  }
  if (key.kleSemantic?.switchBrand !== undefined) kle.push(['switch_brand', serializeString(key.kleSemantic.switchBrand)])
  if (key.kleSemantic?.switchType !== undefined) kle.push(['switch_type', serializeString(key.kleSemantic.switchType)])
  if (html.length) kle.push(['legend_html', inline(html)])
  if (kle.length) fields.push(['kle', inline(kle)])
  return fields
}
export function independentKey(key: Key): string {
  const [id, ...rest] = keyFields(key)
  const rotation = serializedRotation(key.rotation)
  return table('[[key]]', [id, ['position', pair(key.position.x, key.position.y)],
    ...(rotation === '0' ? [] : [['rotation', rotation] as const]), ...rest])
}
/** What equals its default is left out, except the diameter, which is always written, in millimetres. */
function encoderTable(encoder: Encoder): string {
  const rotation = serializedRotation(encoder.rotation)
  const size = pair(encoder.shape.primary.width, encoder.shape.primary.height)
  const fill = color(encoder.color)
  return table('[[encoder]]', [['id', serializeString(encoder.id)], ['position', pair(encoder.position.x, encoder.position.y)],
    ...(rotation === '0' ? [] : [['rotation', rotation] as const]),
    ...(size === pair(ENCODER_DEFAULTS.width, ENCODER_DEFAULTS.height) ? [] : [['size', size] as const]),
    ['diameter', serializeMeasurement(encoder.circle.diameter, 'mm')],
    ...(encoder.push === ENCODER_DEFAULTS.push ? [] : [['push', String(encoder.push)] as const]),
    ...(fill === color(ENCODER_DEFAULTS.color) ? [] : [['color', fill] as const]),
    ...(encoder.groupId === undefined ? [] : [['group', serializeString(encoder.groupId)] as const]),
    ...(encoder.tagIds.length === 0 ? [] : [['tags', `[${encoder.tagIds.map(serializeString).join(', ')}]`] as const])])
}
export function serializeLayout(layout: KeyboardLayout, runs: readonly string[], prefixLength: number): string {
  const meta = layout.metadata
  const editor = layout.editor
  const blocks = ['version = 1', table('[metadata]', [
    ['name', serializeString(meta.name)],
    ...(meta.author === undefined ? [] : [['author', serializeString(meta.author)] as const]),
    ...(meta.description === undefined ? [] : [['description', serializeString(meta.description)] as const]),
  ]), table('[appearance]', [['background_color', color(layout.appearance.backgroundColor)]]),
  table('[editor]', [
    ['grid_spacing', serializeSpacing(editor.gridSpacing, editor.measurementUnit)], ['measurement_unit', serializeString(editor.measurementUnit)], ['snap_mode', serializeString(editor.snapMode)],
    ['show_grid', String(editor.showGrid)], ['show_groups', String(editor.showGroups)], ['group_opacity', serializeNumber(editor.groupOpacity)],
  ])]
  for (const [kind, entities] of [['group', layout.groups], ['tag', layout.tags]] as const) {
    for (const entity of entities) blocks.push(table(`[[${kind}]]`, [
      ['id', serializeString(entity.id)], ['name', serializeString(entity.name)], ['color', color(entity.color)],
    ]))
  }
  blocks.push(...runs, ...layout.keys.slice(prefixLength).map(independentKey), ...layout.parts.map(encoderTable))
  const kle = layout.kleSemantic
  if (kle !== undefined) blocks.push(table('[kle]', [
    ...(kle.background === undefined ? [] : [['background', serializeString(kle.background)] as const]),
    ...(kle.radii === undefined ? [] : [['radii', serializeString(kle.radii)] as const]),
  ]))
  return blocks.join('\n\n') + '\n'
}
