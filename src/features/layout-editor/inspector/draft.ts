export interface FieldDraft {
  readonly formalDisplay: string
  readonly value: string
  readonly dirty: boolean
  readonly error?: string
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

export function failDraft(state: FieldDraft, error: string): FieldDraft {
  return { ...state, error }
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

export function draftIntent(state: FieldDraft, event: DraftEvent): DraftIntent {
  if (event === 'escape') return 'discard'
  return state.dirty ? 'commit' : 'none'
}
