import { common as enCommon } from './resources/en/common'
import { document as enDocument } from './resources/en/document'
import { imageExport as enImageExport } from './resources/en/imageExport'
import { inspector as enInspector } from './resources/en/inspector'
import { canvas as enCanvas } from './resources/en/canvas'
import { settings as enSettings } from './resources/en/settings'
import { issue as enIssue } from './resources/en/issue'
import { showcase as enShowcase } from './resources/en/showcase'
import { tomlGuide as enTomlGuide } from './resources/en/tomlGuide'
import { site as enSite } from './resources/en/site'
import { deathMetalLogo as enDeathMetalLogo } from './resources/en/deathMetalLogo'
import { common as jaCommon } from './resources/ja/common'
import { document as jaDocument } from './resources/ja/document'
import { imageExport as jaImageExport } from './resources/ja/imageExport'
import { inspector as jaInspector } from './resources/ja/inspector'
import { canvas as jaCanvas } from './resources/ja/canvas'
import { settings as jaSettings } from './resources/ja/settings'
import { issue as jaIssue } from './resources/ja/issue'
import { showcase as jaShowcase } from './resources/ja/showcase'
import { tomlGuide as jaTomlGuide } from './resources/ja/tomlGuide'
import { site as jaSite } from './resources/ja/site'
import { deathMetalLogo as jaDeathMetalLogo } from './resources/ja/deathMetalLogo'

// One file per responsibility and locale; keys and the single namespace are unchanged.
export const en = { ...enCommon, ...enDocument, ...enImageExport, ...enInspector, ...enCanvas, ...enSettings, ...enIssue, ...enShowcase, ...enTomlGuide, ...enSite, ...enDeathMetalLogo } as const
export const ja = { ...jaCommon, ...jaDocument, ...jaImageExport, ...jaInspector, ...jaCanvas, ...jaSettings, ...jaIssue, ...jaShowcase, ...jaTomlGuide, ...jaSite, ...jaDeathMetalLogo } as const

export const resources = { en: { translation: en }, ja: { translation: ja } } as const
type LeafKeys<T, Prefix extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${Prefix}${K}` : LeafKeys<T[K], `${Prefix}${K}.`>
}[keyof T & string]
export type TranslationKey = LeafKeys<typeof en>
