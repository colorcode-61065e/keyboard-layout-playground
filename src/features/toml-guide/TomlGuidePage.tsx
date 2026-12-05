import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { importToml } from '../../core/io/toml/import'
import { computeSelectionBounds } from '../../core/geometry/selection'
import { computeLayoutVisual } from '../../core/rendering/layoutVisual'
import { LayoutArtwork } from '../layout-editor/rendering/LayoutArtwork'
import { LanguageSelect } from '../../shared/i18n/LanguageSelect'
import { feedbackFormUrl } from '../../shared/feedbackForm'
import { tomlHandoffUrl } from '../../shared/tomlHandoff'
import { TOML_GUIDE_EXAMPLES, TOML_GUIDE_FRAGMENTS, type TomlGuideExample, type TomlGuideExampleId,
  type TomlGuideFragmentId } from './tomlGuideExamples'
import { highlightCode, type CodeLanguage } from './highlight'
import './tomlGuide.css'

const SANDBOX_PATH = '/layout-sandbox'

// Official TOML 1.0 documentation in the reader's language; English is the fallback.
const TOML_DOCUMENTATION = { ja: 'https://toml.io/ja/v1.0.0', en: 'https://toml.io/en/v1.0.0' } as const

const SHOW_KLE_STORAGE_KEY = 'indivijewel-studio:toml-guide-show-kle'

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
    {items.map(([term, description]) => <div key={term}><dt><Code text={term} language="toml" /></dt><dd>{description}</dd></div>)}
  </dl>
}

function ExamplePreview({ id, instance }: { id: TomlGuideExampleId; instance: string }) {
  const preview = useMemo(() => {
    const result = importToml(TOML_GUIDE_EXAMPLES[id].toml)
    if (!result.ok) return undefined
    const keys = computeSelectionBounds(result.layout.keys)
    if (keys === undefined) return undefined
    // The dashed outlines of keys before rotation must fit in the preview too.
    const example: TomlGuideExample = TOML_GUIDE_EXAMPLES[id]
    const unrotated = example.unrotated ?? []
    const bounds = unrotated.reduce((box, [x, y, width, height]) => ({ minX: Math.min(box.minX, x), minY: Math.min(box.minY, y),
      maxX: Math.max(box.maxX, x + width), maxY: Math.max(box.maxY, y + height) }), keys)
    return { visual: computeLayoutVisual(result.layout), bounds }
  }, [id])
  if (preview === undefined) return null
  const { visual, bounds } = preview
  const example: TomlGuideExample = TOML_GUIDE_EXAMPLES[id]
  const padding = .3
  return <svg className="toml-guide-preview" aria-hidden="true" focusable="false"
    viewBox={`${bounds.minX - padding} ${bounds.minY - padding} ${bounds.maxX - bounds.minX + padding * 2} ${bounds.maxY - bounds.minY + padding * 2}`}>
    <LayoutArtwork visual={visual} resourceNamespace={'toml-guide-' + instance} />
    {example.unrotated?.map(([x, y, width, height]) => <rect key={`${x},${y}`} className="toml-guide-unrotated"
      x={x} y={y} width={width} height={height} rx={.06} />)}
    {example.pivots?.map(([x, y]) => <circle key={`${x},${y}`} className="toml-guide-pivot" cx={x} cy={y} r={.09} />)}
  </svg>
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
  return <div className="toml-guide-snippet-actions">
    <span className="toml-guide-copy-status" role="status">
      {copy === 'copied' ? t('tomlGuide.copied') : copy === 'failed' ? t('tomlGuide.copyFailed') : ''}
    </span>
    <button type="button" onClick={() => void copyToml()}>{t('tomlGuide.copy')}</button>
    <a href={tomlHandoffUrl(SANDBOX_PATH, toml)} target="_blank" rel="noopener">{t('tomlGuide.openInSandbox')}</a>
  </div>
}

