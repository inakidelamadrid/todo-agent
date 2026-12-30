import { describe, expect, it } from 'vitest'
import { noticeFor } from './useWakeNotice'

describe('noticeFor', () => {
  it('waits 1.5 seconds before showing the waking notice', () => {
    expect(noticeFor('waking', 1_400)).toBeNull()
    expect(noticeFor('waking', 1_600)).toBe('waking')
  })

  it('shows a failure immediately and never shows an awake gate', () => {
    expect(noticeFor('gave-up', 0)).toBe('gave-up')
    expect(noticeFor('awake', 10_000)).toBeNull()
  })
})
