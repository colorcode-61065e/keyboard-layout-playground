import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { computeSelectionBounds } from '../../core/geometry/selection'
import { computeLayoutVisual } from '../../core/rendering/layoutVisual'
import type { KeyboardLayout } from '../../core/model/layout'
import { LayoutArtwork } from '../layout-editor/rendering/LayoutArtwork'
import { presentIssue } from '../layout-editor/io/issuePresentation'
import { LanguageSelect } from '../../shared/i18n/LanguageSelect'
import { clearTomlHandoff, readTomlHandoff, tomlHandoffUrl } from '../../shared/tomlHandoff'
import { PRODUCTION_PAGES } from '../../app/productionRouting'
import { TOML_EDITOR_SAMPLE } from './sample'
import { evaluateToml, type EditorIssue } from './evaluate'
import { TomlCodeEditor, type EditorDiagnostic, type EditorReveal } from './TomlCodeEditor'
import './tomlEditor.css'

const DRAFT_STORAGE_KEY = 'indivijewel-box:toml-editor-draft'
// Long enough to skip work between keystrokes, short enough to feel immediate.
const EVALUATE_DELAY_MS = 150
const SAVE_FILE_NAME = 'layout.klp.toml'

// A draft is a convenience: losing it must never break the page.
function readDraft(): string | undefined {
  try { return window.localStorage.getItem(DRAFT_STORAGE_KEY) ?? undefined } catch { return undefined }
}

function writeDraft(text: string) {
  try { window.localStorage.setItem(DRAFT_STORAGE_KEY, text) } catch { /* Storage may be unavailable. */ }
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

const PREVIEW_PADDING = .3

function LayoutPreview({ layout, stale }: { layout: KeyboardLayout | undefined; stale: boolean }) {
  const preview = useMemo(() => {
    if (layout === undefined) return undefined
    const bounds = computeSelectionBounds(layout.keys)
    return bounds === undefined ? undefined : { visual: computeLayoutVisual(layout), bounds }
  }, [layout])
  if (preview === undefined) return null
  const { visual, bounds } = preview
  const width = bounds.maxX - bounds.minX + PREVIEW_PADDING * 2
  const height = bounds.maxY - bounds.minY + PREVIEW_PADDING * 2
  return <svg className="toml-editor-artwork" data-stale={stale || undefined} aria-hidden="true" focusable="false"
    viewBox={`${bounds.minX - PREVIEW_PADDING} ${bounds.minY - PREVIEW_PADDING} ${width} ${height}`}
    preserveAspectRatio="xMidYMid meet">
    <LayoutArtwork visual={visual} resourceNamespace="toml-editor" />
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
