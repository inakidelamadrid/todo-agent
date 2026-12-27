import { describe, expect, it } from 'vitest'
import { announcement, formatClock, lastWholeMinute, parseLength, progress, remainingMs } from './timer'

const start = 1_000_000
const min = 60_000

describe('timer', () => {
  it('remainingMs clamps at zero', () => {
    expect(remainingMs(start, 1, start + 10 * min)).toBe(0)
  })

  it('formatClock pads seconds', () => {
    expect([5_000, 0, 24 * min + 59_000, 24 * min + 58_001].map(formatClock)).toEqual(['0:05', '0:00', '24:59', '24:59'])
  })

  it('progress is 0 at start and 1 at the end', () => {
    expect(progress(start, 25, start)).toBe(0)
    expect(progress(start, 25, start + 25 * min)).toBe(1)
  })

  it('a sleeping tab still shows the right time', () => {
    expect(formatClock(remainingMs(start, 25, start + 17 * min + 30_000))).toBe('7:30')
  })

  it('lastWholeMinute steps once a minute', () => {
    expect(lastWholeMinute(start, start + 2 * min + 59_000)).toBe(start + 2 * min)
  })

  it('parseLength falls back to 25', () => {
    expect(['10', '45', '7', 'x', null].map(parseLength)).toEqual([10, 45, 25, 25, 25])
  })

  it('announces only the last five minutes and the end', () => {
    expect([6 * min, 5 * min, 1 * min, 0].map((ms) => announcement(ms, 25))).toEqual(['', '5 minutes left.', '5 minutes left.', 'Time is up.'])
    expect(announcement(1 * min, 1)).toBe('')
  })
})
