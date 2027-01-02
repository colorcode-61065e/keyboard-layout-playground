import type { TFunction } from 'i18next'
import type { DiagnosticValue } from '../../../core/diagnostic'
import type { ImageExportIssueCode } from '../../../core/rendering/imageExport'
import { SWITCH_MISSING_NAMED_KEYS } from '../../../core/validation/layout'
import type { ValidationCode } from '../../../core/validation/layout'
import type { TranslationKey } from '../../../shared/i18n/resources'

export interface PresentableIssue {
  readonly code: string
  readonly message: string
  readonly entityId?: string
  readonly values?: Readonly<Record<string, DiagnosticValue>>
  readonly details?: string
}

interface IssueDescriptor {
  readonly key: TranslationKey
  readonly required?: readonly ('entityId' | string)[]
}

export const SEMANTIC_ISSUE_DESCRIPTORS = {
  'id.duplicate_key': { key: 'issue.known.duplicateKey', required: ['id'] },
  'id.duplicate_group': { key: 'issue.known.duplicateGroup', required: ['id'] },
  'id.duplicate_tag': { key: 'issue.known.duplicateTag', required: ['id'] },
  'number.non_finite': { key: 'issue.known.nonFinite' },
  'geometry.non_positive_size': { key: 'issue.known.nonPositiveSize' },
  'editor.invalid_grid_spacing': { key: 'issue.known.invalidGridSpacing', required: ['minimum'] },
  'editor.invalid_group_opacity': { key: 'issue.known.invalidGroupOpacity', required: ['minimum', 'maximum'] },
  'reference.missing_group': { key: 'issue.known.missingGroup', required: ['id'] },
  'reference.missing_tag': { key: 'issue.known.missingTag', required: ['id'] },
  'reference.duplicate_tag': { key: 'issue.known.duplicateTagReference', required: ['id'] },
  'switch.missing': { key: 'issue.known.switchMissing' },
  'switch.incompatible_width': { key: 'issue.known.switchIncompatibleWidth', required: ['entityId', 'width', 'mount'] },
  'shape.stepped_without_secondary': { key: 'issue.known.steppedWithoutSecondary' },
  'color.non_canonical': { key: 'issue.known.nonCanonicalColor' },
  'profile_row.ignored': { key: 'issue.known.profileRowIgnored', required: ['profile', 'row'] },
  'profile_row.unsupported': { key: 'issue.known.profileRowUnsupported', required: ['profile', 'row', 'minimum', 'maximum'] },
} as const satisfies Record<ValidationCode, IssueDescriptor>

export const TOML_IMPORT_ISSUE_CODES = [
  'toml.syntax', 'toml.type', 'toml.integer_range', 'toml.non_finite', 'toml.legend_size',
  'toml.enum', 'toml.pair', 'toml.unknown_field', 'toml.required', 'toml.style_conflict',
  'toml.mm_literal', 'toml.signed_mm_literal', 'toml.pitch', 'toml.mixed_units', 'toml.version',
  'toml.jewel_colors_required', 'toml.duplicate_id', 'toml.origin_requires_key',
] as const

export const TOML_EXPORT_ISSUE_CODES = [
  'toml.export.integer_required', 'toml.export.legend_size', 'toml.export.reimport',
  'toml.export.round_trip', 'toml.export.unstable', 'toml.export.unrepresentable',
] as const

export const KLE_IMPORT_ISSUE_CODES = [
  'kle.json_syntax', 'kle.invalid_data', 'kle.unknown_profile', 'kle.unsupported_profile_row',
  'kle.unknown_switch_mount', 'kle.unsupported_background',
] as const

export const KLE_EXPORT_ISSUE_CODES = [
  'kle.export.groups_loss', 'kle.export.tags_loss', 'kle.export.encoder_loss', 'kle.export.key_read_as_encoder', 'kle.export.editor_settings_loss',
  'kle.export.trackball_loss', 'kle.export.board_loss', 'kle.export.trackball_board_loss',
  'kle.export.jewel_loss', 'kle.export.switch_mount_loss',
  'kle.export.channel_profile_loss', 'kle.export.channel_color_loss', 'kle.export.channel_mount_loss',
  'kle.export.channel_brand_loss', 'kle.export.channel_type_loss',
  'kle.export.legend_html_loss', 'kle.export.legend_colors_loss', 'kle.export.legend_sizes_loss',
  'kle.export.legend_default_size_unrepresentable', 'kle.export.legend_default_color_unrepresentable',
  'kle.export.legend_newline_unrepresentable', 'kle.export.profile_row_unrepresentable',
  'kle.export.round_trip_source_invalid', 'kle.export.unknown_source_loss',
  'kle.export.unrepresentable', 'kle.export.reimport', 'kle.export.round_trip',
] as const

