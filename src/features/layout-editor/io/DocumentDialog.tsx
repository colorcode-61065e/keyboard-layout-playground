import { useEffect, useId, useRef, useState, type SyntheticEvent } from 'react'
import { createDefaultLayout } from '../../../core/model/defaults'
import type { KeyboardLayout } from '../../../core/model/layout'
import { createImportSession, issueCounts } from './importSession'
import type { ImportFormat, ImportInput, ImportSample, ImportState } from './importSession'
import { Phrases } from '../../../shared/ui/Phrases'
import { wholeText } from '../../../shared/ui/wholeText'
import { DialogHeader } from './DialogHeader'
import { isDialogDismissal } from './dialogDismissal'
import { IssueList } from './IssueList'
import './io.css'
import { useTranslation } from 'react-i18next'
import { UiMessage } from '../feedback/UiMessage'
import { itemCountText } from '../../../shared/i18n/itemCount'
import { ChoiceGroup } from '../../../shared/ui/ChoiceGroup'
import type { UiMessageDescriptor } from '../feedback/uiMessageDescriptor'

export const REPLACEMENT_NOTICE = 'This replaces the current layout and operation history. You cannot undo this operation.'

export function ImportSummary({ layout, format }: { layout: KeyboardLayout; format: ImportFormat }) {
  const { t } = useTranslation()
  const metadataLabels = { name: t('document.dialog.metadataName'), author: t('document.dialog.metadataAuthor'), description: t('document.dialog.metadataDescription') }
  return <section className="io-summary" aria-label={t('document.dialog.importSummary')}>
    <h3>{t('document.dialog.readyImport', { format: format === 'toml' ? 'KLP TOML' : 'KLE JSON' })}</h3>
    <p>{itemCountText(t, layout.keys.length, layout.parts.length)} · {t('common.groupCount', { count: layout.groups.length })} · {t('common.tagCount', { count: layout.tags.length })}</p>
    <dl>{(['name', 'author', 'description'] as const).map(field => <div key={field}>
      <dt>{metadataLabels[field]}</dt><dd>{layout.metadata[field] === undefined || layout.metadata[field] === '' ? t('document.dialog.emptyValue') : layout.metadata[field]}</dd>
    </div>)}</dl>
  </section>
}

