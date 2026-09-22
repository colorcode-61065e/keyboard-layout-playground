import { LayoutEditorPage } from './app/LayoutEditorPage'
import { LEGEND_FONT_FACE_CSS } from './shared/legend-fonts/registry'

export function ProductionApp() {
  return <>
    <style>{LEGEND_FONT_FACE_CSS}</style>
    <LayoutEditorPage />
  </>
}

export default ProductionApp
