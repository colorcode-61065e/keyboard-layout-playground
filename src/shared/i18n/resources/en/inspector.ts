export const inspector = {
  inspector: {
    title: 'Details',
    target: 'Details target',
    gestureActive: 'Gesture active',
    tabs: { selection: 'Objects', entities: 'Groups & tags', settings: 'Settings' },
    selection: {
      title: 'Selected objects', empty: 'Select keys or parts to edit their settings here.', key: 'Key', selectedCount_one: '{{count}} key selected', selectedCount_other: '{{count}} keys selected', headingCount_one: '{{count}} key', headingCount_other: '{{count}} keys',
      warningTotal: '{{count}} · open each section to review',
      sections: { geometry: 'Geometry', rotation: 'Rotation', style: 'Style', switch: 'Switch', legend: 'Legend', membership: 'Membership' },
      summaries: { width: 'Width', height: 'Height', profile: 'Profile', color: 'Color', baseColor: 'Base color', stoneColor: 'Stone color', switchMount: 'Switch type', defaultSize: 'Default size', defaultColor: 'Default color', tagCount_one: '{{group}} / {{count}} tag', tagCount_other: '{{group}} / {{count}} tags', positionCount_one: '{{count}} position', positionCount_other: '{{count}} positions' },
    },
    fields: {
      positionX: 'Position X', positionY: 'Position Y', width: 'Width', height: 'Height', secondary: 'Secondary shape', addSecondary: 'Add secondary shape', removeSecondary: 'Remove secondary shape', offsetX: 'Offset X', offsetY: 'Offset Y', secondaryWidth: 'Secondary shape width', secondaryHeight: 'Secondary shape height', stepped: 'Stepped', profileRowUnused: 'This profile does not use rows.',
      rotation: 'Rotation', rotationAbsolute: 'Rotation', rotationHelp: 'Degrees, shown from -180° to 180° (stored as 0°–360°)', style: 'Style', profile: 'Profile', profileRow: 'Profile row', baseColor: 'Base color', stoneColor: 'Stone color', color: 'Color', switch: 'Switch', switchMount: 'Switch type', unspecified: 'Unspecified', other: 'Other',
      notApplicable: 'Not applicable', applyField: 'Apply {{field}}', colorPicker: '{{field}} picker', colorPickerTitle: '{{state}} — choose a new color', colorStateHelp: '{{state}} · Choose a color; the color the picker starts on is temporary.',
      multiTitle: '{{section}} · {{count}} keys', multiHelp: 'Only the field you edit is applied to all selected keys.', primarySizeHelp: 'Changes the primary shape size only. Position, rotation and the secondary shape stay as they are.', mixedProfilesHelp: 'The keys have different profiles. Make the profile the same before changing colors.', legendOverridesHelp: 'Position color and size overrides are kept.',
    },
    parts: {
      trackball: 'Trackball', board: 'Controller board', ballDiameter: 'Ball diameter', baseWidth: 'Base width', baseHeight: 'Base height', guideBase: 'Set base to the usual size', fitBase: 'Fit base to the ball',
      ballOffsetX: 'Ball offset X', ballOffsetY: 'Ball offset Y', ballColor: 'Ball color', baseColor: 'Base color',
      baseHelp: 'The position is the top left of the base. The ball offset is from the middle of the base, positive to the right and down. A base fitted to the ball is not drawn.',
      boardType: 'Type', boardTypes: { 'pro-micro': 'Pro Micro type', xiao: 'XIAO', 'rp2040-zero': 'RP2040-Zero', pico: 'Raspberry Pi Pico', free: 'Custom' }, boardName: 'Name',
      boardHelp: 'Sizes are approximate. Choosing a type sets the size and the name. Changing the width or the height makes it Custom.', quarterTurns: 'Quarter turns', rotationAll: 'Rotation (all selected)',
      encoder: 'Knob', diameter: 'Diameter', width: 'Footprint width', height: 'Footprint height', push: 'Push switch', selected: '{{items}} selected',
      footprintHelp: 'The position is the top left of the footprint. The knob is in the middle of it.',
    },
    legend: {
      title: 'Legend', defaults: 'Defaults', position: 'Position', front: 'Front', selected: 'Selected: {{position}}', text: 'Legend text', multilineHelp: 'Multiline legend may not be representable in KLE.', defaultColor: 'Default legend color', positionColor: 'Position legend color', defaultSize: 'Default legend size', positionSize: 'Position legend size', colorMode: '{{scope}} legend color mode', builtInColor: 'Standard (#000000)', useDefault: 'Use default', useDefaultValue: 'Use default ({{value}})', useBuiltIn: 'Use standard', builtIn: 'Standard', custom: 'Custom', override: 'Override', builtInSize: 'Standard (3)', customValue: 'Current custom value: {{value}}', topPositions: 'Top legend positions', frontPositions: 'Front legend positions', positionAria: 'Legend position {{position}}', hasData: '{{position}} has a legend', effectiveColor: 'Effective color', effectiveSize: 'Effective size', klePreserved: 'KLE HTML preserved', clearPosition: 'Clear position',
      moveTitle: 'Move Legend', from: 'From', to: 'To', moveAria: 'Move Legend {{field}}', move: 'Move', moveHelp: 'Moves text, position color, size and preserved KLE HTML together. Key defaults stay unchanged.', moveCollision_one: '{{count}} selected key already has a legend at {{position}}. Nothing will be moved.', moveCollision_other: '{{count}} selected keys already have a legend at {{position}}. Nothing will be moved.', moveStatus: { rejected: 'This move cannot be made.', noop: 'No changes.', moved: 'Legend moved.' },
      positions: { topLeft: 'Top left', topCenter: 'Top center', topRight: 'Top right', centerLeft: 'Center left', center: 'Center', centerRight: 'Center right', bottomLeft: 'Bottom left', bottomCenter: 'Bottom center', bottomRight: 'Bottom right', frontLeft: 'Front left', frontCenter: 'Front center', frontRight: 'Front right' },
    },
  },
  entities: {
    title: 'Groups & tags', groups: 'Groups', tags: 'Tags', group: 'Group', tag: 'Tag', membership: 'Membership', noKey: 'No key selected', appliesOne: 'Applies to the selected key.', appliesMany: 'Applies to all {{count}} selected keys.', appliesItems: 'Applies to the selection: {{items}}.', groupMembership: 'Group membership', tagMemberships: 'Tag memberships', noTags: 'No tags', missingGroup: 'Missing group ({{id}})', missingGroupSummary: 'Missing group', missingTags: 'Missing tags', duplicateTag: 'Duplicate {{tagId}} on {{keyId}}', remove: 'Remove',
    state: { checked: 'Selected', mixed: 'Mixed values', unchecked: 'Not selected' },
    id: 'ID', name: 'Name', color: 'Color', groupNoun: 'group', tagNoun: 'tag', newGroup: 'New group', newTag: 'New tag', newId: 'New {{kind}} ID', newName: 'New {{kind}} name', newColor: 'New {{kind}} color', newColorPicker: 'New {{kind}} color picker', invalidColor: 'Invalid color will be preserved with a warning.', count_one: '{{count}}', count_other: '{{count}}', outsideSearch: 'Shown because it is open, though it does not match the search',
    entityId: 'ID', members: 'Members', selectMembers: 'Select members', duplicateGroup: 'Duplicate group', copyGroup: 'Copy group', deleteGroup: 'Delete group', deleteTag: 'Delete tag', deleteConfirm: 'Delete {{kind}} confirmation', groupDeletePrompt: 'This group has {{count}} member keys.', tagDeletePrompt: 'Remove this tag from {{count}} member keys?', deleteGroupOnly: 'Delete group only', deleteGroupKeys: 'Delete group and member keys', groupDeleteItemsPrompt: 'Members of this group: {{items}}.', tagDeleteItemsPrompt: 'Remove this tag from {{items}}?', deleteGroupItems: 'Delete group and all members',
    open: 'Open {{target}}', newEntity: '+ New {{kind}}', groupSelected: 'Group selected', search: 'Search {{target}}', searchPlaceholder: 'Search {{target}}…', showingAll: 'Showing all', matches: '{{count}} matches', noMatches: 'No matching {{target}}',
    colorPresets: 'Group color presets', setColorPreset: 'Set group color {{name}} {{color}}', currentCustomColor: 'Current custom color', currentInvalidColor: 'Current invalid color · preserved with warning', colorPicker: '{{kind}} color picker',
    colors: { coral: 'Coral', orange: 'Orange', yellow: 'Yellow', lime: 'Lime', green: 'Green', teal: 'Teal', cyan: 'Cyan', blue: 'Blue', violet: 'Violet', pink: 'Pink' },
  },
} as const
