import { useEffect, useId, useRef, useState, type SyntheticEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { itemCountText } from '../../../shared/i18n/itemCount'
import type { TFunction } from 'i18next'
import { DialogHeader } from './DialogHeader'
import { isDialogDismissal } from './dialogDismissal'
import type { LegendFontRenderSpec } from '../../../core/rendering/types'
import { createInitialImageExportSettings, DEFAULT_DESK_PNG_WIDTH, DEFAULT_PNG_DPI, DESK_PNG_WIDTHS, imageUsesLegendFont,
  formatImagePixels, IMAGE_ASPECT_RATIOS, imageCaseColor, INITIAL_IMAGE_CASE, INITIAL_IMAGE_DESK, metadataTextForImage, PNG_DPIS } from '../../../core/rendering/imageExport'
import type { DeskPngWidth, ImageCaseSettings, ImageExportSettings, PngDpi } from '../../../core/rendering/imageExport'
import { legendFontRenderSpec } from '../../../shared/legend-fonts/registry'
import type { LegendFontPreset } from '../../../shared/legend-fonts/registry'
import { createClipboardWriter, downloadExportBlob, downloadExportText } from './browserIo'
import { createExportSession, exportFilename, initialExportBasename } from './exportSession'
import type { ExportFormat, ExportSnapshot, ExportState, OutputFormat } from './exportSession'
import { createImageExportSession } from './imageExportSession'
import type { ImageExportRequest, ImageExportState, ImageProductFormat } from './imageExportSession'
import { issueCounts } from './importSession'
import { ImageCaseFields } from './ImageCaseFields'
import { ImageDeskFields } from './ImageDeskFields'
import { IssueList } from './IssueList'
import { generateSvgImage } from './svgImageExport'
import { generatePngImage } from './pngImageExport'
import { NARROW_DIALOG } from './narrowDialog'
import { PrintPdfPanel } from './PrintPdfPanel'
import { INITIAL_PRINT_OPTIONS } from './printPdfSession'
import { useDeskOverflow } from './useDeskOverflow'
import { usePrintPdf } from './usePrintPdf'
import { legendFontDisplayName } from '../../../shared/i18n/legendFontDisplayName'
import { StudioIcon } from '../../../shared/ui/StudioIcon'
import { ChoiceGroup } from '../../../shared/ui/ChoiceGroup'
import { matchesMedia, useMediaQuery } from '../../../shared/ui/useMediaQuery'
import { UiMessage } from '../feedback/UiMessage'
import type { UiMessageDescriptor } from '../feedback/uiMessageDescriptor'

const OUTPUT_FORMATS = ['toml', 'kle', 'svg', 'png', 'pdf'] as const satisfies readonly OutputFormat[]

export type ClipboardWriter = ReturnType<typeof createClipboardWriter>

function formatLabel(format: ExportFormat, t: TFunction) {
  return t(format === 'toml' ? 'document.dialog.tomlOption' : 'document.dialog.kleOption')
}

function isImageFormat(format: OutputFormat): format is ImageProductFormat {
  return format === 'svg' || format === 'png'
}

function isTextFormat(format: OutputFormat): format is ExportFormat {
  return format === 'toml' || format === 'kle'
}

function parsePadding(value: string): number | undefined {
  if (value.trim() === '') return undefined
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined
}

/**
 * Exports the layout as one of the formats. A wide dialog shows the formats and what belongs to the chosen one
 * together. A narrow one has two steps: the list of the formats, then the chosen one, with Back to the list.
 */
export function ExportDialog({ session, initialSnapshot, revision, getSnapshot, isCurrent, clipboardWriter, close, back,
  exportLegendFont, exportFontPreset, showDiagnostics = false }: {
  session: object
  initialSnapshot: ExportSnapshot
  revision: number
  getSnapshot: () => ExportSnapshot
  isCurrent: () => boolean
  clipboardWriter: ClipboardWriter
  /** Closes the dialog and goes back to the menu it was opened from. */
  back?: () => void
  close: () => void
  exportLegendFont: LegendFontRenderSpec
  exportFontPreset: LegendFontPreset
  showDiagnostics?: boolean
}) {
  const { t } = useTranslation()
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const initialFocus = useRef<HTMLButtonElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const listPane = useRef<HTMLDivElement>(null)
  const detailPane = useRef<HTMLDivElement>(null)
  const loss = useRef<HTMLElement>(null)
  const acknowledgement = useRef<HTMLInputElement>(null)
  const issues = useRef<HTMLElement>(null)
  const preview = useRef<HTMLTextAreaElement>(null)
  const details = useRef<HTMLDetailsElement>(null)
  const composing = useRef(false)
  const ioGeneration = useRef(0)
  const fontId = useRef(exportFontPreset.id)
  const [format, setFormat] = useState<OutputFormat>('toml')
  const narrow = useMediaQuery(NARROW_DIALOG)
  /** Shown only in a narrow dialog. A wide one keeps it up to date, for when the window becomes narrow. */
  const [step, setStep] = useState<'list' | 'detail'>('list')
  const shown = useRef({ narrow, step, format })
  const [formatInfoOpen, setFormatInfoOpen] = useState(false)
  const [textState, setTextState] = useState<ExportState>({ format: 'toml', phase: 'generating' })
  const [controller] = useState(() => createExportSession(session, isCurrent, setTextState))
  const [imageState, setImageState] = useState<ImageExportState>({ phase: 'idle', generation: 0 })
  const [imageController] = useState(() => createImageExportSession(session, isCurrent, setImageState,
    (layout, request, signal) => request.format === 'svg'
      ? generateSvgImage(layout, request.settings, request.font, { signal })
      : generatePngImage(layout, request.settings, request.fontPreset,
        request.pngWidth ? { width: request.pngWidth } : request.dpi ?? DEFAULT_PNG_DPI, { signal }),
    result => URL.revokeObjectURL(result.previewUrl)))
  const [imageSettings, setImageSettings] = useState<ImageExportSettings>(() => createInitialImageExportSettings(initialSnapshot.layout))
  const [pngDpi, setPngDpi] = useState<PngDpi>(DEFAULT_PNG_DPI)
  const [deskPngWidth, setDeskPngWidth] = useState<DeskPngWidth>(DEFAULT_DESK_PNG_WIDTH)
  const [paddingDraft, setPaddingDraft] = useState(String(imageSettings.padding))
  const [printOptions, setPrintOptions] = useState(INITIAL_PRINT_OPTIONS)
  const print = usePrintPdf(format === 'pdf', { ...printOptions, revision, settings: imageSettings, fontPreset: exportFontPreset }, getSnapshot)
  const [basename, setBasename] = useState(() => initialExportBasename(initialSnapshot.layout.metadata.name))
  const [operationStatus, setOperationStatus] = useState<UiMessageDescriptor>()
  const [copying, setCopying] = useState(false)

  // A tag that is gone is no longer chosen, not even once it is back.
  const layoutTags = getSnapshot().layout.tags
  const frame = imageSettings.case ?? INITIAL_IMAGE_CASE
  if (frame.tagIds.some(tagId => !layoutTags.some(tag => tag.id === tagId)) || frame.range === 'tags' && layoutTags.length === 0) {
    setImageSettings({ ...imageSettings, case: { ...frame, range: layoutTags.length === 0 ? 'auto' : frame.range,
      tagIds: frame.tagIds.filter(tagId => layoutTags.some(tag => tag.id === tagId)) } })
  }

  const desk = imageSettings.desk ?? INITIAL_IMAGE_DESK
  const deskOverflows = useDeskOverflow(getSnapshot().layout, imageSettings)

  const imageRequest = (imageFormat: ImageProductFormat, settings = imageSettings): ImageExportRequest => ({
    format: imageFormat,
    settings,
    font: imageFormat === 'svg' ? exportLegendFont : legendFontRenderSpec(exportFontPreset),
    fontPreset: exportFontPreset,
    ...(imageFormat !== 'png' ? {} : settings.desk?.show ? { pngWidth: deskPngWidth } : { dpi: pngDpi }),
  })

  useEffect(() => {
    controller.activate()
    imageController.activate()
    if (!dialog.current?.open) dialog.current?.showModal()
    if (matchesMedia(NARROW_DIALOG)) heading.current?.focus({ preventScroll: true })
    else initialFocus.current?.focus()
    controller.generate('toml', initialSnapshot)
    return () => { controller.close(); imageController.close() }
  }, [controller, imageController, initialSnapshot])

  useEffect(() => {
    const before = shown.current
    shown.current = { narrow, step, format }
    if (before.narrow !== narrow) {
      // What had the focus may be gone or in the step that is not shown.
      const focused = document.activeElement
      if (!dialog.current?.contains(focused) || focused?.closest('[inert]')) heading.current?.focus({ preventScroll: true })
      return
    }
    if (!narrow || before.step === step && before.format === format) return
    const scrollers = [dialog.current, listPane.current, detailPane.current]
    for (const scroller of scrollers) if (scroller) scroller.scrollTop = 0
    if (step === 'detail') { heading.current?.focus({ preventScroll: true }); return }
    const button = listPane.current?.querySelector<HTMLElement>(`button[value="${format}"]`)
    if (!button) return
    // Scrolled by hand and only down: the browser would also scroll sideways to a step that is still sliding in.
    button.focus({ preventScroll: true })
    for (const scroller of scrollers) {
      if (scroller?.contains(button)) scroller.scrollTop += Math.max(0, button.getBoundingClientRect().bottom + 8 - scroller.getBoundingClientRect().bottom)
    }
  }, [format, narrow, step])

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

  const leave = (next: () => void) => {
    ioGeneration.current++
    controller.close()
    imageController.close()
    next()
  }
  const cancel = () => leave(close)
  const inDetail = narrow && step === 'detail'
  const dismiss = (event: SyntheticEvent) => {
    if (!isDialogDismissal(event)) return
    if (!inDetail) { leave(back ?? close); return }
    // Without asking first, the browser has already closed the dialog.
    if (!dialog.current?.open) dialog.current?.showModal()
    setStep('list')
  }
  /** What is typed for a plain image does not hold up one with a desk, which has no padding. */
  const chosenPadding = () => parsePadding(paddingDraft) ?? (desk.show ? imageSettings.padding : undefined)
  const generateImage = () => {
    if (!isImageFormat(format)) return
    const padding = chosenPadding()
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
      const padding = chosenPadding()
      if (padding !== undefined) {
        const settings = { ...imageSettings, padding }
        setImageSettings(settings)
        imageController.generate(getSnapshot(), imageRequest(next, settings))
      }
    } else if (isTextFormat(next)) controller.generate(next, getSnapshot())
  }
  /** Opens a format from the list. The one that was open before is as it was left. */
  const openFormat = (next: OutputFormat) => {
    setStep('detail')
    if (next !== format) changeFormat(next)
    else if (!copying) setOperationStatus(undefined)
  }
  const regenerate = () => {
    ioGeneration.current++
    setOperationStatus(undefined)
    setCopying(false)
    if (isImageFormat(format)) generateImage()
    else if (isTextFormat(format)) controller.generate(format, getSnapshot())
  }
  const updateImageSettings = (next: ImageExportSettings) => {
    setImageSettings(next)
    imageController.invalidate()
    setOperationStatus(undefined)
  }
  const updateCase = (next: ImageCaseSettings) => updateImageSettings({ ...imageSettings, case: next })
  const candidate = isTextFormat(format) ? textState.candidate : undefined
  const imageCandidate = imageState.candidate
  const counts = issueCounts(candidate?.issues ?? [])
  const filename = exportFilename(basename, format)
  const textOutputReady = candidate !== undefined && controller.output(revision, candidate.generation) !== undefined
  const currentImageRequest = isImageFormat(format) ? imageRequest(format) : undefined
  const imageOutput = currentImageRequest
    ? imageController.output(revision, currentImageRequest, imageCandidate?.generation) : undefined
  const outputReady = isImageFormat(format) ? imageOutput !== undefined : format === 'pdf' ? print.blob !== undefined : textOutputReady
  const transparent = !desk.show && imageSettings.background === 'transparent'
  const paddingValid = chosenPadding() !== undefined

  const copy = () => {
    if (!candidate) return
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
    if (!isTextFormat(format)) {
      const blob = format === 'pdf' ? print.blob
        : imageController.output(revision, imageRequest(format), imageCandidate?.generation)?.blob
      if (!blob || !isCurrent()) return
      const result = downloadExportBlob(blob, filename.filename)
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
    if (!isTextFormat(format)) return
    preview.current?.focus()
    preview.current?.select()
    setOperationStatus({ code: 'output-selected', kind: 'status' })
  }

  /** Why the actions are disabled. In a narrow dialog it is out of sight, so the footer says it and leads there. */
  const blocked = !narrow || !candidate || textState.phase !== 'result' ? undefined
    : !candidate.ok ? 'error' : candidate.lossIssues.length > 0 && !candidate.acknowledged ? 'loss' : undefined
  const showBlocked = () => {
    if (blocked === 'loss') {
      acknowledgement.current?.focus({ preventScroll: true })
      loss.current?.scrollIntoView({ block: 'start' })
      // On a low screen the section may be taller than what is in sight.
      acknowledgement.current?.closest('label')?.scrollIntoView({ block: 'nearest' })
      return
    }
    if (details.current) details.current.open = true
    issues.current?.focus({ preventScroll: true })
    issues.current?.scrollIntoView({ block: 'start' })
  }
  // A phone has no Ctrl key or right click, and Copy may still wait for the confirmation.
  const footerMessage: UiMessageDescriptor | undefined = narrow && operationStatus?.code === 'output-selected'
    ? { ...operationStatus, code: textOutputReady ? 'output-selected-narrow' : 'output-selected-only' } : operationStatus

  const filenameField = <>
    <label className="inspector-field io-export-filename"><span>{t('document.dialog.filenameBasename')}</span>
      <input value={basename} onChange={event => setBasename(event.target.value)} /></label>
    <p>{t('document.dialog.finalFilename')} <code>{filename.filename}</code>{filename.changed ? ` · ${t('document.dialog.filenameChanged')}` : ''}</p>
  </>

  const paneClass = narrow ? 'document-dialog-body export-pane' : undefined

  return <dialog ref={dialog} className={`document-dialog export-dialog${narrow ? ' export-steps' : ''}`} aria-labelledby={id + '-title'}
    aria-describedby={id + '-scope'} onCancel={dismiss} onClose={dismiss}
    onCompositionStart={() => { composing.current = true }} onCompositionEnd={() => { composing.current = false }}
    onKeyDownCapture={event => {
      // The colour picker is a dialog of its own in front of this one, and only in React's tree inside it.
      if (!event.currentTarget.contains(event.target as Node)) return
      event.stopPropagation()
      if (event.key === 'Tab' && !event.nativeEvent.isComposing) {
        const elements = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, [tabindex="0"]'))
          .filter(element => !element.closest('[inert]'))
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
    <DialogHeader titleId={id + '-title'} title={inDetail ? t(`document.dialog.formatChoice.${format}.name`) : t('document.dialog.exportTitle')} titleRef={heading}
      backLabel={t(inDetail ? 'document.dialog.backToFormats' : 'common.actions.backToMenu')}
      onBack={inDetail ? () => setStep('list') : back && (() => leave(back))}
      closeLabel={t('document.dialog.closeExportAria')} closeRef={initialFocus} onClose={cancel} />
    <div className={narrow ? 'export-panes' : 'document-dialog-body'}>
      <span className="visually-hidden" id={id + '-scope'}>{t('document.dialog.exportScope')}</span>
      <div ref={listPane} className={paneClass && `${paneClass} export-list`} inert={inDetail}>
      <div className="inspector-field export-format-field"><div className="export-format-heading">
        <span id={id + '-format'} aria-hidden="true">{t('document.dialog.outputFormat')}</span>
        <button type="button" className="export-format-info-trigger" aria-label={t('document.dialog.formatInfoLabel')}
          aria-expanded={formatInfoOpen} aria-controls={id + '-format-info'} onClick={() => setFormatInfoOpen(value => !value)}>
          <StudioIcon name="info" /></button></div>
        {/* Each format is a card with its name and what it is for. In the list of a narrow dialog the card opens the format:
            a radio button that is already chosen could not. */}
        {narrow ? <div role="group" className="export-format-buttons" aria-label={t('document.dialog.outputFormat')}>
          {OUTPUT_FORMATS.map(item => <button key={item} type="button" className="export-format-button" value={item} onClick={() => openFormat(item)}>
            <span className="choice-name">{t(`document.dialog.formatChoice.${item}.name`)}</span>
            <span className="choice-description">{t(`document.dialog.formatChoice.${item}.description`)}</span></button>)}
        </div> : <ChoiceGroup variant="cards" hideLabel label={t('document.dialog.outputFormat')} value={format}
          options={OUTPUT_FORMATS.map(item => ({ value: item,
            label: t(`document.dialog.formatChoice.${item}.name`), description: t(`document.dialog.formatChoice.${item}.description`) }))}
          onChange={next => { setStep('detail'); changeFormat(next) }} />}</div>
      <section id={id + '-format-info'} className="export-format-info" aria-label={t('document.dialog.formatInfoLabel')} hidden={!formatInfoOpen}>
        <dl>{OUTPUT_FORMATS.map(item => <div key={item}>
          <dt>{item === 'kle' ? 'KLE JSON' : item === 'toml' ? 'KLP TOML' : item.toUpperCase()}</dt><dd>{t(`document.dialog.formatInfo.${item}`)}</dd>
        </div>)}</dl>
      </section>
      </div>

      <div ref={detailPane} className={paneClass && `${paneClass} export-detail`} inert={narrow && !inDetail} onFocusCapture={() => setStep('detail')}>
      {isImageFormat(format) ? <>
        <section className="image-export-settings" aria-label={t('imageExport.aria.settings')}>
          <h3>{t('imageExport.settings', { format: format.toUpperCase() })}</h3>
          <ChoiceGroup variant="segment" label={t('imageExport.scene')} value={desk.show ? 'desk' : 'plain'}
            options={[{ value: 'plain', label: t('imageExport.scenePlain') }, { value: 'desk', label: t('imageExport.sceneDesk') }]}
            // Without a case the keys would seem to float above the mat. It can be turned off again.
            onChange={scene => updateImageSettings({ ...imageSettings, desk: { ...desk, show: scene === 'desk' },
              ...(scene === 'desk' ? { case: { ...frame, show: true } } : {}) })} />
          {desk.show ? <ImageDeskFields settings={desk} overflows={deskOverflows} onChange={next => updateImageSettings({ ...imageSettings, desk: next })} /> : <>
          <label className="inspector-field"><span>{t('imageExport.padding')}</span><input type="text" inputMode="decimal"
            value={paddingDraft} aria-invalid={!paddingValid} onChange={event => {
              setPaddingDraft(event.target.value)
              imageController.invalidate()
              setOperationStatus(undefined)
            }} /></label>
          <p className="image-export-help">{t('imageExport.paddingHelp')}</p>
          {!paddingValid && <p role="alert" className="inspector-field-error">{t('imageExport.invalidDraft')}</p>}
          <ChoiceGroup variant="segment" label={t('imageExport.aspectRatio')} value={imageSettings.aspectRatio ?? 'auto'}
            options={IMAGE_ASPECT_RATIOS.map(value => ({ value, label: value === 'auto' ? t('imageExport.aspectRatioAuto') : value }))}
            onChange={aspectRatio => updateImageSettings({ ...imageSettings, aspectRatio })} />
          {(imageSettings.aspectRatio ?? 'auto') !== 'auto' && <p className="image-export-help">{t('imageExport.aspectRatioHelp')}</p>}
          <ChoiceGroup variant="segment" label={t('imageExport.background')} value={imageSettings.background}
            options={[{ value: 'document', label: t('imageExport.backgroundDocument') }, { value: 'transparent', label: t('imageExport.backgroundTransparent') }]}
            onChange={background => updateImageSettings({ ...imageSettings, background })} />
          </>}
          <div className="image-export-checkboxes">
            <label className="image-export-checkbox"><input type="checkbox" checked={imageSettings.showGroups}
              onChange={event => updateImageSettings({ ...imageSettings, showGroups: event.target.checked })} /> {t('imageExport.groups')}</label>
            <label className="image-export-checkbox"><input type="checkbox" checked={imageSettings.showLegends}
              onChange={event => updateImageSettings({ ...imageSettings, showLegends: event.target.checked })} /> {t('imageExport.legends')}</label>
            <label className="image-export-checkbox"><input type="checkbox" checked={!!imageSettings.showBoards}
              onChange={event => updateImageSettings({ ...imageSettings, showBoards: event.target.checked })} /> {t('imageExport.boards')}</label>
            <label className="image-export-checkbox"><input type="checkbox" checked={frame.show}
              onChange={event => updateCase({ ...frame, show: event.target.checked })} /> {t('imageExport.showCase')}</label>
            {frame.show && <ImageCaseFields settings={frame} tags={layoutTags} color={imageCaseColor(getSnapshot().layout, imageSettings)} onChange={updateCase} />}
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
          </div>
          <p className="image-export-help">{t('imageExport.metadataHelp')}</p>
          <p>{t('imageExport.groupStrength', { strength: Math.round(imageSettings.groupOpacity * 100) })}</p>
          <p>{t('imageExport.font', { preset: exportFontPreset.label, font: legendFontDisplayName(exportFontPreset.id, t) })}</p>
          {format === 'png' && desk.show && <ChoiceGroup variant="segment" className="image-export-dpi" label={t('imageExport.imageWidth')} value={String(deskPngWidth)}
            options={DESK_PNG_WIDTHS.map(width => ({ value: String(width), label: width, ariaLabel: `${width} px` }))}
            onChange={value => {
              setDeskPngWidth(Number(value) as DeskPngWidth)
              imageController.invalidate()
              setOperationStatus(undefined)
            }} />}
          {format === 'png' && !desk.show && <>
            <ChoiceGroup variant="segment" className="image-export-dpi" label={t('imageExport.resolution')} value={String(pngDpi)}
              options={PNG_DPIS.map(dpi => ({ value: String(dpi), label: dpi, ariaLabel: t('imageExport.resolutionValue', { dpi }) }))}
              onChange={value => {
                setPngDpi(Number(value) as PngDpi)
                imageController.invalidate()
                setOperationStatus(undefined)
              }} />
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
            <p>{format === 'png' && imageCandidate.pngWidth ? `${imageCandidate.bounds.width} × ${imageCandidate.bounds.height} px` : format === 'png'
              ? t('imageExport.pngDimensions', { width: imageCandidate.bounds.width, height: imageCandidate.bounds.height,
                dpi: imageCandidate.dpi })
              : t('imageExport.dimensions', { width: formatImagePixels(imageCandidate.bounds.width),
                height: formatImagePixels(imageCandidate.bounds.height) })}</p>
            {showDiagnostics && <p>Showcase diagnostics · candidate generation {imageCandidate.generation} · committed revision {imageCandidate.revision}</p>}
          </section>
          <figure className={`image-export-preview${transparent ? ' image-export-preview-transparent' : ''}`}
            aria-label={t('imageExport.aria.preview')}><figcaption>{t('imageExport.preview', { format: format.toUpperCase() })}</figcaption>
            <img src={imageCandidate.previewUrl} alt={t('imageExport.previewAlt', { format: format.toUpperCase() })} /></figure>
          {transparent && <p className="image-export-help">{t('imageExport.transparentHelp', { format: format.toUpperCase() })}</p>}
          {format === 'svg' && imageCandidate.hasText && <p className="image-export-font-warning">{t('imageExport.fontWarning')}</p>}
          <IssueList issues={imageCandidate.issues} kind="export" />
          {filenameField}
          <p>{t('imageExport.noCopy', { format: format.toUpperCase() })}</p>
        </>}
      </> : format === 'pdf' ? <PrintPdfPanel options={printOptions} settings={imageSettings} state={print.state} retry={print.retry} filename={filenameField}
        onOptions={next => { setPrintOptions(next); setOperationStatus(undefined) }}
        onSettings={next => { setImageSettings(next); setOperationStatus(undefined) }} /> : <>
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
          {candidate.ok && candidate.lossIssues.length > 0 && <section ref={loss} className="io-loss-confirmation" aria-label={t('document.dialog.lossAria')}>
            <h3>{t('document.dialog.lossCompact', { count: candidate.lossIssues.length })}</h3>
            <button type="button" className="io-loss-review" onClick={() => { if (details.current) details.current.open = true }}>
              {t('document.dialog.reviewLoss')}</button>
            <label><input ref={acknowledgement} type="checkbox" checked={candidate.acknowledged}
              onChange={event => controller.acknowledge(event.target.checked)} /> {t('document.dialog.lossAcknowledge')}</label>
          </section>}
          <details ref={details} className="io-export-details" open={!candidate.ok}>
            <summary>{t('document.dialog.exportDetails')}</summary>
            <p>{t('document.dialog.exportScope')}</p>
            <p>{t('document.dialog.exportNotice')}</p>
            <p>{t(candidate.layout.parts.length > 0 ? 'document.dialog.candidateItemCounts' : 'document.dialog.candidateCounts', {
              keys: candidate.layout.keys.length, items: itemCountText(t, candidate.layout.keys.length, candidate.layout.parts.length), groups: candidate.layout.groups.length, tags: candidate.layout.tags.length, issues: candidate.issues.length })}</p>
            <dl><div><dt>{t('document.dialog.metadataName')}</dt><dd>{candidate.layout.metadata.name || t('document.dialog.emptyValue')}</dd></div>
              <div><dt>{t('document.dialog.lossConfirmation')}</dt><dd>{candidate.lossIssues.length === 0 ? t('document.dialog.notRequired') : t('document.dialog.lossWarnings', { count: candidate.lossIssues.length })}</dd></div></dl>
            <p>{t('document.dialog.issueSummary', { warnings: counts.warnings, infos: counts.infos })}</p>
            {showDiagnostics && <p>Showcase diagnostics · candidate generation {candidate.generation} · committed revision {candidate.revision} · loss count {candidate.lossIssues.length}</p>}
            <IssueList ref={issues} issues={candidate.issues} kind="export" />
          </details>
          {!candidate.ok && <div className="document-dialog-actions io-error-actions">
            <button type="button" onClick={cancel}>{t('document.dialog.returnFix')}</button>
            {candidate.format === 'kle' && <button type="button" onClick={() => changeFormat('toml')}>{t('document.dialog.switchToml')}</button>}
          </div>}
        </>}
      </>}
      {!isTextFormat(format) && <details className="io-export-details"><summary>{t('document.dialog.exportDetails')}</summary>
        <p>{t('document.dialog.exportScope')}</p><p>{t('document.dialog.exportNotice')}</p>
      </details>}
      </div>
    </div>
    {(!narrow || inDetail) && <footer><UiMessage message={footerMessage} className="io-notification" />
      {blocked && <div className="io-footer-state">
        <p role="status" id={id + '-blocked'} className="io-footer-status" data-failed={blocked === 'error' || undefined}>
          {t(blocked === 'error' ? 'document.dialog.blockedShort' : 'document.dialog.lossPending')}</p>
        <button type="button" className="io-footer-link" aria-describedby={id + '-blocked'} onClick={showBlocked}>
          {t(blocked === 'error' ? 'document.dialog.showIssues' : 'document.dialog.goToLoss')}</button></div>}
      <div className="document-dialog-actions export-dialog-actions">
        {isTextFormat(format) && <button type="button" aria-label={t('imageExport.actions.selectAria')}
          onClick={selectOutput} disabled={!candidate?.ok || candidate.text === undefined}>
          {t(narrow ? 'imageExport.actions.selectShort' : 'imageExport.actions.select')}</button>}
        {isTextFormat(format) && <button type="button" onClick={copy} disabled={!textOutputReady || copying}>
          {copying ? t('imageExport.actions.copying') : t('imageExport.actions.copy')}</button>}
        <button type="button" onClick={download} disabled={!outputReady}>{t('imageExport.actions.download')}</button>
        {/* A narrow dialog has only the one in the heading. */}
        {!narrow && <button type="button" onClick={cancel}>{t('imageExport.actions.close')}</button>}
      </div></footer>}
  </dialog>
}
