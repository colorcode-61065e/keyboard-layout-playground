import type { DocumentOperation } from '../../../core/editor/documentTransaction'
import type { EditorSettings } from '../../../core/model/layout'

export function setEditorSetting<K extends keyof EditorSettings>(field: K, value: EditorSettings[K]): DocumentOperation {
  return { affectedKeyIds: [], update: layout => ({ ...layout, editor: { ...layout.editor, [field]: value } }) }
}
export function setGridSpacing(axis: 'x' | 'y', valueU: number): DocumentOperation {
  return { affectedKeyIds: [], update: layout => ({ ...layout,
    editor: { ...layout.editor, gridSpacing: { ...layout.editor.gridSpacing, [axis]: valueU } } }) }
}
