// The Playground's entry (index.html), and the development app's.
import { LayoutEditorPage } from './app/LayoutEditorPage'
import { renderApplication, startProductionPage } from './entries/start'

if (import.meta.env.DEV) {
  void import('./DevelopmentApp.tsx').then(({ default: DevelopmentApp }) => renderApplication(<DevelopmentApp />))
} else {
  startProductionPage('layout-sandbox', LayoutEditorPage)
}
