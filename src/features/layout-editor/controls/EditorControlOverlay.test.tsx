import { expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { selectKeys } from '../../../core/editor/selectionState'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { computeEditorControlVisual } from './controlVisual'
import { EditorControlOverlay } from './EditorControlOverlay'

it('renders controls in a pointer-transparent Editor-only layer with fixed-px-derived strokes', () => {
  const layout = createDefaultLayout({ name: 'Overlay' })
  layout.keys = [{ ...createDefaultKey({ id: 'key', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } }), rotation: 15 }]
  const selection = selectKeys(layout.keys, ['key'])
  const resize = computeEditorControlVisual(layout, selection, 'resize', 'center', 80)
  const resizeMarkup = renderToStaticMarkup(<EditorControlOverlay visual={resize}
    activeTarget={resize.resizeHandles[0].target} invalid />)
  expect(resizeMarkup).toContain('data-layer="editor-control-overlay"')
  expect(resizeMarkup).toContain('pointer-events="none"')
  expect(resizeMarkup.match(/data-control-resize-handle=/g)).toHaveLength(8)
  expect(resizeMarkup).toContain('data-control-invalid="true"')
  expect(resizeMarkup).toContain('stroke="var(--ij-color-danger)"')
  expect(resizeMarkup).toContain('stroke-width="0.0125"')
  const rotate = computeEditorControlVisual(layout, selection, 'rotate-individual', 'top-left', 80)
  const rotateMarkup = renderToStaticMarkup(<EditorControlOverlay visual={rotate} />)
  expect(rotateMarkup).toContain('data-control-pivot=""')
  expect(rotateMarkup).toContain('data-control-rotation-handle=""')
  expect(rotateMarkup).toContain('stroke="var(--ij-color-accent)"')
  expect(rotateMarkup).toContain('fill="var(--ij-color-surface)"')
  expect(rotateMarkup).not.toContain('data-control-resize-handle=')
})