function TomlSnippet({ text }: { text: string }) {
  return <figure className="toml-guide-snippet toml-guide-toml" data-format="Sandbox TOML">
    <div className="toml-guide-snippet-header">
      <figcaption>Sandbox TOML</figcaption>
      <TomlActions toml={text} />
    </div>
    <pre tabIndex={0} aria-label="Sandbox TOML"><Code text={text} language="toml" /></pre>
  </figure>
}

/** A short piece of TOML for one rule: no preview and no actions, with an Error explained in a comment. */
function Fragment({ id, error }: { id: TomlGuideFragmentId; error?: string }) {
  const { t } = useTranslation()
  const text = (error === undefined ? '' : '# ' + t('tomlGuide.errorComment', { message: error }) + '\n')
    + TOML_GUIDE_FRAGMENTS[id].toml
  return <pre className="toml-guide-fragment" data-format="Sandbox TOML fragment" data-fragment={id} tabIndex={0}
    aria-label="Sandbox TOML"><Code text={text} language="toml" /></pre>
}

function KleSnippet({ text, note }: { text: string; note?: string }) {
  const visibility = useContext(KleVisibility)
  // Each example can be opened or closed on its own until the page-wide switch changes again.
  const [state, setState] = useState({ revision: visibility.revision, open: visibility.show })
  if (state.revision !== visibility.revision) setState({ revision: visibility.revision, open: visibility.show })
  return <details className="toml-guide-snippet toml-guide-kle" data-format="KLE JSON" open={state.open}
    onToggle={event => {
      const open = event.currentTarget.open
      if (open !== state.open) setState({ revision: visibility.revision, open })
    }}>
    <summary>KLE JSON</summary>
    <pre tabIndex={0} aria-label="KLE JSON"><Code text={text} language="json" /></pre>
    {note && <p className="toml-guide-kle-note">{note}</p>}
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
  const example = TOML_GUIDE_EXAMPLES[id]
  return <div className="toml-guide-example" role="group" aria-label={t('tomlGuide.examples')}>
    <figure className="toml-guide-preview-figure">
      <figcaption>{t('tomlGuide.preview')}</figcaption>
      <ExamplePreview id={id} instance={instance} />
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
    <h3 id={id + '-title'}>{title}</h3>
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
    sandbox: t('tomlGuide.sandbox.title'),
    issues: t('tomlGuide.issues.title'),
  }
  const sections = Object.entries(title)
  const subsections: Partial<Record<keyof typeof title, readonly (readonly [id: string, text: string])[]>> = {
    offset: [['rotation-offset', t('tomlGuide.offset.rotationOffsetTitle')]],
    rotation: [['rotation-origin', t('tomlGuide.rotation.rotationOriginTitle')]],
  }

  return <KleVisibility.Provider value={kle}><main className="toml-guide-page">
    <header className="toml-guide-header">
      <div className="toml-guide-header-row">
        <p className="toml-guide-brand">{t('app.editor.brand')} <span>by <a href="https://x.com/CC_61065E"
          target="_blank" rel="noopener noreferrer" aria-label={t('app.editor.authorLink')}>kiyu</a></span></p>
        <LanguageSelect />
      </div>
      <h1>{t('tomlGuide.title')}</h1>
      <p className="toml-guide-lead">{t('tomlGuide.lead')}</p>
      <div className="toml-guide-header-actions">
        <a className="toml-guide-sandbox-link" href={SANDBOX_PATH}>{t('tomlGuide.openSandbox')}</a>
        <label className="toml-guide-kle-switch">
          <input type="checkbox" checked={kle.show} onChange={event => toggleKle(event.target.checked)} />
          {t('tomlGuide.showKle')}
        </label>
      </div>
    </header>

    <nav className="toml-guide-contents" aria-label={t('tomlGuide.contents')}>
      <h2>{t('tomlGuide.contents')}</h2>
      <ol>{sections.map(([id, text]) => <li key={id}><a href={'#' + id}>{text}</a>
        {subsections[id as keyof typeof title] && <ol>{subsections[id as keyof typeof title]!.map(([child, childText]) =>
          <li key={child}><a href={'#' + child}>{childText}</a></li>)}</ol>}
      </li>)}</ol>
    </nav>

    <Section id="purpose" title={title.purpose}>
      <p>{t('tomlGuide.purpose.p1')}</p>
      <p>{t('tomlGuide.purpose.p2')}</p>
      <p>{t('tomlGuide.purpose.example')}</p>
      <Example id="split" />
      <ul className="toml-guide-features">
        <li>{t('tomlGuide.purpose.scope')}</li>
        <li>{t('tomlGuide.purpose.adjust')}</li>
        <li>{t('tomlGuide.purpose.formats')}</li>
      </ul>
      <p>{t('tomlGuide.purpose.switchMount')}</p>
    </Section>

    <Section id="toml" title={title.toml}>
      <p className="toml-guide-skip">{t('tomlGuide.toml.skipPrefix')}<a href="#minimal">{title.minimal}</a>{t('tomlGuide.toml.skipSuffix')}</p>
      <details className="toml-guide-basics" open>
        <summary>{t('tomlGuide.syntax')}</summary>
        <p>{t('tomlGuide.toml.p1')}</p>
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
    </Section>

    <Section id="minimal" title={title.minimal}>
      <p>{t('tomlGuide.minimal.p1')}</p>
      <Example id="minimal" kleNote={t('tomlGuide.minimal.kle')} attributes={[
        ['version', t('tomlGuide.minimal.version')],
        ['[[run]]', t('tomlGuide.minimal.run')],
        ['start', t('tomlGuide.minimal.start')],
        ['keys', t('tomlGuide.minimal.keys')],
        ['switch_mount', t('tomlGuide.minimal.switchMount')],
      ]} />
    </Section>

    <Section id="units" title={title.units}>
      <p>{t('tomlGuide.units.p1')}</p>
      <p>{t('tomlGuide.units.p2')}</p>
      <p>{t('tomlGuide.units.p3')}</p>
      <Example id="units" kleNote={t('tomlGuide.units.kle')} attributes={[
        ['size', t('tomlGuide.units.size')],
        ['pitch', t('tomlGuide.units.pitch')],
      ]} />
      <p>{t('tomlGuide.units.measurementUnit')}</p>
    </Section>

    <Section id="rows" title={title.rows}>
      <p>{t('tomlGuide.rows.p1')}</p>
      <p>{t('tomlGuide.rows.p2')}</p>
      <Example id="rows" kleNote={t('tomlGuide.rows.kle')} attributes={[['{ legend = "Tab", size = [1.5, 1] }', t('tomlGuide.rows.inlineTable')]]} />
    </Section>

    <Section id="columns" title={title.columns}>
      <p className="toml-guide-note">{t('tomlGuide.columns.fragments')}</p>
      <p>{t('tomlGuide.columns.direction')}</p>
      <Fragment id="columnDirection" />
      <p>{t('tomlGuide.columns.values')}</p>
      <Definitions label={t('tomlGuide.columns.values')} items={[
        ['direction = "row"', t('tomlGuide.columns.row')],
        ['direction = "-row"', t('tomlGuide.columns.reverseRow')],
        ['direction = "column"', t('tomlGuide.columns.column')],
        ['direction = "-column"', t('tomlGuide.columns.reverseColumn')],
      ]} />
      <p>{t('tomlGuide.columns.stagger')}</p>
      <Fragment id="columnStagger" />
      <p>{t('tomlGuide.columns.upwards')}</p>
      <Fragment id="columnUpwards" />
      <p>{t('tomlGuide.columns.errors')}</p>
      <Fragment id="columnUnknownDirection" error={t('tomlGuide.columns.unknownDirection')} />
      <Fragment id="columnWithoutStart" error={t('tomlGuide.columns.withoutStart')} />
      <p>{t('tomlGuide.columns.complete')}</p>
      <Example id="columns" kleNote={t('tomlGuide.columns.kle')} />
    </Section>

    <Section id="offset" title={title.offset}>
      <p>{t('tomlGuide.offset.p1')}</p>
      <p>{t('tomlGuide.offset.p2')}</p>
      <Example id="offset" kleNote={t('tomlGuide.offset.kle')} attributes={[['offset', t('tomlGuide.offset.offset')]]} />
      <Subsection id="rotation-offset" title={t('tomlGuide.offset.rotationOffsetTitle')}>
        <p>{t('tomlGuide.offset.p3')}</p>
        <Example id="rotationOffset" kleNote={t('tomlGuide.offset.kleRotation')} attributes={[
          ['rotation_offset', t('tomlGuide.offset.rotationOffset')],
        ]} />
      </Subsection>
    </Section>

    <Section id="rotation" title={title.rotation}>
      <p>{t('tomlGuide.rotation.p1')}</p>
      <p>{t('tomlGuide.rotation.p2')}</p>
      <Example id="rotation" kleNote={t('tomlGuide.rotation.kle')} attributes={[
        ['rotation', t('tomlGuide.rotation.rotation')],
        ['[[key]]', t('tomlGuide.rotation.key')],
        ['position', t('tomlGuide.rotation.position')],
      ]} />
      <Subsection id="rotation-origin" title={t('tomlGuide.rotation.rotationOriginTitle')}>
        <p>{t('tomlGuide.rotation.p3')}</p>
        <Example id="rotationOrigin" kleNote={t('tomlGuide.rotation.kleOrigin')} attributes={[
          ['rotation_origin', t('tomlGuide.rotation.rotationOrigin')],
        ]} />
      </Subsection>
    </Section>

    <Section id="legend" title={title.legend}>
      <p>{t('tomlGuide.legend.p1')}</p>
      <p>{t('tomlGuide.legend.p2')}</p>
      <p>{t('tomlGuide.legend.p3')}</p>
      <Example id="legend" kleNote={t('tomlGuide.legend.kle')} attributes={[
        ['legend', t('tomlGuide.legend.legend')],
        ['legend_color', t('tomlGuide.legend.legendColor')],
        ['legend_size', t('tomlGuide.legend.legendSize')],
      ]} />
    </Section>

    <Section id="defaults" title={title.defaults}>
      <p>{t('tomlGuide.defaults.p1')}</p>
      <p>{t('tomlGuide.defaults.p2')}</p>
      <p>{t('tomlGuide.defaults.p3')}</p>
      <Example id="defaults" kleNote={t('tomlGuide.defaults.kle')} attributes={[
        ['[metadata]', t('tomlGuide.defaults.metadata')],
        ['[defaults.key]', t('tomlGuide.defaults.defaultsKey')],
        ['profile', t('tomlGuide.defaults.profile')],
        ['color', t('tomlGuide.defaults.color')],
        ['[[group]]', t('tomlGuide.defaults.group')],
        ['[[tag]]', t('tomlGuide.defaults.tag')],
      ]} />
    </Section>

    <Section id="sandbox" title={title.sandbox}>
      <p>{t('tomlGuide.sandbox.openExample')}</p>
      <ol className="toml-guide-steps">
        <li>{t('tomlGuide.sandbox.step1')}</li>
        <li>{t('tomlGuide.sandbox.step2')}</li>
        <li>{t('tomlGuide.sandbox.step3')}</li>
        <li>{t('tomlGuide.sandbox.step4')}</li>
      </ol>
      <p>{t('tomlGuide.sandbox.p1')}</p>
      <p>{t('tomlGuide.sandbox.p2')}</p>
    </Section>

    <Section id="issues" title={title.issues}>
      <p>{t('tomlGuide.issues.p1')}</p>
      <p>{t('tomlGuide.issues.p2')}</p>
      <p>{t('tomlGuide.issues.p3')}</p>
    </Section>

    <footer className="toml-guide-footer">
      <p>{t('tomlGuide.feedbackPrefix')}<a href={feedbackFormUrl(i18n.resolvedLanguage)} target="_blank"
        rel="noopener noreferrer">{t('tomlGuide.feedbackLink')}</a>{t('tomlGuide.feedbackSuffix')}</p>
      <a className="toml-guide-sandbox-link" href={SANDBOX_PATH}>{t('tomlGuide.openSandbox')}</a>
    </footer>
  </main></KleVisibility.Provider>
}
