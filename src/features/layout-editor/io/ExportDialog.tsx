import { useEffect, useId, useRef, useState } from 'react'
import { createClipboardWriter, downloadExportText } from './browserIo'
import { createExportSession, exportFilename, initialExportBasename } from './exportSession'
import type { ExportFormat, ExportSnapshot, ExportState } from './exportSession'
import { issueCounts } from './importSession'
import { IssueList } from './IssueList'

export type ClipboardWriter = ReturnType<typeof createClipboardWriter>

function formatLabel(format: ExportFormat) {
  return format === 'toml' ? 'TOML · continue editing later' : 'KLE JSON · KLE-compatible exchange'
}

export function ExportDialog({ session, initialSnapshot, revision, getSnapshot, isCurrent, clipboardWriter, close, showDiagnostics = false }: {
  session: object
  initialSnapshot: ExportSnapshot
  revision: number
  getSnapshot: () => ExportSnapshot
  isCurrent: () => boolean
  clipboardWriter: ClipboardWriter
  close: () => void
  showDiagnostics?: boolean
}) {
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const initialFocus = useRef<HTMLButtonElement>(null)
  const preview = useRef<HTMLTextAreaElement>(null)
  const composing = useRef(false)
  const ioGeneration = useRef(0)
  const [state, setState] = useState<ExportState>({ format: 'toml', phase: 'generating' })
  const [controller] = useState(() => createExportSession(session, isCurrent, setState))
  const [basename, setBasename] = useState(() => initialExportBasename(initialSnapshot.layout.metadata.name))
  const [operationStatus, setOperationStatus] = useState('')
  const [copying, setCopying] = useState(false)

  useEffect(() => {
    controller.activate()
    if (!dialog.current?.open) dialog.current?.showModal()
    initialFocus.current?.focus()
    controller.generate('toml', initialSnapshot)
    return () => { controller.close() }
  }, [controller, initialSnapshot])

  useEffect(() => {
    const candidate = controller.getState().candidate
    if (candidate && candidate.revision !== revision) {
      controller.invalidateDocument()
    }
  }, [controller, revision])

  const cancel = () => {
    ioGeneration.current++
    controller.close()
    close()
  }
  const changeFormat = (format: ExportFormat) => {
    ioGeneration.current++
    setOperationStatus('')
    setCopying(false)
    controller.generate(format, getSnapshot())
  }
  const regenerate = () => {
    ioGeneration.current++
    setOperationStatus('')
    setCopying(false)
    controller.generate(state.format, getSnapshot())
  }
  const candidate = state.candidate
  const counts = issueCounts(candidate?.issues ?? [])
  const filename = exportFilename(basename, state.format)
  const outputReady = candidate !== undefined && controller.output(revision, candidate.generation) !== undefined

  const copy = () => {
    if (!candidate) return
    const output = controller.output(revision, candidate.generation)
    if (!output) return
    const operation = ++ioGeneration.current
    setOperationStatus('Copying…')
    setCopying(true)
    void clipboardWriter.write(output.text).then(result => {
      if (operation !== ioGeneration.current || !isCurrent()
        || !controller.output(revision, output.generation)) return
      setCopying(false)
      setOperationStatus(result === 'success' ? 'Copied to the OS clipboard.'
        : result === 'busy' ? 'Another copy is still in progress. Try again after it finishes.'
          : result === 'unavailable' ? 'Clipboard writing is unavailable in this browser context. Select the output and copy it manually.'
            : 'Clipboard writing failed. The output and Download remain available; you can retry or copy manually.')
    })
  }
  const download = () => {
    if (!candidate) return
    const output = controller.output(revision, candidate.generation)
    if (!output) return
    const result = downloadExportText(output.text, filename.filename, output.format)
    setOperationStatus(result.ok ? `Download started: ${filename.filename}`
      : `Download could not start: ${result.message}`)
  }
  const selectOutput = () => {
    preview.current?.focus()
    preview.current?.select()
    setOperationStatus('Output selected. Use Ctrl/Cmd+C or the operating system menu to copy it.')
  }

  return <dialog ref={dialog} className="document-dialog export-dialog" aria-labelledby={id + '-title'}
    aria-describedby={id + '-scope'} onCancel={event => event.preventDefault()}
    onCompositionStart={() => { composing.current = true }} onCompositionEnd={() => { composing.current = false }}
    onKeyDownCapture={event => {
      event.stopPropagation()
      if (event.key === 'Tab' && !event.nativeEvent.isComposing) {
        const elements = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]'))
        const first = elements[0]
        const last = elements[elements.length - 1]
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        if (!composing.current && !event.nativeEvent.isComposing && event.keyCode !== 229) cancel()
      }
    }} onPointerDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()}>
    <header><h2 id={id + '-title'}>Export layout</h2>
      <button ref={initialFocus} type="button" aria-label="Close export dialog" onClick={cancel}>Close</button></header>
    <div className="document-dialog-body">
      <p id={id + '-scope'}>Exports the whole committed document. The current layout, history, selection, and internal clipboard are not changed.</p>
      <p>TOML is the format for continuing work, but does not preserve comments or original formatting. KLE JSON is for KLE compatibility and cannot retain every indiviJewel feature.</p>
      <label className="inspector-field"><span>Output format</span><select value={state.format}
        onChange={event => changeFormat(event.target.value as ExportFormat)}>
        <option value="toml">TOML — continue editing later</option>
        <option value="kle">KLE JSON — KLE-compatible exchange</option>
      </select></label>

      {state.phase === 'generating' && <p role="status">Generating {formatLabel(state.format)}…</p>}
      {state.phase === 'stale' && <section className="io-export-state" aria-label="Export availability">
        <strong>Regeneration required</strong><p>The committed document was updated. Generate a new output candidate before copying or downloading.</p>
        <button type="button" onClick={regenerate}>Regenerate latest document</button>
      </section>}
      {state.operationError && <section className="io-export-state" aria-label="Export availability">
        <strong>Export failed</strong><p role="alert">{state.operationError}</p>
        <button type="button" onClick={regenerate}>Try generation again</button>
      </section>}

      {candidate && state.phase === 'result' && <>
        <section className="io-summary" aria-label="Export candidate summary">
          <h3>{candidate.ok ? 'Output ready' : 'Output blocked'} · {formatLabel(candidate.format)}</h3>
          <p>{candidate.layout.keys.length} keys · {candidate.layout.groups.length} groups · {candidate.layout.tags.length} tags · {candidate.issues.length} issues</p>
          <dl><div><dt>name</dt><dd>{candidate.layout.metadata.name || 'Empty / not specified'}</dd></div>
            <div><dt>loss confirmation</dt><dd>{candidate.lossIssues.length === 0 ? 'Not required' : `${candidate.lossIssues.length} output-specific warnings`}</dd></div></dl>
          {showDiagnostics && <p>Showcase diagnostics · candidate generation {candidate.generation} · committed revision {candidate.revision} · loss count {candidate.lossIssues.length}</p>}
        </section>
        <section className="io-export-state" aria-label="Export availability">
          <strong>{candidate.ok ? candidate.lossIssues.length > 0 && !candidate.acknowledged ? 'Review required before app actions' : 'Copy and Download available' : 'Copy and Download unavailable'}</strong>
          <p>{candidate.ok ? `${counts.warnings} warnings · ${counts.infos} info` : `${counts.errors} errors prevent output. No text is available for Copy or Download.`}</p>
        </section>
        {candidate.lossIssues.length > 0 && <section className="io-loss-confirmation" aria-label="KLE information loss confirmation">
          <h3>KLE information loss</h3>
          <p>{candidate.lossIssues.length} output-specific warnings in the issue list below describe information or compatibility data that this candidate does not retain.</p>
          {candidate.ok && <label><input type="checkbox" checked={candidate.acknowledged}
            onChange={event => controller.acknowledge(event.target.checked)} /> I confirm that the information listed above will not be retained in this output.</label>}
        </section>}
        <IssueList issues={candidate.issues} label="Export issues" />
        {candidate.ok && candidate.text !== undefined && <>
          <label className="inspector-field io-export-filename"><span>Filename basename</span>
            <input value={basename} onChange={event => setBasename(event.target.value)} /></label>
          <p>Final filename: <code>{filename.filename}</code>{filename.changed ? ' · unusable characters or name were replaced for Download only' : ''}</p>
          <label className="inspector-field"><span>Read-only generated output</span><textarea ref={preview} readOnly rows={12}
            spellCheck={false} value={candidate.text} /></label>
        </>}
        {!candidate.ok && <div className="document-dialog-actions io-error-actions">
          <button type="button" onClick={cancel}>Return to editor and fix</button>
          {candidate.format === 'kle' && <button type="button" onClick={() => changeFormat('toml')}>Switch to TOML</button>}
        </div>}
      </>}
    </div>
    <footer><p className="io-export-notice">The output uses the committed document snapshot. Export does not mark the document as saved or create a complete backup of temporary UI state.</p>
      <p role="status" className="io-notification">{operationStatus}</p>
      <div className="document-dialog-actions">
        <button type="button" onClick={selectOutput} disabled={!candidate?.ok || candidate.text === undefined}>Select output</button>
        <button type="button" onClick={copy} disabled={!outputReady || copying}>{copying ? 'Copying…' : 'Copy'}</button>
        <button type="button" onClick={download} disabled={!outputReady}>Download</button>
        <button type="button" onClick={cancel}>Close</button>
      </div></footer>
  </dialog>
}
