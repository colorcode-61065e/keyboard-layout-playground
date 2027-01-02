import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { importToml } from '../../core/io/toml/import'
import { computeSelectionBounds } from '../../core/geometry/selection'
import { layoutItems } from '../../core/model/items'
import { computeLayoutVisual } from '../../core/rendering/layoutVisual'
import { LayoutArtwork } from '../layout-editor/rendering/LayoutArtwork'
import { screenTextPixels } from '../layout-editor/rendering/textPixels'
import { feedbackFormUrl } from '../../shared/feedbackForm'
import { tomlHandoffUrl } from '../../shared/tomlHandoff'
import { TOML_GUIDE_EXAMPLES, TOML_GUIDE_FRAGMENTS, type TomlGuideExample, type TomlGuideExampleId,
  type TomlGuideFragment, type TomlGuideFragmentId } from './tomlGuideExamples'
import { highlightCode, type CodeLanguage } from './highlight'
import { InlineCode, RichText } from './RichText'
import { CoordinateFigure } from './CoordinateFigure'
import { GridLayer } from '../layout-editor/viewport/GridLayer'
import { SiteMenuFooter, SitePagesMenu } from '../../app/site/SiteMenu'
import { LanguageSelect } from '../../shared/i18n/LanguageSelect'
import { FloatingSheet } from '../../shared/ui/FloatingSheet'
import { IconTooltips } from '../../shared/ui/IconTooltips'
import { MobileTopBar } from '../../shared/ui/MobileTopBar'
import { StudioIcon } from '../../shared/ui/StudioIcon'
import { PHONE_MEDIA_QUERY, useMediaQuery } from '../../shared/ui/useMediaQuery'
import { ContentsList, GuideContents } from './GuideContents'
import { useCurrentSection } from './useCurrentSection'
import './tomlGuide.css'

const SANDBOX_PATH = '/'
const EDITOR_PATH = '/toml-editor'

// Official TOML 1.0 documentation in the reader's language; English is the fallback.
const TOML_DOCUMENTATION = { ja: 'https://toml.io/ja/v1.0.0', en: 'https://toml.io/en/v1.0.0' } as const

const SHOW_KLE_STORAGE_KEY = 'indivijewel-box:toml-guide-show-kle'

// A reading preference only: losing it must never break the page.
function readShowKle(): boolean {
  try { return window.localStorage.getItem(SHOW_KLE_STORAGE_KEY) !== 'false' } catch { return true }
}

function writeShowKle(value: boolean) {
  try { window.localStorage.setItem(SHOW_KLE_STORAGE_KEY, String(value)) } catch { /* Storage may be unavailable. */ }
}

/** Page-wide KLE visibility. `revision` changes on every page toggle so each example follows it again. */
const KleVisibility = createContext({ show: true, revision: 0 })

// Attribute names, snippets, format names and section anchors are Format data: never translated.
type Attribute = readonly [term: string, description: string]

/** Every definition list on the page: the term as highlighted inline code, its description beside or below it. */
function Definitions({ items, label }: { items: readonly Attribute[]; label: string }) {
  return <dl className="toml-guide-definitions" aria-label={label}>
    {items.map(([term, description]) => <div key={term}><dt><InlineCode text={term} /></dt><dd><RichText text={description} /></dd></div>)}
  </dl>
}

type PreviewMarks = Pick<TomlGuideExample, 'pivots' | 'unrotated'>

// Pixels per u at full size. Previews never grow past this, so small layouts keep small frames.
const PREVIEW_PIXELS_PER_U = 44

// The grid needs the frame's background as a six-digit hex: --ij-color-canvas.
const PREVIEW_CANVAS = '#FDFDFE'

