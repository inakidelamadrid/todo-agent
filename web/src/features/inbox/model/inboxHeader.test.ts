import { describe, expect, it } from 'vitest'
import { inboxHeader } from './inboxHeader'

describe('inboxHeader', () => {
  it('header shows the count without warning styles', () => {
    expect(inboxHeader(5)).toBe('Inbox · 5')
    expect(inboxHeader(0)).toBe('Inbox · 0')
  })
})
