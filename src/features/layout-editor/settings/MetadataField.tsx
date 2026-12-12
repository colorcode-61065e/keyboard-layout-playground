import { useState } from 'react'
import type { DocumentTransactionStatus } from '../../../core/editor/documentTransaction'
import { acceptDraft, cancelDraft, createFieldDraft, failDraft, hasEditToCancel, typeInDraft } from '../inspector/draft'

export function MetadataField({ label, value, disabled, commit }: {
  label: string
  value: string
  disabled: boolean
  commit: (value: string) => DocumentTransactionStatus
}) {
  return <MetadataFieldDraft key={value} label={label} value={value} disabled={disabled} commit={commit} />
}

function MetadataFieldDraft({ label, value, disabled, commit }: {
  label: string
  value: string
  disabled: boolean
  commit: (value: string) => DocumentTransactionStatus
}) {
  const [state, setState] = useState(() => createFieldDraft(value))
  const attempt = () => {
    if (!state.dirty || disabled) return
    const status = commit(state.value)
    if (status === 'rejected') setState(failDraft(state, 'This value cannot be committed.'))
    else setState(status === 'noop' ? createFieldDraft(value) : acceptDraft(state))
  }
  return <label className="inspector-field inspector-textarea-field settings-metadata-field"><span>{label}</span>
    <textarea aria-label={label} rows={4} wrap="off" value={state.value} disabled={disabled}
      aria-invalid={!!state.error || undefined}
      onChange={event => setState(typeInDraft(state, event.target.value))}
      onBlur={event => {
        const target = event.relatedTarget instanceof Element ? event.relatedTarget : undefined
        if (target?.closest('[data-display-preference-intent]')) return
        if (target?.closest('[data-inspector-navigation]')) { setState(cancelDraft(state)); return }
        attempt()
      }}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing || event.keyCode === 229) return
        if (event.key === 'Escape' && hasEditToCancel(state)) { event.preventDefault(); setState(cancelDraft(state)) }
        else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); attempt() }
      }} />
    {state.error && <small className="inspector-field-error">{state.error}</small>}
  </label>
}
