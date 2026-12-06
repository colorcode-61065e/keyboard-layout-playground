import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import './site.css'

/** The frame of the site's own pages: a heading, a lead, and the page's sections. */
export function SitePage({ className, title, lead, children }: {
  className: string, title: ReactNode, lead: ReactNode, children: ReactNode,
}) {
  return <main className={'site-page ' + className}>
    <header className="site-page-header">
      <h1>{title}</h1>
      <p className="site-page-lead">{lead}</p>
    </header>
    {children}
  </main>
}

/** A card that links to another page, or announces one that is not available yet. */
export function SiteCard({ title, text, href, external, media }: {
  title: ReactNode, text: ReactNode, href?: string, external?: boolean, media?: ReactNode,
}) {
  const { t } = useTranslation()
  const body = <>
    {media}
    <span className="site-card-title">{title}
      {href === undefined && <span className="site-badge">{t('site.comingSoon')}</span>}</span>
    <span className="site-card-text">{text}</span>
  </>
  if (href === undefined) return <div className="site-card site-card-pending">{body}</div>
  return <a className="site-card" href={href}
    {...external ? { target: '_blank', rel: 'noopener noreferrer' } : {}}>{body}</a>
}

/** A grey box that marks where a photo will go. */
export function PhotoPlaceholder({ label }: { label: string }) {
  return <span className="site-photo-placeholder" role="img" aria-label={label}>{label}</span>
}
