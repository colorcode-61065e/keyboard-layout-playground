import { useState } from 'react'
import { DisplayPreferenceEditor } from './DisplayPreferenceEditor'
import { createInitialLayout } from './initialLayout'

export function LayoutEditorPage() {
  const [layout] = useState(createInitialLayout)
  return <main className="layout-editor-page"><header><p>indiviJewel Studio</p><h1>Layout Editor</h1>
    <p>Edit the example layout. Open Settings to adjust the grid, display, and legend font.</p>
  </header><DisplayPreferenceEditor layout={layout} /></main>
}
