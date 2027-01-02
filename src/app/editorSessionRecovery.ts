import type { KeyboardLayout } from '../core/model/layout'
import { TRACKBALL_DEFAULTS } from '../core/model/defaults'
import { hasValidationErrors, validateKeyboardLayout } from '../core/validation/layout'

const STORAGE_KEY = 'indivijewel-box:editor-session-recovery'
// The key used before the site was renamed to indiviJewel Box. A tab that was open across the
// rename still holds its checkpoint here; it is moved to STORAGE_KEY on the first read.
const LEGACY_STORAGE_KEY = 'indivijewel-studio:editor-session-recovery'
const PAYLOAD_VERSION = 1

type RecoveryPayload = { version: number; layout: KeyboardLayout }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function hasFieldsOfItsKind(part: Record<string, unknown>): boolean {
  switch (part.kind) {
    case 'encoder': return isRecord(part.circle) && typeof part.push === 'boolean' && typeof part.color === 'string'
    case 'trackball': return isRecord(part.circle) && isRecord(part.circle.offset) && typeof part.color === 'string' && typeof part.baseColor === 'string'
    case 'board': return part.circle === undefined && (part.label === undefined || typeof part.label === 'string')
    default: return false
  }
}

/** A checkpoint written before bases had a color has none for them. */
function withBaseColor(part: unknown): unknown {
  return isRecord(part) && part.kind === 'trackball' && part.baseColor === undefined ? { ...part, baseColor: TRACKBALL_DEFAULTS.baseColor } : part
}

function isRecoverableLayout(value: unknown): value is KeyboardLayout {
  if (!isRecord(value) || value.version !== 1 || !isRecord(value.metadata)
    || !isRecord(value.appearance) || !isRecord(value.editor)
    || !Array.isArray(value.keys) || !Array.isArray(value.groups) || !Array.isArray(value.tags)) return false
  if (typeof value.metadata.name !== 'string' || typeof value.appearance.backgroundColor !== 'string'
    || !isRecord(value.editor.gridSpacing) || !['free', 'grid', 'relative-grid'].includes(String(value.editor.snapMode))
    || !['u', 'mm'].includes(String(value.editor.measurementUnit)) || typeof value.editor.showGrid !== 'boolean'
    || typeof value.editor.showGroups !== 'boolean' || typeof value.editor.groupOpacity !== 'number') return false
  if (!value.keys.every(key => isRecord(key) && typeof key.id === 'string' && isRecord(key.position)
    && isRecord(key.shape) && isRecord(key.shape.primary) && isRecord(key.keycapStyle)
    && typeof key.keycapStyle.profile === 'string'
    && isRecord(key.legend) && isRecord(key.legend.text) && isRecord(key.legend.colors)
    && isRecord(key.legend.sizes) && Array.isArray(key.tagIds)
    && key.tagIds.every((id: unknown) => typeof id === 'string'))) return false
  if (!Array.isArray(value.parts) || !value.parts.every(part => isRecord(part) && typeof part.id === 'string'
    && isRecord(part.position) && isRecord(part.shape) && isRecord(part.shape.primary) && hasFieldsOfItsKind(part)
    && Array.isArray(part.tagIds) && part.tagIds.every((id: unknown) => typeof id === 'string'))) return false
  if (![...value.groups, ...value.tags].every(item => isRecord(item) && typeof item.id === 'string'
    && typeof item.name === 'string' && typeof item.color === 'string')) return false
  try { return !hasValidationErrors(validateKeyboardLayout(value as unknown as KeyboardLayout)) }
  catch { return false }
}

/** This is a same-tab committed Document checkpoint, not a long-term autosave or History format. */
export function readEditorSessionRecovery(storage?: Storage): KeyboardLayout | undefined {
  try {
    const target = storage ?? window.sessionStorage
    const raw = target.getItem(STORAGE_KEY) || migrateLegacyCheckpoint(target)
    if (!raw) return undefined
    const payload: unknown = JSON.parse(raw)
    if (!isRecord(payload) || payload.version !== PAYLOAD_VERSION || !isRecord(payload.layout)) return undefined
    // A checkpoint written before there were parts has none.
    const parts = payload.layout.parts ?? []
    const layout: unknown = { ...payload.layout, parts: Array.isArray(parts) ? parts.map(withBaseColor) : parts }
    return isRecoverableLayout(layout) ? layout : undefined
  } catch { return undefined }
}

/** Moves the checkpoint from the legacy key to the current one; returns it as stored. */
function migrateLegacyCheckpoint(storage: Storage): string | null {
  const raw = storage.getItem(LEGACY_STORAGE_KEY)
  if (raw === null) return null
  try {
    storage.setItem(STORAGE_KEY, raw)
    storage.removeItem(LEGACY_STORAGE_KEY)
  } catch { /* Keep the legacy copy when the new key cannot be written; the checkpoint is still read. */ }
  return raw
}

export function writeEditorSessionRecovery(layout: KeyboardLayout, storage?: Storage): void {
  try {
    const payload: RecoveryPayload = { version: PAYLOAD_VERSION, layout }
    ;(storage ?? window.sessionStorage).setItem(STORAGE_KEY, JSON.stringify(payload))
  } catch { /* Storage may be disabled or full; editing must continue. */ }
}
