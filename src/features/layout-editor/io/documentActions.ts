import type { StudioIconName } from '../../../shared/ui/StudioIcon'

export type DocumentAction = 'new' | 'template' | 'import' | 'export'

/** The file actions in menu order, on a phone and a PC alike. */
export const DOCUMENT_ACTIONS: readonly DocumentAction[] = ['new', 'template', 'import', 'export']
export const DOCUMENT_ACTION_ICONS: Readonly<Record<DocumentAction, StudioIconName>> = {
  new: 'file', template: 'layers', import: 'folder', export: 'download',
}
