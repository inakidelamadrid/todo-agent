import { describe, expect, it } from 'vitest'
import { formatPeriod, isCurrentPeriod, periodOf, periodRange, shiftPeriod } from './period'

describe('periodOf', () => {
  it('a week starts on Monday, also for a Sunday', () => {
    expect(periodOf('week', '2026-12-21')).toEqual({ kind: 'week', start: '2026-12-21' })
    expect(periodOf('week', '2026-12-27')).toEqual({ kind: 'week', start: '2026-12-21' })
    // Sunday belongs to the week that ends that day, not the next one.
    expect(periodOf('week', '2026-12-20')).toEqual({ kind: 'week', start: '2026-12-14' })
  })

  it('a month starts on the 1st, wherever in the month the day falls', () => {
    expect(periodOf('month', '2026-01-31')).toEqual({ kind: 'month', start: '2026-01-01' })
    expect(periodOf('month', '2026-02-01')).toEqual({ kind: 'month', start: '2026-02-01' })
  })
})

describe('periodRange', () => {
  it('a week covers exactly seven days', () => {
    expect(periodRange({ kind: 'week', start: '2026-12-21' })).toEqual({ from: '2026-12-21', to: '2026-12-27' })
  })

  it('a month ends on its last day, short or long', () => {
    expect(periodRange({ kind: 'month', start: '2026-01-01' })).toEqual({ from: '2026-01-01', to: '2026-01-31' })
    expect(periodRange({ kind: 'month', start: '2028-02-01' })).toEqual({ from: '2028-02-01', to: '2028-02-29' })
  })
})

describe('shiftPeriod', () => {
  it('shifting a month from January 31 gives February', () => {
    expect(shiftPeriod({ kind: 'month', start: '2026-01-01' }, 1)).toEqual({ kind: 'month', start: '2026-02-01' })
    expect(shiftPeriod(periodOf('month', '2026-01-31'), 1).start).toBe('2026-02-01')
    expect(shiftPeriod({ kind: 'month', start: '2026-03-01' }, -3)).toEqual({ kind: 'month', start: '2025-12-01' })
  })

  it('shifting a week moves by whole weeks', () => {
    expect(shiftPeriod({ kind: 'week', start: '2026-12-28' }, 1)).toEqual({ kind: 'week', start: '2027-01-04' })
    expect(shiftPeriod({ kind: 'week', start: '2027-01-04' }, -1)).toEqual({ kind: 'week', start: '2026-12-28' })
  })
})

describe('isCurrentPeriod', () => {
  it('is true only for the period containing today', () => {
    expect(isCurrentPeriod({ kind: 'week', start: '2026-12-21' }, '2026-12-25')).toBe(true)
    expect(isCurrentPeriod({ kind: 'week', start: '2026-12-14' }, '2026-12-25')).toBe(false)
    expect(isCurrentPeriod({ kind: 'month', start: '2026-12-01' }, '2026-12-25')).toBe(true)
    expect(isCurrentPeriod({ kind: 'month', start: '2027-01-01' }, '2026-12-25')).toBe(false)
  })
})

describe('formatPeriod', () => {
  it('a week inside one month uses the short range', () => {
    expect(formatPeriod({ kind: 'week', start: '2026-12-21' })).toBe('Dec 21 – 27, 2026')
  })

  it('a week across two months of one year names both months', () => {
    expect(formatPeriod({ kind: 'week', start: '2026-01-26' })).toBe('Jan 26 – Feb 1, 2026')
  })

  it('a week across new year shows both years', () => {
    expect(formatPeriod({ kind: 'week', start: '2026-12-28' })).toBe('Dec 28, 2026 – Jan 3, 2027')
  })

  it('a month is spelled out', () => {
    expect(formatPeriod({ kind: 'month', start: '2026-12-01' })).toBe('December 2026')
  })
})

describe('timezones', () => {
  it("periods don't move with the browser's timezone", () => {
    const original = process.env.TZ
    try {
      for (const tz of ['America/Mexico_City', 'Asia/Tokyo']) {
        process.env.TZ = tz
        expect(periodOf('week', '2026-12-20'), tz).toEqual({ kind: 'week', start: '2026-12-14' })
        expect(periodOf('month', '2026-01-31'), tz).toEqual({ kind: 'month', start: '2026-01-01' })
        expect(periodRange({ kind: 'month', start: '2028-02-01' }), tz).toEqual({ from: '2028-02-01', to: '2028-02-29' })
        expect(formatPeriod({ kind: 'week', start: '2026-12-28' }), tz).toBe('Dec 28, 2026 – Jan 3, 2027')
      }
    } finally {
      if (original === undefined) delete process.env.TZ
      else process.env.TZ = original
    }
  })
})
