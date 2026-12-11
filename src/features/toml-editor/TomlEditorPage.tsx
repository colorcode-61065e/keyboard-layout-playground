import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { KeyboardLayout } from '../../core/model/layout'
import { presentIssue } from '../layout-editor/io/issuePresentation'
import { clearTomlHandoff, readTomlHandoff, tomlHandoffUrl } from '../../shared/tomlHandoff'
import { PRODUCTION_PAGES } from '../../app/productionRouting'
import { SiteMenuFooter, SitePagesMenu } from '../../app/site/SiteMenu'
import { LanguageSelect } from '../../shared/i18n/LanguageSelect'
import { FloatingSheet } from '../../shared/ui/FloatingSheet'
import { IconTooltips } from '../../shared/ui/IconTooltips'
import { MenuButton, MenuSection, MobileTopBar, PopupMenu } from '../../shared/ui/MobileTopBar'
import { MessageToast } from '../../shared/ui/MessageToast'
import { ResizeSeparator } from '../../shared/ui/ResizeSeparator'
import { StudioIcon } from '../../shared/ui/StudioIcon'
import { useDismiss } from '../../shared/ui/useDismiss'
import { PHONE_MEDIA_QUERY, useMediaQuery } from '../../shared/ui/useMediaQuery'
import { useSplitPosition } from '../../shared/ui/useSplitPosition'
import { PAST_TOML_EDITOR_SAMPLES, TOML_EDITOR_SAMPLE } from './sample'
import { evaluateToml, type EditorIssue } from './evaluate'
import { PreviewCard, type PreviewStatus } from './PreviewCard'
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

