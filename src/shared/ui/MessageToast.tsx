import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { StudioIcon } from './StudioIcon'
import './messageToast.css'

/** How long a success or notice message stays. */
export const STATUS_MESSAGE_DURATION_MS = 5000

export interface ToastMessage { readonly kind: 'status' | 'alert' }

/**
 * A message floating over a canvas or a page. Success and notices (`status`) leave after a few seconds;
 * errors and warnings (`alert`, or `persist` for a notice that carries warnings) stay until closed. A new
 * message object shows again, even with the same content.
 *
 * `render` draws the live region for the message that shows, or for none: it must always return the same
 * element, so screen readers hear each message as it arrives. Hiding the toast only clears it.
 */
export function MessageToast<T extends ToastMessage>({ message, persist = false, render, children }: {
  message?: T
  persist?: boolean
  render: (visible: T | undefined) => ReactNode
  /** Shown under the message while it shows, such as the warnings of an import. */
  children?: ReactNode
}) {
  const { t } = useTranslation()
  const [dismissed, setDismissed] = useState<T>()
  useEffect(() => {
    if (!message || message.kind !== 'status' || persist) return
    const timer = window.setTimeout(() => setDismissed(message), STATUS_MESSAGE_DURATION_MS)
    return () => window.clearTimeout(timer)
  }, [message, persist])
  const visible = message && message !== dismissed ? message : undefined
  const closable = !!visible && (visible.kind === 'alert' || persist)
  return <div className="message-toast" data-kind={visible?.kind} hidden={!visible}>
    <div className="message-toast-row">
      {render(visible)}
      {closable && <button type="button" className="message-toast-close" aria-label={t('common.actions.close')}
        onClick={() => setDismissed(visible)}><StudioIcon name="close" size={18} /></button>}
    </div>
    {visible && children}
  </div>
}
