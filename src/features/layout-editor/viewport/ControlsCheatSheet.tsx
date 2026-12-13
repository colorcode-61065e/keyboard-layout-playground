import { useTranslation } from 'react-i18next'

const controlItems = [
  'select', 'multi', 'marquee', 'move', 'handle', 'clipboard', 'delete', 'escape', 'wheel', 'pan',
] as const

export function CanvasControlDescription({ id }: { id: string }) {
  const { t } = useTranslation()
  return <p className="visually-hidden" id={id}>{controlItems.map(item =>
    `${t(`viewport.cheatSheet.items.${item}.input`)}: ${t(`viewport.cheatSheet.items.${item}.action`)}`,
  ).join(' · ')}</p>
}

/** The controls cheat sheet, shared by the PC popover and the phone sheet. */
export function ControlsCheatList() {
  const { t } = useTranslation()
  return <dl>{controlItems.map(item => <div key={item}>
    <dt>{t(`viewport.cheatSheet.items.${item}.input`)}</dt>
    <dd>{t(`viewport.cheatSheet.items.${item}.action`)}</dd>
  </div>)}</dl>
}
