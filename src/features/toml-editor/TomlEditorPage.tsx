import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { computeSelectionBounds } from '../../core/geometry/selection'
import { computeLayoutVisual } from '../../core/rendering/layoutVisual'
import type { KeyboardLayout } from '../../core/model/layout'
import { LayoutArtwork } from '../layout-editor/rendering/LayoutArtwork'
import { GridLayer } from '../layout-editor/viewport/GridLayer'
import { VIEWPORT_TOKENS } from '../../core/viewport/tokens'
import { spacingInU } from '../../core/io/toml/measurement'
import { presentIssue } from '../layout-editor/io/issuePresentation'
import { LanguageSelect } from '../../shared/i18n/LanguageSelect'
import { clearTomlHandoff, readTomlHandoff, tomlHandoffUrl } from '../../shared/tomlHandoff'
import { PRODUCTION_PAGES } from '../../app/productionRouting'
import { PAST_TOML_EDITOR_SAMPLES, TOML_EDITOR_SAMPLE } from './sample'
import { evaluateToml, type EditorIssue } from './evaluate'
import { TomlCodeEditor, type EditorDiagnostic, type EditorReveal } from './TomlCodeEditor'
import './tomlEditor.css'

const DRAFT_STORAGE_KEY = 'indivijewel-box:toml-editor-draft'
// Long enough to skip work between keystrokes, short enough to feel immediate.
const EVALUATE_DELAY_MS = 150
const SAVE_FILE_NAME = 'layout.klp.toml'

// A draft is a convenience: losing it must never break the page.
// An unedited sample is not a draft, so a later sample reaches everyone who never edited it.
function readDraft(): string | undefined {
  let draft: string | null
  try { draft = window.localStorage.getItem(DRAFT_STORAGE_KEY) } catch { return undefined }
  return draft === null || PAST_TOML_EDITOR_SAMPLES.includes(draft) ? undefined : draft
}

function writeDraft(text: string) {
  try {
    if (text === TOML_EDITOR_SAMPLE) window.localStorage.removeItem(DRAFT_STORAGE_KEY)
    else window.localStorage.setItem(DRAFT_STORAGE_KEY, text)
  } catch { /* Storage may be unavailable. */ }
}

/** TOML handed over in the URL fragment wins over the draft; the draft over the sample. */
function startingText(): string {
  return readTomlHandoff(window.location.hash) ?? readDraft() ?? TOML_EDITOR_SAMPLE
}

const isError = (issue: EditorIssue) => issue.severity === 'error' || issue.severity === 'parse-error'

function useDebounced<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay)
    return () => window.clearTimeout(timer)
  }, [value, delay])
  return debounced
}

// Room around the keys, in u, and the frame's inner margin, in CSS pixels. The status line sits
// in the top margin. The SVG fills the whole frame so the grid does too; the keys keep to the inside.
const PREVIEW_PADDING = .3
const PREVIEW_INSET = { top: 40, right: 16, bottom: 16, left: 16 } as const
// The grid needs the frame's background as a six-digit hex: --ij-color-surface-subtle.
export const PREVIEW_BACKGROUND = '#FBFAFC'

interface Size { readonly width: number; readonly height: number }
// Stands in for the frame until it is measured, which only a browser without ResizeObserver never does.
const UNMEASURED_FRAME: Size = { width: 640, height: 360 }

