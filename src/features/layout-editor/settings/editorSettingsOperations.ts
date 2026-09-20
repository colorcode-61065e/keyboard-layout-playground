import type { DocumentOperation } from '../../../core/editor/documentTransaction'
import type { EditorSettings } from '../../../core/model/layout'

export function setEditorSetting<K extends keyof EditorSettings>(field: K, value: EditorSettings[K]): DocumentOperation {
  return { affectedKeyIds: [], update: layout => ({ ...layout, editor: { ...layout.editor, [field]: value } }) }
}
export function setGridSpacing(axis: 'x' | 'y', valueU: number): DocumentOperation {
  return { affectedKeyIds: [], update: layout => ({ ...layout,
    editor: { ...layout.editor, gridSpacing: { ...layout.editor.gridSpacing, [axis]: valueU } } }) }
}

export function setLayoutBackgroundColor(backgroundColor: string): DocumentOperation {
  return { affectedKeyIds: [], update: layout => ({ ...layout,
    appearance: { ...layout.appearance, backgroundColor } }) }
}

export function setLayoutMetadata(field: 'name' | 'author', value: string): DocumentOperation {
  return { affectedKeyIds: [], update: layout => {
    const metadata = { ...layout.metadata }
    if (field === 'author' && value === '') delete metadata.author
    else metadata[field] = value
    return { ...layout, metadata }
  } }
}
