import { useTranslation } from 'react-i18next'
import { StudioIcon } from './StudioIcon'
import './mobile.css'

/**
 * "← Back" at the start of a heading; on the narrowest phones only the arrow, to leave the title its room.
 * `label` names where it leads for a screen reader, such as "Back to menu".
 */
export function BackButton({ label, onClick }: { label: string; onClick: () => void }) {
  const { t } = useTranslation()
  return <button type="button" className="back-button" aria-label={label} onClick={onClick}>
    <StudioIcon name="back" size={20} /><span className="back-button-text">{t('common.actions.back')}</span></button>
}
