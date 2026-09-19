import { useEffect, useId, useRef, useState } from 'react'
import { createDefaultLayout } from '../../../core/model/defaults'
import type { KeyboardLayout } from '../../../core/model/layout'
import { createImportSession, issueCounts } from './importSession'
import type { ImportFormat, ImportSample, ImportState } from './importSession'
import { IssueList } from './IssueList'
import './io.css'

export const REPLACEMENT_NOTICE = 'This replaces the current layout and operation history. You cannot undo this operation.'

export function ImportSummary({ layout, format }: { layout: KeyboardLayout; format: ImportFormat }) {
  return <section className="io-summary" aria-label="Import candidate summary">
    <h3>Ready to import · {format === 'toml' ? 'TOML' : 'KLE JSON'}</h3>
    <p>{layout.keys.length} keys · {layout.groups.length} groups · {layout.tags.length} tags</p>
    <dl>{(['name', 'author', 'description'] as const).map(field => <div key={field}>
      <dt>{field}</dt><dd>{layout.metadata[field] === undefined || layout.metadata[field] === '' ? 'Empty / not specified' : layout.metadata[field]}</dd>
    </div>)}</dl>
  </section>
}

export function DocumentDialog({ kind, session, isCurrent, replace, close, samples = [] }: {
  kind: 'new' | 'import'; session: object; isCurrent: () => boolean
  replace: (layout: KeyboardLayout) => boolean; close: () => void; samples?: readonly ImportSample[]
}) {
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const initialFocus = useRef<HTMLButtonElement>(null)
  const composing = useRef(false)
  const applied = useRef(false)
  const [state, setState] = useState<ImportState>({ format: 'toml', text: '', phase: 'editing' })
  const [controller] = useState(() => createImportSession(session, isCurrent, setState))
  useEffect(() => {
    controller.activate()
    if (!dialog.current?.open) dialog.current?.showModal()
    initialFocus.current?.focus()
    return () => { controller.close() }
  }, [controller])
  const cancel = () => { controller.close(); close() }
  const confirm = () => {
    if (applied.current || !isCurrent()) return
    const layout = kind === 'new' ? createDefaultLayout({ name: '' }) : controller.take()
    if (!layout) return
    applied.current = true
    if (replace(layout)) { controller.close(); close() }
  }
  const counts = issueCounts(state.result?.issues ?? [])
  return <dialog ref={dialog} className="document-dialog" aria-labelledby={id + '-title'}
    aria-describedby={id + '-notice'} onCancel={event => event.preventDefault()}
    onCompositionStart={() => { composing.current = true }} onCompositionEnd={() => { composing.current = false }}
    onKeyDownCapture={event => {
      event.stopPropagation()
      if (event.key === 'Tab' && !event.nativeEvent.isComposing) {
        const elements = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]'))
        const first = elements[0]
        const last = elements[elements.length - 1]
        if (event.shiftKey && window.document.activeElement === first) { event.preventDefault(); last?.focus() }
        else if (!event.shiftKey && window.document.activeElement === last) { event.preventDefault(); first?.focus() }
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        if (!composing.current && !event.nativeEvent.isComposing && event.keyCode !== 229) cancel()
      }
    }} onPointerDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()}>
    <header><h2 id={id + '-title'}>{kind === 'new' ? 'New layout' : 'Import layout'}</h2>
      <button ref={initialFocus} type="button" aria-label="Close document dialog" onClick={cancel}>Close</button></header>
    <div className="document-dialog-body">
      {kind === 'import' && <>
        <label className="inspector-field"><span>Input format</span><select value={state.format}
          onChange={event => controller.edit(event.target.value as ImportFormat, state.text, state.source)}>
          <option value="toml">TOML</option><option value="kle">KLE JSON (standard JSON)</option>
        </select></label>
        {samples.length > 0 && <label className="inspector-field"><span>Showcase input sample (does not replace document)</span>
          <select defaultValue="" onChange={event => {
            const sample = samples[Number(event.target.value)]
            if (sample) controller.edit(sample.format, sample.text, `Sample: ${sample.name}`)
            event.target.value = ''
          }}><option value="" disabled>Select input sample</option>{samples.map((sample, index) =>
            <option key={index} value={index}>{sample.name}</option>)}</select></label>}
        <label className="io-file"><span>Read a file into the editable input</span><input type="file"
          accept={state.format === 'toml' ? '.toml,text/plain' : '.json,application/json'} onChange={event => {
            const file = event.currentTarget.files?.[0]
            event.currentTarget.value = ''
            if (file) void controller.read(file)
          }} /></label>
        <p>Source: {state.source ?? 'Text input'} · Selected format: {state.format === 'toml' ? 'TOML' : 'KLE JSON'}</p>
        <label className="inspector-field"><span>Layout text</span><textarea rows={9} spellCheck={false} value={state.text}
          onChange={event => controller.edit(state.format, event.target.value, undefined)} /></label>
        <button type="button" disabled={state.phase === 'reading' || state.phase === 'validating'} onClick={controller.validate}>Validate input</button>
        <p role="status">{state.phase === 'reading' ? 'Reading file…' : state.phase === 'validating' ? 'Validating…'
          : state.result?.ok ? `Validated · ${counts.warnings} warnings · ${counts.infos} info`
            : state.result ? 'Import failed. No layout will be applied.' : 'Validate the latest input before importing.'}</p>
        {state.operationError && <p role="alert">{state.operationError}</p>}
        {state.result?.ok && <ImportSummary layout={state.result.layout} format={state.format} />}
        {state.result && <IssueList issues={state.result.issues} />}
      </>}
      {kind === 'new' && <p>Open an empty layout using the default settings.</p>}
    </div>
    <footer><p id={id + '-notice'} className="io-replacement-notice">{REPLACEMENT_NOTICE}</p>
      <div className="document-dialog-actions"><button type="button" onClick={cancel}>Cancel</button><button type="button" className="io-confirm"
      disabled={kind === 'import' && !controller.canApply()} onClick={confirm}>
      {kind === 'new' ? 'Replace current layout with an empty layout' : 'Replace current layout and import'}</button></div></footer>
  </dialog>
}
