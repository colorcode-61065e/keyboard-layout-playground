import { importToml } from '../../core/io/toml/import'
import { createTomlLocator, type TomlSourceRange } from '../../core/io/toml/locate'
import { parseTomlValues } from '../../core/io/toml/parser'
import type { TomlImportIssue } from '../../core/io/toml/types'
import { PART_KINDS } from '../../core/model/layout'
import type { KeyboardLayout } from '../../core/model/layout'

export interface EditorIssue extends TomlImportIssue {
  /** Where the issue sits in the text, when it can be told. Lines from 1, columns from 0. */
  readonly range?: TomlSourceRange
}

export interface TomlEvaluation {
  readonly layout?: KeyboardLayout
  readonly issues: readonly EditorIssue[]
}

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** The written `id = "..."` of a key, group or tag: the only place a model-level issue can point to. */
function locateId(text: string, id: string): TomlSourceRange | undefined {
  const pattern = new RegExp(`\\bid\\s*=\\s*(["'])${escapeRegExp(id)}\\1`)
  const lines = text.split('\n')
  for (let index = 0; index < lines.length; index++) {
    const match = pattern.exec(lines[index])
    if (match) return { line: index + 1, column: match.index, endLine: index + 1, endColumn: match.index + match[0].length }
  }
  return undefined
}

/**
 * Model checks run on the imported layout, whose keys are every run's keys in order and then every
 * [[key]] table. Turns `keys[5].shape...` back into the TOML path of the key it came from.
 */
function tomlPathOfModelKey(text: string, path: string): string | undefined {
  const match = /^(keys|parts)\[(\d+)\]/.exec(path)
  if (!match) return undefined
  let values: Record<string, unknown>
  try { values = parseTomlValues(text) } catch { return undefined }
  let index = Number(match[2])
  // Parts are the tables of each kind in turn.
  if (match[1] === 'parts') {
    for (const kind of PART_KINDS) {
      const tables = values[kind], count = Array.isArray(tables) ? tables.length : 0
      if (index < count) return `${kind}[${index}]`
      index -= count
    }
    return undefined
  }
  const runs = Array.isArray(values.run) ? values.run : []
  for (let run = 0; run < runs.length; run++) {
    const keys = (runs[run] as { keys?: unknown }).keys
    const count = Array.isArray(keys) ? keys.length : 0
    if (index < count) return `run[${run}].keys[${index}]`
    index -= count
  }
  return Array.isArray(values.key) && index < values.key.length ? `key[${index}]` : undefined
}

/**
 * Imports the text exactly as the Playground's TOML import does and adds a source range to every
 * issue it can place. Syntax errors carry the parser's own position; schema and normalization
 * issues carry an attribute path; model checks name the key, group or tag by ID.
 */
export function evaluateToml(text: string): TomlEvaluation {
  const result = importToml(text)
  const locate = createTomlLocator(text)
  const lines = text.split('\n')
  const issues = result.issues.map((issue): EditorIssue => {
    if (issue.line !== undefined) {
      const column = issue.column ?? 0
      const lineText = lines[issue.line - 1] ?? ''
      // A syntax error points at one character; mark the rest of the line so it can be seen.
      const endColumn = Math.max(column + 1, lineText.length)
      return { ...issue, range: { line: issue.line, column, endLine: issue.line, endColumn } }
    }
    const modelKeyPath = issue.code.startsWith('toml.') ? undefined : tomlPathOfModelKey(text, issue.path)
    const range = (modelKeyPath !== undefined ? locate(modelKeyPath) : undefined)
      ?? (issue.path && issue.code.startsWith('toml.') ? locate(issue.path) : undefined)
      ?? (issue.entityId !== undefined ? locateId(text, issue.entityId) : undefined)
    return range === undefined ? issue : { ...issue, range }
  })
  return result.ok ? { layout: result.layout, issues } : { issues }
}
