export interface FieldDraft {
  readonly formalDisplay: string
  readonly value: string
  readonly dirty: boolean
  readonly error?: string
  readonly errorId?: string
  readonly errorValues?: Readonly<Record<string, string | number>>
}

export function createFieldDraft(formalDisplay: string): FieldDraft {
  return { formalDisplay, value: formalDisplay, dirty: false }
}

export function typeInDraft(state: FieldDraft, value: string): FieldDraft {
  return { ...state, value, dirty: value !== state.formalDisplay, error: undefined }
}

export function cancelDraft(state: FieldDraft): FieldDraft {
  return createFieldDraft(state.formalDisplay)
}

export function failDraft(state: FieldDraft, error: string, errorId?: string,
  errorValues?: Readonly<Record<string, string | number>>): FieldDraft {
  return { ...state, error, errorId, errorValues }
}

export function acceptDraft(state: FieldDraft): FieldDraft {
  return { ...state, dirty: false, error: undefined }
}

/** Selection/Formal changes replace, rather than commit, an old local draft. */
export function replaceDraft(_state: FieldDraft, formalDisplay: string): FieldDraft {
  return createFieldDraft(formalDisplay)
}

export type DraftEvent = 'enter' | 'blur' | 'escape'
export type DraftIntent = 'commit' | 'discard' | 'none'

/** Something Escape can take back: an edit not yet applied, or the error left by a rejected one. */
export function hasEditToCancel(state: FieldDraft): boolean {
  return state.dirty || state.error !== undefined
}

/** Escape discards only an edit in progress; with none, it is left to close what the field sits in. */
export function draftIntent(state: FieldDraft, event: DraftEvent): DraftIntent {
  if (event === 'escape') return hasEditToCancel(state) ? 'discard' : 'none'
  return state.dirty ? 'commit' : 'none'
}
