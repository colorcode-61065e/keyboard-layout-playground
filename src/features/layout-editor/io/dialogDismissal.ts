import type { SyntheticEvent } from 'react'

/**
 * Whether a `cancel` or `close` event is the browser asking this modal dialog to go away, as Android's back
 * gesture does. Escape is not among these: the dialogs handle its key press themselves. The caller unmounts the
 * dialog, so the browser's own closing is prevented.
 *
 * Giving up a file choice sends a `cancel` too, from the file field up to the dialog, which must stay open.
 * A browser may also close the dialog without a `cancel` first, when nothing was pressed in it since the last
 * one; without handling `close`, the page would stay inert behind a dialog that no longer shows.
 */
export function isDialogDismissal(event: SyntheticEvent): boolean {
  if (event.target !== event.currentTarget) return false
  event.preventDefault()
  return true
}
