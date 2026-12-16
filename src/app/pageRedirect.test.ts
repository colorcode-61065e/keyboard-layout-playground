import { describe, expect, it, vi } from 'vitest'
import { PAGE_REDIRECT_WINDOW_MS, claimPageRedirect, clearPageRedirect, goToPage } from './pageRedirect'

function memoryStorage(): Storage {
  const items = new Map<string, string>()
  return { get length() { return items.size }, clear: () => items.clear(), key: index => [...items.keys()][index] ?? null,
    getItem: key => items.get(key) ?? null, setItem: (key, value) => { items.set(key, value) }, removeItem: key => { items.delete(key) } }
}

describe('going to the page\'s own HTML', () => {
  it('goes to a URL once in the window, again after it, and to another URL at once', () => {
    const storage = memoryStorage()
    expect(claimPageRedirect('/guide#a', storage, 1000)).toBe(true)
    expect(claimPageRedirect('/guide#a', storage, 1000 + PAGE_REDIRECT_WINDOW_MS - 1)).toBe(false)
    expect(claimPageRedirect('/toml-editor', storage, 1001)).toBe(true)
    expect(claimPageRedirect('/toml-editor', storage, 1001 + PAGE_REDIRECT_WINDOW_MS)).toBe(true)
  })

  it('goes again once the right HTML has answered', () => {
    const storage = memoryStorage()
    expect(claimPageRedirect('/guide', storage, 0)).toBe(true)
    clearPageRedirect(storage)
    expect(claimPageRedirect('/guide', storage, 1)).toBe(true)
  })

  it('does not go without session storage: no way to tell a second time', () => {
    expect(claimPageRedirect('/guide', undefined, 0)).toBe(false)
    const broken = { ...memoryStorage(), getItem: () => { throw new Error('denied') } } as Storage
    expect(claimPageRedirect('/guide', broken, 0)).toBe(false)
  })

  it('replaces the URL, or reloads when it is the very same, hash included', () => {
    const location = { href: 'https://klp.indivijewel.app/guide?q=1#rows', replace: vi.fn(), reload: vi.fn() }
    goToPage('/guide?q=1#rows', location)
    expect(location.reload).toHaveBeenCalledTimes(1)
    expect(location.replace).not.toHaveBeenCalled()
    goToPage('/guide?q=1#other', location)
    expect(location.replace).toHaveBeenCalledExactlyOnceWith('/guide?q=1#other')
  })
})