const TOML_ISSUE_DESCRIPTORS = {
  'toml.syntax': { key: 'issue.known.tomlSyntax' },
  'toml.type': { key: 'issue.known.tomlType', required: ['expected'] },
  'toml.integer_range': { key: 'issue.known.tomlIntegerRange' },
  'toml.non_finite': { key: 'issue.known.tomlNonFinite' },
  'toml.legend_size': { key: 'issue.known.tomlLegendSize', required: ['minimum', 'maximum'] },
  'toml.enum': { key: 'issue.known.tomlEnum', required: ['allowed'] },
  'toml.pair': { key: 'issue.known.tomlPair', required: ['length'] },
  'toml.unknown_field': { key: 'issue.known.tomlUnknownField' },
  'toml.required': { key: 'issue.known.tomlRequired' },
  'toml.style_conflict': { key: 'issue.known.tomlStyleConflict' },
  'toml.mm_literal': { key: 'issue.known.tomlMillimetres' },
  'toml.signed_mm_literal': { key: 'issue.known.tomlSignedMillimetres' },
  'toml.pitch': { key: 'issue.known.tomlPitch' },
  'toml.mixed_units': { key: 'issue.known.tomlMixedUnits' },
  'toml.version': { key: 'issue.known.tomlVersion', required: ['supported'] },
  'toml.jewel_colors_required': { key: 'issue.known.tomlJewelColorsRequired' },
  'toml.duplicate_id': { key: 'issue.known.tomlDuplicateId', required: ['kind', 'id'] },
  'toml.origin_requires_key': { key: 'issue.known.tomlOriginRequiresKey' },
  'toml.export.integer_required': { key: 'issue.known.tomlExportIntegerRequired' },
  'toml.export.legend_size': { key: 'issue.known.tomlExportLegendSize' },
  'toml.export.reimport': { key: 'issue.known.tomlExportFinalValidation' },
  'toml.export.round_trip': { key: 'issue.known.tomlExportRoundTrip' },
  'toml.export.unstable': { key: 'issue.known.tomlExportUnstable' },
  'toml.export.unrepresentable': { key: 'issue.known.tomlExportUnrepresentable' },
} as const satisfies Record<(typeof TOML_IMPORT_ISSUE_CODES)[number] | (typeof TOML_EXPORT_ISSUE_CODES)[number], IssueDescriptor>

const KLE_ISSUE_DESCRIPTORS = {
  'kle.json_syntax': { key: 'issue.known.kleJsonSyntax' },
  'kle.invalid_data': { key: 'issue.known.kleInvalidData' },
  'kle.unknown_profile': { key: 'issue.known.kleUnknownProfile', required: ['profile', 'fallback'] },
  'kle.unsupported_profile_row': { key: 'issue.known.kleUnsupportedProfileRow', required: ['profile', 'row'] },
  'kle.unknown_switch_mount': { key: 'issue.known.kleUnknownSwitchMount', required: ['mount', 'fallback'] },
  'kle.unsupported_background': { key: 'issue.known.kleUnsupportedBackground' },
  'kle.export.groups_loss': { key: 'issue.known.kleGroupsLoss' },
  'kle.export.tags_loss': { key: 'issue.known.kleTagsLoss' },
  'kle.export.encoder_loss': { key: 'issue.known.kleEncoderLoss' },
  'kle.export.trackball_loss': { key: 'issue.known.kleTrackballLoss', required: ['trackballs'] },
  'kle.export.board_loss': { key: 'issue.known.kleBoardLoss', required: ['boards'] },
  'kle.export.trackball_board_loss': { key: 'issue.known.kleTrackballBoardLoss', required: ['trackballs', 'boards'] },
  'kle.export.key_read_as_encoder': { key: 'issue.known.kleKeyReadAsEncoder', required: ['entityId'] },
  'kle.export.editor_settings_loss': { key: 'issue.known.kleEditorSettingsLoss' },
  'kle.export.jewel_loss': { key: 'issue.known.kleJewelLoss' },
  'kle.export.switch_mount_loss': { key: 'issue.known.kleSwitchMountLoss' },
  'kle.export.channel_profile_loss': { key: 'issue.known.kleChannelProfileLoss' },
  'kle.export.channel_color_loss': { key: 'issue.known.kleChannelColorLoss' },
  'kle.export.channel_mount_loss': { key: 'issue.known.kleChannelMountLoss' },
  'kle.export.channel_brand_loss': { key: 'issue.known.kleChannelBrandLoss' },
  'kle.export.channel_type_loss': { key: 'issue.known.kleChannelTypeLoss' },
  'kle.export.legend_html_loss': { key: 'issue.known.kleLegendHtmlLoss' },
  'kle.export.legend_colors_loss': { key: 'issue.known.kleLegendColorsLoss' },
  'kle.export.legend_sizes_loss': { key: 'issue.known.kleLegendSizesLoss' },
  'kle.export.legend_default_size_unrepresentable': { key: 'issue.known.kleLegendDefaultSizeUnrepresentable' },
  'kle.export.legend_default_color_unrepresentable': { key: 'issue.known.kleLegendDefaultColorUnrepresentable' },
  'kle.export.legend_newline_unrepresentable': { key: 'issue.known.kleLegendNewlineUnrepresentable' },
  'kle.export.profile_row_unrepresentable': { key: 'issue.known.kleProfileRowUnrepresentable' },
  'kle.export.round_trip_source_invalid': { key: 'issue.known.kleRoundTripSourceInvalid' },
  'kle.export.unknown_source_loss': { key: 'issue.known.kleUnknownSourceLoss' },
  'kle.export.unrepresentable': { key: 'issue.known.kleExportUnrepresentable' },
  'kle.export.reimport': { key: 'issue.known.kleExportReimport' },
  'kle.export.round_trip': { key: 'issue.known.kleExportRoundTrip' },
} as const satisfies Record<(typeof KLE_IMPORT_ISSUE_CODES)[number] | (typeof KLE_EXPORT_ISSUE_CODES)[number], IssueDescriptor>

