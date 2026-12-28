import { Fragment } from 'react'

/**
 * Text that wraps only between its phrases, which `|` separates in the translation. The element around it needs
 * `word-break: keep-all`, since Japanese otherwise wraps after any character, and `wholeText()` as its
 * `aria-label`: Chrome puts a space into the name for each `<wbr>`.
 */
export function Phrases({ text }: { text: string }) {
  return text.split('|').map((phrase, index) => <Fragment key={index}>{index > 0 && <wbr />}{phrase}</Fragment>)
}
