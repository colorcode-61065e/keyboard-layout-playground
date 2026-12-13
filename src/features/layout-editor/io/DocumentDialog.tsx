import { useEffect, useId, useRef, useState } from 'react'
import { createDefaultLayout } from '../../../core/model/defaults'
import type { KeyboardLayout } from '../../../core/model/layout'
import { createImportSession, issueCounts } from './importSession'
import type { ImportFormat, ImportInput, ImportSample, ImportState } from './importSession'
import { IssueList } from './IssueList'
import './io.css'
import { useTranslation } from 'react-i18next'
import { UiMessage } from '../feedback/UiMessage'
import { ChoiceGroup } from '../../../shared/ui/ChoiceGroup'
import type { UiMessageDescriptor } from '../feedback/uiMessageDescriptor'

export const REPLACEMENT_NOTICE = 'This replaces the current layout and operation history. You cannot undo this operation.'

export function ImportSummary({ layout, format }: { layout: KeyboardLayout; format: ImportFormat }) {
  const { t } = useTranslation()
  const metadataLabels = { name: t('document.dialog.metadataName'), author: t('document.dialog.metadataAuthor'), description: t('document.dialog.metadataDescription') }
  return <section className="io-summary" aria-label={t('document.dialog.importSummary')}>
    <h3>{t('document.dialog.readyImport', { format: format === 'toml' ? 'KLP TOML' : 'KLE JSON' })}</h3>
    <p>{t('common.keyCount', { count: layout.keys.length })} · {t('common.groupCount', { count: layout.groups.length })} · {t('common.tagCount', { count: layout.tags.length })}</p>
    <dl>{(['name', 'author', 'description'] as const).map(field => <div key={field}>
      <dt>{metadataLabels[field]}</dt><dd>{layout.metadata[field] === undefined || layout.metadata[field] === '' ? t('document.dialog.emptyValue') : layout.metadata[field]}</dd>
    </div>)}</dl>
  </section>
}

export function DocumentDialog({ kind, session, isCurrent, replace, close, samples = [], initialInput }: {
  kind: 'new' | 'import'; session: object; isCurrent: () => boolean
  replace: (layout: KeyboardLayout) => boolean; close: () => void; samples?: readonly ImportSample[]
  initialInput?: ImportInput
}) {
  const { t } = useTranslation()
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const initialFocus = useRef<HTMLButtonElement>(null)
  const composing = useRef(false)
  const applied = useRef(false)
  const [state, setState] = useState<ImportState>({ format: 'toml', text: '', phase: 'editing' })
  const [applyMessage, setApplyMessage] = useState<UiMessageDescriptor>()
  const [controller] = useState(() => createImportSession(session, isCurrent, setState))
  useEffect(() => {
    controller.activate()
    if (kind === 'import' && initialInput) {
      controller.edit(initialInput.format, initialInput.text, initialInput.source)
      controller.validate()
    }
    if (!dialog.current?.open) dialog.current?.showModal()
    initialFocus.current?.focus()
    return () => { controller.close() }
  }, [controller, initialInput, kind])
  const cancel = () => { controller.close(); close() }
  const confirm = () => {
    if (applied.current || !isCurrent()) return
    const layout = kind === 'new' ? createDefaultLayout({ name: '' }) : controller.take()
    if (!layout) return
    applied.current = true
    if (replace(layout)) { controller.close(); close() }
    else setApplyMessage({ code: 'import-apply-failed', kind: 'alert' })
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
    <header><h2 id={id + '-title'}>{t(kind === 'new' ? 'document.dialog.newTitle' : 'document.dialog.importTitle')}</h2>
      <button ref={initialFocus} type="button" aria-label={t('document.dialog.closeAria')} onClick={cancel}>{t('common.actions.close')}</button></header>
    <div className="document-dialog-body">
      {kind === 'import' && <>
        <ChoiceGroup variant="segment" label={t('document.dialog.inputFormat')} value={state.format}
          options={[{ value: 'toml', label: 'KLP TOML' }, { value: 'kle', label: t('document.dialog.kleStandard') }]}
          onChange={format => controller.edit(format as ImportFormat, state.text, state.source)} />
        {samples.length > 0 && <label className="inspector-field"><span>{t('document.dialog.sampleLabel')}</span>
          <select defaultValue="" onChange={event => {
            const sample = samples[Number(event.target.value)]
            if (sample) controller.edit(sample.format, sample.text, `Sample: ${sample.name}`)
            event.target.value = ''
          }}><option value="" disabled>{t('document.dialog.sampleChoose')}</option>{samples.map((sample, index) =>
            <option key={index} value={index}>{sample.name}</option>)}</select></label>}
        <label className="io-file"><span>{t('document.dialog.fileLabel')}</span><input type="file"
          accept={state.format === 'toml' ? '.klp.toml,.toml,text/plain' : '.json,application/json'} onChange={event => {
            const file = event.currentTarget.files?.[0]
            event.currentTarget.value = ''
            if (file) void controller.read(file)
          }} /></label>
        <p>{t('document.dialog.source', { source: state.source ?? t('document.dialog.textInput'), format: state.format === 'toml' ? 'KLP TOML' : 'KLE JSON' })}</p>
        <label className="inspector-field"><span>{t('document.dialog.layoutText')}</span><textarea rows={9} spellCheck={false} value={state.text}
          aria-invalid={state.result?.ok === false || undefined} onChange={event => controller.edit(state.format, event.target.value, undefined)} /></label>
        <button type="button" disabled={state.phase === 'reading' || state.phase === 'validating'} onClick={controller.validate}>{t('document.dialog.validate')}</button>
        <p role="status">{state.phase === 'reading' ? t('document.dialog.reading') : state.phase === 'validating' ? t('document.dialog.validating')
          : state.result?.ok ? t('document.dialog.validated', { warnings: counts.warnings, infos: counts.infos })
            : state.result ? t('document.dialog.failed') : t('document.dialog.validateLatest')}</p>
        <UiMessage message={state.operationError ?? applyMessage} className="io-notification" />
        {state.result?.ok && <ImportSummary layout={state.result.layout} format={state.format} />}
        {state.result && <IssueList issues={state.result.issues} />}
      </>}
      {kind === 'new' && <p>{t('document.dialog.newDescription')}</p>}
    </div>
    <footer><p id={id + '-notice'} className="io-replacement-notice">{t('document.dialog.replacementNotice')}</p>
      <div className="document-dialog-actions"><button type="button" onClick={cancel}>{t('common.actions.cancel')}</button><button type="button" className="io-confirm"
      disabled={kind === 'import' && !controller.canApply()} onClick={confirm}>
      {t(kind === 'new' ? 'document.dialog.replaceEmpty' : 'document.dialog.replaceImport')}</button></div></footer>
  </dialog>
}
