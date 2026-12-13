import { useTranslation } from 'react-i18next'
import { StudioIcon } from '../../shared/ui/StudioIcon'

export type GuideSection = readonly [id: string, title: string]

/** The numbered list of sections; the one being read is marked (aria-current="location"). */
export function ContentsList({ sections, current, onChoose }: {
  sections: readonly GuideSection[]
  current?: string
  /** Called after an entry is chosen, before the page moves to it (a sheet closes itself). */
  onChoose?: () => void
}) {
  return <ol className="toml-guide-contents-list">
    {sections.map(([id, text], index) => <li key={id}>
      <a href={'#' + id} aria-current={current === id ? 'location' : undefined} onClick={onChoose}>
        <span className="toml-guide-contents-number" aria-hidden="true">{index + 1}</span><span>{text}</span></a>
    </li>)}
  </ol>
}

/**
 * The table of contents in a card: on a wide screen, the list in columns under its heading; on a phone, a
 * card that opens to the list, closed at first, with the number of sections.
 */
export function GuideContents({ sections, current, collapsible }: {
  sections: readonly GuideSection[]
  current?: string
  collapsible: boolean
}) {
  const { t } = useTranslation()
  if (collapsible) return <nav className="toml-guide-contents toml-guide-contents-collapsible" aria-label={t('tomlGuide.contents')}>
    <details>
      <summary><StudioIcon name="list" size={20} /><h2>{t('tomlGuide.contents')}</h2>
        <span className="toml-guide-contents-count">{t('tomlGuide.contentsCount', { count: sections.length })}</span>
        <StudioIcon name="chevron-down" size={20} /></summary>
      <ContentsList sections={sections} current={current} />
    </details>
  </nav>
  return <nav className="toml-guide-contents" aria-label={t('tomlGuide.contents')}>
    <h2>{t('tomlGuide.contents')}</h2>
    <ContentsList sections={sections} current={current} />
  </nav>
}
