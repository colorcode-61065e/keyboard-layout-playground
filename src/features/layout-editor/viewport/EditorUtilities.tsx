import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { DocumentMenu, type DocumentAction } from '../io/DocumentMenu'

const controlItems = [
  'select', 'multi', 'marquee', 'move', 'handle', 'clipboard', 'delete', 'escape', 'wheel', 'pan',
] as const

export function CanvasControlDescription({ id }: { id: string }) {
  const { t } = useTranslation()
  return <p className="visually-hidden" id={id}>{controlItems.map(item =>
    `${t(`viewport.cheatSheet.items.${item}.input`)}: ${t(`viewport.cheatSheet.items.${item}.action`)}`,
  ).join(' · ')}</p>
}

/** The controls cheat sheet, shared by the PC panel and the phone sheet. */
export function ControlsCheatList() {
  const { t } = useTranslation()
  return <dl>{controlItems.map(item => <div key={item}>
    <dt>{t(`viewport.cheatSheet.items.${item}.input`)}</dt>
    <dd>{t(`viewport.cheatSheet.items.${item}.action`)}</dd>
  </div>)}</dl>
}

export function EditorUtilities({ disabled, triggerRef, onChoose, trailing }: {
  disabled: boolean
  triggerRef: RefObject<HTMLButtonElement | null>
  onChoose: (action: DocumentAction) => void
  trailing?: ReactNode
}) {
  const { t } = useTranslation()
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])
  return <div ref={root} className="editor-utilities" onKeyDown={event => {
    if (event.key === 'Escape' && open) {
      event.preventDefault(); event.stopPropagation(); setOpen(false); trigger.current?.focus()
    }
  }}>
    <div className="editor-utility-row">
      <div className="editor-utility-primary">
      <DocumentMenu disabled={disabled} triggerRef={triggerRef} onChoose={onChoose}
        onOpen={() => setOpen(false)} closeWhen={open} />
      <button ref={trigger} type="button" className="controls-cheat-trigger" data-inspector-draft-preserve
        aria-label={t('viewport.cheatSheet.open')} aria-expanded={open} aria-controls={id + '-panel'}
        onClick={() => setOpen(value => !value)}>{t('viewport.cheatSheet.open')}</button>
      </div>
      {trailing && <div className="editor-utility-trailing">{trailing}</div>}
    </div>
    <section id={id + '-panel'} className="controls-cheat-panel" aria-labelledby={id + '-title'} hidden={!open}>
      <h3 id={id + '-title'}>{t('viewport.cheatSheet.title')}</h3>
      <ControlsCheatList />
    </section>
  </div>
}
