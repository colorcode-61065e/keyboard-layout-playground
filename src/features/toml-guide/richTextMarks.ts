/**
 * Guide text marks code with `backticks` and emphasis with **double asterisks**. Translations
 * stay plain strings; only this renderer knows the two marks, so a stray mark shows as text.
 */
const MARKS = /`([^`]+)`|\*\*(.+?)\*\*/g

export type RichTextPart = { kind: 'text' | 'code' | 'strong'; text: string }

export function parseRichText(text: string): RichTextPart[] {
  const parts: RichTextPart[] = []
  let last = 0
  for (const match of text.matchAll(MARKS)) {
    if (match.index > last) parts.push({ kind: 'text', text: text.slice(last, match.index) })
    parts.push(match[1] !== undefined ? { kind: 'code', text: match[1] } : { kind: 'strong', text: match[2] })
    last = match.index + match[0].length
  }
  if (last < text.length) parts.push({ kind: 'text', text: text.slice(last) })
  return parts
}

/** The text a reader sees, without the marks. */
export function plainText(text: string): string {
  return parseRichText(text).map(part => part.text).join('')
}

