import { isKeyboardControl } from '../viewport/interactions'

export function lifecycleShortcut(event: KeyboardEvent): 'copy' | 'paste' | 'delete' | undefined {
  if (event.defaultPrevented || event.isComposing || event.keyCode === 229 || event.altKey
    || isKeyboardControl(event.target)) return undefined
  if ((event.ctrlKey || event.metaKey) && !event.shiftKey) {
    if (event.code === 'KeyC') return 'copy'
    if (event.code === 'KeyV') return 'paste'
  }
  if (!event.ctrlKey && !event.metaKey && !event.shiftKey && event.code === 'Delete') return 'delete'
}

export function attachLifecycleShortcuts(options: {
  svg: SVGSVGElement; keyboard: Window; isBlocked: () => boolean
  copy: () => void; paste: () => void; remove: () => void
}) {
  const keydown = (event: KeyboardEvent) => {
    if (options.svg.ownerDocument.activeElement !== options.svg || options.isBlocked()) return
    const command = lifecycleShortcut(event)
    if (!command) return
    event.preventDefault()
    if (command === 'copy') options.copy()
    else if (command === 'paste') options.paste()
    else options.remove()
  }
  options.keyboard.addEventListener('keydown', keydown)
  return () => options.keyboard.removeEventListener('keydown', keydown)
}
