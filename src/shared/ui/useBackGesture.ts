import { useEffect, useEffectEvent } from 'react'

/** Not in TypeScript's DOM library yet: https://html.spec.whatwg.org/multipage/interaction.html#closewatcher */
interface CloseWatcher extends EventTarget { destroy(): void }
type CloseWatcherConstructor = new () => CloseWatcher

/**
 * Calls `onBack` when the reader goes back with Android's gesture or button while `open`. A browser without
 * CloseWatcher goes back in its history as usual, which this never touches.
 *
 * On a PC the browser also turns Escape into a close request, but only an Escape no one handled: the Escape stack
 * (escapeLayers.ts) handles it first, so anything using this has to be on that stack too.
 */
export function useBackGesture(open: boolean, onBack: () => void) {
  const back = useEffectEvent(onBack)
  useEffect(() => {
    const Watcher = (window as { CloseWatcher?: CloseWatcherConstructor }).CloseWatcher
    if (!open || !Watcher) return
    const watcher = new Watcher()
    // It works once: the next opening makes a new one.
    watcher.addEventListener('close', () => back())
    return () => watcher.destroy()
  }, [open])
}
