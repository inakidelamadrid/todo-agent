import { describe, expect, it } from 'vitest'
import { anotherLabel, INITIAL_STATE, nowReducer, STUCK_MINUTES, type NowEvent, type NowState } from './flow'
import type { NowResult } from './types'

const task = {
  id: 't1', title: 'Call dentist', notes: '', size: 'S', energy: 'low', context: 'phone',
  doDate: null, dueDate: null, firstStep: '', parentId: null, status: 'active', snoozedUntil: null,
} as const
const result: NowResult = { suggestionId: 's1', pick: { task, why: 'Fits.' }, alternates: [] }

const ask: NowEvent = { type: 'ask' }
const received: NowEvent = { type: 'received', result }
const rerolled: NowEvent = { type: 'rerolled' }
const run = (...events: readonly NowEvent[]): NowState => events.reduce(nowReducer, INITIAL_STATE)

describe('nowReducer', () => {
  it('three rerolls lead to break', () => {
    const twice = [ask, received, rerolled, received, rerolled, received] as const
    expect(run(...twice)).toMatchObject({ step: 'showing', rerolls: 2 })
    expect(run(...twice, rerolled)).toEqual({ step: 'break' })
  })

  it('not today does not count as a reroll', () => {
    expect(run(ask, received, rerolled, received, ask, received)).toMatchObject({ step: 'showing', rerolls: 1 })
  })

  it('empty result leads to nothing-fits', () => {
    expect(run(ask, { type: 'received', result: { suggestionId: null, pick: null, alternates: [] } })).toEqual({ step: 'nothing-fits' })
  })

  it('ask again from break resets rerolls', () => {
    const broke = [ask, received, rerolled, received, rerolled, received, rerolled] as const
    expect(run(...broke, { type: 'reset' }, ask)).toEqual({ step: 'loading', rerolls: 0 })
  })

  it('trying again after an error keeps the rerolls', () => {
    expect(run(ask, received, rerolled, { type: 'failed', message: 'x' }, ask)).toEqual({ step: 'loading', rerolls: 1 })
  })
})

describe('nowReducer focus steps', () => {
  const began = (id: string, minutes: number): NowEvent => ({ type: 'began', session: { id, minutes, startedAt: 0 } })
  const focusing = [ask, received, rerolled, received, { type: 'start' }, began('f1', 25)] as const

  it('done ends the session and returns to asking', () => {
    expect(run(...focusing, { type: 'reset' })).toEqual({ step: 'asking' })
  })

  it('more time starts a new session with the same length', () => {
    expect(run(...focusing, began('f2', 25))).toMatchObject({ step: 'focusing', session: { id: 'f2', minutes: 25 } })
  })

  it('stuck offers five more minutes', () => {
    expect(run(...focusing, { type: 'stuck' })).toMatchObject({ step: 'stuck', rerolls: 1 })
    expect(run(...focusing, { type: 'stuck' }, began('f2', STUCK_MINUTES))).toMatchObject({ step: 'focusing', session: { minutes: 5 } })
  })

  it('stop goes back to the same card', () => {
    expect(run(...focusing, { type: 'back' })).toEqual({ step: 'showing', result, rerolls: 1 })
  })
})

describe('anotherLabel', () => {
  it('label counts down and hides at 0', () => {
    expect([2, 1, 0].map(anotherLabel)).toEqual(['Another · 2 left', 'Another · 1 left', 'Another'])
  })
})