export const IMAGE_ISSUE_DESCRIPTORS = {
  'image.empty': { key: 'issue.known.imageEmpty' },
  'image.invalid_padding': { key: 'issue.known.imageInvalidPadding' },
  'image.invalid_group_opacity': { key: 'issue.known.imageInvalidGroupStrength' },
  'image.invalid_text_character': { key: 'issue.known.imageInvalidText' },
  'image.semantic_error': { key: 'issue.known.imageSemanticError' },
  'image.font_load_failed': { key: 'issue.known.imageFontLoadFailed' },
  'image.font_load_timeout': { key: 'issue.known.imageFontLoadTimeout' },
  'image.font_fetch_failed': { key: 'issue.known.imageFontFetchFailed' },
  'image.font_fetch_timeout': { key: 'issue.known.imageFontFetchTimeout' },
  'image.font_license_blocked': { key: 'issue.known.imageFontLicenseBlocked' },
  'image.font_unsupported_png': { key: 'issue.known.imageFontUnsupportedPng' },
  'image.font_response_invalid': { key: 'issue.known.imageFontResponseInvalid' },
  'image.font_decode_failed': { key: 'issue.known.imageFontDecodeFailed' },
  'image.canvas_unavailable': { key: 'issue.known.imageCanvasUnavailable' },
  'image.png_blob_failed': { key: 'issue.known.imagePngBlobFailed' },
  'image.png_decode_failed': { key: 'issue.known.imagePngDecodeFailed' },
  'image.png_dimension_mismatch': { key: 'issue.known.imagePngDimensionMismatch' },
  'image.invalid_resolution': { key: 'issue.known.imageInvalidResolution' },
  'image.png_size_limit': { key: 'issue.known.imagePngSizeLimit', required: ['width', 'height', 'maxLongEdge', 'maxPixels'] },
  'image.measurement_failed': { key: 'issue.known.imageMeasurementFailed' },
  'image.invalid_bounds': { key: 'issue.known.imageInvalidBounds' },
  'image.code_load_failed': { key: 'issue.known.imageCodeLoadFailed' },
  'image.serialize_failed': { key: 'issue.known.imageSerializeFailed' },
  'image.decode_failed': { key: 'issue.known.imageDecodeFailed' },
} as const satisfies Record<Exclude<ImageExportIssueCode, 'image.font_unsupported_png'>, IssueDescriptor> &
  Record<'image.font_unsupported_png', IssueDescriptor>

export const KNOWN_ISSUE_DESCRIPTORS: Readonly<Record<string, IssueDescriptor>> = {
  ...SEMANTIC_ISSUE_DESCRIPTORS,
  ...TOML_ISSUE_DESCRIPTORS,
  ...KLE_ISSUE_DESCRIPTORS,
  ...IMAGE_ISSUE_DESCRIPTORS,
}

function hasRequired(issue: PresentableIssue, required: readonly string[] | undefined): boolean {
  return required?.every(field => (field === 'entityId' ? issue.entityId : issue.values?.[field]) !== undefined) ?? true
}

export interface IssuePresentation {
  readonly summary: string
  readonly detail?: string
  readonly translated: boolean
}

