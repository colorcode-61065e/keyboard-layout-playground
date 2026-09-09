import { getStaticTOMLValue, parseTOML } from 'toml-eslint-parser'
import type { AST } from 'toml-eslint-parser'

type Container = Record<string, unknown> | unknown[]

/** Navigate parser-resolved paths; array indices are supplied by the AST, not inferred from source. */
function tableAt(root: Container, path: readonly (string | number)[]): Container {
  let table = root
  path.forEach((part, index) => {
    if (!Object.hasOwn(table, part)) {
      Object.defineProperty(table, part, { value: typeof path[index + 1] === 'number' ? [] : Object.create(null), enumerable: true, writable: true, configurable: true })
    }
    table = Reflect.get(table, part) as Container
  })
  return table
}
function addPair(table: Container, pair: AST.TOMLKeyValue): void {
  const keys = getStaticTOMLValue(pair.key)
  const target = tableAt(table, keys.slice(0, -1))
  // defineProperty also handles valid TOML names such as __proto__ without prototype mutation.
  Object.defineProperty(target, keys[keys.length - 1], { value: content(pair.value), enumerable: true, writable: true, configurable: true })
}
function content(node: AST.TOMLContentNode): unknown {
  if (node.type === 'TOMLArray') return node.elements.map(content)
  if (node.type === 'TOMLInlineTable') {
    const table: Record<string, unknown> = Object.create(null)
    node.body.forEach(pair => addPair(table, pair))
    return table
  }
  // Static value alone collapses integer 1 and float 1.0; use the exact AST bigint instead.
  // Datetimes remain Date values so the existing schema rejects them as field type errors.
  return node.kind === 'integer' ? node.bigint : node.value
}

/** Parser AST never crosses this format boundary. Schema still owns all custom v1 rules. */
export function parseTomlValues(text: string): Record<string, unknown> {
  const ast = parseTOML(text, { tomlVersion: '1.0.0' })
  const root: Record<string, unknown> = Object.create(null)
  for (const node of ast.body[0].body) {
    if (node.type === 'TOMLKeyValue') addPair(root, node)
    else {
      const table = tableAt(root, node.resolvedKey)
      node.body.forEach(pair => addPair(table, pair))
    }
  }
  return root
}
