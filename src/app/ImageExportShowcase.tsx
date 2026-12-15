import '../shared/i18n/showcaseResources'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { computeLayoutVisual } from '../core/rendering/layoutVisual'
import { DisplayPreferenceEditor } from './DisplayPreferenceEditor'
import { LayoutArtwork } from '../features/layout-editor/rendering/LayoutArtwork'
import { IMAGE_EXPORT_SHOWCASE_FIXTURES, createPngProbeFixture } from '../features/layout-editor/io/imageExportShowcaseFixtures'
import { IssueList } from '../features/layout-editor/io/IssueList'
import { releasePngProbe, runPngTechnicalProbe } from '../features/layout-editor/io/pngTechnicalProbe'
import type { PngProbeResult } from '../features/layout-editor/io/pngTechnicalProbe'
import { ImageExportFailure } from '../features/layout-editor/io/svgImageExport'
import { LEGEND_FONT_PRESETS, legendFontRenderSpec } from '../shared/legend-fonts/registry'
import { createInitialImageExportSettings } from '../core/rendering/imageExport'
import type { PngResolution } from '../core/rendering/imageExport'
import { legendFontDisplayName } from '../shared/i18n/legendFontDisplayName'
import { releaseCanvasLegendProbe, runCanvasLegendProbe } from '../features/layout-editor/io/canvasLegendProbe'
import type { CanvasLegendProbeResult } from '../features/layout-editor/io/canvasLegendProbe'
import { downloadExportBlob } from '../features/layout-editor/io/browserIo'
import { verifyPngBackgroundPixels } from '../features/layout-editor/io/pngPixelVerification'
import type { PngPixelVerificationResult } from '../features/layout-editor/io/pngPixelVerification'

const PROBE_IDS = ['neutral', 'modern', 'kawaii', 'gothic', 'starlight', 'pixel', 'electric'] as const

