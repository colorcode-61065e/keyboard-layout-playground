export const canvas = {
  palette: { title: 'Add keys from the Key Palette', disclosure: 'Toggle key palette for adding keys', instruction: 'Drag to canvas, or select then click / tap.', placement: 'Place {{preset}} · Escape to cancel', cancel: 'Cancel placement', place: 'Place {{preset}}', add: 'Add key' },
  lifecycle: { controls: 'Key lifecycle controls', duplicate: 'Duplicate keys', copy: 'Copy keys', paste: 'Paste', delete: 'Delete keys', clipboard: 'Internal clipboard', clipboardEmpty: 'Empty', clipboardSummary: '{{kind}} · {{keys}} keys · {{pastes}} pastes', clipboardKeys: 'Keys', clipboardGroup: 'Group' },
  selectionMode: { controls: 'Selection mode', select: 'Select', pan: 'Move view', multiSelect: 'Multi-select', help: 'Turn off to move the selected keys.', hint: { select: 'Tap a key to select it, drag to move it. Drag over empty space to select an area.', multi: 'Tapping a key adds it to the selection. Tap it again to remove it.', pan: 'Drag with one finger to move the view. Pinch with two fingers to zoom.' }, toggleAria: 'Multi-select: {{state}}' },
  transform: {
    controls: 'Editor transform controls', history: 'History controls', undo: 'Undo', redo: 'Redo', mode: 'Transform mode', resize: 'Resize', rotate: 'Rotate', rotateIndividual: 'Rotate individual', rotateIndividualAria: 'Rotate keys individually', rotateSelection: 'Rotate selection', rotateIndividualCompactLine1: 'Rotate keys', rotateIndividualCompactLine2: 'individually', rotateSelectionCompactLine1: 'Rotate', rotateSelectionCompactLine2: 'selection', fineControls: 'Fine controls', closeFineControls: 'Close fine controls', anchor: 'Rotation anchor', pivot: 'Pivot', anchorValue: 'Rotation anchor {{anchor}}', relative: 'Relative rotation in degrees', rotateBy: 'Rotate by', rotateByAria: 'Rotate by degrees', primarySize: 'Primary size in u', primaryWidth: 'Primary width in u', primaryHeight: 'Primary height in u', apply: 'Apply', rotationError: 'Use -360 to 360.', resizeError: 'Use values greater than 0.',
  },
  viewport: { label: 'Layout Editor', canvas: '{{label}} canvas', controls: 'Viewport controls', zoomIn: 'Zoom in', zoomOut: 'Zoom out', fit: 'Fit layout', zoomScale: 'Zoom scale',
    zoomMenu: { button: 'Zoom {{zoom}}', title: 'Zoom', reset: 'Reset to 100%', pinch: 'You can also pinch to zoom.' },
    cheatSheet: { open: 'Controls', title: 'Controls cheat sheet', items: {
      select: { input: 'Click / Tap', action: 'Select' }, multi: { input: 'Multi-select or Shift', action: 'Add / toggle' },
      marquee: { input: 'Background drag', action: 'Select area' }, move: { input: 'Key drag', action: 'Move' },
      handle: { input: 'Handle', action: 'Rotate / resize' }, clipboard: { input: 'Copy / Paste', action: 'Ctrl/Cmd+C / V on canvas' },
      delete: { input: 'Delete', action: 'Delete selected keys' }, escape: { input: 'Escape', action: 'Clear selection / cancel' },
      wheel: { input: 'Wheel', action: 'Zoom' }, pan: { input: 'Space + left / middle drag', action: 'Pan' },
    } },
  },
} as const
