import { describe, expect, it } from 'vitest'
import { canSubmit, counterText, isSubmitKey, submitModifier } from './quickAdd'

describe('quick add helpers', () => {
  it('canSubmit is false for whitespace', () => {
    expect(canSubmit('')).toBe(false)
    expect(canSubmit('  \n\t ')).toBe(false)
    expect(canSubmit(' buy cat food ')).toBe(true)
  })

  it('canSubmit is false past 4000 characters', () => {
    expect(canSubmit('a'.repeat(4000))).toBe(true)
    expect(canSubmit('a'.repeat(4001))).toBe(false)
  })

  it('counter appears after 3500 characters', () => {
    expect(counterText('a'.repeat(3500))).toBeNull()
    expect(counterText('a'.repeat(3812))).toBe('3,812 / 4,000')
  })

  it('isSubmitKey accepts meta+Enter and ctrl+Enter, not Enter', () => {
    expect(isSubmitKey({ key: 'Enter', metaKey: true, ctrlKey: false })).toBe(true)
    expect(isSubmitKey({ key: 'Enter', metaKey: false, ctrlKey: true })).toBe(true)
    expect(isSubmitKey({ key: 'Enter', metaKey: false, ctrlKey: false })).toBe(false)
    expect(isSubmitKey({ key: 's', metaKey: true, ctrlKey: false })).toBe(false)
  })

  it('submitModifier is ⌘ on Apple platforms, Ctrl elsewhere', () => {
    expect(submitModifier('MacIntel')).toBe('⌘')
    expect(submitModifier('iPhone')).toBe('⌘')
    expect(submitModifier('Win32')).toBe('Ctrl')
  })
})
