import { common as enCommon } from './resources/en/common'
import { document as enDocument } from './resources/en/document'
import { imageExport as enImageExport } from './resources/en/imageExport'
import { printPdf as enPrintPdf } from './resources/en/printPdf'
import { inspector as enInspector } from './resources/en/inspector'
import { canvas as enCanvas } from './resources/en/canvas'
import { settings as enSettings } from './resources/en/settings'
import { issue as enIssue } from './resources/en/issue'
import { tomlGuide as enTomlGuide } from './resources/en/tomlGuide'
import { site as enSite } from './resources/en/site'
import { tomlEditor as enTomlEditor } from './resources/en/tomlEditor'
import { common as jaCommon } from './resources/ja/common'
import { document as jaDocument } from './resources/ja/document'
import { imageExport as jaImageExport } from './resources/ja/imageExport'
import { printPdf as jaPrintPdf } from './resources/ja/printPdf'
import { inspector as jaInspector } from './resources/ja/inspector'
import { canvas as jaCanvas } from './resources/ja/canvas'
import { settings as jaSettings } from './resources/ja/settings'
import { issue as jaIssue } from './resources/ja/issue'
import { tomlGuide as jaTomlGuide } from './resources/ja/tomlGuide'
import { site as jaSite } from './resources/ja/site'
import { tomlEditor as jaTomlEditor } from './resources/ja/tomlEditor'

// One file per responsibility and locale; keys and the single namespace are unchanged. The development pages'
// texts (showcase.ts) are not here: showcaseResources.ts adds them when a development page loads, so production
// does not ship them.
import type { showcase as enShowcase } from './resources/en/showcase'
export const en = { ...enCommon, ...enDocument, ...enImageExport, ...enPrintPdf, ...enInspector, ...enCanvas, ...enSettings, ...enIssue, ...enTomlGuide, ...enSite, ...enTomlEditor } as const
export const ja = { ...jaCommon, ...jaDocument, ...jaImageExport, ...jaPrintPdf, ...jaInspector, ...jaCanvas, ...jaSettings, ...jaIssue, ...jaTomlGuide, ...jaSite, ...jaTomlEditor } as const

export const resources = { en: { translation: en }, ja: { translation: ja } } as const
type LeafKeys<T, Prefix extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${Prefix}${K}` : LeafKeys<T[K], `${Prefix}${K}.`>
}[keyof T & string]
/** The texts of the app and of its development pages, for type checking: the keys t() accepts. */
export type AppResources = typeof en & typeof enShowcase
export type TranslationKey = LeafKeys<AppResources>
