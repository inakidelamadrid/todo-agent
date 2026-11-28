import { describe, expect, it } from 'vitest'
import { type KeyLike, shouldHandleShortcut } from './shortcut'

const press = (overrides: Partial<KeyLike> = {}): KeyLike => ({
  key: '/',
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  isComposing: false,
  target: { tagName: 'BODY' },
  ...overrides,
})

describe('shouldHandleShortcut', () => {
  it('handles / on the page body', () => {
    expect(shouldHandleShortcut(press(), '/')).toBe(true)
    expect(shouldHandleShortcut(press({ target: null }), '/')).toBe(true)
  })

  it('ignores a different key', () => {
    expect(shouldHandleShortcut(press({ key: 'n' }), '/')).toBe(false)
  })

  it.each(['INPUT', 'TEXTAREA', 'SELECT'])('ignores / inside %s', (tagName) => {
    expect(shouldHandleShortcut(press({ target: { tagName } }), '/')).toBe(false)
  })

  it('ignores / inside a content-editable element', () => {
    expect(shouldHandleShortcut(press({ target: { tagName: 'DIV', isContentEditable: true } }), '/')).toBe(false)
  })

  it.each([{ ctrlKey: true }, { metaKey: true }, { altKey: true }])('ignores / with a modifier %o', (mod) => {
    expect(shouldHandleShortcut(press(mod), '/')).toBe(false)
  })

  it('ignores keys during IME composition', () => {
    expect(shouldHandleShortcut(press({ isComposing: true }), '/')).toBe(false)
  })
})
