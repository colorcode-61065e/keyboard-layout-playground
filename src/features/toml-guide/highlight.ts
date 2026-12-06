/**
 * A small highlighter for the guide's own snippets. It only colours text; it never validates,
 * and every character of the input appears in exactly one token, in order.
 */
export type CodeLanguage = 'toml' | 'json'
export type TokenKind = 'plain' | 'comment' | 'table' | 'key' | 'string' | 'number' | 'literal' | 'punctuation'
export interface CodeToken { readonly kind: TokenKind; readonly text: string }

const STRING = String.raw`"(?:[^"\\\n]|\\.)*"`
const NUMBER = String.raw`[-+]?\d[\d_]*(?:\.\d+)?(?:[eE][-+]?\d+)?`

// Alternatives in priority order; group index (from 1) maps to the kind at the same position.
const RULES: Record<CodeLanguage, readonly (readonly [TokenKind, string])[]> = {
  toml: [
    ['comment', '#[^\\n]*'],
    // Table headers sit at the start of a line; inline arrays never do in valid TOML.
    ['table', String.raw`(?<=^[ \t]*)\[\[?[^\]\n]*\]\]?`],
    ['key', String.raw`[A-Za-z0-9_-]+(?=[ \t]*=)`],
    ['string', STRING],
    ['literal', String.raw`\b(?:true|false)\b`],
    ['number', NUMBER],
    ['punctuation', String.raw`[[\]{}=,.]`],
  ],
  json: [
    ['key', STRING + String.raw`(?=\s*:)`],
    ['string', STRING],
    ['literal', String.raw`\b(?:true|false|null)\b`],
    ['number', NUMBER],
    ['punctuation', String.raw`[[\]{}:,]`],
  ],
}

const PATTERNS = Object.fromEntries(Object.entries(RULES).map(([language, rules]) =>
  [language, new RegExp(rules.map(([, source]) => `(${source})`).join('|'), 'gm')])) as Record<CodeLanguage, RegExp>

export function highlightCode(text: string, language: CodeLanguage): CodeToken[] {
  const tokens: CodeToken[] = []
  const pattern = new RegExp(PATTERNS[language])
  let last = 0
  for (const match of text.matchAll(pattern)) {
    if (match.index > last) tokens.push({ kind: 'plain', text: text.slice(last, match.index) })
    const group = match.findIndex((value, index) => index > 0 && value !== undefined)
    tokens.push({ kind: RULES[language][group - 1][0], text: match[0] })
    last = match.index + match[0].length
  }
  if (last < text.length) tokens.push({ kind: 'plain', text: text.slice(last) })
  return tokens
}
