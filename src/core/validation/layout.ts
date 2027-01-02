import { LEGEND_POSITIONS } from '../model/layout'
import type { LayoutItem } from '../model/items'
import type { KeyboardLayout } from '../model/layout'
import type { DiagnosticMetadata } from '../diagnostic'

export type ValidationSeverity = 'error' | 'warning' | 'info'
export type ValidationCode =
  | 'id.duplicate_key' | 'id.duplicate_group' | 'id.duplicate_tag'
  | 'number.non_finite' | 'geometry.non_positive_size' | 'editor.invalid_grid_spacing' | 'editor.invalid_group_opacity'
  | 'reference.missing_group' | 'reference.missing_tag' | 'reference.duplicate_tag'
  | 'switch.missing' | 'switch.incompatible_width' | 'shape.stepped_without_secondary' | 'color.non_canonical'
  | 'profile_row.ignored' | 'profile_row.unsupported'

export interface ValidationIssue extends DiagnosticMetadata {
  severity: ValidationSeverity
  code: ValidationCode
  path: string
  entityId?: string
  message: string
}

/** Canonical color is exactly six uppercase hex digits; validation never normalizes it. */
export function isCanonicalColor(color: string): boolean {
  return color.length === 7 && /^#[0-9A-F]{6}$/.test(color)
}

export function hasValidationErrors(issues: readonly ValidationIssue[]): boolean {
  return issues.some(issue => issue.severity === 'error')
}

/**
 * Semantic checks on a typed model, not a raw schema parser.
 * Issue order: layout fields, keys and then parts in model order, groups, tags; fields in the order below.
 * Profile row support tables, compatibility reuse and Run Hint fitting belong to later phases.
 */
export function validateKeyboardLayout(layout: KeyboardLayout): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  function add(severity: ValidationSeverity, code: ValidationCode, path: string, message: string,
    entityId?: string, values?: DiagnosticMetadata['values']) {
    issues.push({ severity, code, path, message, ...(entityId === undefined ? {} : { entityId }),
      ...(values === undefined ? {} : { values }) })
  }
  function finite(value: number, path: string, id?: string): boolean {
    if (Number.isFinite(value)) return true
    add('error', 'number.non_finite', path, 'Expected a finite number', id)
    return false
  }
  function size(value: number, path: string, id: string) {
    if (finite(value, path, id) && value <= 0) add('error', 'geometry.non_positive_size', path, 'Size must be positive', id)
  }
  function color(value: string, path: string, id?: string) {
    if (!isCanonicalColor(value)) add('warning', 'color.non_canonical', path, 'Expected canonical #RRGGBB color', id)
  }
  function duplicate(seen: Set<string>, id: string, code: ValidationCode, path: string) {
    if (seen.has(id)) add('error', code, path, 'Duplicate ID within this entity kind', id, { id })
    seen.add(id)
  }

  color(layout.appearance.backgroundColor, 'appearance.backgroundColor')
  for (const axis of ['x', 'y'] as const) {
    const path = 'editor.gridSpacing.' + axis
    if (finite(layout.editor.gridSpacing[axis], path) && layout.editor.gridSpacing[axis] < 0.05) {
      add('error', 'editor.invalid_grid_spacing', path, 'Grid spacing must be at least 0.05u on each axis', undefined, { minimum: 0.05 })
    }
  }
  if (finite(layout.editor.groupOpacity, 'editor.groupOpacity') && (layout.editor.groupOpacity < 0 || layout.editor.groupOpacity > 1)) {
    add('error', 'editor.invalid_group_opacity', 'editor.groupOpacity', 'Group opacity must be between 0 and 1', undefined, { minimum: 0, maximum: 1 })
  }
  const groupIds = new Set(layout.groups.map(group => group.id))
  const tagIds = new Set(layout.tags.map(tag => tag.id))
  function placement(item: LayoutItem, p: string) {
    finite(item.position.x, `${p}.position.x`, item.id)
    finite(item.position.y, `${p}.position.y`, item.id)
    finite(item.rotation, `${p}.rotation`, item.id)
    size(item.shape.primary.width, `${p}.shape.primary.width`, item.id)
    size(item.shape.primary.height, `${p}.shape.primary.height`, item.id)
  }
  function membership(item: LayoutItem, p: string) {
    if (item.groupId !== undefined && !groupIds.has(item.groupId)) add('warning', 'reference.missing_group', `${p}.groupId`, 'Referenced Group does not exist', item.id, { id: item.groupId })
    const seenTags = new Set<string>()
    item.tagIds.forEach((tagId, tagIndex) => {
      const path = `${p}.tagIds[${tagIndex}]`
      if (!tagIds.has(tagId)) add('warning', 'reference.missing_tag', path, 'Referenced Tag does not exist', item.id, { id: tagId })
      if (seenTags.has(tagId)) add('warning', 'reference.duplicate_tag', path, 'Tag is referenced more than once by this Key', item.id, { id: tagId })
      seenTags.add(tagId)
    })
  }
  // Keys and parts share one set of IDs.
  const seenKeys = new Set<string>()
  layout.keys.forEach((key, index) => {
    const p = `keys[${index}]`
    const id = key.id
    duplicate(seenKeys, id, 'id.duplicate_key', `${p}.id`)
    placement(key, p)
    const secondary = key.shape.secondary
    if (secondary !== undefined) {
      finite(secondary.offsetX, `${p}.shape.secondary.offsetX`, id)
      finite(secondary.offsetY, `${p}.shape.secondary.offsetY`, id)
      size(secondary.width, `${p}.shape.secondary.width`, id)
      size(secondary.height, `${p}.shape.secondary.height`, id)
    }
    membership(key, p)
    if (key.switchMount === undefined) add('warning', 'switch.missing', `${p}.switchMount`, 'The switch type is not specified', id)
    if (key.shape.primary.width > 0 && key.shape.primary.width < 1 && key.switchMount !== 'choc-v1' && key.switchMount !== 'choc-v2') {
      add('warning', 'switch.incompatible_width', `${p}.switchMount`, 'Sub-unit width requires choc-v1 or choc-v2', id,
        { width: key.shape.primary.width, mount: key.switchMount ?? 'unset' })
    }
    if (key.shape.stepped && secondary === undefined) add('warning', 'shape.stepped_without_secondary', `${p}.shape.stepped`, 'Stepped shape has no Secondary Rectangle', id)
    const style = key.keycapStyle
    if (style.profileRow !== undefined) {
      const rowPath = `${p}.keycapStyle.profileRow`
      if (finite(style.profileRow, rowPath, id)) {
        const max = profileRowLimit(style.profile)
        if (max === undefined) add('warning', 'profile_row.ignored', rowPath,
          'This profile row is ignored by the current profile.', id, { profile: style.profile, row: style.profileRow })
        else if (!Number.isInteger(style.profileRow) || style.profileRow < 1 || style.profileRow > max) {
          add('warning', 'profile_row.unsupported', rowPath,
            'This profile row is outside the supported range for the current profile.', id,
            { profile: style.profile, row: style.profileRow, minimum: 1, maximum: max })
        }
      }
    }
    if (style.profile === 'JEWEL') {
      color(style.baseColor, `${p}.keycapStyle.baseColor`, id)
      color(style.stoneColor, `${p}.keycapStyle.stoneColor`, id)
    } else color(style.color, `${p}.keycapStyle.color`, id)
    if (key.legend.defaultColor !== undefined) color(key.legend.defaultColor, `${p}.legend.defaultColor`, id)
    if (key.legend.defaultSize !== undefined) finite(key.legend.defaultSize, `${p}.legend.defaultSize`, id)
    for (const position of LEGEND_POSITIONS) {
      const legendColor = key.legend.colors[position]
      const legendSize = key.legend.sizes[position]
      if (legendColor !== undefined) color(legendColor, `${p}.legend.colors.${position}`, id)
      if (legendSize !== undefined) finite(legendSize, `${p}.legend.sizes.${position}`, id)
    }
  })
  layout.parts.forEach((part, index) => {
    const p = `parts[${index}]`
    duplicate(seenKeys, part.id, 'id.duplicate_key', `${p}.id`)
    placement(part, p)
    if (part.kind !== 'board') size(part.circle.diameter, `${p}.circle.diameter`, part.id)
    if (part.kind === 'trackball') {
      finite(part.circle.offset.x, `${p}.circle.offset.x`, part.id)
      finite(part.circle.offset.y, `${p}.circle.offset.y`, part.id)
      color(part.baseColor, `${p}.baseColor`, part.id)
    }
    membership(part, p)
    if (part.kind !== 'board') color(part.color, `${p}.color`, part.id)
  })
  const seenGroups = new Set<string>()
  layout.groups.forEach((group, index) => {
    duplicate(seenGroups, group.id, 'id.duplicate_group', `groups[${index}].id`)
    color(group.color, `groups[${index}].color`, group.id)
  })
  const seenTags = new Set<string>()
  layout.tags.forEach((tag, index) => {
    duplicate(seenTags, tag.id, 'id.duplicate_tag', `tags[${index}].id`)
    color(tag.color, `tags[${index}].color`, tag.id)
  })
  return issues
}

