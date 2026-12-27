import { importToml } from '../../../core/io/toml/import'
import { importKle } from '../../../core/io/kle/import'
import type { TomlImportIssue, TomlImportResult } from '../../../core/io/toml/types'
import type { KeyboardLayout } from '../../../core/model/layout'
import type { UiMessageDescriptor } from '../feedback/uiMessageDescriptor'

export type ImportFormat = 'toml' | 'kle'
export interface ImportSample { name: string; format: ImportFormat; text: string }
/** Input handed to the Import dialog from outside it, such as a guide example. */
export interface ImportInput { format: ImportFormat; text: string }
export interface ImportState {
  format: ImportFormat
  text: string
  /** The file the text was read from, until the text is changed by hand. */
  fileName?: string
  phase: 'editing' | 'reading' | 'validating' | 'result'
  result?: TomlImportResult
  operationError?: UiMessageDescriptor
}

export type ImportValidator = (format: ImportFormat, text: string) => TomlImportResult

/** How long typing has to rest before the text is validated. */
export const VALIDATION_DELAY_MS = 500
/** The same during an IME composition. Android keyboards compose plain words too, so its end cannot be waited for. */
export const COMPOSING_VALIDATION_DELAY_MS = 1500

const isBlank = (text: string) => text.trim() === ''

const validateImport: ImportValidator = (format, text) => format === 'toml' ? importToml(text) : importKle(text)

/** One modal, editor and session. Generations invalidate even a return to identical input. */
export function createImportSession(session: object, isCurrent: () => boolean,
  publish: (state: ImportState) => void, validator: ImportValidator = validateImport) {
  let live = true
  let consumed = false
  let generation = 0
  let candidateGeneration = -1
  let composing = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let state: ImportState = { format: 'toml', text: '', phase: 'editing' }
  const valid = (request = generation) => live && !consumed && request === generation && isCurrent()
  const update = (next: ImportState) => { state = next; publish(next) }
  /** Every change goes through here: it invalidates the last result and the validation still waiting. */
  const advance = () => { clearTimeout(timer); return ++generation }
  const edit = (format: ImportFormat, text: string, fileName?: string) => {
    if (!valid()) return
    advance()
    update({ format, text, fileName, phase: 'editing' })
  }
  const validate = () => {
    if (!valid() || state.phase === 'reading' || isBlank(state.text)) return
    const request = advance()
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
  }
  const validateSoon = () => {
    clearTimeout(timer)
    if (live && !isBlank(state.text)) timer = setTimeout(validate, composing ? COMPOSING_VALIDATION_DELAY_MS : VALIDATION_DELAY_MS)
  }
  return {
    session,
    activate: () => { live = true },
    getState: () => state,
    edit,
    /** Text typed by hand: validated once the typing rests. */
    type: (text: string) => { edit(state.format, text); validateSoon() },
    /** The start and the end of an IME composition restart the wait, for text not validated yet. */
    setComposing: (value: boolean) => {
      composing = value
      if (state.phase === 'editing' && !state.operationError) validateSoon()
    },
    changeFormat: (format: ImportFormat) => {
      if (!valid()) return
      // A file still being read is kept, and validated in the new format: the text shown is not its text yet.
      if (state.phase === 'reading') { update({ ...state, format }); return }
      edit(format, state.text, state.fileName)
      validate()
    },
    read: async (file: { name: string; text: () => Promise<string> }) => {
      if (!valid()) return
      const request = advance()
      update({ format: state.format, text: state.text, fileName: file.name, phase: 'reading' })
      try {
        const text = await file.text()
        if (!valid(request)) return
        update({ format: state.format, text, fileName: file.name, phase: 'editing' })
        validate()
      } catch (error) {
        // The text is still the earlier one: it must not go under the name of this file.
        if (valid(request)) update({ ...state, fileName: undefined, phase: 'editing', operationError:
          { code: 'file-read-failed', kind: 'alert',
            detail: error instanceof Error ? error.message : 'Unknown read failure.' } })
      }
    },
    validate,
    canApply: () => valid(candidateGeneration) && state.result?.ok === true && state.phase === 'result',
    take: (): KeyboardLayout | undefined => {
      if (!valid(candidateGeneration) || !state.result?.ok || state.phase !== 'result') return
      const owned = structuredClone(state.result.layout)
      consumed = true
      advance()
      return owned
    },
    close: () => { live = false; composing = false; advance() },
  }
}

export function issueCounts(issues: readonly TomlImportIssue[]) {
  return {
    errors: issues.filter(issue => issue.severity === 'error' || issue.severity === 'parse-error').length,
    warnings: issues.filter(issue => issue.severity === 'warning').length,
    infos: issues.filter(issue => issue.severity === 'info').length,
  }
}
