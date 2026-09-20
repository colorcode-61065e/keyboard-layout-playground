import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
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

export type ClipboardWriter = ReturnType<typeof createClipboardWriter>

function formatLabel(format: OutputFormat) {
  return format === 'toml' ? 'TOML · continue editing later'
    : format === 'kle' ? 'KLE JSON · KLE-compatible exchange'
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
  const composing = useRef(false)
  const ioGeneration = useRef(0)
  const fontId = useRef(exportFontPreset.id)
  const [format, setFormat] = useState<OutputFormat>('toml')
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
  const [operationStatus, setOperationStatus] = useState('')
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
    setOperationStatus('')
    imageController.generate(getSnapshot(), imageRequest(format, next))
  }
  const changeFormat = (next: OutputFormat) => {
    ioGeneration.current++
    setOperationStatus('')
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
    setOperationStatus('')
    setCopying(false)
    if (isImageFormat(format)) generateImage()
    else controller.generate(format, getSnapshot())
  }
  const updateImageSettings = (next: ImageExportSettings) => {
    setImageSettings(next)
    imageController.invalidate()
    setOperationStatus('')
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
    if (isImageFormat(format)) {
      const request = imageRequest(format)
      const output = imageController.output(revision, request, imageCandidate?.generation)
      if (!output) return
      const result = downloadExportBlob(output.blob, filename.filename)
      setOperationStatus(result.ok ? t('imageExport.downloadStarted', { format: format.toUpperCase(), filename: filename.filename })
        : t('imageExport.downloadFailed', { message: result.message }))
      return
    }
    if (!candidate) return
    const output = controller.output(revision, candidate.generation)
    if (!output) return
    const result = downloadExportText(output.text, filename.filename, output.format)
    setOperationStatus(result.ok ? `Download started: ${filename.filename}`
      : `Download could not start: ${result.message}`)
  }
  const selectOutput = () => {
    if (isImageFormat(format)) return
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
    <header><h2 ref={narrowInitialFocus} tabIndex={-1} id={id + '-title'}>Export layout</h2>
      <button ref={initialFocus} type="button" aria-label="Close export dialog" onClick={cancel}>Close</button></header>
    <div className="document-dialog-body">
      <p id={id + '-scope'}>Exports the whole committed document. The current layout, history, selection, and internal clipboard are not changed.</p>
      <p>TOML is the format for continuing work, but does not preserve comments or original formatting. KLE JSON is for KLE compatibility and cannot retain every indiviJewel feature.</p>
      <label className="inspector-field"><span>Output format</span><select value={format}
        onChange={event => changeFormat(event.target.value as OutputFormat)}>
        <option value="toml">TOML — continue editing later</option>
        <option value="kle">KLE JSON — KLE-compatible exchange</option>
        <option value="svg">{t('imageExport.format')}</option>
        <option value="png">{t('imageExport.formatPng')}</option>
      </select></label>

      {isImageFormat(format) ? <>
        <section className="image-export-settings" aria-label={t('imageExport.aria.settings')}>
          <h3>{t('imageExport.settings', { format: format.toUpperCase() })}</h3>
          <label className="inspector-field"><span>{t('imageExport.padding')}</span><input type="text" inputMode="decimal"
            value={paddingDraft} aria-invalid={!paddingValid} onChange={event => {
              setPaddingDraft(event.target.value)
              imageController.invalidate()
              setOperationStatus('')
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
          <p>{t('imageExport.font', { preset: exportFontPreset.label, font: exportFontPreset.fontName })}</p>
          {format === 'png' && <>
            <label className="inspector-field"><span>{t('imageExport.resolution')}</span><select value={pngResolution}
              onChange={event => {
                setPngResolution(Number(event.target.value) as PngResolution)
                imageController.invalidate()
                setOperationStatus('')
              }}>
              {PNG_RESOLUTIONS.map(resolution => <option key={resolution} value={resolution}>
                {resolution === DEFAULT_PNG_RESOLUTION
                  ? t('imageExport.resolutionStandard', { resolution })
                  : t('imageExport.resolutionValue', { resolution })}
              </option>)}
            </select></label>
            <p className="image-export-help">{t('imageExport.pngLimit')}</p>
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
          <label className="inspector-field io-export-filename"><span>Filename basename</span>
            <input value={basename} onChange={event => setBasename(event.target.value)} /></label>
          <p>Final filename: <code>{filename.filename}</code>{filename.changed ? ' · unusable characters or name were replaced for Download only' : ''}</p>
          <p>{t('imageExport.noCopy', { format: format.toUpperCase() })}</p>
        </>}
      </> : <>
        {textState.phase === 'generating' && <p role="status">Generating {formatLabel(format)}…</p>}
        {textState.phase === 'stale' && <section className="io-export-state" aria-label="Export availability">
          <strong>Regeneration required</strong><p>The committed document was updated. Generate a new output candidate before copying or downloading.</p>
          <button type="button" onClick={regenerate}>Regenerate latest document</button>
        </section>}
        {textState.operationError && <section className="io-export-state" aria-label="Export availability">
          <strong>Export failed</strong><p role="alert">{textState.operationError}</p>
          <button type="button" onClick={regenerate}>Try generation again</button>
        </section>}
        {candidate && textState.phase === 'result' && <>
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
            <h3>KLE information loss</h3><p>{candidate.lossIssues.length} output-specific warnings in the issue list below describe information or compatibility data that this candidate does not retain.</p>
            {candidate.ok && <label><input type="checkbox" checked={candidate.acknowledged}
              onChange={event => controller.acknowledge(event.target.checked)} /> I confirm that the information listed above will not be retained in this output.</label>}
          </section>}
          <IssueList issues={candidate.issues} kind="export" />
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
      </>}
    </div>
    <footer><p className="io-export-notice">The output uses the committed document snapshot. Export does not mark the document as saved or create a complete backup of temporary UI state.</p>
      <p role="status" className="io-notification">{operationStatus}</p>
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
