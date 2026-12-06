import { Fragment, useMemo } from 'react'
import { highlightCode } from './highlight'
import { parseRichText } from './richTextMarks'

/** Inline code with the same box and colours wherever it appears: prose, headings and definition terms. */
export function InlineCode({ text }: { text: string }) {
  const tokens = useMemo(() => highlightCode(text, 'toml'), [text])
  return <code className="toml-guide-inline-code">{tokens.map((token, index) => token.kind === 'plain'
    ? <Fragment key={index}>{token.text}</Fragment>
    : <span key={index} className={'toml-guide-token-' + token.kind}>{token.text}</span>)}</code>
}

export function RichText({ text }: { text: string }) {
  return <>{parseRichText(text).map((part, index) => part.kind === 'code' ? <InlineCode key={index} text={part.text} />
    : part.kind === 'strong' ? <strong key={index}>{part.text}</strong> : <Fragment key={index}>{part.text}</Fragment>)}</>
}
