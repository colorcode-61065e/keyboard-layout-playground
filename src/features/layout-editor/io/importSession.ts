import { importToml } from '../../../core/io/toml/import'
import { importKle } from '../../../core/io/kle/import'
import type { TomlImportIssue, TomlImportResult } from '../../../core/io/toml/types'
import type { KeyboardLayout } from '../../../core/model/layout'
import type { UiMessageDescriptor } from '../feedback/uiMessageDescriptor'

export type ImportFormat = 'toml' | 'kle'
export interface ImportSample { name: string; format: ImportFormat; text: string }
/** Input handed to the Import dialog from outside it, such as a guide example. */
export interface ImportInput { format: ImportFormat; text: string; source?: string }
export interface ImportState {
  format: ImportFormat
  text: string
  source?: string
  phase: 'editing' | 'reading' | 'validating' | 'result'
  result?: TomlImportResult
  operationError?: UiMessageDescriptor
}

export type ImportValidator = (format: ImportFormat, text: string) => TomlImportResult

const validateImport: ImportValidator = (format, text) => format === 'toml' ? importToml(text) : importKle(text)

/** One modal, editor and session. Generations invalidate even a return to identical input. */
export function createImportSession(session: object, isCurrent: () => boolean,
  publish: (state: ImportState) => void, validator: ImportValidator = validateImport) {
  let live = true
  let consumed = false
  let generation = 0
  let candidateGeneration = -1
  let state: ImportState = { format: 'toml', text: '', phase: 'editing' }
  const valid = (request = generation) => live && !consumed && request === generation && isCurrent()
  const update = (next: ImportState) => { state = next; publish(next) }
  const edit = (format: ImportFormat, text: string, source?: string) => {
    if (!valid()) return
    generation++
    update({ format, text, source, phase: 'editing' })
  }
  return {
    session,
    activate: () => { live = true },
    getState: () => state,
    edit,
    read: async (file: { name: string; text: () => Promise<string> }) => {
      if (!valid()) return
      const request = ++generation
      update({ format: state.format, text: state.text, source: file.name, phase: 'reading' })
      try {
        const text = await file.text()
        if (valid(request)) update({ format: state.format, text, source: file.name, phase: 'editing' })
      } catch (error) {
        if (valid(request)) update({ ...state, phase: 'editing', operationError:
          { code: 'file-read-failed', kind: 'alert',
            detail: error instanceof Error ? error.message : 'Unknown read failure.' } })
      }
    },
    validate: () => {
      if (!valid() || state.phase === 'reading') return
      const request = ++generation
      update({ ...state, phase: 'validating', result: undefined, operationError: undefined })
      try {
        const result = validator(state.format, state.text)
        if (!valid(request)) return
        candidateGeneration = request
        update({ ...state, phase: 'result', result })
      } catch (error) {
        if (valid(request)) update({ ...state, phase: 'editing', operationError:
          { code: 'validation-exception', kind: 'alert',
            detail: error instanceof Error ? error.message : 'Unexpected failure.' } })
      }
    },
    canApply: () => valid(candidateGeneration) && state.result?.ok === true && state.phase === 'result',
    take: (): KeyboardLayout | undefined => {
      if (!valid(candidateGeneration) || !state.result?.ok || state.phase !== 'result') return
      const owned = structuredClone(state.result.layout)
      consumed = true
      generation++
      return owned
    },
    close: () => { live = false; generation++ },
  }
}

export function issueCounts(issues: readonly TomlImportIssue[]) {
  return {
    errors: issues.filter(issue => issue.severity === 'error' || issue.severity === 'parse-error').length,
    warnings: issues.filter(issue => issue.severity === 'warning').length,
    infos: issues.filter(issue => issue.severity === 'info').length,
  }
}
