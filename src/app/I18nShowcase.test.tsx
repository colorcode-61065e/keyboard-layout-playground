import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'
import { appI18n } from '../shared/i18n/i18n'
import { I18nShowcase } from './I18nShowcase'

afterEach(async () => { await appI18n.changeLanguage('en') })

describe('Phase 13.5B i18n Showcase', () => {
  it.each([
    ['ja', ['診断', '通知', 'Fallback', 'Switch Mountが未指定です。', 'TOML入力を読み込めませんでした。', 'KLE JSON入力を読み込めませんでした。', 'OSのClipboardへコピーしました。']],
    ['en', ['Diagnostics', 'Notifications', 'Fallback', 'Switch Mount is unspecified.', 'The TOML input could not be parsed.', 'The KLE JSON input could not be parsed.', 'Copied to the OS clipboard.']],
  ] as const)('renders production diagnostics and notifications in %s', async (locale, expected) => {
    await appI18n.changeLanguage(locale)
    const html = renderToStaticMarkup(<I18nShowcase />)
    expected.forEach(text => expect(html).toContain(text))
    expect(html).toContain('future.unknown_issue')
    expect(html).toContain('&lt;future-format&gt; remains safe')
    expect(html).toContain('&lt;Clipboard API denied&gt;')
    expect(html).not.toContain('<future-format>')
    expect(html).toContain('role="status"')
    expect(html).toContain('role="alert"')
  })
})
