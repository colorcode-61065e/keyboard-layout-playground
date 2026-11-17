import { PRODUCTION_PAGES, findProductionPage } from './productionRouting'

const PRODUCTION_ORIGIN = 'https://studio.indivijewel-keys.com'

type GoogleTag = (...command: unknown[]) => void
type AnalyticsWindow = Window & {
  dataLayer?: unknown[]
  gtag?: GoogleTag
}

let initialized = false

function referrerOrigin(referrer: string): string {
  try {
    const url = new URL(referrer)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.origin : ''
  } catch {
    return ''
  }
}

/** Call after Production URL normalization, outside the React lifecycle. */
export function initializeGoogleAnalytics(): void {
  const measurementId: unknown = import.meta.env.VITE_GA_MEASUREMENT_ID
  if (initialized || !import.meta.env.PROD || import.meta.env.DEV
    || typeof measurementId !== 'string' || measurementId.trim() !== measurementId
    || !/^G-[A-Z0-9]+$/.test(measurementId)
    || window.location.origin !== PRODUCTION_ORIGIN) return

  // Only implemented pages at their canonical pathname may be measured.
  const page = findProductionPage(window.location.pathname)
  if (page === undefined) return
  const pageTitle = PRODUCTION_PAGES[page].title

  initialized = true
  try {
    const analyticsWindow = window as AnalyticsWindow
    const dataLayer = analyticsWindow.dataLayer ??= []
    // gtag.js consumes Arguments objects, as in Google's direct-tag snippet.
    // eslint-disable-next-line prefer-rest-params -- Match the Google tag queue format.
    const gtag: GoogleTag = function () { dataLayer.push(arguments) }
    analyticsWindow.gtag = gtag

    gtag('consent', 'default', {
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
    })
    gtag('js', new Date())
    // This config sends the sole automatic initial page_view; no manual event.
    gtag('config', measurementId, {
      page_location: PRODUCTION_ORIGIN + window.location.pathname,
      page_title: pageTitle,
      page_referrer: referrerOrigin(document.referrer),
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      send_page_view: true,
    })

    const script = document.createElement('script')
    script.async = true
    script.src = `https://www.googletagmanager.com/gtag/js?id=${measurementId}`
    // The tag request itself must not receive the editor URL's query or hash.
    script.referrerPolicy = 'origin'
    document.head.appendChild(script)
  } catch {
    // Analytics setup failure must not prevent the editor from rendering.
  }
}
