export const DEFAULT_EDITOR_CONTROL_TOKENS = Object.freeze({
  // These values flow only into SVG presentation attributes in the editor overlay.
  color: 'var(--ij-color-accent)',
  fill: 'var(--ij-color-surface)',
  invalidColor: 'var(--ij-color-danger)',
  handleSizePx: 8,
  handleHitSizePx: 18,
  touchHandleHitSizePx: 36,
  pivotMarkerSizePx: 8,
  // The dot on the corner that is on the grid. The border goes around the dot, not into it.
  snapMarkerColor: 'var(--ij-color-selection)',
  snapMarkerBorderColor: 'var(--ij-color-surface)',
  snapMarkerSizePx: 8,
  snapMarkerBorderWidthPx: 2,
  rotationHandleSizePx: 10,
  rotationHandleHitSizePx: 20,
  touchRotationHandleHitSizePx: 40,
  rotationHandleOffsetPx: 28,
  guideWidthPx: 1,
})
