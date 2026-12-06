import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import type { LegendFontRenderSpec } from '../../../core/rendering/types'
import { createInitialImageExportSettings, DEFAULT_PNG_RESOLUTION, imageUsesLegendFont,
  metadataTextForImage, PNG_RESOLUTIONS } from '../../../core/rendering/imageExport'
import type { ImageExportSettings, PngResolution } from '../../../core/rendering/imageExport'
import { legendFontRenderSpec } from '../../../shared/legend-fonts/registry'
import type { LegendFontPreset } from '../../../shared/legend-fonts/registry'
import { createClipboardWriter, downloadExportBlob, downloadExportText } from './browserIo'
import { createExportSession, exportFilename, initialExportBasename } from './exportSession'
import type { ExportSnapshot, ExportState, OutputFormat } from './exportSession'
import { createImageExportSession } from './imageExportSession'
import type { ImageExportRequest, ImageExportState, ImageProductFormat } from './imageExportSession'
import { issueCounts } from './importSession'
import { IssueList } from './IssueList'
import { generateSvgImage } from './svgImageExport'
import { generatePngImage } from './pngImageExport'
import { legendFontDisplayName } from '../../../shared/i18n/legendFontDisplayName'
import { StudioIcon } from '../../../shared/ui/StudioIcon'
import { UiMessage } from '../feedback/UiMessage'
import type { UiMessageDescriptor } from '../feedback/uiMessageDescriptor'

export type ClipboardWriter = ReturnType<typeof createClipboardWriter>

function formatLabel(format: OutputFormat, t: TFunction) {
  return format === 'toml' ? t('document.dialog.tomlOption')
    : format === 'kle' ? t('document.dialog.kleOption')
      : format === 'svg' ? 'SVG image · editable text' : 'PNG image'
}

function isImageFormat(format: OutputFormat): format is ImageProductFormat {
  return format === 'svg' || format === 'png'
}

function parsePadding(value: string): number | undefined {
  if (value.trim() === '') return undefined
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined
}

