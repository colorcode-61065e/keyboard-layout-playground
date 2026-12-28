import type { Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { BackButton } from '../../../shared/ui/BackButton'
import { Phrases } from '../../../shared/ui/Phrases'
import { wholeText } from '../../../shared/ui/wholeText'
import { StudioIcon } from '../../../shared/ui/StudioIcon'
import { useMediaQuery } from '../../../shared/ui/useMediaQuery'
import { NARROW_DIALOG } from './narrowDialog'

/**
 * The heading of a document dialog: Back when the dialog was opened from somewhere to go back to, the title,
 * and Close. Only the title wraps. Close shows its icon instead of its text on a narrow screen (io.css).
 */
export function DialogHeader({ titleId, title, titleRef, backLabel, onBack, closeLabel, closeRef, onClose }: {
  titleId: string
  /** May have the marks of `Phrases`. */
  title: string
  /** Given by a dialog that moves the focus to its title. */
  titleRef?: Ref<HTMLHeadingElement>
  /** Names where Back leads, such as "Back to menu". */
  backLabel: string
  /** Back shows only with this. */
  onBack?: () => void
  closeLabel: string
  closeRef?: Ref<HTMLButtonElement>
  onClose: () => void
}) {
  const { t } = useTranslation()
  // A wide heading never wraps, and there a <wbr> would only move a glyph by part of a pixel.
  const wraps = useMediaQuery(NARROW_DIALOG) && title.includes('|')
  return <header>
    {onBack && <BackButton label={backLabel} onClick={onBack} />}
    <h2 ref={titleRef} tabIndex={titleRef ? -1 : undefined} id={titleId} aria-label={wraps ? wholeText(title) : undefined}>
      {wraps ? <Phrases text={title} /> : wholeText(title)}</h2>
    <button ref={closeRef} type="button" className="dialog-close" aria-label={closeLabel} onClick={onClose}>
      <span>{t('common.actions.close')}</span><StudioIcon name="close" /></button>
  </header>
}