export function ImageExportShowcase() {
  const { t } = useTranslation()
  const [fixtureIndex, setFixtureIndex] = useState(0)
  const [session, setSession] = useState<object>({})
  const [running, setRunning] = useState<string>()
  const [probeResults, setProbeResults] = useState<Record<string, PngProbeResult>>({})
  const probeResultsRef = useRef(probeResults)
  const [probeIssues, setProbeIssues] = useState<readonly { severity: 'error'; code: string; message: string; path: string }[]>([])
  const [canvasResults, setCanvasResults] = useState<Record<string, CanvasLegendProbeResult>>({})
  const canvasResultsRef = useRef(canvasResults)
  const [canvasRunning, setCanvasRunning] = useState<string>()
  const [canvasStatus, setCanvasStatus] = useState('')
  const [pixelResult, setPixelResult] = useState<PngPixelVerificationResult>()
  const [pixelMode, setPixelMode] = useState<'neutral' | 'neo-metadata'>('neutral')
  const probeLayout = useMemo(() => createPngProbeFixture(), [])
  useEffect(() => () => {
    Object.values(probeResultsRef.current).forEach(releasePngProbe)
    Object.values(canvasResultsRef.current).forEach(releaseCanvasLegendProbe)
  }, [])
  const reset = (index: number) => { setFixtureIndex(index); setSession({}) }
  const runProbe = (id: typeof PROBE_IDS[number]) => {
    const preset = LEGEND_FONT_PRESETS.find(item => item.id === id)!
    setRunning(id); setProbeIssues([])
    void runPngTechnicalProbe(probeLayout, preset).then(result => {
      setProbeResults(previous => {
        const old = previous[id]
        if (old) releasePngProbe(old)
        const next = { ...previous, [id]: result }
        probeResultsRef.current = next
        return next
      })
    }, error => setProbeIssues(error instanceof ImageExportFailure ? error.issues.map(item => ({ ...item, severity: 'error' as const }))
      : [{ severity: 'error', code: 'image.png_blob_failed', message: String(error), path: 'png-probe' }]))
      .finally(() => setRunning(undefined))
  }
  const runFailureProbe = () => {
    const preset = LEGEND_FONT_PRESETS.find(item => item.id === 'neutral')!
    setRunning('missing-font'); setProbeIssues([])
    void runPngTechnicalProbe(probeLayout, { ...preset, assetUrl: 'http://127.0.0.1:1/phase13b-intentionally-missing.woff2' })
      .then(result => releasePngProbe(result), error => setProbeIssues(error instanceof ImageExportFailure
        ? error.issues.map(item => ({ ...item, severity: 'error' as const }))
        : [{ severity: 'error', code: 'image.font_fetch_failed', message: String(error), path: 'font' }]))
      .finally(() => setRunning(undefined))
  }
  const selected = IMAGE_EXPORT_SHOWCASE_FIXTURES[fixtureIndex]
  const runPixelVerification = () => {
    setRunning('pixel-rgba'); setProbeIssues([])
    const layout = structuredClone(probeLayout)
    layout.appearance.backgroundColor = '#123456'
    void verifyPngBackgroundPixels(layout, LEGEND_FONT_PRESETS.find(item => item.id === 'neutral')!).then(result => {
      setPixelMode('neutral'); setPixelResult(result)
    },
      error => setProbeIssues(error instanceof ImageExportFailure
        ? error.issues.map(item => ({ ...item, severity: 'error' as const }))
        : [{ severity: 'error', code: 'image.png_decode_failed', message: String(error), path: 'pixel-verification' }]))
      .finally(() => setRunning(undefined))
  }
  const runNeoMetadataPixelVerification = () => {
    setRunning('pixel-rgba-neo'); setProbeIssues([])
    const layout = structuredClone(selected.layout)
    layout.appearance.backgroundColor = '#123456'
    void verifyPngBackgroundPixels(layout, LEGEND_FONT_PRESETS.find(item => item.id === 'neo-retro')!, {
      showGroups: true, showLegends: true, showTitleInImage: true, showAuthorInImage: true,
    }).then(result => {
      setPixelMode('neo-metadata'); setPixelResult(result)
    }, error => setProbeIssues(error instanceof ImageExportFailure
      ? error.issues.map(item => ({ ...item, severity: 'error' as const }))
      : [{ severity: 'error', code: 'image.png_decode_failed', message: String(error), path: 'neo-metadata-pixel-verification' }]))
      .finally(() => setRunning(undefined))
  }
  const runCanvasComparison = (id: 'neutral' | 'pixel' | 'neo-retro', resolution: PngResolution) => {
    const preset = LEGEND_FONT_PRESETS.find(item => item.id === id)!
    const key = `${id}-${resolution}`
    setCanvasRunning(key); setProbeIssues([]); setCanvasStatus('')
    const settings = { ...createInitialImageExportSettings(probeLayout), padding: .5, showGroups: true, showLegends: true }
    const product = id === 'neo-retro' || resolution !== 128 ? Promise.resolve(undefined)
      : runPngTechnicalProbe(probeLayout, preset)
    void Promise.all([runCanvasLegendProbe(probeLayout, settings, preset, resolution), product]).then(([result, reference]) => {
      setCanvasResults(previous => {
        const old = previous[key]
        if (old) releaseCanvasLegendProbe(old)
        const next = { ...previous, [key]: result }
        canvasResultsRef.current = next
        return next
      })
      if (reference) setProbeResults(previous => {
        const old = previous[id]
        if (old) releasePngProbe(old)
        const next = { ...previous, [id]: reference }
        probeResultsRef.current = next
        return next
      })
      setCanvasStatus(`${preset.label} ${resolution} px/u · ${result.loadedFace} · ${result.width} × ${result.height}px`)
    }, error => setProbeIssues(error instanceof ImageExportFailure
      ? error.issues.map(item => ({ ...item, severity: 'error' as const }))
      : [{ severity: 'error', code: 'image.png_blob_failed', message: String(error), path: 'canvas-legend' }]))
      .finally(() => setCanvasRunning(undefined))
  }
  return <main className="image-export-showcase"><header>
    <p>indiviJewel Box · Layout Editor</p><h1>{t('showcase.imageExport.title')}</h1>
    <p>{t('showcase.imageExport.status')}</p><p>{t('showcase.imageExport.intro')}</p>
  </header>
  <section aria-labelledby="image-export-production"><h2 id="image-export-production">{t('showcase.imageExport.production')}</h2>
    <label className="inspector-field"><span>{t('showcase.imageExport.fixture')}</span><select value={fixtureIndex}
      onChange={event => reset(Number(event.target.value))}>{IMAGE_EXPORT_SHOWCASE_FIXTURES.map((item, index) =>
        <option key={item.name} value={index}>{item.name}</option>)}</select></label>
    <p>{selected.description}</p>
    <button type="button" onClick={() => reset(fixtureIndex)}>{t('showcase.imageExport.reset')}</button>
    <DisplayPreferenceEditor key={String(fixtureIndex)} layout={selected.layout} documentSession={session} showLifecycleStatus />
  </section>
  <section aria-labelledby="image-export-fonts"><h2 id="image-export-fonts">{t('showcase.imageExport.fonts')}</h2>
    <p>{t('showcase.imageExport.fontsHelp')}</p><div className="image-font-grid">{LEGEND_FONT_PRESETS.map((preset, index) => {
      const visual = computeLayoutVisual(probeLayout, { legendFont: legendFontRenderSpec(preset), showGroups: true, showLegends: true })
      const displayName = legendFontDisplayName(preset.id, t)
      return <article key={preset.id}><h3>{preset.label}</h3><p>{displayName} · {preset.fontWeight}</p>
        <svg role="img" aria-label={`${preset.label} ${displayName}`} viewBox="-1.5 -0.5 7 3.5">
          <LayoutArtwork visual={visual} resourceNamespace={`image-font-${index}`} /></svg></article>
    })}</div>
  </section>
  <section aria-labelledby="png-probe"><h2 id="png-probe">{t('showcase.imageExport.pngProbe')}</h2>
    <p>{t('showcase.imageExport.pngProbeHelp')}</p><div className="png-probe-actions">{PROBE_IDS.map(id => {
      const preset = LEGEND_FONT_PRESETS.find(item => item.id === id)!
      return <button key={id} type="button" disabled={running !== undefined} onClick={() => runProbe(id)}>
        {running === id ? t('showcase.imageExport.pngRunning', { preset: preset.label }) : t('showcase.imageExport.pngRun', { preset: preset.label })}</button>
    })}
      <button type="button" disabled={running !== undefined} onClick={runFailureProbe}>
        {t('showcase.imageExport.pngFailureRun')}</button>
      <button type="button" disabled={running !== undefined} onClick={runPixelVerification}>{t('showcase.imageExport.pixelVerify')}</button>
      <button type="button" disabled={running !== undefined} onClick={runNeoMetadataPixelVerification}>
        {t('showcase.imageExport.neoMetadataPixelVerify')}</button>
    </div>
    {probeIssues.length > 0 && <IssueList issues={probeIssues} kind="export" />}
    <div className="png-probe-grid">{PROBE_IDS.map(id => {
      const preset = LEGEND_FONT_PRESETS.find(item => item.id === id)!
      const result = probeResults[id]
      return <article key={id}><h3>{preset.label} ({legendFontDisplayName(preset.id, t)})</h3>
        {result ? <><img src={result.url} alt={`${preset.label} PNG technical probe`} />
          <p>{result.width} × {result.height}px · image/png</p></> : <p>{t('showcase.imageExport.pngNotRun')}</p>}</article>
    })}</div>
    <p>{t('showcase.imageExport.pngBoundary')}</p>
    {pixelResult && <p role="status">{t('showcase.imageExport.pixelResult', { mode: t(`showcase.imageExport.pixelMode.${pixelMode}`), document: pixelResult.document.join(', '),
      transparent: pixelResult.transparent.join(', '), width: pixelResult.width, height: pixelResult.height })}</p>}
  </section>
  <section aria-labelledby="neo-canvas-probe"><h2 id="neo-canvas-probe">{t('showcase.imageExport.neoProbe')}</h2>
    <p>{t('showcase.imageExport.neoProbeHelp')}</p>
    <div className="png-probe-actions">
      {([['neutral', 128], ['pixel', 128], ['neo-retro', 64], ['neo-retro', 128], ['neo-retro', 256]] as const)
        .map(([preset, resolution]) => <button key={`${preset}-${resolution}`} type="button"
          disabled={canvasRunning !== undefined} onClick={() => runCanvasComparison(preset, resolution)}>
          {t('showcase.imageExport.canvasRun', {
            preset: LEGEND_FONT_PRESETS.find(item => item.id === preset)!.label, resolution,
          })}</button>)}
    </div>
    {canvasStatus && <p role="status">{canvasStatus}</p>}
    {probeIssues.length > 0 && <IssueList issues={probeIssues} kind="export" />}
    <div className="canvas-legend-comparison-grid">{(['neutral', 'pixel', 'neo-retro'] as const).map((id, index) => {
      const preset = LEGEND_FONT_PRESETS.find(item => item.id === id)!
      const resolution = id === 'neo-retro' ? 128 : 128
      const result = canvasResults[`${id}-${resolution}`]
      const visual = computeLayoutVisual(probeLayout, { legendFont: legendFontRenderSpec(preset), showGroups: true, showLegends: true })
      return <article key={id}><h3>{preset.label} ({legendFontDisplayName(preset.id, t)})</h3>
        <div className="canvas-legend-comparison-pair"><figure><figcaption>{t('showcase.imageExport.canvasReference', { preset: preset.label })}</figcaption>
          {id !== 'neo-retro' && probeResults[id]
            ? <img src={probeResults[id].url} alt={`${preset.label} product PNG reference`} />
            : <svg role="img" aria-label={`${preset.label} Webfont SVG reference`}
              viewBox={result ? `${result.bounds.minX} ${result.bounds.minY} ${result.bounds.maxX - result.bounds.minX} ${result.bounds.maxY - result.bounds.minY}` : '-1.5 -0.5 7 3.5'}>
              <LayoutArtwork visual={visual} resourceNamespace={`canvas-reference-${index}`} /></svg>}</figure>
          <figure><figcaption>{t('showcase.imageExport.canvasResult', { preset: preset.label })}</figcaption>
            {result ? <><img src={result.url} alt={`${preset.label} Canvas Legend comparison`} />
              <button type="button" onClick={() => downloadExportBlob(result.blob, `${id}-canvas-legend-${resolution}.png`)}>
                {t('showcase.imageExport.canvasDownload')}</button></> : <p>{t('showcase.imageExport.canvasNotRun')}</p>}</figure></div>
      </article>
    })}</div>
    <div className="png-probe-grid">{([64, 256] as const).map(resolution => {
      const result = canvasResults[`neo-retro-${resolution}`]
      return <article key={resolution}><h3>Neo Retro · {resolution} px/u</h3>
        {result ? <><img src={result.url} alt={`Neo Retro Canvas Legend ${resolution} px/u`} />
          <p>{result.width} × {result.height}px</p></> : <p>{t('showcase.imageExport.canvasNotRun')}</p>}</article>
    })}</div>
  </section></main>
}
