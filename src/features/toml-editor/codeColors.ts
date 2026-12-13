/** The code-* token for each kind of TOML text in the editor (see TomlCodeEditor and tomlCodeColors.test.ts). */
export const CODE_HIGHLIGHT_TOKENS = {
  atom: 'code-table', propertyName: 'code-key', string: 'code-string', number: 'code-number',
  comment: 'code-muted', bracket: 'code-muted',
} as const
