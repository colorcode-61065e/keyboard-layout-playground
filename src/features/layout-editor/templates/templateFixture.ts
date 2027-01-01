import type { KeyPitch } from '../palette/keyPitch'
import { KEY_PITCHES } from '../palette/keyPitch'
import { LAYOUT_TEMPLATES } from './layoutTemplates'

/** For tests: a fresh layout of the template at a pitch. */
export function templateLayout(id: string, pitch: KeyPitch = '1u') {
  const template = LAYOUT_TEMPLATES.find(item => item.id === id)
  if (!template) throw new Error(`no template ${id}`)
  return template.createLayout(pitch)
}

/** For tests: every template at every pitch. */
export const TEMPLATES_AT_PITCHES = KEY_PITCHES.flatMap(pitch => LAYOUT_TEMPLATES.map(({ id }) =>
  ({ id, pitch, createLayout: () => templateLayout(id, pitch) })))
