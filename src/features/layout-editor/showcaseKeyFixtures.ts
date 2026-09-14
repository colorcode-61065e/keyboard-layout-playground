import { createDefaultKey } from '../../core/model/defaults'
import type { Key, KeycapStyle } from '../../core/model/layout'

export function createShowcaseKey(id: string, x: number, y: number,
  profile: KeycapStyle['profile'] = 'DSA'): Key {
  const key = createDefaultKey({ id, position: { x, y }, primary: { width: 1, height: 1 }, profile })
  key.legend.text.center = id.replace(/^.*-/, '').toUpperCase()
  return key
}

/** Canonical Showcase ISO Enter: Secondary forms the left-projecting upper bar. */
export function createShowcaseIsoEnter(id: string, x: number, y: number,
  profile: KeycapStyle['profile'] = 'DCS'): Key {
  const key = createShowcaseKey(id, x, y, profile)
  key.shape.primary = { width: 1.25, height: 2 }
  key.shape.secondary = { offsetX: -.25, offsetY: 0, width: 1.5, height: 1 }
  key.shape.stepped = false
  return key
}
