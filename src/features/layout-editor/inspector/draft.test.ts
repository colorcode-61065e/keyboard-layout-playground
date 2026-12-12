import { describe, expect, it } from 'vitest'
import { acceptDraft, cancelDraft, createFieldDraft, draftIntent, failDraft, replaceDraft, typeInDraft } from './draft'

describe('Inspector field draft lifecycle', () => {
  it('starts from Formal display and typing never changes the separate Formal value', () => {
    const formal = { x: 1.25 }
    const initial = createFieldDraft(String(formal.x))
    const typed = ['', '1', '1.', '1.2', '1.25'].reduce(typeInDraft, initial)
    expect(typed.value).toBe('1.25')
    expect(formal.x).toBe(1.25)
  })

  it('Enter and dirty blur request commit, while clean blur is a no-op', () => {
    const clean = createFieldDraft('1.25')
    const dirty = typeInDraft(clean, '2.5')
    expect(draftIntent(clean, 'blur')).toBe('none')
    expect(draftIntent(dirty, 'enter')).toBe('commit')
    expect(draftIntent(dirty, 'blur')).toBe('commit')
    expect(acceptDraft(dirty)).toMatchObject({ value: '2.5', dirty: false, error: undefined })
  })

  it('Escape discards the draft and its error', () => {
    const dirty = failDraft(typeInDraft(createFieldDraft('30'), '-45'), 'bad')
    expect(draftIntent(dirty, 'escape')).toBe('discard')
    expect(cancelDraft(dirty)).toEqual(createFieldDraft('30'))
  })

  it('Escape on a field with nothing to take back is left to close what the field sits in', () => {
    const clean = createFieldDraft('30')
    expect(draftIntent(clean, 'escape')).toBe('none')
    expect(draftIntent(failDraft(clean, 'bad'), 'escape')).toBe('discard')
  })

  it('selection/Formal replacement discards an old dirty or invalid draft', () => {
    const old = failDraft(typeInDraft(createFieldDraft('1'), 'broken'), 'Enter a finite number.')
    expect(replaceDraft(old, '7.5')).toEqual(createFieldDraft('7.5'))
  })
})
