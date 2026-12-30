import type { TFunction } from 'i18next'
import type { DiagnosticValue } from '../../../core/diagnostic'

export type UiMessageKind = 'status' | 'alert'
export type UiMessageCode =
  | 'document-new' | 'document-template' | 'document-imported'
  | 'lifecycle-key-added' | 'lifecycle-keys-added' | 'lifecycle-keys-copied' | 'lifecycle-group-copied'
  | 'lifecycle-keys-duplicated' | 'lifecycle-group-duplicated' | 'lifecycle-keys-pasted'
  | 'lifecycle-keys-deleted' | 'lifecycle-selection-required' | 'lifecycle-clipboard-empty'
  | 'lifecycle-invalid-copy-bounds' | 'lifecycle-invalid-duplicate-offset' | 'lifecycle-invalid-paste-offset'
  | 'lifecycle-add-rejected' | 'lifecycle-duplicate-rejected' | 'lifecycle-paste-rejected' | 'lifecycle-delete-rejected'
  | 'clipboard-copying' | 'clipboard-success' | 'clipboard-busy' | 'clipboard-unavailable' | 'clipboard-failed'
  | 'download-started' | 'download-failed' | 'file-read-failed' | 'validation-exception'
  | 'export-generation-failed' | 'import-apply-failed' | 'output-selected' | 'output-selected-narrow' | 'output-selected-only'

export interface UiMessageDescriptor {
  readonly code: UiMessageCode
  readonly kind: UiMessageKind
  readonly values?: Readonly<Record<string, DiagnosticValue>>
  readonly detail?: string
}

interface MessageDefinition { readonly key: string; readonly required?: readonly string[] }

export const UI_MESSAGE_DEFINITIONS = {
  'document-new': { key: 'notification.documentNew', required: ['keys', 'groups', 'tags'] },
  'document-template': { key: 'notification.documentTemplate', required: ['keys', 'groups', 'tags'] },
  'document-imported': { key: 'notification.documentImported', required: ['keys', 'groups', 'tags'] },
  'lifecycle-key-added': { key: 'notification.lifecycle.keyAdded' },
  'lifecycle-keys-added': { key: 'notification.lifecycle.keysAdded', required: ['count'] },
  'lifecycle-keys-copied': { key: 'notification.lifecycle.keysCopied', required: ['count'] },
  'lifecycle-group-copied': { key: 'notification.lifecycle.groupCopied', required: ['count'] },
  'lifecycle-keys-duplicated': { key: 'notification.lifecycle.keysDuplicated', required: ['count'] },
  'lifecycle-group-duplicated': { key: 'notification.lifecycle.groupDuplicated', required: ['count'] },
  'lifecycle-keys-pasted': { key: 'notification.lifecycle.keysPasted', required: ['count'] },
  'lifecycle-keys-deleted': { key: 'notification.lifecycle.keysDeleted', required: ['count'] },
  'lifecycle-selection-required': { key: 'notification.lifecycle.selectionRequired' },
  'lifecycle-clipboard-empty': { key: 'notification.lifecycle.clipboardEmpty' },
  'lifecycle-invalid-copy-bounds': { key: 'notification.lifecycle.invalidCopyBounds' },
  'lifecycle-invalid-duplicate-offset': { key: 'notification.lifecycle.invalidDuplicateOffset' },
  'lifecycle-invalid-paste-offset': { key: 'notification.lifecycle.invalidPasteOffset' },
  'lifecycle-add-rejected': { key: 'notification.lifecycle.addRejected' },
  'lifecycle-duplicate-rejected': { key: 'notification.lifecycle.duplicateRejected' },
  'lifecycle-paste-rejected': { key: 'notification.lifecycle.pasteRejected' },
  'lifecycle-delete-rejected': { key: 'notification.lifecycle.deleteRejected' },
  'clipboard-copying': { key: 'notification.clipboard.copying' },
  'clipboard-success': { key: 'notification.clipboard.success' },
  'clipboard-busy': { key: 'notification.clipboard.busy' },
  'clipboard-unavailable': { key: 'notification.clipboard.unavailable' },
  'clipboard-failed': { key: 'notification.clipboard.failed' },
  'download-started': { key: 'notification.download.started', required: ['format', 'filename'] },
  'download-failed': { key: 'notification.download.failed' },
  'file-read-failed': { key: 'notification.import.fileReadFailed' },
  'validation-exception': { key: 'notification.import.validationException' },
  'export-generation-failed': { key: 'notification.export.generationFailed' },
  'import-apply-failed': { key: 'notification.import.applyFailed' },
  'output-selected': { key: 'notification.export.outputSelected' },
  'output-selected-narrow': { key: 'notification.export.outputSelectedNarrow' },
  'output-selected-only': { key: 'notification.export.outputSelectedOnly' },
} as const satisfies Record<UiMessageCode, MessageDefinition>

export function uiMessageText(message: UiMessageDescriptor, t: TFunction): string {
  const definition: MessageDefinition = UI_MESSAGE_DEFINITIONS[message.code]
  if (definition.required?.some(name => message.values?.[name] === undefined)) return t('notification.fallback')
  return t(definition.key, message.values)
}
