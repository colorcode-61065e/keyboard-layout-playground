import type { ReactNode } from 'react'
import { MessageToast } from '../../../shared/ui/MessageToast'
import { UiMessage } from '../feedback/UiMessage'
import type { UiMessageDescriptor } from '../feedback/uiMessageDescriptor'
import './phone.css'

export { STATUS_MESSAGE_DURATION_MS } from '../../../shared/ui/MessageToast'

/**
 * A Playground message floating at the top of the phone canvas, through the shared MessageToast: success and
 * notices leave after a few seconds; errors, warnings and a notice that carries warnings stay until closed.
 */
export function PhoneToast({ message, persist = false, children }: {
  message?: UiMessageDescriptor
  persist?: boolean
  /** Shown under the message while it shows, such as the warnings of an import. */
  children?: ReactNode
}) {
  return <MessageToast message={message} persist={persist}
    render={visible => <UiMessage message={visible} className="message-toast-message" />}>{children}</MessageToast>
}
