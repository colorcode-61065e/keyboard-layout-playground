import { getStaticTOMLValue, parseTOML } from 'toml-eslint-parser'
import type { AST } from 'toml-eslint-parser'

/** A range in the source text: lines from 1, columns from 0, as the TOML parser reports them. */
export interface TomlSourceRange {
  readonly line: number
  readonly column: number
  readonly endLine: number
  readonly endColumn: number
}

type Segment = string | number
type Ranges = Map<string, TomlSourceRange>

const keyOf = (segments: readonly Segment[]) => JSON.stringify(segments)

function rangeOf(node: AST.TOMLNode): TomlSourceRange {
  return { line: node.loc.start.line, column: node.loc.start.column, endLine: node.loc.end.line, endColumn: node.loc.end.column }
}

/** A table header like [[run]] marks the table itself; only the header line, not its whole body. */
function headerRange(table: AST.TOMLTable): TomlSourceRange {
  return { line: table.loc.start.line, column: table.loc.start.column, endLine: table.key.loc.end.line, endColumn: table.key.loc.end.column + (table.kind === 'array' ? 2 : 1) }
}

function addValue(ranges: Ranges, path: readonly Segment[], node: AST.TOMLContentNode) {
  ranges.set(keyOf(path), rangeOf(node))
  if (node.type === 'TOMLArray') node.elements.forEach((element, index) => addValue(ranges, [...path, index], element))
  if (node.type === 'TOMLInlineTable') node.body.forEach(pair => addPair(ranges, path, pair))
}

function addPair(ranges: Ranges, table: readonly Segment[], pair: AST.TOMLKeyValue) {
  const keys = getStaticTOMLValue(pair.key)
  // Dotted keys (a.b = 1) also name the tables between: point those at the whole line.
  keys.slice(0, -1).forEach((_, index) => {
    const prefix = keyOf([...table, ...keys.slice(0, index + 1)])
    if (!ranges.has(prefix)) ranges.set(prefix, rangeOf(pair))
  })
  const path = [...table, ...keys]
  addValue(ranges, path, pair.value)
  // The attribute name is where a reader looks for "this attribute"; the value range stays for its elements.
  ranges.set(keyOf(path), { ...rangeOf(pair.key), endLine: pair.loc.end.line, endColumn: pair.loc.end.column })
}

function collectRanges(text: string): Ranges | undefined {
  let ast: AST.TOMLProgram
  try { ast = parseTOML(text, { tomlVersion: '1.0.0' }) } catch { return undefined }
  const ranges: Ranges = new Map()
  for (const node of ast.body[0].body) {
    if (node.type === 'TOMLKeyValue') addPair(ranges, [], node)
    else {
      ranges.set(keyOf(node.resolvedKey), headerRange(node))
      node.body.forEach(pair => addPair(ranges, node.resolvedKey, pair))
    }
  }
  return ranges
}

/** `run[0].keys[2].legend` → ['run', 0, 'keys', 2, 'legend']. Quoted names are not used by importer paths. */
export function parseIssuePath(path: string): Segment[] {
  const segments: Segment[] = []
  for (const part of path.split('.')) {
    const match = /^([^[\]]*)((?:\[\d+\])*)$/.exec(part)
    if (!match) return segments
    if (match[1]) segments.push(match[1])
    for (const index of match[2].matchAll(/\[(\d+)\]/g)) segments.push(Number(index[1]))
  }
  return segments
}

/**
 * Where an import issue path such as `run[1].keys[0].size` sits in the TOML text. When the exact
 * attribute is not written (a required attribute is missing), the closest written ancestor is
 * returned, so the reader still lands in the right table. Undefined when the text does not parse
 * or nothing on the path is written.
 */
export function locateTomlPath(text: string, path: string): TomlSourceRange | undefined {
  return createTomlLocator(text)(path)
}

/** Parses the text once and locates any number of issue paths in it. */
export function createTomlLocator(text: string): (path: string) => TomlSourceRange | undefined {
  const ranges = collectRanges(text)
  return path => {
    if (ranges === undefined) return undefined
    const segments = parseIssuePath(path)
    for (let length = segments.length; length > 0; length--) {
      const range = ranges.get(keyOf(segments.slice(0, length)))
      if (range !== undefined) return range
    }
    return undefined
  }
}
