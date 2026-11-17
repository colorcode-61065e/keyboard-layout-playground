import { useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import '../../../shared/i18n/i18n'

/** Open state belongs to a Document session, never its evolving key count. */
export function PaletteDisclosure({ documentSession, initiallyOpen, disabled, onNavigate, onCancel, children }: {
  documentSession: object
  initiallyOpen: boolean
  disabled: boolean
  onNavigate: () => void
  onCancel: () => void
  children: ReactNode
}) {
  const { t } = useTranslation()
  const id = 'key-palette-' + useId()
  const button = useRef<HTMLButtonElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const [state, setState] = useState({ session: documentSession, open: initiallyOpen })
  if (state.session !== documentSession) setState({ session: documentSession, open: initiallyOpen })
  const open = state.session === documentSession ? state.open : initiallyOpen
  const toggle = () => {
    onNavigate()
    if (open) {
      // Preserve keyboard context if a focused preset is about to disappear.
      if (content.current?.contains(document.activeElement)) button.current?.focus({ preventScroll: true })
      onCancel()
    }
    setState({ session: documentSession, open: !open })
  }
  return <section className="palette-disclosure" aria-label={t('palette.title')}>
    <button ref={button} type="button" className="palette-disclosure-toggle" data-inspector-navigation data-lifecycle-intent
      aria-label={t('palette.disclosure')} aria-expanded={open} aria-controls={id} disabled={disabled} onClick={toggle}>
      <span className="palette-chevron" aria-hidden="true" /><span className="palette-disclosure-label">{t('palette.title')}</span>
    </button>
    <div id={id} ref={content} hidden={!open}>{open ? children : null}</div>
  </section>
}
