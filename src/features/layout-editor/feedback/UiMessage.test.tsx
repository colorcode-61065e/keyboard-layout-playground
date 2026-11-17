import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { appI18n } from '../../../shared/i18n/i18n'
import { UiMessage } from './UiMessage'
import { UI_MESSAGE_DEFINITIONS, uiMessageText } from './uiMessageDescriptor'
import type { UiMessageCode, UiMessageDescriptor } from './uiMessageDescriptor'

const values = { count: 2, keys: 2, groups: 1, tags: 3, format: 'KLE JSON', filename: 'raw-name.json' }

describe('semantic UI messages', () => {
  it('has a translation definition for every code and resolves all messages without placeholders', async () => {
    for (const locale of ['ja', 'en'] as const) {
      await appI18n.changeLanguage(locale)
      for (const code of Object.keys(UI_MESSAGE_DEFINITIONS) as UiMessageCode[]) {
        const text = uiMessageText({ code, kind: 'status', values }, appI18n.t)
        expect(text, code).not.toBe('')
        expect(text, code).not.toContain('{{')
      }
    }
    await appI18n.changeLanguage('en')
  })

  it('changes only presentation across locales and preserves descriptor identity', async () => {
    const descriptor: UiMessageDescriptor = { code: 'lifecycle-keys-copied', kind: 'status', values: { count: 2 } }
    await appI18n.changeLanguage('ja')
    const ja = uiMessageText(descriptor, appI18n.t)
    await appI18n.changeLanguage('en')
    const en = uiMessageText(descriptor, appI18n.t)
    expect(ja).toBe('キー2個を内部Clipboardへコピーしました。')
    expect(en).toBe('2 keys copied to the internal clipboard.')
    expect(descriptor).toEqual({ code: 'lifecycle-keys-copied', kind: 'status', values: { count: 2 } })
  })

  it('uses status for success, alert for failure, and keeps raw detail escaped outside the accessible name', async () => {
    await appI18n.changeLanguage('ja')
    const success = renderToStaticMarkup(<UiMessage message={{ code: 'clipboard-success', kind: 'status' }} />)
    const failure = renderToStaticMarkup(<UiMessage message={{ code: 'download-failed', kind: 'alert', detail: '<browser-error>' }} />)
    expect(success).toContain('role="status"')
    expect(failure).toContain('role="alert"')
    expect(failure).toContain('&lt;browser-error&gt;')
    expect(failure).not.toContain('<browser-error>')
    expect(failure).toContain('<details>')
    expect(failure).not.toContain('aria-label="&lt;browser-error&gt;"')
    await appI18n.changeLanguage('en')
  })

  it('falls back safely when required values are absent', () => {
    expect(uiMessageText({ code: 'download-started', kind: 'status' }, appI18n.t)).toBe('Operation status is unavailable.')
  })
})
