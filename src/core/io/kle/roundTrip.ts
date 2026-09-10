import { importKle } from './import'
import type { KeyboardLayout } from '../../model/layout'

/** Refuse JSON coercions, getters and cycles before stringify can invoke custom behavior. */
function isJsonData(value: unknown, ancestors = new Set<object>()): boolean {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true
  if (typeof value === 'number') return Number.isFinite(value)
  if (typeof value !== 'object' || ancestors.has(value)) return false
  const array = Array.isArray(value)
  const prototype = Object.getPrototypeOf(value)
  if (prototype !== (array ? Array.prototype : Object.prototype) && !(prototype === null && !array)) return false
  ancestors.add(value)
  const names = Reflect.ownKeys(value)
  if (array && (names.length !== value.length + 1 || Array.from({ length: value.length }, (_, i) => i).some(i => !Object.hasOwn(value, i)))) return false
  for (const name of names) {
    if (array && name === 'length') continue
    if (typeof name !== 'string') return false
    const descriptor = Object.getOwnPropertyDescriptor(value, name)!
    if (!('value' in descriptor) || !descriptor.enumerable || !isJsonData(descriptor.value, ancestors)) return false
  }
  ancestors.delete(value)
  return true
}

const metadataFields = ['name', 'author', 'notes', 'backcolor', 'background', 'radii', 'switchMount', 'switchBrand', 'switchType']
const keyFields = ['r', 'rx', 'ry', 'a', 'x', 'y', 'w', 'h', 'x2', 'y2', 'w2', 'h2', 'n', 'l', 'd', 'g', 'p', 'c', 't', 'f', 'f2', 'fa', 'sm', 'sb', 'st']

export interface KleOriginalSource {
  present: boolean
  invalid: boolean
  text?: string
  baseline?: KeyboardLayout
  unsupported: boolean
}

export function inspectKleOriginal(layout: KeyboardLayout): KleOriginalSource {
  const value = layout.kleRoundTrip?.originalRows
  if (value === undefined) return { present: false, invalid: false, unsupported: false }
  try {
    if (!isJsonData(value)) throw new TypeError('Not plain JSON data')
    const text = JSON.stringify(value, null, 2) + '\n'
    const result = importKle(text)
    if (!result.ok) throw new TypeError('Original KLE is invalid')
    const rows = value as unknown[]
    const unsupported = rows.some(row => Array.isArray(row)
      ? row.some(item => item !== null && typeof item === 'object' && Object.keys(item).some(name => !keyFields.includes(name)))
      : Object.keys(row as object).some(name => !metadataFields.includes(name)))
      || result.issues.some(i => ['kle.unsupported_background', 'kle.unknown_profile', 'kle.unsupported_profile_row', 'kle.unknown_switch_mount'].includes(i.code))
    return { present: true, invalid: false, text, baseline: result.layout, unsupported }
  } catch {
    return { present: true, invalid: true, unsupported: false }
  }
}