export function DocumentDialog({ kind, session, isCurrent, replace, close, back, samples = [], initialInput }: {
  kind: 'new' | 'import'; session: object; isCurrent: () => boolean
  replace: (layout: KeyboardLayout) => boolean; close: () => void; samples?: readonly ImportSample[]
  initialInput?: ImportInput
  /** Closes the dialog and goes back to the menu it was opened from. */
  back?: () => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const initialFocus = useRef<HTMLButtonElement>(null)
  const composing = useRef(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const results = useRef<HTMLDivElement>(null)
  const issues = useRef<HTMLElement>(null)
  const applied = useRef(false)
  const [state, setState] = useState<ImportState>({ format: 'toml', text: '', phase: 'editing' })
  /** Room kept for the results while typing hides them, so that the dialog does not shrink and grow at every pause. */
  const [resultsHeight, setResultsHeight] = useState(0)
  const [applyMessage, setApplyMessage] = useState<UiMessageDescriptor>()
  const [controller] = useState(() => createImportSession(session, isCurrent, setState))
  useEffect(() => {
    controller.activate()
    if (kind === 'import' && initialInput) {
      controller.edit(initialInput.format, initialInput.text)
      controller.validate()
    }
    if (!dialog.current?.open) dialog.current?.showModal()
    initialFocus.current?.focus()
    return () => { controller.close() }
  }, [controller, initialInput, kind])
  const leave = (next: () => void) => { controller.close(); next() }
  const cancel = () => leave(close)
  const confirmText = t(kind === 'new' ? 'document.dialog.replaceEmpty' : 'document.dialog.replaceImport')
  const dismiss = (event: SyntheticEvent) => { if (isDialogDismissal(event)) leave(back ?? close) }
  const confirm = () => {
    if (applied.current || !isCurrent()) return
    const layout = kind === 'new' ? createDefaultLayout({ name: '' }) : controller.take()
    if (!layout) return
    applied.current = true
    if (replace(layout)) { controller.close(); close() }
    else setApplyMessage({ code: 'import-apply-failed', kind: 'alert' })
  }
  const counts = issueCounts(state.result?.issues ?? [])
  const blank = state.text.trim() === ''
  const message = state.operationError ?? applyMessage
  const status = state.phase === 'reading' ? t('document.dialog.reading') : state.phase === 'validating' ? t('document.dialog.validating')
    : state.result?.ok ? t('document.dialog.validated', { warnings: counts.warnings, infos: counts.infos })
      : state.result ? t('document.dialog.failed') : t(blank ? 'document.dialog.inputMissing' : 'document.dialog.validationPending')
  return <dialog ref={dialog} className={kind === 'import' ? 'document-dialog import-dialog' : 'document-dialog'} aria-labelledby={id + '-title'}
    aria-describedby={id + '-notice'} onCancel={dismiss} onClose={dismiss}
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
    <DialogHeader titleId={id + '-title'} title={t(kind === 'new' ? 'document.dialog.newTitle' : 'document.dialog.importTitle')}
      backLabel={t('common.actions.backToMenu')} onBack={back && (() => leave(back))}
      closeLabel={t('document.dialog.closeAria')} closeRef={initialFocus} onClose={cancel} />
    <div className="document-dialog-body">
      {kind === 'import' && <>
        <ChoiceGroup variant="segment" label={t('document.dialog.inputFormat')} value={state.format}
          options={[{ value: 'toml', label: 'KLP TOML' }, { value: 'kle', label: t('document.dialog.kleStandard') }]}
          onChange={format => controller.changeFormat(format as ImportFormat)} />
        {samples.length > 0 && <label className="inspector-field"><span>{t('document.dialog.sampleLabel')}</span>
          <select defaultValue="" onChange={event => {
            const sample = samples[Number(event.target.value)]
            if (sample) { controller.edit(sample.format, sample.text); controller.validate() }
            event.target.value = ''
          }}><option value="" disabled>{t('document.dialog.sampleChoose')}</option>{samples.map((sample, index) =>
            <option key={index} value={index}>{sample.name}</option>)}</select></label>}
        {/* The browser's own field says "no file chosen" once its value is cleared, which choosing the same file again needs. */}
        <div className="io-file"><button type="button" aria-describedby={state.fileName ? id + '-file' : undefined}
          onClick={() => fileInput.current?.click()}>{t('document.dialog.chooseFile')}</button>
          {state.fileName && <span id={id + '-file'} className="io-file-name">{state.fileName}</span>}
          <input ref={fileInput} type="file" hidden
          accept={state.format === 'toml' ? '.klp.toml,.toml,text/plain' : '.json,application/json'} onChange={event => {
            const file = event.currentTarget.files?.[0]
            event.currentTarget.value = ''
            if (file) void controller.read(file)
          }} /></div>
        <label className="inspector-field"><span>{t('document.dialog.layoutText')}</span><textarea rows={9} spellCheck={false} value={state.text}
          aria-invalid={state.result?.ok === false || undefined} onCompositionStart={() => controller.setComposing(true)} onCompositionEnd={() => controller.setComposing(false)}
          onChange={event => {
            if (state.result) setResultsHeight(results.current?.offsetHeight ?? 0)
            controller.type(event.target.value)
          }} /></label>
        <div ref={results} style={state.result || blank ? undefined : { minHeight: resultsHeight }}>
          {state.result?.ok && <ImportSummary layout={state.result.layout} format={state.format} />}
          {state.result && <IssueList ref={issues} issues={state.result.issues} />}
        </div>
      </>}
      {kind === 'new' && <p>{t('document.dialog.newDescription')}</p>}
    </div>
    <footer><p id={id + '-notice'} className="io-replacement-notice">{t('document.dialog.replacementNotice')}</p>
      {/* Next to the button it enables, in sight however far the body is scrolled. */}
      {kind === 'import' && <><div className="io-footer-state">
        <p role="status" id={id + '-status'} className="io-footer-status" data-failed={state.result?.ok === false || undefined}>{message ? '' : status}</p>
        {/* On a phone the list is below the visible part of the body. It is never scrolled to unasked: that would move the text being typed. */}
        {state.result?.ok === false && !message && <button type="button" className="io-footer-link" aria-describedby={id + '-status'} onClick={() => {
          issues.current?.focus({ preventScroll: true })
          issues.current?.scrollIntoView({ block: 'start' })
        }}>{t('document.dialog.showIssues')}</button>}</div>
        <UiMessage message={message} className="io-notification" /></>}
      <div className="document-dialog-actions"><button type="button" onClick={cancel}>{t('common.actions.cancel')}</button><button type="button" className="io-confirm" aria-label={wholeText(confirmText)}
      disabled={kind === 'import' && !controller.canApply()} onClick={confirm}>
      <Phrases text={confirmText} /></button></div></footer>
  </dialog>
}
