import type { PropertyTransactionStatus } from '../../../core/editor/propertyTransaction'

/** React onChange also reacts to live input events. Commit only the native picker confirmation. */
export function attachColorPickerCommit(input: HTMLInputElement, commit: (value: string) => PropertyTransactionStatus) {
  const initial = input.value
  const change = () => {
    if (input.disabled) return
    // Same storage spelling used by the original single-Key pickers. Raw text remains untouched.
    if (commit(input.value.toUpperCase()) === 'rejected') input.value = initial
  }
  input.addEventListener('change', change)
  return () => input.removeEventListener('change', change)
}
