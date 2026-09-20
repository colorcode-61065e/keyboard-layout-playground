import { LayoutEditorPage } from './app/LayoutEditorPage'
import { SettingsShowcase } from './app/SettingsShowcase'
import { LifecycleShowcase } from './app/LifecycleShowcase'
import { IoShowcase } from './app/IoShowcase'
import { LEGEND_FONT_FACE_CSS } from './shared/legend-fonts/registry'
import { RenderingShowcase } from './features/layout-editor/rendering/RenderingShowcase'
import { ViewportShowcase } from './features/layout-editor/viewport/ViewportShowcase'
import { SelectionShowcase } from './features/layout-editor/selection/SelectionShowcase'
import { MoveShowcase } from './features/layout-editor/move/MoveShowcase'
import { TransformShowcase } from './features/layout-editor/controls/TransformShowcase'
import { PropertyShowcase } from './features/layout-editor/inspector/PropertyShowcase'
import { LegendShowcase } from './features/layout-editor/inspector/LegendShowcase'
import { EntityShowcase } from './features/layout-editor/entities/EntityShowcase'
import { I18nShowcase } from './app/I18nShowcase'
import { ImageExportShowcase } from './app/ImageExportShowcase'
import { LanguageSelect } from './app/i18n/LanguageSelect'
import { useTranslation } from 'react-i18next'
import './App.css'

export default function App() {
  const { t } = useTranslation()
  const showcase = new URLSearchParams(window.location.search).get('showcase')
  const editor = new URLSearchParams(window.location.search).has('editor')
  const lifecycle = showcase === 'lifecycle'
  const io = showcase === 'io'
  const settings = showcase === 'settings'
  const viewport = showcase === 'viewport'
  const selection = showcase === 'selection'
  const move = showcase === 'move'
  const transform = showcase === 'transform'
  const property = showcase === 'property'
  const legend = showcase === 'legend'
  const entities = showcase === 'entities'
  const i18n = showcase === 'i18n'
  const imageExport = showcase === 'image-export'
  return <>
    <style>{LEGEND_FONT_FACE_CSS}</style>
    <header className="app-common-header"><nav className="showcase-nav" aria-label={t('app.nav.showcases')}>
      <a href="/?editor" aria-current={editor ? 'page' : undefined}>{t('app.nav.editor')}</a>
      <a href="/?showcase=i18n" aria-current={i18n ? 'page' : undefined}>{t('app.nav.i18n')}</a>
      <a href="/?showcase=image-export" aria-current={imageExport ? 'page' : undefined}>{t('app.nav.imageExport')}</a>
      <a href="/?showcase=io" aria-current={io ? 'page' : undefined}>Phase 12 I/O</a>
      <a href="/?showcase=lifecycle" aria-current={lifecycle ? 'page' : undefined}>Phase 11E Lifecycle</a>
      <a href="/?showcase=settings" aria-current={settings ? 'page' : undefined}>Phase 11D Settings</a>
      <a href="/" aria-current={!io && !editor && !lifecycle && !settings && !viewport && !selection && !move && !transform && !property && !legend && !entities && !i18n && !imageExport ? 'page' : undefined}>Phase 8A Final Baseline</a>
      <a href="/?showcase=viewport" aria-current={viewport ? 'page' : undefined}>Phase 8B Viewport</a>
      <a href="/?showcase=selection" aria-current={selection ? 'page' : undefined}>Phase 9A Selection</a>
      <a href="/?showcase=move" aria-current={move ? 'page' : undefined}>Phase 9B Move</a>
      <a href="/?showcase=transform" aria-current={transform ? 'page' : undefined}>Phase 10 Transform</a>
      <a href="/?showcase=property" aria-current={property ? 'page' : undefined}>Phase 11A Inspector</a>
      <a href="/?showcase=legend" aria-current={legend ? 'page' : undefined}>Phase 11B Legend</a>
      <a href="/?showcase=entities" aria-current={entities ? 'page' : undefined}>Phase 11C Entities</a>
    </nav><LanguageSelect /></header>
    {editor ? <LayoutEditorPage /> : imageExport ? <ImageExportShowcase /> : i18n ? <I18nShowcase /> : io ? <IoShowcase /> : lifecycle ? <LifecycleShowcase /> : settings ? <SettingsShowcase /> : entities ? <EntityShowcase /> : legend ? <LegendShowcase /> : property ? <PropertyShowcase /> : transform ? <TransformShowcase /> : move ? <MoveShowcase /> : selection ? <SelectionShowcase /> : viewport ? <ViewportShowcase /> : <RenderingShowcase />}
  </>
}
