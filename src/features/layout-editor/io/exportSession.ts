import { exportKle } from '../../../core/io/kle/export'
import { exportToml } from '../../../core/io/toml/export'
import type { TomlExportIssue } from '../../../core/io/toml/export'
import type { KeyboardLayout } from '../../../core/model/layout'
import type { UiMessageDescriptor } from '../feedback/uiMessageDescriptor'

export type ExportFormat = 'toml' | 'kle'
export type OutputFormat = ExportFormat | 'svg' | 'png' | 'pdf'
export type ExportIssue = TomlExportIssue

export interface ExportSnapshot {
  readonly layout: KeyboardLayout
  readonly revision: number
}

export interface ExportCandidate {
  readonly generation: number
  readonly format: ExportFormat
  readonly revision: number
  readonly layout: KeyboardLayout
  readonly ok: boolean
  readonly text?: string
  readonly issues: readonly ExportIssue[]
  readonly lossIssues: readonly ExportIssue[]
  readonly acknowledged: boolean
}

export interface ExportState {
  readonly format: ExportFormat
  readonly phase: 'generating' | 'result' | 'stale'
  readonly candidate?: ExportCandidate
  readonly operationError?: UiMessageDescriptor
}

type ExportAdapterResult = ReturnType<typeof exportToml> | ReturnType<typeof exportKle>
export type ExportGenerator = (format: ExportFormat, layout: KeyboardLayout) => ExportAdapterResult

const generateExport: ExportGenerator = (format, layout) => format === 'toml' ? exportToml(layout) : exportKle(layout)

const KNOWN_KLE_LOSS_CODES = new Set([
  'kle.export.groups_loss',
  'kle.export.tags_loss',
  'kle.export.encoder_loss',
  'kle.export.trackball_loss',
  'kle.export.board_loss',
  'kle.export.trackball_board_loss',
  'kle.export.key_read_as_encoder',
  'kle.export.editor_settings_loss',
  'kle.export.round_trip_source_invalid',
  'kle.export.unknown_source_loss',
  'kle.export.jewel_loss',
  'kle.export.switch_mount_loss',
  'kle.export.channel_profile_loss',
  'kle.export.channel_color_loss',
  'kle.export.channel_mount_loss',
  'kle.export.channel_brand_loss',
  'kle.export.channel_type_loss',
  'kle.export.legend_html_loss',
  'kle.export.legend_colors_loss',
  'kle.export.legend_sizes_loss',
])

/** Adapter codes are authoritative. Unknown KLE-export warnings require confirmation without inventing details. */
export function isKleLossIssue(issue: ExportIssue): boolean {
  return issue.severity === 'warning'
    && (KNOWN_KLE_LOSS_CODES.has(issue.code) || issue.code.startsWith('kle.export.'))
}

export function createExportSession(session: object, isCurrent: () => boolean,
  publish: (state: ExportState) => void, generator: ExportGenerator = generateExport) {
  let live = true
  let generation = 0
  let state: ExportState = { format: 'toml', phase: 'generating' }
  const current = () => live && isCurrent()
  const update = (next: ExportState) => { state = next; publish(next) }

  const generate = (format: ExportFormat, snapshot: ExportSnapshot) => {
    if (!current()) return
    const request = ++generation
    update({ format, phase: 'generating' })
    try {
      const result = generator(format, snapshot.layout)
      if (!current() || request !== generation) return
      const issues = result.issues
      const lossIssues = format === 'kle' ? issues.filter(isKleLossIssue) : []
      update({ format, phase: 'result', candidate: {
        generation: request,
        format,
        revision: snapshot.revision,
        layout: structuredClone(snapshot.layout),
        ok: result.ok,
        ...(result.ok ? { text: result.text } : {}),
        issues,
        lossIssues,
        acknowledged: lossIssues.length === 0,
      } })
    } catch (error) {
      if (current() && request === generation) update({ format, phase: 'result',
        operationError: { code: 'export-generation-failed', kind: 'alert',
          detail: error instanceof Error ? error.message : 'Unexpected failure.' } })
    }
  }

  const invalidateDocument = () => {
    if (!current()) return
    generation++
    update({ format: state.format, phase: 'stale' })
  }

  const acknowledge = (value: boolean) => {
    const candidate = state.candidate
    if (!current() || state.phase !== 'result' || !candidate || candidate.generation !== generation
      || candidate.lossIssues.length === 0) return
    update({ ...state, candidate: { ...candidate, acknowledged: value } })
  }

  const output = (revision: number, candidateGeneration?: number) => {
    const candidate = state.candidate
    if (!current() || state.phase !== 'result' || !candidate || candidate.generation !== generation
      || (candidateGeneration !== undefined && candidate.generation !== candidateGeneration)
      || candidate.revision !== revision || !candidate.ok || candidate.text === undefined
      || (candidate.lossIssues.length > 0 && !candidate.acknowledged)) return
    return { text: candidate.text, format: candidate.format, generation: candidate.generation }
  }

  return {
    session,
    activate: () => { live = true },
    getState: () => state,
    generate,
    invalidateDocument,
    acknowledge,
    output,
    close: () => { live = false; generation++ },
  }
}

const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i

export function safeExportBasename(value: string): { basename: string; changed: boolean } {
  const replaced = Array.from(value, character => {
    const code = character.charCodeAt(0)
    return code < 32 || code === 127 || '/\\:*?"<>|'.includes(character) ? '-' : character
  }).join('')
  const trimmed = replaced.trim().replace(/[. ]+$/g, '')
  const usable = trimmed !== '' && trimmed !== '.' && trimmed !== '..'
    ? (WINDOWS_RESERVED.test(trimmed) ? `_${trimmed}` : trimmed)
    : 'layout'
  return { basename: usable, changed: usable !== value }
}

export function initialExportBasename(name: string): string {
  return safeExportBasename(name.replace(/(?:\.klp)?\.toml$|\.(?:json|svg|png|pdf)$/i, '')).basename
}

export function exportFilename(basename: string, format: OutputFormat): { filename: string; changed: boolean } {
  const safe = safeExportBasename(basename)
  return { filename: `${safe.basename}.${format === 'toml' ? 'klp.toml' : format === 'kle' ? 'json' : format}`, changed: safe.changed }
}