export function ExportDialog({ session, initialSnapshot, revision, getSnapshot, isCurrent, clipboardWriter, close,
  exportLegendFont, exportFontPreset, showDiagnostics = false }: {
  session: object
  initialSnapshot: ExportSnapshot
  revision: number
  getSnapshot: () => ExportSnapshot
  isCurrent: () => boolean
  clipboardWriter: ClipboardWriter
  close: () => void
  exportLegendFont: LegendFontRenderSpec
  exportFontPreset: LegendFontPreset
  showDiagnostics?: boolean
}) {
  const { t } = useTranslation()
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const initialFocus = useRef<HTMLButtonElement>(null)
  const narrowInitialFocus = useRef<HTMLHeadingElement>(null)
  const preview = useRef<HTMLTextAreaElement>(null)
  const details = useRef<HTMLDetailsElement>(null)
  const composing = useRef(false)
  const ioGeneration = useRef(0)
  const fontId = useRef(exportFontPreset.id)
  const [format, setFormat] = useState<OutputFormat>('toml')
  const [formatInfoOpen, setFormatInfoOpen] = useState(false)
  const [textState, setTextState] = useState<ExportState>({ format: 'toml', phase: 'generating' })
  const [controller] = useState(() => createExportSession(session, isCurrent, setTextState))
  const [imageState, setImageState] = useState<ImageExportState>({ phase: 'idle', generation: 0 })
  const [imageController] = useState(() => createImageExportSession(session, isCurrent, setImageState,
    (layout, request, signal) => request.format === 'svg'
      ? generateSvgImage(layout, request.settings, request.font, { signal })
      : generatePngImage(layout, request.settings, request.fontPreset,
        request.resolution ?? DEFAULT_PNG_RESOLUTION, { signal }),
    result => URL.revokeObjectURL(result.previewUrl)))
  const [imageSettings, setImageSettings] = useState<ImageExportSettings>(() => createInitialImageExportSettings(initialSnapshot.layout))
  const [pngResolution, setPngResolution] = useState<PngResolution>(DEFAULT_PNG_RESOLUTION)
  const [paddingDraft, setPaddingDraft] = useState(String(imageSettings.padding))
  const [basename, setBasename] = useState(() => initialExportBasename(initialSnapshot.layout.metadata.name))
  const [operationStatus, setOperationStatus] = useState<UiMessageDescriptor>()
  const [copying, setCopying] = useState(false)

  const imageRequest = (imageFormat: ImageProductFormat, settings = imageSettings): ImageExportRequest => ({
    format: imageFormat,
    settings,
    font: imageFormat === 'svg' ? exportLegendFont : legendFontRenderSpec(exportFontPreset),
    fontPreset: exportFontPreset,
    ...(imageFormat === 'png' ? { resolution: pngResolution } : {}),
  })

  useEffect(() => {
    controller.activate()
    imageController.activate()
    if (!dialog.current?.open) dialog.current?.showModal()
    if (window.matchMedia?.('(max-width: 600px)').matches) narrowInitialFocus.current?.focus({ preventScroll: true })
    else initialFocus.current?.focus()
    controller.generate('toml', initialSnapshot)
    return () => { controller.close(); imageController.close() }
  }, [controller, imageController, initialSnapshot])

  useEffect(() => {
    const candidate = controller.getState().candidate
    if (candidate && candidate.revision !== revision) controller.invalidateDocument()
    const imageCandidate = imageController.getState().candidate
    if (imageCandidate && imageCandidate.revision !== revision) imageController.invalidate()
  }, [controller, imageController, revision])

  useEffect(() => {
    if (fontId.current === exportFontPreset.id) return
    fontId.current = exportFontPreset.id
    if (imageUsesLegendFont(getSnapshot().layout, imageSettings)) imageController.invalidate()
  }, [exportFontPreset.id, getSnapshot, imageController, imageSettings])

  const cancel = () => {
    ioGeneration.current++
    controller.close()
    imageController.close()
    close()
  }
  const generateImage = () => {
    if (!isImageFormat(format)) return
    const padding = parsePadding(paddingDraft)
    if (padding === undefined) { imageController.invalidate(); return }
    const next = { ...imageSettings, padding }
    setImageSettings(next)
    setOperationStatus(undefined)
    imageController.generate(getSnapshot(), imageRequest(format, next))
  }
  const changeFormat = (next: OutputFormat) => {
    ioGeneration.current++
    setOperationStatus(undefined)
    setCopying(false)
    if (isImageFormat(format)) imageController.invalidate()
    setFormat(next)
    if (isImageFormat(next)) {
      const padding = parsePadding(paddingDraft)
      if (padding !== undefined) {
        const settings = { ...imageSettings, padding }
        setImageSettings(settings)
        imageController.generate(getSnapshot(), imageRequest(next, settings))
      }
    } else controller.generate(next, getSnapshot())
  }
  const regenerate = () => {
    ioGeneration.current++
    setOperationStatus(undefined)
    setCopying(false)
    if (isImageFormat(format)) generateImage()
    else controller.generate(format, getSnapshot())
  }
  const updateImageSettings = (next: ImageExportSettings) => {
    setImageSettings(next)
    imageController.invalidate()
    setOperationStatus(undefined)
  }
  const candidate = isImageFormat(format) ? undefined : textState.candidate
  const imageCandidate = imageState.candidate
  const counts = issueCounts(candidate?.issues ?? [])
  const filename = exportFilename(basename, format)
  const textOutputReady = candidate !== undefined && controller.output(revision, candidate.generation) !== undefined
  const currentImageRequest = isImageFormat(format) ? imageRequest(format) : undefined
  const imageOutput = currentImageRequest
    ? imageController.output(revision, currentImageRequest, imageCandidate?.generation) : undefined
  const outputReady = isImageFormat(format) ? imageOutput !== undefined : textOutputReady
  const paddingValid = parsePadding(paddingDraft) !== undefined

  const copy = () => {
    if (isImageFormat(format) || !candidate) return
    const output = controller.output(revision, candidate.generation)
    if (!output) return
    const operation = ++ioGeneration.current
    setOperationStatus({ code: 'clipboard-copying', kind: 'status' })
    setCopying(true)
    void clipboardWriter.write(output.text).then(result => {
      if (operation !== ioGeneration.current || !isCurrent()
        || !controller.output(revision, output.generation)) return
      setCopying(false)
      setOperationStatus({ code: result.status === 'success' ? 'clipboard-success'
        : result.status === 'busy' ? 'clipboard-busy'
          : result.status === 'unavailable' ? 'clipboard-unavailable' : 'clipboard-failed',
      kind: result.status === 'success' ? 'status' : 'alert', ...(result.detail ? { detail: result.detail } : {}) })
    })
  }
  const download = () => {
    if (isImageFormat(format)) {
      const request = imageRequest(format)
      const output = imageController.output(revision, request, imageCandidate?.generation)
      if (!output) return
      const result = downloadExportBlob(output.blob, filename.filename)
      setOperationStatus(result.ok
        ? { code: 'download-started', kind: 'status', values: { format: format.toUpperCase(), filename: filename.filename } }
        : { code: 'download-failed', kind: 'alert', detail: result.message })
      return
    }
    if (!candidate) return
    const output = controller.output(revision, candidate.generation)
    if (!output) return
    const result = downloadExportText(output.text, filename.filename, output.format)
    setOperationStatus(result.ok
      ? { code: 'download-started', kind: 'status', values: { format: output.format === 'kle' ? 'KLE JSON' : 'KLP TOML', filename: filename.filename } }
      : { code: 'download-failed', kind: 'alert', detail: result.message })
  }
  const selectOutput = () => {
    if (isImageFormat(format)) return
    preview.current?.focus()
    preview.current?.select()
    setOperationStatus({ code: 'output-selected', kind: 'status' })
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
    <header><h2 ref={narrowInitialFocus} tabIndex={-1} id={id + '-title'}>{t('document.dialog.exportTitle')}</h2>
      <button ref={initialFocus} type="button" aria-label={t('document.dialog.closeExportAria')} onClick={cancel}>{t('common.actions.close')}</button></header>
    <div className="document-dialog-body">
      <span className="visually-hidden" id={id + '-scope'}>{t('document.dialog.exportScope')}</span>
      <div className="inspector-field export-format-field"><div className="export-format-heading">
        <label htmlFor={id + '-format'}>{t('document.dialog.outputFormat')}</label>
        <button type="button" className="export-format-info-trigger" aria-label={t('document.dialog.formatInfoLabel')}
          aria-expanded={formatInfoOpen} aria-controls={id + '-format-info'} onClick={() => setFormatInfoOpen(value => !value)}>
          <StudioIcon name="info" /></button></div><select id={id + '-format'} value={format}
        onChange={event => changeFormat(event.target.value as OutputFormat)}>
        <option value="toml">{t('document.dialog.tomlOption')}</option>
        <option value="kle">{t('document.dialog.kleOption')}</option>
        <option value="svg">{t('imageExport.format')}</option>
        <option value="png">{t('imageExport.formatPng')}</option>
      </select></div>
      <section id={id + '-format-info'} className="export-format-info" aria-label={t('document.dialog.formatInfoLabel')} hidden={!formatInfoOpen}>
        <dl>{(['toml', 'kle', 'svg', 'png'] as const).map(item => <div key={item}>
          <dt>{item === 'kle' ? 'KLE JSON' : item === 'toml' ? 'KLP TOML' : item.toUpperCase()}</dt><dd>{t(`document.dialog.formatInfo.${item}`)}</dd>
        </div>)}</dl>
      </section>

      {isImageFormat(format) ? <>
        <section className="image-export-settings" aria-label={t('imageExport.aria.settings')}>
          <h3>{t('imageExport.settings', { format: format.toUpperCase() })}</h3>
          <label className="inspector-field"><span>{t('imageExport.padding')}</span><input type="text" inputMode="decimal"
            value={paddingDraft} aria-invalid={!paddingValid} onChange={event => {
              setPaddingDraft(event.target.value)
              imageController.invalidate()
              setOperationStatus(undefined)
            }} /></label>
          <p className="image-export-help">{t('imageExport.paddingHelp')}</p>
          {!paddingValid && <p role="alert" className="inspector-field-error">{t('imageExport.invalidDraft')}</p>}
          <label className="inspector-field"><span>{t('imageExport.background')}</span><select value={imageSettings.background}
            onChange={event => updateImageSettings({ ...imageSettings, background: event.target.value as ImageExportSettings['background'] })}>
            <option value="document">{t('imageExport.backgroundDocument')}</option>
            <option value="transparent">{t('imageExport.backgroundTransparent')}</option>
          </select></label>
          <label className="image-export-checkbox"><input type="checkbox" checked={imageSettings.showGroups}
            onChange={event => updateImageSettings({ ...imageSettings, showGroups: event.target.checked })} /> {t('imageExport.groups')}</label>
          <label className="image-export-checkbox"><input type="checkbox" checked={imageSettings.showLegends}
            onChange={event => updateImageSettings({ ...imageSettings, showLegends: event.target.checked })} /> {t('imageExport.legends')}</label>
          <label className="image-export-checkbox"><input type="checkbox" checked={imageSettings.showTitleInImage}
            onChange={event => updateImageSettings({ ...imageSettings, showTitleInImage: event.target.checked })} /> {t('imageExport.showTitle')}</label>
          {imageSettings.showTitleInImage
            && !metadataTextForImage(getSnapshot().layout.metadata.name, true)
            && <p className="image-export-help">{t('imageExport.titleMissing')}</p>}
          <label className="image-export-checkbox"><input type="checkbox" checked={imageSettings.showAuthorInImage}
            onChange={event => updateImageSettings({ ...imageSettings, showAuthorInImage: event.target.checked })} /> {t('imageExport.showAuthor')}</label>
          {imageSettings.showAuthorInImage
            && !metadataTextForImage(getSnapshot().layout.metadata.author, true)
            && <p className="image-export-help">{t('imageExport.authorMissing')}</p>}
          <p className="image-export-help">{t('imageExport.metadataHelp')}</p>
          <p>{t('imageExport.groupStrength', { strength: Math.round(imageSettings.groupOpacity * 100) })}</p>
          <p>{t('imageExport.font', { preset: exportFontPreset.label, font: legendFontDisplayName(exportFontPreset.id, t) })}</p>
          {format === 'png' && <>
            <label className="inspector-field"><span>{t('imageExport.resolution')}</span><select value={pngResolution}
              onChange={event => {
                setPngResolution(Number(event.target.value) as PngResolution)
                imageController.invalidate()
                setOperationStatus(undefined)
              }}>
              {PNG_RESOLUTIONS.map(resolution => <option key={resolution} value={resolution}>
                {resolution === DEFAULT_PNG_RESOLUTION
                  ? t('imageExport.resolutionStandard', { resolution })
                  : t('imageExport.resolutionValue', { resolution })}
              </option>)}
            </select></label>
            <p className="image-export-help image-export-limit-warning">{t('imageExport.pngLimit')}</p>
            <p className="image-export-help">{t('imageExport.backgroundSettingsHelp')}</p>
          </>}
          <button type="button" disabled={!paddingValid || imageState.phase === 'generating'} onClick={generateImage}>
            {imageState.phase === 'idle'
              ? t('imageExport.generate', { format: format.toUpperCase() })
              : t('imageExport.regenerate', { format: format.toUpperCase() })}</button>
        </section>
        {imageState.phase === 'idle' && format === 'png' && <p>{t('imageExport.dimensionsPending')}</p>}
        {imageState.phase === 'generating' && <p role="status">{t('imageExport.generating', { format: format.toUpperCase() })}</p>}
        {imageState.phase === 'stale' && <section className="io-export-state" aria-label={t('imageExport.aria.availability')}>
          <strong>{t('imageExport.staleTitle')}</strong><p>{t('imageExport.stale')}</p></section>}
        {imageState.phase === 'failure' && <section className="io-export-state" aria-label={t('imageExport.aria.availability')}>
          <strong>{t('imageExport.failed', { format: format.toUpperCase() })}</strong><IssueList issues={imageState.issues ?? []} kind="export" />
          <button type="button" disabled={!paddingValid} onClick={generateImage}>{t('imageExport.regenerate', { format: format.toUpperCase() })}</button></section>}
        {imageCandidate && imageCandidate.format === format && imageState.phase === 'result' && <>
          <section className="io-export-state" aria-label={t('imageExport.aria.availability')}><strong>{t('imageExport.ready', { format: format.toUpperCase() })}</strong>
            <p>{format === 'png'
              ? t('imageExport.pngDimensions', { width: imageCandidate.bounds.width, height: imageCandidate.bounds.height,
                resolution: imageCandidate.resolution })
              : t('imageExport.dimensions', { width: imageCandidate.bounds.width, height: imageCandidate.bounds.height,
                viewBox: [imageCandidate.bounds.viewBox.minX, imageCandidate.bounds.viewBox.minY,
                  imageCandidate.bounds.viewBox.maxX - imageCandidate.bounds.viewBox.minX,
                  imageCandidate.bounds.viewBox.maxY - imageCandidate.bounds.viewBox.minY].join(' ') })}</p>
            {showDiagnostics && <p>Showcase diagnostics · candidate generation {imageCandidate.generation} · committed revision {imageCandidate.revision}</p>}
          </section>
          <figure className={`image-export-preview${imageSettings.background === 'transparent' ? ' image-export-preview-transparent' : ''}`}
            aria-label={t('imageExport.aria.preview')}><figcaption>{t('imageExport.preview', { format: format.toUpperCase() })}</figcaption>
            <img src={imageCandidate.previewUrl} alt={t('imageExport.previewAlt', { format: format.toUpperCase() })} /></figure>
          {imageSettings.background === 'transparent' && <p className="image-export-help">{t('imageExport.transparentHelp', { format: format.toUpperCase() })}</p>}
          {format === 'svg' && imageCandidate.hasText && <p className="image-export-font-warning">{t('imageExport.fontWarning')}</p>}
          <IssueList issues={imageCandidate.issues} kind="export" />
          <label className="inspector-field io-export-filename"><span>{t('document.dialog.filenameBasename')}</span>
            <input value={basename} onChange={event => setBasename(event.target.value)} /></label>
          <p>{t('document.dialog.finalFilename')} <code>{filename.filename}</code>{filename.changed ? ` · ${t('document.dialog.filenameChanged')}` : ''}</p>
          <p>{t('imageExport.noCopy', { format: format.toUpperCase() })}</p>
        </>}
      </> : <>
        {textState.phase === 'generating' && <p role="status">{t('document.dialog.generating', { format: formatLabel(format, t) })}</p>}
        {textState.phase === 'stale' && <section className="io-export-state" aria-label={t('document.dialog.exportAvailability')}>
          <strong>{t('document.dialog.regenerationRequired')}</strong><p>{t('document.dialog.stale')}</p>
          <button type="button" onClick={regenerate}>{t('document.dialog.regenerate')}</button>
        </section>}
        {textState.operationError && <section className="io-export-state" aria-label={t('document.dialog.exportAvailability')}>
          <strong>{t('document.dialog.exportFailed')}</strong><UiMessage message={textState.operationError} />
          <button type="button" onClick={regenerate}>{t('document.dialog.retry')}</button>
        </section>}
        {candidate && textState.phase === 'result' && <>
          {candidate.ok && candidate.text !== undefined && <>
            <label className="inspector-field io-export-filename"><span>{t('document.dialog.filenameBasename')}</span>
              <input value={basename} onChange={event => setBasename(event.target.value)} /></label>
            <p className="io-final-filename">{t('document.dialog.finalFilename')} <code>{filename.filename}</code>{filename.changed ? ` · ${t('document.dialog.filenameChanged')}` : ''}</p>
            <label className="inspector-field io-export-output"><span>{t('document.dialog.generatedOutput')}</span><textarea ref={preview} readOnly rows={18}
              spellCheck={false} value={candidate.text} /></label>
          </>}
          {!candidate.ok && <p role="alert" className="io-export-blocked">{t('document.dialog.blockedCompact', { errors: counts.errors })}</p>}
          {candidate.ok && candidate.lossIssues.length > 0 && <section className="io-loss-confirmation" aria-label={t('document.dialog.lossAria')}>
            <h3>{t('document.dialog.lossCompact', { count: candidate.lossIssues.length })}</h3>
            <button type="button" className="io-loss-review" onClick={() => { if (details.current) details.current.open = true }}>
              {t('document.dialog.reviewLoss')}</button>
            <label><input type="checkbox" checked={candidate.acknowledged}
              onChange={event => controller.acknowledge(event.target.checked)} /> {t('document.dialog.lossAcknowledge')}</label>
          </section>}
          <details ref={details} className="io-export-details" open={!candidate.ok}>
            <summary>{t('document.dialog.exportDetails')}</summary>
            <p>{t('document.dialog.exportScope')}</p>
            <p>{t('document.dialog.exportNotice')}</p>
            <p>{t('document.dialog.candidateCounts', { keys: candidate.layout.keys.length, groups: candidate.layout.groups.length, tags: candidate.layout.tags.length, issues: candidate.issues.length })}</p>
            <dl><div><dt>{t('document.dialog.metadataName')}</dt><dd>{candidate.layout.metadata.name || t('document.dialog.emptyValue')}</dd></div>
              <div><dt>{t('document.dialog.lossConfirmation')}</dt><dd>{candidate.lossIssues.length === 0 ? t('document.dialog.notRequired') : t('document.dialog.lossWarnings', { count: candidate.lossIssues.length })}</dd></div></dl>
            <p>{t('document.dialog.issueSummary', { warnings: counts.warnings, infos: counts.infos })}</p>
            {showDiagnostics && <p>Showcase diagnostics · candidate generation {candidate.generation} · committed revision {candidate.revision} · loss count {candidate.lossIssues.length}</p>}
            <IssueList issues={candidate.issues} kind="export" />
          </details>
          {!candidate.ok && <div className="document-dialog-actions io-error-actions">
            <button type="button" onClick={cancel}>{t('document.dialog.returnFix')}</button>
            {candidate.format === 'kle' && <button type="button" onClick={() => changeFormat('toml')}>{t('document.dialog.switchToml')}</button>}
          </div>}
        </>}
      </>}
      {isImageFormat(format) && <details className="io-export-details"><summary>{t('document.dialog.exportDetails')}</summary>
        <p>{t('document.dialog.exportScope')}</p><p>{t('document.dialog.exportNotice')}</p>
      </details>}
    </div>
    <footer><UiMessage message={operationStatus} className="io-notification" />
      <div className="document-dialog-actions export-dialog-actions">
        {!isImageFormat(format) && <button type="button" aria-label={t('imageExport.actions.selectAria')}
          onClick={selectOutput} disabled={!candidate?.ok || candidate.text === undefined}>
          <span className="export-action-label-long">{t('imageExport.actions.select')}</span>
          <span className="export-action-label-short">{t('imageExport.actions.selectShort')}</span></button>}
        {!isImageFormat(format) && <button type="button" onClick={copy} disabled={!textOutputReady || copying}>
          {copying ? t('imageExport.actions.copying') : t('imageExport.actions.copy')}</button>}
        <button type="button" onClick={download} disabled={!outputReady}>{t('imageExport.actions.download')}</button>
        <button type="button" onClick={cancel}>{t('imageExport.actions.close')}</button>
      </div></footer>
  </dialog>
}