/** How many Keys a summarized `switch.missing` names before "and N more". */
export const SWITCH_MISSING_NAMED_KEYS = 3

function keyLabel(key: KeyboardLayout['keys'][number]): string {
  const text = key.legend.text
  const legend = [text.center, ...LEGEND_POSITIONS.map(position => text[position])]
    .find(value => value !== undefined && value.trim() !== '')
  return legend === undefined ? key.id : legend.replace(/\s*\n\s*/g, ' ').trim()
}

/**
 * Import reports a layout with no Switch Mounts once, not once per Key: one Warning in place of
 * the first `switch.missing`, with the count and the first Keys' legends (or IDs) as values.
 * validateKeyboardLayout itself stays per Key, because the Inspector shows each Key's own Warning.
 */
export function summarizeMissingSwitchMounts(layout: KeyboardLayout, issues: readonly ValidationIssue[]): ValidationIssue[] {
  const missing = layout.keys.filter(key => key.switchMount === undefined)
  if (missing.length === 0) return [...issues]
  const named = missing.slice(0, SWITCH_MISSING_NAMED_KEYS).map(keyLabel)
  const more = missing.length - named.length
  const summary: ValidationIssue = {
    severity: 'warning', code: 'switch.missing', path: 'keys',
    message: `${missing.length} ${missing.length === 1 ? 'key has' : 'keys have'} no switch type (switch_mount): ${named.join(', ')}${more > 0 ? ` and ${more} more` : ''}`,
    values: { count: missing.length, more, ...Object.fromEntries(named.map((label, index) => [`key${index + 1}`, label])) },
  }
  const result: ValidationIssue[] = []
  for (const issue of issues) {
    if (issue.code !== 'switch.missing') result.push(issue)
    else if (!result.includes(summary)) result.push(summary)
  }
  return result
}

/** The highest profile row a profile has (rows run from 1), or undefined for a profile without rows. */
export function profileRowLimit(profile: string): number | undefined {
  return profile === 'DCS' ? 5 : profile === 'OEM' || profile === 'SA' ? 4 : undefined
}
