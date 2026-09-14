import { describe, expect, it } from 'vitest'
import { canCommitKeyProperty } from './commitGuard'

const base = { canvasPointerDown: false, moveIdle: true, controlIdle: true,
  selection: { selectedKeyIds: ['key-a'], activeKeyId: 'key-a' }, keyId: 'key-a' }

describe('Property commit guard', () => {
  it('allows the current single Key only while all gestures are idle', () => {
    expect(canCommitKeyProperty(base)).toBe(true)
    expect(canCommitKeyProperty({ ...base, moveIdle: false })).toBe(false)
    expect(canCommitKeyProperty({ ...base, controlIdle: false })).toBe(false)
  })

  it('rejects blur commit during canvas pointerdown before Selection has updated', () => {
    expect(canCommitKeyProperty({ ...base, canvasPointerDown: true })).toBe(false)
  })

  it('rejects stale, empty, and multi-selection targets', () => {
    expect(canCommitKeyProperty({ ...base, keyId: 'key-b' })).toBe(false)
    expect(canCommitKeyProperty({ ...base, selection: { selectedKeyIds: [] } })).toBe(false)
    expect(canCommitKeyProperty({ ...base, selection: { selectedKeyIds: ['key-a', 'key-b'], activeKeyId: 'key-b' } })).toBe(false)
  })
})
