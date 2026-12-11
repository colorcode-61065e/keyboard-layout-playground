import { useEffect, useRef } from 'react'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { HighlightStyle, StreamLanguage, bracketMatching, syntaxHighlighting } from '@codemirror/language'
import { toml } from '@codemirror/legacy-modes/mode/toml'
import { lintGutter, setDiagnostics, type Diagnostic } from '@codemirror/lint'
import { EditorSelection, EditorState, type Text } from '@codemirror/state'
import { EditorView, drawSelection, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers, placeholder } from '@codemirror/view'
import { tags } from '@lezer/highlight'
import type { TomlSourceRange } from '../../core/io/toml/locate'
import { CODE_HIGHLIGHT_TOKENS } from './codeColors'

export interface EditorDiagnostic {
  readonly range: TomlSourceRange
  readonly severity: 'error' | 'warning' | 'info'
  readonly message: string
}

/** Moves the cursor to a range and shows it. A new object each time, so the same place can be revisited. */
export interface EditorReveal {
  readonly range: TomlSourceRange
}

// The deep purple code surface of the Amethyst design: every colour is a code-* token (WCAG AA on code-bg and
// on code-line-active, checked in tomlCodeColors.test.ts). Table headers and booleans share the legacy TOML
// mode's "atom". Comments are not set in italics, as in the guide.
const color = (token: string) => `var(--ij-color-${token})`
const tomlHighlight = HighlightStyle.define([
  { tag: tags.atom, color: color(CODE_HIGHLIGHT_TOKENS.atom), fontWeight: '500' },
  { tag: tags.propertyName, color: color(CODE_HIGHLIGHT_TOKENS.propertyName) },
  { tag: tags.string, color: color(CODE_HIGHLIGHT_TOKENS.string) },
  { tag: tags.number, color: color(CODE_HIGHLIGHT_TOKENS.number) },
  { tag: tags.comment, color: color(CODE_HIGHLIGHT_TOKENS.comment) },
  { tag: tags.bracket, color: color(CODE_HIGHLIGHT_TOKENS.bracket) },
])

const theme = EditorView.theme({
  '&': { height: '100%', fontSize: '14px', backgroundColor: 'var(--ij-color-code-bg)', color: 'var(--ij-color-code-ink)' },
  '&.cm-focused': { outline: 'none' },
  // The scrollbar blends into the code surface instead of the system's light grey.
  '.cm-scroller': { fontFamily: 'var(--ij-font-mono)', lineHeight: '1.6', scrollbarColor: 'var(--ij-color-code-muted) transparent', scrollbarWidth: 'thin' },
  '.cm-content': { padding: '8px 0', caretColor: 'var(--ij-color-code-ink)' },
  '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--ij-color-code-ink)' },
  '.cm-gutters': { backgroundColor: 'var(--ij-color-code-bg)', color: 'var(--ij-color-code-muted)', border: 'none' },
  '.cm-activeLine': { backgroundColor: 'var(--ij-color-code-line-active)' },
  '.cm-activeLineGutter': { backgroundColor: 'var(--ij-color-code-line-active)', color: 'var(--ij-color-code-ink)' },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground, .cm-content ::selection': {
    backgroundColor: 'color-mix(in srgb, var(--ij-color-code-table) 38%, transparent) !important',
  },
  '.cm-matchingBracket, &.cm-focused .cm-matchingBracket': {
    backgroundColor: 'color-mix(in srgb, var(--ij-color-code-table) 30%, transparent)', color: 'var(--ij-color-code-ink)',
  },
  '.cm-placeholder': { color: 'var(--ij-color-code-muted)' },
}, { dark: true })

function offset(doc: Text, line: number, column: number): number {
  const clamped = doc.line(Math.min(Math.max(line, 1), doc.lines))
  return Math.min(clamped.from + Math.max(column, 0), clamped.to)
}

function toDiagnostics(doc: Text, items: readonly EditorDiagnostic[]): Diagnostic[] {
  return items.map(item => {
    const from = offset(doc, item.range.line, item.range.column)
    const to = Math.max(from, offset(doc, item.range.endLine, item.range.endColumn))
    return { from, to, severity: item.severity, message: item.message }
  })
}

/**
 * CodeMirror with TOML colours, line numbers, undo history and lint marks. The text is owned here;
 * a new `source` revision replaces it (opening a file, the sample) as one undoable step.
 */
export function TomlCodeEditor({ source, onChange, diagnostics, reveal, label, placeholderText }: {
  source: { readonly text: string; readonly revision: number }
  onChange: (value: string) => void
  diagnostics: readonly EditorDiagnostic[]
  reveal?: EditorReveal
  label: string
  placeholderText: string
}) {
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView | null>(null)
  const changeHandler = useRef(onChange)
  useEffect(() => { changeHandler.current = onChange }, [onChange])

  useEffect(() => {
    const editor = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: source.text,
        extensions: [
          lineNumbers(), highlightActiveLineGutter(), highlightActiveLine(), drawSelection(), history(),
          bracketMatching(), lintGutter(),
          StreamLanguage.define(toml), syntaxHighlighting(tomlHighlight),
          keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
          placeholder(placeholderText), theme, EditorView.lineWrapping,
          EditorView.contentAttributes.of({ 'aria-label': label }),
          EditorView.updateListener.of(update => { if (update.docChanged) changeHandler.current(update.state.doc.toString()) }),
        ],
      }),
    })
    view.current = editor
    return () => { editor.destroy(); view.current = null }
    // The editor is created once; later props reach it through the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const editor = view.current
    if (!editor || editor.state.doc.toString() === source.text) return
    editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: source.text } })
  }, [source])

  useEffect(() => {
    const editor = view.current
    if (!editor) return
    editor.dispatch(setDiagnostics(editor.state, toDiagnostics(editor.state.doc, diagnostics)))
  }, [diagnostics])

  useEffect(() => {
    const editor = view.current
    if (!editor || !reveal) return
    const from = offset(editor.state.doc, reveal.range.line, reveal.range.column)
    editor.dispatch({ selection: EditorSelection.cursor(from), effects: EditorView.scrollIntoView(from, { y: 'center' }) })
    editor.focus()
  }, [reveal])

  return <div className="toml-editor-code" ref={host} />
}