/** Import's one `switch.missing` for many Keys: count, then the named Keys in the locale's list style. */
function summarizedSwitchMissing(issue: PresentableIssue, t: TFunction): IssuePresentation | undefined {
  const values = issue.values
  if (issue.code !== 'switch.missing' || typeof values?.count !== 'number' || typeof values.more !== 'number') return undefined
  const named = Array.from({ length: SWITCH_MISSING_NAMED_KEYS }, (_, index) => values[`key${index + 1}`])
    .filter((label): label is string => typeof label === 'string')
  const keys: string = named.join(t('issue.listSeparator')) + (values.more > 0 ? t('issue.known.switchMissingMore', { count: values.more }) : '')
  const summary: string = t('issue.known.switchMissingKeys', { count: values.count, keys })
  return { summary, ...(issue.message.trim() === summary.trim() ? {} : { detail: issue.message }), translated: true }
}

/**
 * The TOML parser (toml-eslint-parser) reports a syntax error only as an English sentence from its fixed table,
 * so the sentence is matched back to its kind here. The match must be exact: a sentence the parser changes in a
 * later version falls through to the English original, never to a wrong translation.
 */
const TOML_SYNTAX_MESSAGES: readonly (readonly [RegExp, string])[] = [
  [/^Must be a newline$/, 'missingNewline'],
  [/^Unterminated string constant$/, 'unterminatedString'],
  [/^Unterminated table-key$/, 'unterminatedTableKey'],
  [/^Unterminated array$/, 'unterminatedArray'],
  [/^Unterminated inline table$/, 'unterminatedInlineTable'],
  [/^Empty bare keys are not allowed$/, 'missingKey'],
  [/^Expected equal \(=\) token$/, 'missingEqualsSign'],
  [/^Unspecified values are invalid$/, 'missingValue'],
  [/^Expected comma \(,\) token$/, 'missingComma'],
  [/^Defining a key multiple times is invalid$/, 'duplicateKey'],
  [/^Unexpected character$/, 'unexpectedChar'],
  [/^Unexpected token$/, 'unexpectedToken'],
  [/^Control characters \(codes < 0x1f and 0x7f\) are not allowed$/, 'controlCharacter'],
  [/^Invalid code point (?<cp>\S+)(?: within comments)?$/, 'invalidCodePoint'],
  [/^The key, equals sign, and value must be on the same line$/, 'keyValueNewline'],
  [/^No newlines are allowed between the curly braces unless they are valid within a value$/, 'inlineTableNewline'],
  [/^Underscores are allowed between digits$/, 'underscore'],
  [/^Unexpected spaces$/, 'unexpectedSpace'],
  [/^Three or more quotes are not permitted$/, 'threeQuotes'],
  [/^Unexpected invalid date$/, 'invalidDate'],
  [/^Unexpected invalid time$/, 'invalidTime'],
  [/^Leading zeros are not allowed$/, 'leadingZero'],
  [/^Trailing comma is not permitted in an inline table$/, 'trailingComma'],
  [/^Invalid character in escape sequence$/, 'escapeSequence'],
  [/^(?:Consecutive dots are not permitted in keys|Keys cannot end with a dot|Keys cannot start with a dot)$/, 'dotInKey'],
]

/** A TOML syntax error: the matched sentence in the reader's language, the English one as the original. */
function presentTomlSyntax(issue: PresentableIssue, t: TFunction): IssuePresentation {
  const original = (issue.details ?? issue.message).trim()
  for (const [pattern, kind] of TOML_SYNTAX_MESSAGES) {
    const match = pattern.exec(original)
    if (!match) continue
    const summary: string = t(`issue.syntax.${kind}` as TranslationKey, { cp: match.groups?.cp })
    return { summary, detail: original, translated: true }
  }
  return { summary: original, translated: false }
}

/** Summaries for another setting than the usual one, by issue code. */
export type IssueSummaryKeys = Readonly<Partial<Record<string, TranslationKey>>>

/** Translate only from stable code and structured values; message remains the final fallback. */
export function presentIssue(issue: PresentableIssue, t: TFunction, summaryKeys: IssueSummaryKeys = {}): IssuePresentation {
  const summarized = summarizedSwitchMissing(issue, t)
  if (summarized !== undefined) return summarized
  if (issue.code === 'toml.syntax') return presentTomlSyntax(issue, t)
  const ownKey = summaryKeys[issue.code]
  const descriptor: IssueDescriptor | undefined = ownKey ? { key: ownKey } : KNOWN_ISSUE_DESCRIPTORS[issue.code]
  if (!descriptor || !hasRequired(issue, descriptor.required)) return { summary: issue.message, translated: false }
  const summary: string = t(descriptor.key, { entityId: issue.entityId, ...issue.values })
  const detail: string = issue.details ?? issue.message
  return { summary, ...(detail.trim() === summary.trim() ? {} : { detail }), translated: true }
}