/** The width of an element, once measured (and where it can be). */
function useWidth(element: HTMLElement | null): number | undefined {
  const [width, setWidth] = useState<number>()
  useEffect(() => {
    if (element === null || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(entries => {
      const box = entries[0]?.contentRect
      setWidth(box && box.width > 0 ? box.width : undefined)
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [element])
  return width
}

/**
 * Draws TOML as the Playground would, with the given pivots and pre-rotation outlines on top, on the
 * Playground's dot grid. The keys keep their size (44px per u) and the drawing fills the frame's width,
 * centred (`align="center"`) or from the left; in a frame narrower than the keys, it shrinks to fit.
 */
function LayoutPreview({ toml, marks, instance, className, align = 'center' }: {
  toml: string; marks: PreviewMarks; instance: string; className: string; align?: 'center' | 'start'
}) {
  const [frame, setFrame] = useState<HTMLDivElement | null>(null)
  const frameWidth = useWidth(frame)
  const preview = useMemo(() => {
    const result = importToml(toml)
    if (!result.ok) return undefined
    const keys = computeSelectionBounds(layoutItems(result.layout))
    if (keys === undefined) return undefined
    // The dashed outlines of keys before rotation must fit in the preview too.
    const bounds = (marks.unrotated ?? []).reduce((box, [x, y, width, height]) => ({ minX: Math.min(box.minX, x), minY: Math.min(box.minY, y),
      maxX: Math.max(box.maxX, x + width), maxY: Math.max(box.maxY, y + height) }), keys)
    return { visual: computeLayoutVisual(result.layout), bounds, editor: result.layout.editor }
  }, [toml, marks])
  if (preview === undefined) return null
  const { visual, bounds, editor } = preview
  const padding = .3
  const width = bounds.maxX - bounds.minX + padding * 2
  const height = bounds.maxY - bounds.minY + padding * 2
  const contentWidth = width * PREVIEW_PIXELS_PER_U
  // Wider than the keys: widen the view to the frame. Narrower: the keys' own box, scaled down.
  const fills = frameWidth !== undefined && frameWidth >= contentWidth
  const viewWidth = fills ? frameWidth / PREVIEW_PIXELS_PER_U : width
  const viewBox = { x: bounds.minX - padding - (fills && align === 'center' ? (viewWidth - width) / 2 : 0), y: bounds.minY - padding,
    width: viewWidth, height }
  const pixelsPerU = frameWidth !== undefined && !fills ? frameWidth / width : PREVIEW_PIXELS_PER_U
  return <div ref={setFrame} className="toml-guide-preview-fill">
    <svg className={className} aria-hidden="true" focusable="false"
      width={fills ? frameWidth : contentWidth} height={height * PREVIEW_PIXELS_PER_U}
      viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}`}>
      {editor.showGrid && <GridLayer spacing={editor.gridSpacing} pixelsPerU={pixelsPerU} viewBox={viewBox}
        background={PREVIEW_CANVAS} patternId={'toml-guide-grid-' + instance} />}
      <LayoutArtwork visual={visual} resourceNamespace={'toml-guide-' + instance} textPixels={screenTextPixels(pixelsPerU)} />
      {marks.unrotated?.map(([x, y, width, height]) => <rect key={`${x},${y}`} className="toml-guide-unrotated"
        x={x} y={y} width={width} height={height} rx={.06} />)}
      {marks.pivots?.map(([x, y]) => <circle key={`${x},${y}`} className="toml-guide-pivot" cx={x} cy={y} r={.09} />)}
    </svg>
  </div>
}

function Code({ text, language }: { text: string; language: CodeLanguage }) {
  const tokens = useMemo(() => highlightCode(text, language), [text, language])
  return <code>{tokens.map((token, index) => token.kind === 'plain'
    ? token.text : <span key={index} className={'toml-guide-token-' + token.kind}>{token.text}</span>)}</code>
}

type CopyState = 'idle' | 'copied' | 'failed'

/**
 * The Clipboard API only exists in secure contexts, so a guide opened over plain http (for
 * example from another device on the local network) falls back to the legacy copy command.
 */
async function copyText(text: string): Promise<boolean> {
  if (window.isSecureContext && navigator.clipboard?.writeText) {
    try { await navigator.clipboard.writeText(text); return true } catch { /* Fall back below. */ }
  }
  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  area.style.position = 'fixed'
  area.style.opacity = '0'
  document.body.append(area)
  area.select()
  try { return document.execCommand('copy') } catch { return false } finally { area.remove() }
}

function TomlActions({ toml }: { toml: string }) {
  const { t } = useTranslation()
  const [copy, setCopy] = useState<CopyState>('idle')
  const reset = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(reset.current), [])
  const copyToml = async () => {
    setCopy(await copyText(toml) ? 'copied' : 'failed')
    clearTimeout(reset.current)
    reset.current = setTimeout(() => setCopy('idle'), 2000)
  }
  // Copy, and the two ways to open the example: one row on a wide screen; on a phone, Copy beside the
  // caption and the two open links on a row of their own.
  return <div className="toml-guide-snippet-actions">
    <div className="toml-guide-snippet-copy">
      <span className="toml-guide-copy-status" role="status">
        {copy === 'copied' ? t('tomlGuide.copied') : copy === 'failed' ? t('tomlGuide.copyFailed') : ''}
      </span>
      <button type="button" onClick={() => void copyToml()}><StudioIcon name="copy" size={18} />{t('tomlGuide.copy')}</button>
    </div>
    <div className="toml-guide-snippet-open">
      <a href={tomlHandoffUrl(EDITOR_PATH, toml)} target="_blank" rel="noopener">{t('tomlGuide.openInEditor')}</a>
      <a href={tomlHandoffUrl(SANDBOX_PATH, toml)} target="_blank" rel="noopener">{t('tomlGuide.openInSandbox')}</a>
    </div>
  </div>
}

function TomlSnippet({ text }: { text: string }) {
  return <figure className="toml-guide-snippet toml-guide-toml toml-guide-dark" data-format="KLP TOML">
    <div className="toml-guide-snippet-header">
      <figcaption>KLP TOML</figcaption>
      <TomlActions toml={text} />
    </div>
    <pre tabIndex={0} aria-label="KLP TOML"><Code text={text} language="toml" /></pre>
  </figure>
}

/**
 * A short piece of TOML for one rule: no actions. An Error piece carries a label above it and the
 * reason in a comment. Pieces about where keys end up get a small preview below them.
 */
function Fragment({ id, error }: { id: TomlGuideFragmentId; error?: string }) {
  const { t } = useTranslation()
  const fragment: TomlGuideFragment = TOML_GUIDE_FRAGMENTS[id]
  const text = (error === undefined ? '' : '# ' + t('tomlGuide.errorComment', { message: error }) + '\n') + fragment.toml
  const code = <pre className={'toml-guide-fragment toml-guide-dark' + (error === undefined ? '' : ' toml-guide-fragment-error')}
    data-format="KLP TOML fragment" data-fragment={id} tabIndex={0}
    aria-label="KLP TOML"><Code text={text} language="toml" /></pre>
  if (error !== undefined) return <div className="toml-guide-fragment-block">
    <p className="toml-guide-fragment-label">{t('tomlGuide.errorLabel')}</p>
    {code}
  </div>
  if (!fragment.preview) return code
  return <div className="toml-guide-fragment-block toml-guide-fragment-with-preview">
    {code}
    <div className="toml-guide-preview-frame">
      <LayoutPreview toml={'version = 1\n\n' + fragment.toml} marks={fragment} instance={'fragment-' + id}
        className="toml-guide-fragment-preview" align="start" />
    </div>
  </div>
}

function KleSnippet({ text, note }: { text: string; note?: string }) {
  const visibility = useContext(KleVisibility)
  // Each example can be opened or closed on its own until the page-wide switch changes again.
  const [state, setState] = useState({ revision: visibility.revision, open: visibility.show })
  if (state.revision !== visibility.revision) setState({ revision: visibility.revision, open: visibility.show })
  return <details className="toml-guide-kle" data-format="KLE JSON" open={state.open}
    onToggle={event => {
      const open = event.currentTarget.open
      if (open !== state.open) setState({ revision: visibility.revision, open })
    }}>
    <summary><StudioIcon name="chevron-right" size={18} />KLE JSON</summary>
    <pre className="toml-guide-dark" tabIndex={0} aria-label="KLE JSON"><Code text={text} language="json" /></pre>
    {note && <p className="toml-guide-kle-note"><RichText text={note} /></p>}
  </details>
}

function Example({ id, instance = id, kleNote, attributes }: {
  id: TomlGuideExampleId
  /** Distinguishes two renderings of the same example on one page. */
  instance?: string
  kleNote?: string
  attributes?: readonly Attribute[]
}) {
  const { t } = useTranslation()
  const example: TomlGuideExample = TOML_GUIDE_EXAMPLES[id]
  return <div className="toml-guide-example" role="group" aria-label={t('tomlGuide.examples')}>
    <figure className="toml-guide-preview-figure">
      <figcaption>{t('tomlGuide.preview')}</figcaption>
      <div className="toml-guide-preview-frame">
        <LayoutPreview toml={example.toml} marks={example} instance={instance} className="toml-guide-preview" />
      </div>
    </figure>
    <TomlSnippet text={example.toml} />
    <KleSnippet text={example.kle} note={kleNote} />
    {attributes && <Definitions items={attributes} label={t('tomlGuide.attributes')} />}
  </div>
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return <section id={id} className="toml-guide-section" aria-labelledby={id + '-title'}>
    <h2 id={id + '-title'}>{title}</h2>
    {children}
  </section>
}

function Subsection({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return <section id={id} className="toml-guide-subsection" aria-labelledby={id + '-title'}>
    <h3 id={id + '-title'}><RichText text={title} /></h3>
    {children}
  </section>
}

export function TomlGuidePage() {
  const { t, i18n } = useTranslation()
  const [kle, setKle] = useState(() => ({ show: readShowKle(), revision: 0 }))
  const toggleKle = (show: boolean) => {
    setKle(current => ({ show, revision: current.revision + 1 }))
    writeShowKle(show)
  }
  // Section order here is the order of the table of contents.
  const title = {
    purpose: t('tomlGuide.purpose.title'),
    toml: t('tomlGuide.toml.title'),
    minimal: t('tomlGuide.minimal.title'),
    units: t('tomlGuide.units.title'),
    rows: t('tomlGuide.rows.title'),
    columns: t('tomlGuide.columns.title'),
    offset: t('tomlGuide.offset.title'),
    rotation: t('tomlGuide.rotation.title'),
    legend: t('tomlGuide.legend.title'),
    defaults: t('tomlGuide.defaults.title'),
    encoder: t('tomlGuide.encoder.title'),
    trackball: t('tomlGuide.trackball.title'),
    board: t('tomlGuide.board.title'),
    playground: t('tomlGuide.sandbox.title'),
    issues: t('tomlGuide.issues.title'),
  }
  // The table of contents lists these fifteen sections; subsections are read within them.
  const sections = Object.entries(title)
  const phone = useMediaQuery(PHONE_MEDIA_QUERY)
  const [menuOpen, setMenuOpen] = useState(false)
  const [contentsOpen, setContentsOpen] = useState(false)
  const menuTrigger = useRef<HTMLButtonElement>(null)
  const topBar = useRef<HTMLDivElement>(null)
  const current = useCurrentSection(Object.keys(title), () => topBar.current?.getBoundingClientRect().bottom ?? 0)

  return <KleVisibility.Provider value={kle}><main className={`toml-guide-page${phone ? ' toml-guide-phone' : ''}`} data-icon-tooltips="">
    {phone && <div ref={topBar} className="toml-guide-top-bar">
      <MobileTopBar title={t('site.nav.guide')} menuOpen={menuOpen} onMenuOpenChange={setMenuOpen} menuTriggerRef={menuTrigger}
        menu={<><SitePagesMenu page="toml-guide" /><SiteMenuFooter languageSelect={<LanguageSelect />} /></>}
        actions={<button type="button" className="mobile-icon-button" aria-label={t('tomlGuide.contents')} aria-haspopup="dialog"
          aria-expanded={contentsOpen} onClick={() => setContentsOpen(open => !open)}><StudioIcon name="list" /></button>} />
    </div>}
    <header className="toml-guide-header">
      <div className="toml-guide-header-row">
        <p className="toml-guide-brand">{t('app.editor.brand')} <span>by <a href="https://x.com/CC_61065E"
          target="_blank" rel="noopener noreferrer" aria-label={t('app.editor.authorLink')}>kiyu</a></span></p>
      </div>
      <h1>{t('tomlGuide.title')}</h1>
      <p className="toml-guide-lead"><RichText text={t('tomlGuide.lead')} /></p>
      <div className="toml-guide-header-actions">
        <a className="toml-guide-sandbox-link" href={SANDBOX_PATH}><StudioIcon name="keyboard" size={20} />{t('tomlGuide.openSandbox')}</a>
        <label className="toml-guide-kle-switch">
          <input type="checkbox" checked={kle.show} onChange={event => toggleKle(event.target.checked)} />
          {t('tomlGuide.showKle')}
        </label>
      </div>
    </header>

    <GuideContents sections={sections} current={current} collapsible={phone} />

    <Section id="purpose" title={title.purpose}>
      <p><RichText text={t('tomlGuide.purpose.p1')} /></p>
      <ul className="toml-guide-features toml-guide-goals">
        <li><RichText text={t('tomlGuide.purpose.goal1')} /></li>
        <li><RichText text={t('tomlGuide.purpose.goal2')} /></li>
      </ul>
      <p><RichText text={t('tomlGuide.purpose.p2')} /></p>
      <ul className="toml-guide-features">
        <li><RichText text={t('tomlGuide.purpose.row')} /></li>
        <li><RichText text={t('tomlGuide.purpose.column')} /></li>
      </ul>
      <p><RichText text={t('tomlGuide.purpose.p3')} /></p>
      <p><RichText text={t('tomlGuide.purpose.example')} /></p>
      <Example id="split" />
      <p><RichText text={t('tomlGuide.purpose.switchMount')} /></p>
    </Section>

    <Section id="toml" title={title.toml}>
      <p className="toml-guide-skip"><StudioIcon name="info" size={18} /><span>{t('tomlGuide.toml.skipPrefix')}<a href="#minimal">{title.minimal}</a>{t('tomlGuide.toml.skipSuffix')}</span></p>
      <details className="toml-guide-basics" open>
        <summary>{t('tomlGuide.syntax')}</summary>
        <p><RichText text={t('tomlGuide.toml.p1')} /></p>
        <Definitions label={t('tomlGuide.syntax')} items={[
          ['start = [0, 0]', t('tomlGuide.toml.keyValue')],
          ['legend = "Esc"', t('tomlGuide.toml.string')],
          ['keys = ["Q", "W", "E"]', t('tomlGuide.toml.array')],
          ['{ legend = "Tab", size = [1.5, 1] }', t('tomlGuide.toml.inlineTable')],
          ['[defaults.key]', t('tomlGuide.toml.table')],
          ['[[run]]', t('tomlGuide.toml.arrayOfTables')],
          ['# comment', t('tomlGuide.toml.comment')],
        ]} />
        <p>{t('tomlGuide.toml.officialPrefix')}<a href={TOML_DOCUMENTATION[i18n.resolvedLanguage === 'ja' ? 'ja' : 'en']}
          target="_blank" rel="noopener noreferrer">{t('tomlGuide.toml.officialLink')}</a>{t('tomlGuide.toml.officialSuffix')}</p>
      </details>
      <p className="toml-guide-note toml-guide-fragments-note"><RichText text={t('tomlGuide.toml.fragments')} /></p>
    </Section>

    <Section id="minimal" title={title.minimal}>
      <p><RichText text={t('tomlGuide.minimal.version')} /></p>
      <p><RichText text={t('tomlGuide.minimal.run')} /></p>
      <Fragment id="minimalRun" />
      <p><RichText text={t('tomlGuide.minimal.switchMount')} /></p>
      <Fragment id="minimalSwitchMount" />
      <p><RichText text={t('tomlGuide.minimal.errors')} /></p>
      <Fragment id="runWithoutStart" error={t('tomlGuide.minimal.withoutStart')} />
      <p><RichText text={t('tomlGuide.minimal.complete')} /></p>
      <Example id="minimal" kleNote={t('tomlGuide.minimal.kle')} />
    </Section>

    <Section id="units" title={title.units}>
      <CoordinateFigure />
      <ul className="toml-guide-features toml-guide-coordinate-rules">
        {(['axes', 'position', 'rotation', 'kleDirection', 'negative'] as const).map(key =>
          <li key={key}><RichText text={t(`tomlGuide.units.${key}`)} /></li>)}
      </ul>
      <p><RichText text={t('tomlGuide.units.p1')} /></p>
      <p><RichText text={t('tomlGuide.units.sizePitch')} /></p>
      <p><RichText text={t('tomlGuide.units.p2')} /></p>
      <Fragment id="unitsPitch" />
      <p><RichText text={t('tomlGuide.units.errors')} /></p>
      <Fragment id="unitsSizeInMillimetres" error={t('tomlGuide.units.sizeInMillimetres')} />
      <p><RichText text={t('tomlGuide.units.p3')} /></p>
      <Example id="units" kleNote={t('tomlGuide.units.kle')} />
      <p><RichText text={t('tomlGuide.units.measurementUnit')} /></p>
    </Section>

    <Section id="rows" title={title.rows}>
      <p><RichText text={t('tomlGuide.rows.p1')} /></p>
      <Fragment id="rowsTwoRuns" />
      <p><RichText text={t('tomlGuide.rows.p2')} /></p>
      <Fragment id="rowsWideKey" />
      <p><RichText text={t('tomlGuide.rows.complete')} /></p>
      <Example id="rows" kleNote={t('tomlGuide.rows.kle')} />
    </Section>

    <Section id="columns" title={title.columns}>
      <p><RichText text={t('tomlGuide.columns.direction')} /></p>
      <Fragment id="columnDirection" />
      <p><RichText text={t('tomlGuide.columns.values')} /></p>
      <Definitions label={t('tomlGuide.columns.values')} items={[
        ['direction = "row"', t('tomlGuide.columns.row')],
        ['direction = "-row"', t('tomlGuide.columns.reverseRow')],
        ['direction = "column"', t('tomlGuide.columns.column')],
        ['direction = "-column"', t('tomlGuide.columns.reverseColumn')],
      ]} />
      <p><RichText text={t('tomlGuide.columns.aliases')} /></p>
      <p><RichText text={t('tomlGuide.columns.stagger')} /></p>
      <Fragment id="columnStagger" />
      <p><RichText text={t('tomlGuide.columns.upwards')} /></p>
      <Fragment id="columnUpwards" />
      <p><RichText text={t('tomlGuide.columns.errors')} /></p>
      <Fragment id="columnUnknownDirection" error={t('tomlGuide.columns.unknownDirection')} />
      <p><RichText text={t('tomlGuide.columns.complete')} /></p>
      <Example id="columns" kleNote={t('tomlGuide.columns.kle')} />
    </Section>

    <Section id="offset" title={title.offset}>
      <p><RichText text={t('tomlGuide.offset.p1')} /></p>
      <Fragment id="offsetOneKey" />
      <p><RichText text={t('tomlGuide.offset.complete')} /></p>
      <Example id="offset" kleNote={t('tomlGuide.offset.kle')} />
      <Subsection id="rotation-offset" title={t('tomlGuide.offset.rotationOffsetTitle')}>
        <p><RichText text={t('tomlGuide.offset.p3')} /></p>
        <Example id="rotationOffset" kleNote={t('tomlGuide.offset.kleRotation')} />
      </Subsection>
    </Section>

    <Section id="rotation" title={title.rotation}>
      <p><RichText text={t('tomlGuide.rotation.p1')} />{t('tomlGuide.rotation.directionPrefix')}<a
        href="#units">{title.units}</a>{t('tomlGuide.rotation.directionSuffix')}</p>
      <Fragment id="rotationRun" />
      <p><RichText text={t('tomlGuide.rotation.p2')} /></p>
      <Fragment id="rotationKey" />
      <p><RichText text={t('tomlGuide.rotation.errors')} /></p>
      <Fragment id="keyWithoutPosition" error={t('tomlGuide.rotation.withoutPosition')} />
      <p><RichText text={t('tomlGuide.rotation.complete')} /></p>
      <Example id="rotation" kleNote={t('tomlGuide.rotation.kle')} />
      <Subsection id="rotation-origin" title={t('tomlGuide.rotation.rotationOriginTitle')}>
        <p><RichText text={t('tomlGuide.rotation.p3')} /></p>
        <Example id="rotationOrigin" kleNote={t('tomlGuide.rotation.kleOrigin')} attributes={[
          ['rotation_origin', t('tomlGuide.rotation.rotationOrigin')],
        ]} />
      </Subsection>
    </Section>

    <Section id="legend" title={title.legend}>
      <p><RichText text={t('tomlGuide.legend.p1')} /></p>
      <Fragment id="legendPositions" />
      <p><RichText text={t('tomlGuide.legend.p2')} /></p>
      <p><RichText text={t('tomlGuide.legend.style')} /></p>
      <Fragment id="legendStyle" />
      <p><RichText text={t('tomlGuide.legend.p3')} /></p>
      <p><RichText text={t('tomlGuide.legend.errors')} /></p>
      <Fragment id="legendUnknownPosition" error={t('tomlGuide.legend.unknownPosition')} />
      <p><RichText text={t('tomlGuide.legend.complete')} /></p>
      <Example id="legend" kleNote={t('tomlGuide.legend.kle')} />
    </Section>

    <Section id="defaults" title={title.defaults}>
      <p><RichText text={t('tomlGuide.defaults.p1')} /></p>
      <Fragment id="defaultsOverride" />
      <p><RichText text={t('tomlGuide.defaults.p2')} /></p>
      <Fragment id="defaultsReplace" />
      <p><RichText text={t('tomlGuide.defaults.p3')} /></p>
      <Fragment id="groupsAndTags" />
      <p><RichText text={t('tomlGuide.defaults.complete')} /></p>
      <Example id="defaults" kleNote={t('tomlGuide.defaults.kle')} attributes={[
        ['[metadata]', t('tomlGuide.defaults.metadata')],
        ['profile', t('tomlGuide.defaults.profile')],
        ['color', t('tomlGuide.defaults.color')],
      ]} />
    </Section>

    <Section id="encoder" title={title.encoder}>
      <p><RichText text={t('tomlGuide.encoder.p1')} /></p>
      <Fragment id="encoderOne" />
      <p><RichText text={t('tomlGuide.encoder.p2')} /></p>
      <p><RichText text={t('tomlGuide.encoder.errors')} /></p>
      <Fragment id="encoderLegend" error={t('tomlGuide.encoder.noLegend')} />
      <p><RichText text={t('tomlGuide.encoder.complete')} /></p>
      <Example id="encoder" kleNote={t('tomlGuide.encoder.kle')} attributes={(['position', 'size', 'diameter', 'push', 'color', 'rotation', 'group', 'id'] as const)
        .map(name => [name === 'group' ? 'group, tags' : name, t(`tomlGuide.encoder.attributes.${name}`)] as const)} />
    </Section>

    <Section id="trackball" title={title.trackball}>
      <p><RichText text={t('tomlGuide.trackball.p1')} /></p>
      <Fragment id="trackballCentred" />
      <p><RichText text={t('tomlGuide.trackball.p2')} /></p>
      <p><RichText text={t('tomlGuide.trackball.offset')} /></p>
      <Fragment id="trackballOffset" />
      <p><RichText text={t('tomlGuide.trackball.errors')} /></p>
      <Fragment id="trackballPush" error={t('tomlGuide.trackball.noPush')} />
      <p><RichText text={t('tomlGuide.trackball.complete')} /></p>
      <Example id="trackball" kleNote={t('tomlGuide.trackball.kle')} attributes={(['position', 'size', 'diameter', 'ball_offset', 'color', 'base_color', 'rotation', 'group', 'id'] as const)
        .map(name => [name === 'group' ? 'group, tags' : name, t(`tomlGuide.trackball.attributes.${name}`)] as const)} />
    </Section>

    <Section id="board" title={title.board}>
      <p><RichText text={t('tomlGuide.board.p1')} /></p>
      <Fragment id="boardOne" />
      <p><RichText text={t('tomlGuide.board.p2')} /></p>
      <p><RichText text={t('tomlGuide.board.errors')} /></p>
      <Fragment id="boardColor" error={t('tomlGuide.board.noColor')} />
      <p><RichText text={t('tomlGuide.board.complete')} /></p>
      <Example id="board" kleNote={t('tomlGuide.board.kle')} attributes={(['position', 'size', 'label', 'rotation', 'group', 'id'] as const)
        .map(name => [name === 'group' ? 'group, tags' : name, t(`tomlGuide.board.attributes.${name}`)] as const)} />
    </Section>

    <Section id="playground" title={title.playground}>
      <p><RichText text={t('tomlGuide.sandbox.openExample')} /></p>
      <ol className="toml-guide-steps">
        <li><RichText text={t('tomlGuide.sandbox.step1')} /></li>
        <li><RichText text={t('tomlGuide.sandbox.step2')} /></li>
        <li><RichText text={t('tomlGuide.sandbox.step3')} /></li>
        <li><RichText text={t('tomlGuide.sandbox.step4')} /></li>
      </ol>
      <p><RichText text={t('tomlGuide.sandbox.extension')} /></p>
      <p><RichText text={t('tomlGuide.sandbox.p1')} /></p>
      <p><RichText text={t('tomlGuide.sandbox.p2')} /></p>
      <p><RichText text={t('tomlGuide.sandbox.partUnits')} /></p>
      <Definitions label={t('tomlGuide.sandbox.partUnits')} items={[
        ['[[encoder]] size', t('tomlGuide.sandbox.unitU')],
        ['[[encoder]] diameter', t('tomlGuide.sandbox.unitMm')],
        ['[[trackball]] size', t('tomlGuide.sandbox.unitUBase')],
        ['[[trackball]] diameter', t('tomlGuide.sandbox.unitMm')],
        ['[[trackball]] ball_offset', t('tomlGuide.sandbox.unitMmOffset')],
        ['[[board]] size', t('tomlGuide.sandbox.unitMm')],
      ]} />
      <p><RichText text={t('tomlGuide.sandbox.formats')} /></p>
    </Section>

    <Section id="issues" title={title.issues}>
      <p><RichText text={t('tomlGuide.issues.p1')} /></p>
      <p><RichText text={t('tomlGuide.issues.p2')} /></p>
      <p><RichText text={t('tomlGuide.issues.p3')} /></p>
    </Section>

    <footer className="toml-guide-footer">
      <p>{t('tomlGuide.feedbackPrefix')}<a href={feedbackFormUrl(i18n.resolvedLanguage)} target="_blank"
        rel="noopener noreferrer">{t('tomlGuide.feedbackLink')}</a>{t('tomlGuide.feedbackSuffix')}</p>
      {/* The page's only main button is the one at its top; this one is secondary. */}
      <a className="toml-guide-secondary-link" href={SANDBOX_PATH}><StudioIcon name="keyboard" size={20} />{t('tomlGuide.openSandbox')}</a>
    </footer>
    {phone && <FloatingSheet open={contentsOpen} title={t('tomlGuide.contents')} closeLabel={t('common.actions.close')}
      onClose={() => setContentsOpen(false)} className="toml-guide-contents-sheet">
      <ContentsList sections={sections} current={current} onChoose={() => setContentsOpen(false)} />
    </FloatingSheet>}
    <IconTooltips />
  </main></KleVisibility.Provider>
}
