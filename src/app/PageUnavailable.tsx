import { useTranslation } from 'react-i18next'

/**
 * Shown by an entry whose HTML is not the page's own when going to the page's URL again did not help (see
 * src/entries/start.tsx): a link that opens the page again. The entry holds only its own page's code, so it
 * cannot show another page; the navigation above links to every page.
 */
export function PageUnavailable({ href }: { href: string }) {
  const { t } = useTranslation()
  return <main className="page-unavailable"><p>{t('site.unavailable.message')}</p><p><a href={href}>{t('site.unavailable.retry')}</a></p></main>
}
