export const tomlEditor = {
  tomlEditor: {
    title: 'KLP TOML Editor',
    about: 'About this editor',
    lead: 'Write KLP TOML and the layout appears as you type. Open the result in the Playground to finish it by moving keys directly.',
    editorLabel: 'KLP TOML',
    placeholder: 'Start with version = 1',
    previewLabel: 'Preview',
    status: {
      ready_one: '{{count}} key',
      ready_other: '{{count}} keys',
      empty: 'No keys or parts',
      error_one: '{{count}} error',
      error_other: '{{count}} errors',
      stale: 'Showing the last layout that loaded until the errors are fixed',
    },
    actions: {
      label: 'Actions',
      openInPlayground: 'Open in Playground',
      openInPlaygroundDisabled: 'Fix the errors to open this in the Playground',
      openFile: 'Open file',
      save: 'Save',
      sample: 'Reset to sample',
      guide: 'Writing guide',
    },
    issues: {
      heading: 'Issues',
      none: 'No issues',
      line: 'Line {{line}}',
      jump: 'Go to line {{line}}',
    },
    fileReadError: 'The file could not be read',
  },
} as const