/** The SVG's displayed size, or undefined until it has been measured (and where it cannot be). */
function useDisplayedSize(element: SVGSVGElement | null): Size | undefined {
  const [size, setSize] = useState<Size>()
  useEffect(() => {
    if (element === null || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(entries => {
      const rect = entries[0]?.contentRect
      setSize(rect && rect.width > 0 && rect.height > 0 ? { width: rect.width, height: rect.height } : undefined)
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [element])
  return size
}

function LayoutPreview({ layout, stale }: { layout: KeyboardLayout | undefined; stale: boolean }) {
  const [svg, setSvg] = useState<SVGSVGElement | null>(null)
  const size = useDisplayedSize(svg)
  const keys = useMemo(() => {
    if (layout === undefined) return undefined
    const bounds = computeSelectionBounds(layout.keys)
    return bounds === undefined ? undefined : { visual: computeLayoutVisual(layout), bounds }
  }, [layout])
  // Without a layout that loaded, the grid is what an unset [editor] gives.
  const gridSpacing = layout?.editor.gridSpacing ?? spacingInU()
  const showGrid = layout?.editor.showGrid ?? true

  let viewBox: { x: number; y: number; width: number; height: number }
  let pixelsPerU: number
  if (keys === undefined) {
    // No keys: the default scale, with the origin at the inset's top-left, where `start = [0, 0]` will appear.
    const frame = size ?? UNMEASURED_FRAME
    pixelsPerU = VIEWPORT_TOKENS.defaultPixelsPerU
    viewBox = {
      x: -PREVIEW_INSET.left / pixelsPerU, y: -PREVIEW_INSET.top / pixelsPerU,
      width: frame.width / pixelsPerU, height: frame.height / pixelsPerU,
    }
  } else {
    const { bounds } = keys
    const content = {
      x: bounds.minX - PREVIEW_PADDING, y: bounds.minY - PREVIEW_PADDING,
      width: bounds.maxX - bounds.minX + PREVIEW_PADDING * 2, height: bounds.maxY - bounds.minY + PREVIEW_PADDING * 2,
    }
    // Fit the keys inside the inset, then widen the view box to the whole frame so the grid fills it.
    viewBox = content
    if (size !== undefined) {
      const innerWidth = Math.max(1, size.width - PREVIEW_INSET.left - PREVIEW_INSET.right)
      const innerHeight = Math.max(1, size.height - PREVIEW_INSET.top - PREVIEW_INSET.bottom)
      const scale = Math.min(innerWidth / content.width, innerHeight / content.height)
      const centerX = content.x + content.width / 2
      const centerY = content.y + content.height / 2
      viewBox = {
        x: centerX - (PREVIEW_INSET.left + innerWidth / 2) / scale,
        y: centerY - (PREVIEW_INSET.top + innerHeight / 2) / scale,
        width: size.width / scale,
        height: size.height / scale,
      }
    }
    // Rendered pixels per u decide how fine the grid may be drawn; before measuring, assume the default.
    pixelsPerU = size === undefined ? VIEWPORT_TOKENS.defaultPixelsPerU : size.width / viewBox.width
  }
  return <svg ref={setSvg} className="toml-editor-artwork" data-stale={stale || undefined} aria-hidden="true" focusable="false"
    viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}`}
    preserveAspectRatio="xMidYMid meet">
    {showGrid && <GridLayer spacing={gridSpacing} pixelsPerU={pixelsPerU}
      viewBox={viewBox} background={PREVIEW_BACKGROUND} patternId="toml-editor-grid" />}
    {keys !== undefined && <g className="toml-editor-keys"><LayoutArtwork visual={keys.visual} resourceNamespace="toml-editor" /></g>}
  </svg>
}

function downloadText(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/toml' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}

export function TomlEditorPage() {
  const { t } = useTranslation()
  const [text, setText] = useState(startingText)
  // The editor owns its text; `loaded` only carries text from outside (file, sample, handoff) into it.
  // The revision lets the same text be loaded twice, such as the sample after edits.
  const [loaded, setLoaded] = useState({ text, revision: 0 })
  const [reveal, setReveal] = useState<EditorReveal>()
  const [fileError, setFileError] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  const settled = useDebounced(text, EVALUATE_DELAY_MS)
  const evaluation = useMemo(() => evaluateToml(settled), [settled])
  // The last layout that loaded stays on screen while the text is broken mid-edit.
  const [lastLayout, setLastLayout] = useState<KeyboardLayout | undefined>(evaluation.layout)
  if (evaluation.layout !== undefined && evaluation.layout !== lastLayout) setLastLayout(evaluation.layout)

  useEffect(() => { writeDraft(settled) }, [settled])

  const load = useCallback((next: string) => {
    setText(next)
    setLoaded(current => ({ text: next, revision: current.revision + 1 }))
  }, [])

  useEffect(() => {
    clearTomlHandoff(window.location, window.history)
    // A handoff opened in a tab that already shows the editor only changes the fragment. Loading
    // it is one undoable step in the editor, so nothing written here is lost.
    const receive = () => {
      const handed = readTomlHandoff(window.location.hash)
      if (handed === undefined) return
      clearTomlHandoff(window.location, window.history)
      load(handed)
    }
    window.addEventListener('hashchange', receive)
    return () => window.removeEventListener('hashchange', receive)
  }, [load])

  const issues = evaluation.issues
  const errorCount = issues.filter(isError).length
  const presented = useMemo(() => issues.map(issue => {
    const { summary, detail } = presentIssue(issue, t)
    return { issue, message: summary, detail }
  }), [issues, t])
  const diagnostics = useMemo<EditorDiagnostic[]>(() => presented.flatMap(({ issue, message }) => issue.range === undefined ? [] : [{
    range: issue.range,
    severity: isError(issue) ? 'error' as const : issue.severity === 'warning' ? 'warning' as const : 'info' as const,
    message,
  }]), [presented])

  const shown = evaluation.layout ?? lastLayout
  const stale = evaluation.layout === undefined && shown !== undefined
  const keyCount = evaluation.layout?.keys.length ?? 0
  const status = errorCount > 0 ? t('tomlEditor.status.error', { count: errorCount })
    : keyCount === 0 ? t('tomlEditor.status.empty') : t('tomlEditor.status.ready', { count: keyCount })
  // Hands over the text that was checked, never keystrokes the preview has not caught up with.
  const canOpen = evaluation.layout !== undefined && keyCount > 0

  const openFile = async (file: File | undefined) => {
    if (file === undefined) return
    try { load(await file.text()); setFileError(false) } catch { setFileError(true) }
  }

  return <main className="toml-editor-page">
    <header className="toml-editor-header">
      <div className="toml-editor-heading">
        <h1>{t('tomlEditor.title')}</h1>
        <p>{t('tomlEditor.lead')}</p>
      </div>
      <div className="toml-editor-actions" role="group" aria-label={t('tomlEditor.actions.label')}>
        {canOpen
          ? <a className="toml-editor-primary" href={tomlHandoffUrl(PRODUCTION_PAGES['layout-sandbox'].path, settled)}
            target="_blank" rel="noopener">{t('tomlEditor.actions.openInPlayground')}</a>
          : <span className="toml-editor-primary" aria-disabled="true" title={t('tomlEditor.actions.openInPlaygroundDisabled')}>
            {t('tomlEditor.actions.openInPlayground')}</span>}
        <button type="button" onClick={() => fileInput.current?.click()}>{t('tomlEditor.actions.openFile')}</button>
        <input ref={fileInput} type="file" accept=".toml,text/plain,application/toml" hidden
          onChange={event => { void openFile(event.target.files?.[0]); event.target.value = '' }} />
        <button type="button" onClick={() => downloadText(text, SAVE_FILE_NAME)}>{t('tomlEditor.actions.save')}</button>
        <button type="button" onClick={() => load(TOML_EDITOR_SAMPLE)}>{t('tomlEditor.actions.sample')}</button>
        <a href={PRODUCTION_PAGES['toml-guide'].path}>{t('tomlEditor.actions.guide')}</a>
        <LanguageSelect />
      </div>
      {fileError && <p className="toml-editor-file-error" role="alert">{t('tomlEditor.fileReadError')}</p>}
    </header>

    <div className="toml-editor-workspace">
      <section className="toml-editor-source" aria-label={t('tomlEditor.editorLabel')}>
        <TomlCodeEditor source={loaded} onChange={setText} diagnostics={diagnostics} reveal={reveal}
          label={t('tomlEditor.editorLabel')} placeholderText={t('tomlEditor.placeholder')} />
      </section>

      <section className="toml-editor-output" aria-label={t('tomlEditor.previewLabel')}>
        <div className="toml-editor-preview">
          <p className="toml-editor-status" data-state={errorCount > 0 ? 'error' : 'ok'} role="status">
            {status}{stale && <span> · {t('tomlEditor.status.stale')}</span>}
          </p>
          <LayoutPreview layout={shown} stale={stale} />
        </div>
        <div className="toml-editor-issues">
          <h2>{t('tomlEditor.issues.heading')}</h2>
          {presented.length === 0 ? <p>{t('tomlEditor.issues.none')}</p> : <ol>
            {presented.map(({ issue, message, detail }, index) => <li key={index} data-severity={isError(issue) ? 'error' : issue.severity}>
              {issue.range !== undefined
                ? <button type="button" onClick={() => setReveal({ range: issue.range! })}
                  aria-label={`${t('tomlEditor.issues.jump', { line: issue.range.line })}: ${message}`}>
                  <span className="toml-editor-issue-line">{t('tomlEditor.issues.line', { line: issue.range.line })}</span>
                  <span>{message}{detail && <small>{detail}</small>}</span>
                </button>
                : <span className="toml-editor-issue-text"><span>{message}{detail && <small>{detail}</small>}</span></span>}
            </li>)}
          </ol>}
        </div>
      </section>
    </div>
  </main>
}