function downloadText(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/toml' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}

/** Below this width the preview and the text are stacked; at most PHONE_MEDIA_QUERY, the phone layout. */
const STACKED_MEDIA_QUERY = '(max-width: 900px)'
// The grip remembers where it was: one place for the stacked layouts (phone and narrow), one for side by side.
const STACKED_SPLIT = { storageKey: 'indivijewel-box:toml-editor-split-stacked', initial: .36, minPx: 120, gripPx: 8 }
const SIDE_BY_SIDE_SPLIT = { storageKey: 'indivijewel-box:toml-editor-split-side', initial: .5, minPx: 320, gripPx: 12 }

type Presented = { readonly issue: EditorIssue; readonly message: string; readonly detail?: string }
type FileError = { readonly kind: 'alert' }

/** The issues, each with its line as a button that moves the cursor there (`onJump`). */
function IssueList({ presented, onJump }: { presented: readonly Presented[]; onJump: (issue: EditorIssue) => void }) {
  const { t } = useTranslation()
  return <ol className="toml-editor-issue-list">
    {presented.map(({ issue, message, detail }, index) => <li key={index} data-severity={isError(issue) ? 'error' : issue.severity}>
      {issue.range !== undefined
        ? <button type="button" onClick={() => onJump(issue)}
          aria-label={`${t('tomlEditor.issues.jump', { line: issue.range.line })}: ${message}`}>
          <span className="toml-editor-issue-line">{t('tomlEditor.issues.line', { line: issue.range.line })}</span>
          <span>{message}{detail && <small>{detail}</small>}</span>
        </button>
        : <span className="toml-editor-issue-text"><span>{message}{detail && <small>{detail}</small>}</span></span>}
    </li>)}
  </ol>
}

/** The title with its "About this editor" button, which opens the description in a popover. */
function EditorTitle() {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  useDismiss(open, [panel, trigger], () => setOpen(false), trigger)
  return <div className="toml-editor-title">
    <h1>{t('tomlEditor.title')}</h1>
    <button ref={trigger} type="button" className="toml-editor-icon-button" aria-label={t('tomlEditor.about')}
      aria-expanded={open} aria-controls={id} onClick={() => setOpen(value => !value)}><StudioIcon name="help" /></button>
    <div ref={panel} id={id} className="toml-editor-about-popover" role="region" aria-label={t('tomlEditor.about')} hidden={!open}>
      <p>{t('tomlEditor.lead')}</p>
    </div>
  </div>
}

export function TomlEditorPage() {
  const { t } = useTranslation()
  const [text, setText] = useState(startingText)
  // The editor owns its text; `loaded` only carries text from outside (file, sample, handoff) into it.
  // The revision lets the same text be loaded twice, such as the sample after edits.
  const [loaded, setLoaded] = useState({ text, revision: 0 })
  const [reveal, setReveal] = useState<EditorReveal>()
  const [fileError, setFileError] = useState<FileError>()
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
    // A failed read is a new message each time, so it shows again even after it was closed.
    try { load(await file.text()); setFileError(undefined) } catch { setFileError({ kind: 'alert' }) }
  }


  const phone = useMediaQuery(PHONE_MEDIA_QUERY)
  const stacked = useMediaQuery(STACKED_MEDIA_QUERY)
  const [setSplitContainer, split] = useSplitPosition({ ...(stacked ? STACKED_SPLIT : SIDE_BY_SIDE_SPLIT),
    orientation: stacked ? 'horizontal' : 'vertical' })
  const [menuOpen, setMenuOpen] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const [sheet, setSheet] = useState<'about' | 'issues'>()
  const menuTrigger = useRef<HTMLButtonElement>(null)
  const ids = { preview: useId(), previewHeading: useId(), source: useId(), sourceHeading: useId() }

  const previewStatus: PreviewStatus = errorCount > 0 ? 'error' : keyCount === 0 ? 'empty' : 'ready'
  const warningCount = issues.filter(issue => issue.severity === 'warning').length
  const summary = errorCount > 0 ? t('tomlEditor.status.error', { count: errorCount })
    : warningCount > 0 ? t('issue.warningCount', { count: warningCount })
      : issues.length > 0 ? t('issue.infoCount', { count: issues.length }) : t('tomlEditor.issues.none')
  const jump = (issue: EditorIssue) => { setSheet(undefined); if (issue.range !== undefined) setReveal({ range: issue.range }) }
  const openFileDialog = () => fileInput.current?.click()
  const save = () => downloadText(text, SAVE_FILE_NAME)
  const resetToSample = () => load(TOML_EDITOR_SAMPLE)

  const fileToast = <MessageToast message={fileError} render={visible =>
    <div role="alert" className="message-toast-message">{visible && t('tomlEditor.fileReadError')}</div>} />
  const preview = <PreviewCard id={ids.preview} headingId={ids.previewHeading} layout={shown} stale={stale}
    status={previewStatus} statusText={status} compactZoom={phone}>
    {phone && <div className="toml-editor-toast-slot">{fileToast}</div>}
  </PreviewCard>
  const source = <section id={ids.source} className="toml-editor-card toml-editor-source"
    aria-labelledby={phone ? undefined : ids.sourceHeading} aria-label={phone ? t('tomlEditor.editorLabel') : undefined}>
    {!phone && <header className="toml-editor-source-header"><h2 id={ids.sourceHeading} className="toml-editor-card-title">{t('tomlEditor.editorLabel')}</h2></header>}
    <TomlCodeEditor source={loaded} onChange={setText} diagnostics={diagnostics} reveal={reveal}
      label={t('tomlEditor.editorLabel')} placeholderText={t('tomlEditor.placeholder')} />
  </section>
  const openInPlayground = canOpen
    ? <a className="toml-editor-primary" href={tomlHandoffUrl(PRODUCTION_PAGES['layout-sandbox'].path, settled)}
      target="_blank" rel="noopener"><StudioIcon name="keyboard" size={20} />{t('tomlEditor.actions.openInPlayground')}</a>
    : <span className="toml-editor-primary" aria-disabled="true" title={t('tomlEditor.actions.openInPlaygroundDisabled')}>
      <StudioIcon name="keyboard" size={20} />{t('tomlEditor.actions.openInPlayground')}</span>
  const fileInputElement = <input ref={fileInput} type="file" accept=".toml,text/plain,application/toml" hidden
    onChange={event => { void openFile(event.target.files?.[0]); event.target.value = '' }} />
  const splitStyle = { '--toml-editor-split': split.fraction } as React.CSSProperties
  // Stacked, the preview is the primary pane; side by side, the text is.
  const separator = stacked
    ? <ResizeSeparator split={split} labelledBy={ids.previewHeading} controls={ids.preview} />
    : <ResizeSeparator split={split} labelledBy={ids.sourceHeading} controls={ids.source} />

  if (phone) return <main className="toml-editor-page toml-editor-phone" data-icon-tooltips="">
    <h1 className="toml-editor-visually-hidden">{t('tomlEditor.title')}</h1>
    <MobileTopBar title={t('site.nav.editor')} menuOpen={menuOpen} onMenuOpenChange={setMenuOpen} menuTriggerRef={menuTrigger}
      menu={<>
        <SitePagesMenu page="toml-editor" />
        <MenuSection>
          <MenuButton icon="help" onClick={() => { setMenuOpen(false); setSheet('about') }}>{t('tomlEditor.about')}</MenuButton>
        </MenuSection>
        <SiteMenuFooter languageSelect={<LanguageSelect />} />
      </>}
      actions={<PopupMenu label={t('site.menu.more')} open={moreOpen} onOpenChange={setMoreOpen}>
        <MenuButton icon="folder" onClick={() => { setMoreOpen(false); openFileDialog() }}>{t('tomlEditor.actions.openFile')}</MenuButton>
        <MenuButton icon="download" onClick={() => { setMoreOpen(false); save() }}>{t('tomlEditor.actions.save')}</MenuButton>
        <MenuButton icon="reset" onClick={() => { setMoreOpen(false); resetToSample() }}>{t('tomlEditor.actions.sample')}</MenuButton>
      </PopupMenu>} />
    {fileInputElement}
    <div ref={setSplitContainer} className="toml-editor-split toml-editor-split-stacked" style={splitStyle}>
      {preview}{separator}{source}
    </div>
    <div className="toml-editor-bottom-row">
      <button type="button" className="toml-editor-issue-summary" data-state={errorCount > 0 ? 'error' : issues.length > 0 ? 'warning' : 'ok'}
        aria-haspopup="dialog" aria-expanded={sheet === 'issues'} onClick={() => setSheet(sheet === 'issues' ? undefined : 'issues')}>
        <StudioIcon name={issues.length > 0 ? 'alert-circle' : 'check-circle'} size={20} /><span>{summary}</span>
      </button>
      {openInPlayground}
    </div>
    <FloatingSheet open={sheet === 'about'} title={t('tomlEditor.about')} closeLabel={t('common.actions.close')}
      onClose={() => setSheet(undefined)} className="toml-editor-about-sheet"><p>{t('tomlEditor.lead')}</p></FloatingSheet>
    <FloatingSheet open={sheet === 'issues'} title={t('tomlEditor.issues.heading')} closeLabel={t('common.actions.close')}
      onClose={() => setSheet(undefined)} className="toml-editor-issues-sheet">
      {presented.length === 0 ? <p className="toml-editor-no-issues"><StudioIcon name="check-circle" size={20} />{t('tomlEditor.issues.none')}</p>
        : <IssueList presented={presented} onJump={jump} />}
    </FloatingSheet>
    <IconTooltips />
  </main>

  const issuesCard = <section className="toml-editor-card toml-editor-issues" aria-labelledby={ids.sourceHeading + '-issues'}>
    <h2 id={ids.sourceHeading + '-issues'} className="toml-editor-card-title">{t('tomlEditor.issues.heading')}</h2>
    {presented.length === 0 ? <p className="toml-editor-no-issues"><StudioIcon name="check-circle" size={20} />{t('tomlEditor.issues.none')}</p>
      : <IssueList presented={presented} onJump={jump} />}
  </section>
  return <main className={`toml-editor-page${stacked ? ' toml-editor-stacked' : ''}`} data-icon-tooltips="">
    <header className="toml-editor-header">
      <EditorTitle />
      <div className="toml-editor-actions" role="group" aria-label={t('tomlEditor.actions.label')}>
        <div className="toml-editor-file-actions">
          <button type="button" onClick={openFileDialog}><StudioIcon name="folder" size={20} />{t('tomlEditor.actions.openFile')}</button>
          <button type="button" onClick={save}><StudioIcon name="download" size={20} />{t('tomlEditor.actions.save')}</button>
          <button type="button" onClick={resetToSample}><StudioIcon name="reset" size={20} />{t('tomlEditor.actions.sample')}</button>
        </div>
        <a className="toml-editor-text-button" href={PRODUCTION_PAGES['toml-guide'].path}><StudioIcon name="book" size={20} />{t('tomlEditor.actions.guide')}</a>
        {openInPlayground}
      </div>
      {fileInputElement}
      <div className="toml-editor-toast-slot">{fileToast}</div>
    </header>
    {stacked
      ? <><div ref={setSplitContainer} className="toml-editor-split toml-editor-split-stacked" style={splitStyle}>
        {preview}{separator}{source}
      </div>{issuesCard}</>
      : <div ref={setSplitContainer} className="toml-editor-split toml-editor-split-side" style={splitStyle}>
        {source}{separator}<div className="toml-editor-output">{preview}{issuesCard}</div>
      </div>}
    <IconTooltips />
  </main>
}
