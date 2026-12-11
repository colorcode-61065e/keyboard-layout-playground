import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { StudioIcon } from '../../../shared/ui/StudioIcon'
import { UiMessage } from '../feedback/UiMessage'
import type { UiMessageDescriptor } from '../feedback/uiMessageDescriptor'
import './phone.css'

/** How long a success or notice message stays on the phone canvas. */
export const STATUS_MESSAGE_DURATION_MS = 5000

/**
 * A message floating at the top of the phone canvas. Success and notices (`status`) leave after a few
 * seconds; errors and warnings (`alert`, or `persist` for a notice that carries warnings) stay until closed.
 * The live region stays mounted, so screen readers hear each message as before; hiding it only clears it.
 */
export function PhoneToast({ message, persist = false, children }: {
  message?: UiMessageDescriptor
  persist?: boolean
  /** Shown under the message while it shows, such as the warnings of an import. */
  children?: ReactNode
}) {
  const { t } = useTranslation()
  const [dismissed, setDismissed] = useState<UiMessageDescriptor>()
  useEffect(() => {
    if (!message || message.kind !== 'status' || persist) return
    const timer = window.setTimeout(() => setDismissed(message), STATUS_MESSAGE_DURATION_MS)
    return () => window.clearTimeout(timer)
  }, [message, persist])
  const visible = message && message !== dismissed ? message : undefined
  const closable = !!visible && (visible.kind === 'alert' || persist)
  return <div className="phone-toast" data-kind={visible?.kind} hidden={!visible}>
    <div className="phone-toast-row">
      <UiMessage message={visible} className="phone-toast-message" />
      {closable && <button type="button" className="phone-toast-close" aria-label={t('common.actions.close')}
        onClick={() => setDismissed(visible)}><StudioIcon name="close" size={18} /></button>}
    </div>
    {visible && children}
  </div>
}
