export const canvas = {
  palette: { title: 'Keys to add', instruction: 'Drag a key onto the canvas, or choose one and click / tap the canvas.', placement: 'Placing {{preset}} · Esc to cancel', cancel: 'Cancel |placement', place: 'Place {{preset}}', add: 'Add key',
    kind: { label: 'What to add', key: 'Key', set: 'Set' },
    sets: {
      instruction: 'Drag a set onto the canvas, or choose one and click / tap the canvas.',
      names: { blank: 'Blank', numpad: 'Numpad', alphas: 'Alphas', 'alphas-ortho': 'Alphas (ortho)', numbers: 'Numbers', 'function-row': 'Function row', 'bottom-row-625': 'Bottom row (6.25u spacebar)', 'bottom-row-7': 'Bottom row (7u spacebar)', 'modifiers-left': 'Modifiers (left)', 'modifiers-right': 'Modifiers (right)', arrows: 'Arrows', navigation: 'Navigation' },
      cards: { blank: 'Blank', numpad: 'Numpad', alphas: 'Alphas', 'alphas-ortho': 'Alphas (ortho)', numbers: 'Numbers', 'function-row': 'Function row', 'bottom-row-625': 'Bottom row (6.25u)', 'bottom-row-7': 'Bottom row (7u)', 'modifiers-left': 'Mods (left)', 'modifiers-right': 'Mods (right)', arrows: 'Arrows', navigation: 'Navigation' },
      chooseAnother: 'Choose another set', legends: 'Add legends', blankSize: 'Blank {{columns}} × {{rows}}',
      placing_one: 'Placing {{name}} ({{count}} key) · Esc to cancel', placing_other: 'Placing {{name}} ({{count}} keys) · Esc to cancel', settings: '{{name}} settings',
      columns: 'Cols', rows: 'Rows', fewerColumns: 'Fewer columns', moreColumns: 'More columns', fewerRows: 'Fewer rows', moreRows: 'More rows',
      pitch: 'Pitch', detail_one: '{{profile}} / {{mount}} / {{count}} key / {{width}} × {{height}}u ({{widthMm}} × {{heightMm}}mm)',
      detail_other: '{{profile}} / {{mount}} / {{count}} keys / {{width}} × {{height}}u ({{widthMm}} × {{heightMm}}mm)',
    } },
  lifecycle: { duplicate: 'Duplicate keys', copy: 'Copy keys', paste: 'Paste', delete: 'Delete keys', clipboard: 'Copied keys', clipboardEmpty: 'Empty', clipboardSummary: '{{kind}} · {{keys}} keys · {{pastes}} pastes', clipboardKeys: 'Keys', clipboardGroup: 'Group' },
  selectionMode: { controls: 'Selection mode', select: 'Select', pan: 'Move view', multiSelect: 'Multi-select', help: 'Turn off to move the selected keys.', hint: { select: 'Tap a key to select it, drag to move it. Drag over empty space to select an area.', multi: 'Tapping a key adds it to the selection. Tap it again to remove it.', pan: 'Drag with one finger to move the view. Pinch with two fingers to zoom.' }, toggleAria: 'Multi-select: {{state}}' },
  transform: {
    controls: 'Transform controls', undo: 'Undo', redo: 'Redo', mode: 'Transform mode', resize: 'Resize', rotate: 'Rotate', rotateIndividual: 'Rotate individual', rotateIndividualAria: 'Rotate keys individually', rotateSelection: 'Rotate selection', rotateIndividualCompactLine1: 'Rotate keys', rotateIndividualCompactLine2: 'individually', rotateSelectionCompactLine1: 'Rotate', rotateSelectionCompactLine2: 'selection', fineControls: 'Fine controls', anchor: 'Rotation pivot', pivot: 'Pivot', anchorValue: 'Rotation pivot {{anchor}}', relative: 'Relative rotation in degrees', rotateBy: 'Rotate by', rotateByAria: 'Rotate by degrees', primarySize: 'Primary shape size in u', primaryWidth: 'Width in u', primaryHeight: 'Height in u', apply: 'Apply', rotationError: 'Use -360 to 360.', resizeError: 'Use values greater than 0.',
  },
  viewport: { label: 'Playground', canvas: '{{label}} canvas', controls: 'View controls', zoomIn: 'Zoom in', zoomOut: 'Zoom out', fit: 'Fit layout', zoomScale: 'Zoom scale',
    zoomMenu: { button: 'Zoom {{zoom}}', title: 'Zoom', reset: 'Reset to 100%', pinch: 'You can also pinch to zoom.' },
    cheatSheet: { open: 'Controls', title: 'Controls', items: {
      select: { input: 'Click / Tap', action: 'Select' }, multi: { input: 'Multi-select or Shift', action: 'Add / toggle' },
      marquee: { input: 'Drag over empty space', action: 'Select an area' }, move: { input: 'Drag a key', action: 'Move' },
      handle: { input: 'Drag a handle', action: 'Rotate / resize' }, clipboard: { input: 'Ctrl/Cmd+C / V', action: 'Copy / paste (on the canvas)' },
      delete: { input: 'Delete', action: 'Delete selected keys' }, escape: { input: 'Esc', action: 'Clear selection / cancel' },
      wheel: { input: 'Wheel', action: 'Zoom in / out' }, pan: { input: 'Space + left drag, or middle drag', action: 'Move view' },
    } },
  },
} as const
