import { appI18n } from './i18n'
import { showcase as en } from './resources/en/showcase'
import { showcase as ja } from './resources/ja/showcase'

/**
 * The texts of the development pages (the showcases, their navigation and the touch diagnostics), in English and
 * Japanese. They are
 * not in the app's resources (resources.ts), so production does not ship them: importing this module adds them,
 * which the development pages do. Only development code imports it (a test checks the production entry).
 */
export const showcaseResources = { en, ja } as const

for (const [language, texts] of Object.entries(showcaseResources)) appI18n.addResourceBundle(language, 'translation', texts, true, false)
