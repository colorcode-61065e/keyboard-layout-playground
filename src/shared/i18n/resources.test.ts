import { describe, expect, it } from 'vitest'
import { createAppI18n } from './i18n'
import { en, ja } from './resources'
import { inspectResourceContract } from './resourceContract'

describe('bundled translation resources', () => {
  it('has every migrated semantic message and matching interpolation variables in Japanese', () => {
    expect(inspectResourceContract(en, { ja })).toEqual([])
  })
  it('rejects empty, missing, extra, and interpolation-incompatible messages', () => {
    expect(inspectResourceContract({ group: { title: 'Hello {{name}}', body: '' } }, {
      xx: { group: { title: 'Hello {{other}}', extra: 'extra' } },
    })).toEqual(expect.arrayContaining([
      expect.objectContaining({ locale: 'reference', key: 'group.body', message: 'Message is empty.' }),
      expect.objectContaining({ locale: 'xx', key: 'group.title', message: expect.stringContaining('Interpolation variables differ') }),
      expect.objectContaining({ locale: 'xx', key: 'group.body', message: 'Missing semantic message.' }),
      expect.objectContaining({ locale: 'xx', key: 'group.extra', message: 'Unexpected semantic message.' }),
    ]))
  })
  it('uses English plural branches and Japanese count messages', () => {
    const i18n = createAppI18n('en')
    expect(i18n.t('issue.errorCount', { count: 1 })).toBe('1 error')
    expect(i18n.t('issue.errorCount', { count: 2 })).toBe('2 errors')
    expect(i18n.t('issue.warningCount', { lng: 'ja', count: 2 })).toBe('警告 2件')
  })
  it('describes an unavailable Neo Retro preset without exposing deployment configuration', () => {
    const i18n = createAppI18n('en')
    expect(i18n.t('settings.legendFont.deploymentRequired'))
      .toBe('Neo Retro is currently unavailable. Neutral will be used instead.')
    expect(i18n.t('settings.legendFont.deploymentRequired', { lng: 'ja' }))
      .toBe('Neo Retroは現在利用できません。代わりにNeutralを使用します。')
  })
  it('falls back to the English baseline for an unsupported locale and interpolates whole messages', () => {
    const i18n = createAppI18n('en')
    expect(i18n.t('notification.documentNew', { lng: 'fr', keys: 2, groups: 1, tags: 0 }))
      .toBe('New layout opened · 2 keys · 1 groups · 0 tags')
  })
})
