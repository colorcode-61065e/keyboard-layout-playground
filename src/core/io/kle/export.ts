import { createDefaultLayout, ENCODER_DEFAULTS } from '../../model/defaults'
import { layoutItems } from '../../model/items'
import { LEGEND_POSITIONS } from '../../model/layout'
import type { KeyboardLayout } from '../../model/layout'
import { validateKeyboardLayout } from '../../validation/layout'
import { encodersOf, keyReadAsEncoder } from './encoder'
import { importKle } from './import'
import { inspectKleOriginal } from './roundTrip'
import { sameKleMeaning } from './projection'
import { serializeKle } from './serialize'
import type { KleExportIssue, KleExportPolicy, KleExportResult } from './types'
export type { KleExportIssue, KleExportResult } from './types'

function issue(severity: 'error' | 'warning', code: string, path: string, message: string): KleExportIssue {
  return { severity, code: `kle.export.${code}`, path, message }
}

/** Both reuse and generated paths cross the public Import API before success. */
export function exportKle(layout: KeyboardLayout): KleExportResult {
  const issues: KleExportIssue[] = [...validateKeyboardLayout(layout)]
  if (issues.some(issue => issue.severity === 'error')) return { ok: false, issues }
  if (layout.groups.length || layoutItems(layout).some(key => key.groupId !== undefined)) issues.push(issue('warning', 'groups_loss', 'groups', 'KLE does not retain Groups or membership.'))
  if (layout.tags.length || layoutItems(layout).some(key => key.tagIds.length)) issues.push(issue('warning', 'tags_loss', 'tags', 'KLE does not retain Tags or membership.'))
  const defaults = createDefaultLayout({ name: '' }).editor
  if ((['snapMode', 'showGrid', 'showGroups', 'groupOpacity'] as const).some(field => layout.editor[field] !== defaults[field]) || layout.editor.gridSpacing.x !== defaults.gridSpacing.x || layout.editor.gridSpacing.y !== defaults.gridSpacing.y) {
    issues.push(issue('warning', 'editor_settings_loss', 'editor', 'KLE Import restores the default Editor Settings.'))
  }
  layout.keys.forEach((key, index) => {
    const unrepresentable = (code: string, field: string, message: string) => issues.push({
      ...issue('error', code, `keys[${index}].${field}`, message), entityId: key.id,
    })
    const row = key.keycapStyle.profileRow
    if (row !== undefined && !Number.isSafeInteger(row)) {
      unrepresentable('profile_row_unrepresentable', 'keycapStyle.profileRow', 'KLE profile row must be a safe integer; no rounding or substitution is performed.')
    }
    if (key.legend.defaultSize === 0) {
      unrepresentable('legend_default_size_unrepresentable', 'legend.defaultSize', 'KLE ignores f:0, so this default size cannot be preserved.')
    }
    if (key.legend.defaultColor?.includes('\n')) {
      unrepresentable('legend_default_color_unrepresentable', 'legend.defaultColor', 'KLE treats newlines as color slot separators, not part of the default color.')
    }
    LEGEND_POSITIONS.forEach(position => {
      const payload = key.legend.text[position] ?? key.legend.kleHtml?.[position] ?? ''
      if (payload.includes('\n')) unrepresentable('legend_newline_unrepresentable',
        `legend.${key.legend.text[position] === undefined ? 'kleHtml' : 'text'}.${position}`,
        'A newline within one legend cannot be retained: KLE uses newlines as slot separators.')
    })
  })
  if (issues.some(issue => issue.severity === 'error')) return { ok: false, issues }
  const original = inspectKleOriginal(layout)
  let text: string
  let policy: KleExportPolicy | undefined
  if (original.baseline && original.text && sameKleMeaning(original.baseline, layout, 'reuse')) text = original.text
  else {
    if (original.invalid) issues.push(issue('warning', 'round_trip_source_invalid', 'kleRoundTrip.originalRows', 'Original source is invalid; regenerating KLE from the current model.'))
    if (original.unsupported) issues.push(issue('warning', 'unknown_source_loss', 'kleRoundTrip.originalRows', 'Regeneration cannot retain unsupported original KLE data.'))
    try {
      const generated = serializeKle(layout, issues)
      policy = generated.policy
      text = JSON.stringify(generated.data, null, 2) + '\n'
    } catch (error) {
      return { ok: false, issues: [...issues, issue('error', 'unrepresentable', '',
        error instanceof Error ? error.message : 'KLE cannot represent this layout.')] }
    }
  }
  const regenerated = policy !== undefined
  const trackballs = layout.parts.filter(part => part.kind === 'trackball').length, boards = layout.parts.filter(part => part.kind === 'board').length
  if (trackballs + boards > 0) issues.push({
    ...issue('warning', trackballs === 0 ? 'board_loss' : boards === 0 ? 'trackball_loss' : 'trackball_board_loss', 'parts',
      `KLE JSON does not include trackballs (${trackballs}) or controller boards (${boards}).`), values: { trackballs, boards } })
  if (encodersOf(layout).some(part => part.circle.diameter !== ENCODER_DEFAULTS.diameter || part.color !== ENCODER_DEFAULTS.color
    || regenerated && part.push !== ENCODER_DEFAULTS.push)) {
    issues.push(issue('warning', 'encoder_loss', 'parts', 'KLE does not retain the diameter, the push switch or the color of knobs.'))
  }
  layout.keys.forEach((key, index) => {
    if (keyReadAsEncoder(key) !== undefined) issues.push({ ...issue('warning', 'key_read_as_encoder', `keys[${index}].legend.text.center`,
      'KLE Import reads a key with this center legend as a knob.'), entityId: key.id })
  })
  const imported = importKle(text)
  if (!imported.ok) return { ok: false, issues: [...issues, issue('error', 'reimport', '', 'Exported JSON failed final KLE Import.'), ...imported.issues] }
  if (!sameKleMeaning(imported.layout, layout, policy === undefined ? 'reuse' : 'final', policy)) {
    return { ok: false, issues: [...issues, issue('error', 'round_trip', '', 'Exported KLE did not preserve the declared semantics.')] }
  }
  return { ok: true, text, issues }
}
