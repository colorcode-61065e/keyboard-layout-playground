import { useTranslation } from 'react-i18next'
import { uiMessageText, type UiMessageDescriptor } from './uiMessageDescriptor'

/** Stable live-region renderer; locale is presentation only and never part of descriptor identity. */
export function UiMessage({ message, className }: { message?: UiMessageDescriptor; className?: string }) {
  const { t } = useTranslation()
  return <div role={message?.kind ?? 'status'} className={className}>
    {message && <><span>{uiMessageText(message, t)}</span>{message.detail && <details>
      <summary>{t('notification.technicalDetails')}</summary><span>{message.detail}</span>
    </details>}</>}
  </div>
}
