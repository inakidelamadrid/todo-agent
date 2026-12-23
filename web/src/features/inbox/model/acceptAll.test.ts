import { describe, expect, it } from 'vitest'
import { fixtureInbox } from '../fixtures'
import { autoAcceptableCount, isAutoAcceptable } from './acceptAll'

const items = fixtureInbox('2026-11-28')

describe('accept all', () => {
  it('isAutoAcceptable matches the backend rule at 0.8', () => {
    expect(isAutoAcceptable(items[0]!)).toBe(true)
    expect(isAutoAcceptable({ ...items[1]!, confidence: 'high' })).toBe(true)
    expect(isAutoAcceptable(items[1]!)).toBe(false)
    expect(autoAcceptableCount(items)).toBe(1)
  })

  it('notes, expenses and fallback items are not counted', () => {
    const highExpense = { ...items[2]!, confidence: 'high' } as const
    const highNote = { ...items[3]!, confidence: 'high' } as const
    const fallback = items[4]!
    expect(autoAcceptableCount([highExpense, highNote, fallback])).toBe(0)
    expect(isAutoAcceptable(fallback, 0)).toBe(false)
  })
})
