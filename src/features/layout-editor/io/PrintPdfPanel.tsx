import { useId, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import type { Bounds } from '../../../core/geometry/rect'
import type { PrintLayout, PrintPaper } from '../../../core/print/pageLayout'
import type { ImageExportIssueCode, ImageExportSettings } from '../../../core/rendering/imageExport'
import type { TranslationKey } from '../../../shared/i18n/resources'
import { ChoiceGroup } from '../../../shared/ui/ChoiceGroup'
import { useMediaQuery } from '../../../shared/ui/useMediaQuery'
import { IssueList } from './IssueList'
import type { PrintOptions, PrintPdfFailure, PrintPdfPreview, PrintPdfState } from './printPdfSession'
import './printPdf.css'

/** Names of the papers, the same in every language. The sizes stay with the PDF code, which loads later. */
const PAPER_LABELS: Record<PrintPaper, string> = { a4: 'A4', a3: 'A3', letter: 'Letter' }
const PAPERS = Object.keys(PAPER_LABELS) as PrintPaper[]
/** The dialog's own narrow layout (io.css). */
const NARROW_DIALOG = '(max-width: 600px), (orientation: landscape) and (max-height: 600px)'

/** The image export words these for a PNG or an image. */
const PRINT_ISSUE_KEYS: Partial<Record<ImageExportIssueCode, TranslationKey>> = {
  'image.invalid_text_character': 'printPdf.issue.text',
  'image.semantic_error': 'printPdf.issue.layout',
  'image.font_load_failed': 'printPdf.issue.font',
  'image.font_load_timeout': 'printPdf.issue.font',
  'image.font_fetch_failed': 'printPdf.issue.font',
  'image.font_fetch_timeout': 'printPdf.issue.font',
  'image.font_response_invalid': 'printPdf.issue.font',
  'image.font_decode_failed': 'printPdf.issue.font',
  'image.font_license_blocked': 'printPdf.issue.fontUnsupported',
  'image.font_unsupported_png': 'printPdf.issue.fontUnsupported',
  'image.canvas_unavailable': 'printPdf.issue.canvas',
  'image.measurement_failed': 'printPdf.issue.failed',
  'image.invalid_bounds': 'printPdf.issue.failed',
  'image.serialize_failed': 'printPdf.issue.failed',
  'image.decode_failed': 'printPdf.issue.failed',
}

function layoutSummary(layout: PrintLayout, t: TFunction): string {
  return t('printPdf.summary', { paper: PAPER_LABELS[layout.paper], orientation: t(`printPdf.orientation.${layout.orientation}`),
    pages: t('printPdf.pages', { count: layout.pages.length }), rows: t('printPdf.rows', { count: layout.rows }),
    columns: t('printPdf.columns', { count: layout.columns }) })
}

/** Where two pages show the same part of the artwork, to be glued on top of each other. */
function overlapsOf(pages: PrintLayout['pages']): Bounds[] {
  return pages.flatMap((page, index) => pages.slice(index + 1).map(({ artwork: other }) => ({
    minX: Math.max(page.artwork.minX, other.minX), minY: Math.max(page.artwork.minY, other.minY),
    maxX: Math.min(page.artwork.maxX, other.maxX), maxY: Math.min(page.artwork.maxY, other.maxY) })))
    .filter(bounds => bounds.maxX > bounds.minX && bounds.maxY > bounds.minY)
}

/** Clips an image that shows `image` to the `shown` rectangles together: one path that goes to each from the same corner and back. */
function clipTo(shown: readonly Bounds[], image: Bounds): string {
  const x = (mm: number) => `${(mm - image.minX) / (image.maxX - image.minX) * 100}%`
  const y = (mm: number) => `${(mm - image.minY) / (image.maxY - image.minY) * 100}%`
  return `polygon(nonzero, ${shown.flatMap(({ minX, minY, maxX, maxY }) => ['0% 0%', `${x(minX)} ${y(minY)}`, `${x(maxX)} ${y(minY)}`,
    `${x(maxX)} ${y(maxY)}`, `${x(minX)} ${y(maxY)}`, `${x(minX)} ${y(minY)}`]).join(', ')})`
}

/** The artwork with the printed part of each page drawn over it. All in mm, turned into parts of the whole. */
function PageMap({ preview: { artworkUrl, artworkBounds, contentBounds, layout }, label }: { preview: PrintPdfPreview; label: string }) {
  const shown = [contentBounds, ...layout.pages.map(page => page.artwork)]
  const left = Math.min(...shown.map(bounds => bounds.minX)), top = Math.min(...shown.map(bounds => bounds.minY))
  const width = Math.max(...shown.map(bounds => bounds.maxX)) - left, height = Math.max(...shown.map(bounds => bounds.maxY)) - top
  const place = ({ minX, minY, maxX, maxY }: Bounds) => ({ left: `${(minX - left) / width * 100}%`, top: `${(minY - top) / height * 100}%`,
    width: `${(maxX - minX) / width * 100}%`, height: `${(maxY - minY) / height * 100}%` })
  return <div className="print-page-map" role="img" aria-label={label}
    style={{ aspectRatio: `${width} / ${height}`, '--print-map-ratio': width / height } as React.CSSProperties}>
    {layout.pages.map(page => <div key={page.name} className="print-page-paper" style={place(page.artwork)} />)}
    <img src={artworkUrl} alt="" style={{ ...place(artworkBounds), clipPath: clipTo(shown, artworkBounds) }} />
    {overlapsOf(layout.pages).map((bounds, index) => <div key={index} className="print-page-overlap" style={place(bounds)} />)}
    {layout.pages.map(page => <div key={page.name} className="print-page" style={place(page.artwork)}><span>{page.name}</span></div>)}
  </div>
}

function PrintFailure({ failure, retry }: { failure: PrintPdfFailure; retry: () => void }) {
  const { t } = useTranslation()
  const empty = failure.kind === 'issues' && failure.issues.some(issue => issue.code === 'image.empty')
  return <section className="io-export-state" aria-label={t('printPdf.failedTitle')}>
    <strong>{t(failure.kind === 'too-many-pages' ? 'printPdf.tooManyTitle' : empty ? 'printPdf.emptyTitle'
      : failure.kind === 'load' ? 'printPdf.loadTitle' : 'printPdf.failedTitle')}</strong>
    {failure.kind === 'too-many-pages' && <p>{t('printPdf.tooMany', { pageCount: failure.pageCount, maxPages: failure.maxPages })}</p>}
    {failure.kind === 'load' && <><p>{t('printPdf.load')}</p>
      <details><summary>{t('issue.details')}</summary><div><strong>{t('issue.original')}:</strong> {failure.detail}</div></details></>}
    {failure.kind === 'issues' && (empty ? <p>{t('printPdf.empty')}</p>
      : <IssueList issues={failure.issues} kind="export" summaryKeys={PRINT_ISSUE_KEYS} />)}
    {(failure.kind === 'load' || failure.kind === 'issues' && !empty) && <button type="button" onClick={retry}>{t('printPdf.retry')}</button>}
  </section>
}

export function PrintPdfPanel({ options, onOptions, settings, onSettings, state, retry, filename }: {
  options: PrintOptions
  onOptions: (options: PrintOptions) => void
  /** Groups and legends are shared with the SVG and PNG settings. */
  settings: ImageExportSettings
  onSettings: (settings: ImageExportSettings) => void
  state: PrintPdfState
  retry: () => void
  /** The file name field, the same one as for the images. */
  filename: React.ReactNode
}) {
  const { t } = useTranslation()
  const id = useId()
  const status = useRef<HTMLParagraphElement>(null)
  const narrow = useMediaQuery(NARROW_DIALOG)
  const { phase, preview, progress, failure } = state
  const summary = preview && layoutSummary(preview.layout, t)
  const omitted = preview ? preview.layout.rows * preview.layout.columns - preview.layout.pages.length : 0
  const working = phase === 'preparing' || phase === 'making'
  return <>
    <section className="image-export-settings" aria-label={t('printPdf.settings')}>
      <h3>{t('printPdf.settings')}</h3>
      <ChoiceGroup variant="segment" label={t('printPdf.paper')} value={options.paper}
        options={PAPERS.map(paper => ({ value: paper, label: PAPER_LABELS[paper] }))}
        onChange={paper => onOptions({ ...options, paper })} />
      <ChoiceGroup variant="segment" label={t('printPdf.orientationLabel')} value={options.orientation}
        options={(['auto', 'portrait', 'landscape'] as const).map(orientation => ({ value: orientation, label: t(`printPdf.orientation.${orientation}`) }))}
        onChange={orientation => onOptions({ ...options, orientation })} />
      <label className="image-export-checkbox"><input type="checkbox" checked={options.whiteBackground}
        onChange={event => onOptions({ ...options, whiteBackground: event.target.checked })} /> {t('printPdf.whiteBackground')}</label>
      <label className="image-export-checkbox"><input type="checkbox" checked={settings.showGroups}
        onChange={event => onSettings({ ...settings, showGroups: event.target.checked })} /> {t('imageExport.groups')}</label>
      <label className="image-export-checkbox"><input type="checkbox" checked={settings.showLegends}
        onChange={event => onSettings({ ...settings, showLegends: event.target.checked })} /> {t('imageExport.legends')}</label>
    </section>
    {/* Read out when the work begins and ends; the pages in between are only shown. */}
    <div className="print-status"><p ref={status} tabIndex={-1} role="status" className="visually-hidden">
      {t(working ? 'printPdf.making' : phase === 'ready' ? 'printPdf.ready' : 'printPdf.failedTitle')}</p></div>
    {failure && <PrintFailure failure={failure} retry={() => { status.current?.focus({ preventScroll: true }); retry() }} />}
    {preview ? <>
      <figure className="print-pages" aria-labelledby={id + '-pages'}>
        <figcaption id={id + '-pages'}>{t('printPdf.pagesTitle')}</figcaption>
        <p className="print-pages-summary">{summary}</p>
        {omitted > 0 && <p className="image-export-help">{t('printPdf.omitted', { count: omitted })}</p>}
        <PageMap preview={preview} label={t('printPdf.mapAlt', { summary, names: preview.layout.pages.map(page => page.name).join(t('issue.listSeparator')) })} />
      </figure>
      {!failure && <p className="print-progress" aria-hidden="true">{phase === 'ready' ? t('printPdf.ready')
        : progress ? t('printPdf.progress', { page: progress.page, total: progress.total }) : t('printPdf.making')}</p>}
      {filename}
      <section className="print-guide" aria-labelledby={id + '-guide'}>
        <h3 id={id + '-guide'}>{t('printPdf.guide.title')}</h3>
        <ul>
          <li>{t('printPdf.guide.scale', { paper: PAPER_LABELS[preview.layout.paper] })}</li>
          <li>{t('printPdf.guide.check')}</li>
          {preview.layout.pages.length > 1 && <li>{t('printPdf.guide.join')}</li>}
          {narrow && <li>{t('printPdf.guide.phone')}</li>}
        </ul>
      </section>
    </> : working && <p className="print-progress" aria-hidden="true">{t('printPdf.making')}</p>}
  </>
}
