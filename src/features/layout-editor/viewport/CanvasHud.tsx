import type { SelectionState } from '../../../core/editor/selectionState'
import type { Anchor } from '../../../core/geometry/rect'
import type { KeyboardLayout } from '../../../core/model/layout'
import type { UiMessageDescriptor } from '../feedback/uiMessageDescriptor'
import { UiMessage } from '../feedback/UiMessage'
import { HistoryHudControls, TransformHudControls } from '../controls/EditorTransformToolbar'
import type { TransformMode } from '../controls/types'
import { HudIconButton } from './HudIcon'
import { useTranslation } from 'react-i18next'
import { useId } from 'react'

export function CanvasHud({ layout, selection, multiSelectMode, toggleMultiSelect, busy,
  canUndo, canRedo, undo, redo, measured, zoomInDisabled, zoomOutDisabled, zoomIn, zoomOut, fit,
  canPaste, duplicate, copy, paste, remove, message, mode, anchor, setMode, setAnchor,
  applyNumericResize, applyNumericRotation }: {
  layout: KeyboardLayout
  selection: SelectionState
  multiSelectMode: boolean
  toggleMultiSelect: () => void
  busy: boolean
  canUndo: boolean
  canRedo: boolean
  undo: () => void
  redo: () => void
  measured: boolean
  zoomInDisabled: boolean
  zoomOutDisabled: boolean
  zoomIn: () => void
  zoomOut: () => void
  fit: () => void
  canPaste: boolean
  duplicate: () => void
  copy: () => void
  paste: () => void
  remove: () => void
  message?: UiMessageDescriptor
  mode: TransformMode
  anchor: Anchor
  setMode: (mode: TransformMode) => void
  setAnchor: (anchor: Anchor) => void
  applyNumericResize: (values: { width?: number; height?: number }) => boolean
  applyNumericRotation: (deltaDegrees: number) => boolean
}) {
  const { t } = useTranslation()
  const helpId = useId()
  const hasSelection = selection.selectedKeyIds.length > 0
  return <div className="canvas-hud" data-canvas-hud>
    <div className="hud-multi hud-cluster" role="group" aria-label={t('selectionMode.controls')}>
      <button type="button" aria-pressed={multiSelectMode} disabled={busy}
        aria-label={t('selectionMode.toggleAria', { state: t(multiSelectMode ? 'common.on' : 'common.off') })}
        aria-describedby={helpId} onClick={toggleMultiSelect}>
        <span aria-hidden="true" className="hud-multi-mark">{multiSelectMode ? '✓' : '+'}</span>
        <span>{t('selectionMode.multiSelect')}</span>
      </button>
      <span id={helpId} className="visually-hidden">{t('selectionMode.help')}</span>
    </div>
    <HistoryHudControls interactionActive={busy} canUndo={canUndo} canRedo={canRedo} undo={undo} redo={redo}/>
    {(hasSelection || canPaste) && <div className="hud-lifecycle hud-cluster" role="group" aria-label={t('lifecycle.controls')}>
      <HudIconButton icon="duplicate" label={t('lifecycle.duplicate')} data-inspector-navigation="" data-lifecycle-intent=""
        disabled={busy || !hasSelection} onClick={duplicate}/>
      <HudIconButton icon="copy" label={t('lifecycle.copy')} data-inspector-navigation="" data-lifecycle-intent=""
        disabled={busy || !hasSelection} onClick={copy}/>
      <HudIconButton icon="paste" label={t('lifecycle.paste')} data-inspector-navigation="" data-lifecycle-intent=""
        disabled={busy || !canPaste} onClick={paste}/>
      <HudIconButton icon="delete" label={t('lifecycle.delete')} data-inspector-navigation="" data-lifecycle-intent=""
        className="hud-delete" disabled={busy || !hasSelection} onClick={remove}/>
    </div>}
    <div className="hud-zoom hud-cluster" role="group" aria-label={t('viewport.controls')}>
      <HudIconButton icon="zoom-in" label={t('viewport.zoomIn')} disabled={!measured || busy || zoomInDisabled} onClick={zoomIn}/>
      <HudIconButton icon="zoom-out" label={t('viewport.zoomOut')} disabled={!measured || busy || zoomOutDisabled} onClick={zoomOut}/>
      <HudIconButton icon="fit" label={t('viewport.fit')} disabled={!measured || busy} onClick={fit}/>
    </div>
    {hasSelection && <TransformHudControls layout={layout} selection={selection} mode={mode} anchor={anchor}
      interactionActive={busy} setMode={setMode} setAnchor={setAnchor}
      applyNumericResize={applyNumericResize} applyNumericRotation={applyNumericRotation}/>}
    <UiMessage message={message} className="hud-feedback hud-cluster"/>
  </div>
}
