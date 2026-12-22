import { describe, expect, it } from 'vitest'
import { optionHint, tomorrowKey } from './snooze'

describe('optionHint', () => {
  it('hints use Mexico City time', () => {
    expect(optionHint('later-today', new Date('2026-11-29T04:30:00Z'))).toBe('Later today · 1:30')
  })

  it('resolves tomorrow and next week to 8:00', () => {
    const now = new Date('2026-11-29T12:00:00Z')
    expect(optionHint('tomorrow', now)).toBe('Tomorrow · 8:00')
    expect(optionHint('next-week', now)).toBe('Next week · 8:00')
  })

  it('starts custom dates tomorrow in Mexico City', () => {
    expect(tomorrowKey(new Date('2026-11-29T04:30:00Z'))).toBe('2026-11-29')
  })
})
