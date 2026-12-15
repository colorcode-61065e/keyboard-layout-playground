import './shared/i18n/showcaseResources'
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
import { LanguageSelect } from './shared/i18n/LanguageSelect'
import { TouchShowcase } from './app/TouchShowcase'
import { VisualDesignShowcase } from './app/VisualDesignShowcase'
import { useTranslation } from 'react-i18next'
import { ProductionApp } from './App'
import { findProductionPage } from './app/productionRouting'
import './App.css'
import './app/showcases.css'

export default function DevelopmentApp() {
  const { t } = useTranslation()
  const showcase = new URLSearchParams(window.location.search).get('showcase')
  const editor = new URLSearchParams(window.location.search).has('editor')
  // Production pages also open at their own path so links between them work in development.
  // The Showcase entries share the top page's path and are told apart by their query.
  const productionPage = findProductionPage(window.location.pathname)
  if (productionPage !== undefined && showcase === null && !editor) return <ProductionApp page={productionPage} />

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
  const touch = showcase === 'touch'
  const visualDesign = showcase === 'visual-design'
  return <>
    <style>{LEGEND_FONT_FACE_CSS}</style>
    <header className="app-common-header"><nav className="showcase-nav" aria-label={t('app.nav.showcases')}>
      <a href="/?editor" aria-current={editor ? 'page' : undefined}>{t('app.nav.editor')}</a>
      <a href="/?showcase=i18n" aria-current={i18n ? 'page' : undefined}>{t('app.nav.i18n')}</a>
      <a href="/?showcase=image-export" aria-current={imageExport ? 'page' : undefined}>{t('app.nav.imageExport')}</a>
      <a href="/?showcase=touch" aria-current={touch ? 'page' : undefined}>{t('app.nav.touch')}</a>
      <a href="/?showcase=visual-design" aria-current={visualDesign ? 'page' : undefined}>{t('app.nav.visualDesign')}</a>
      <a href="/?showcase=io" aria-current={io ? 'page' : undefined}>{t('app.nav.io')}</a>
      <a href="/?showcase=lifecycle" aria-current={lifecycle ? 'page' : undefined}>{t('app.nav.lifecycle')}</a>
      <a href="/?showcase=settings" aria-current={settings ? 'page' : undefined}>{t('app.nav.settings')}</a>
      <a href="/?showcase=baseline" aria-current={!io && !editor && !lifecycle && !settings && !viewport && !selection && !move && !transform && !property && !legend && !entities && !i18n && !imageExport && !touch && !visualDesign ? 'page' : undefined}>{t('app.nav.baseline')}</a>
      <a href="/?showcase=viewport" aria-current={viewport ? 'page' : undefined}>{t('app.nav.viewport')}</a>
      <a href="/?showcase=selection" aria-current={selection ? 'page' : undefined}>{t('app.nav.selection')}</a>
      <a href="/?showcase=move" aria-current={move ? 'page' : undefined}>{t('app.nav.move')}</a>
      <a href="/?showcase=transform" aria-current={transform ? 'page' : undefined}>{t('app.nav.transform')}</a>
      <a href="/?showcase=property" aria-current={property ? 'page' : undefined}>{t('app.nav.details')}</a>
      <a href="/?showcase=legend" aria-current={legend ? 'page' : undefined}>{t('app.nav.legend')}</a>
      <a href="/?showcase=entities" aria-current={entities ? 'page' : undefined}>{t('app.nav.entities')}</a>
    </nav><LanguageSelect /></header>
    {editor ? <LayoutEditorPage /> : visualDesign ? <VisualDesignShowcase /> : touch ? <TouchShowcase /> : imageExport ? <ImageExportShowcase /> : i18n ? <I18nShowcase /> : io ? <IoShowcase /> : lifecycle ? <LifecycleShowcase /> : settings ? <SettingsShowcase /> : entities ? <EntityShowcase /> : legend ? <LegendShowcase /> : property ? <PropertyShowcase /> : transform ? <TransformShowcase /> : move ? <MoveShowcase /> : selection ? <SelectionShowcase /> : viewport ? <ViewportShowcase /> : <RenderingShowcase />}
  </>
}
