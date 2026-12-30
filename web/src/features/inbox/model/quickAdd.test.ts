import { describe, expect, it } from 'vitest'
import { ApiError } from '@/lib/api'
import { fixtureInbox } from '../fixtures'
import { canSubmit, counterText, isSubmitKey, quickAddError, submitModifier, toastFor } from './quickAdd'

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

describe('toastFor', () => {
  const [task, reminder, , , fallback] = fixtureInbox('2026-11-28')

  it('one item says item', () => {
    expect(toastFor([task])).toBe('In your inbox · 1 item')
    expect(toastFor([task, reminder])).toBe('In your inbox · 2 items')
  })

  it('parsed false says as is', () => {
    expect(toastFor([fallback])).toBe('Saved to your inbox as is.')
  })
})

describe('quickAddError', () => {
  it('warns that an ambiguous entry may have been saved', () => {
    expect(quickAddError(new ApiError(0, 'Can’t reach the bills API', {}, true))).toBe(
      'This may have been saved. Check your inbox before sending it again.',
    )
  })

  it('keeps the old message when nothing was sent', () => {
    expect(quickAddError(new ApiError(0, 'The server didn’t wake up. Nothing was sent.'))).toBe(
      'Couldn’t reach your inbox. Your text is still here; try again.',
    )
    expect(quickAddError(new ApiError(500, 'Request failed (500)'))).toMatch(/still here/)
  })

  it('a 422 shows the field message', () => {
    expect(quickAddError(new ApiError(422, 'Some fields are invalid', { rawText: 'Too long' }))).toBe('Too long')
  })
})
