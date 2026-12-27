import { describe, expect, it } from 'vitest'
import { EMPTY_ANSWER, parseAnswer, serializeAnswer, toggle, type NowAnswer } from './lastAnswer'

const answer: NowAnswer = { energy: 'low', availableMinutes: 15 }

describe('lastAnswer', () => {
  it('parseAnswer ignores bad JSON and unknown values', () => {
    for (const raw of [null, '', '{oops', 'null', '3', '"low"']) expect(parseAnswer(raw)).toEqual(EMPTY_ANSWER)
    expect(parseAnswer('{"energy":"huge","availableMinutes":"15"}')).toEqual(EMPTY_ANSWER)
    expect(parseAnswer('{"energy":"low","availableMinutes":7}')).toEqual({ energy: 'low', availableMinutes: null })
  })

  it('serialize then parse round-trips', () => {
    expect(parseAnswer(serializeAnswer(answer))).toEqual(answer)
    expect(parseAnswer(serializeAnswer(EMPTY_ANSWER))).toEqual(EMPTY_ANSWER)
  })

  it('toggling the same chip clears it', () => {
    expect(toggle(answer, 'availableMinutes', 15)).toEqual({ energy: 'low', availableMinutes: null })
    expect(toggle(answer, 'energy', 'high')).toEqual({ energy: 'high', availableMinutes: 15 })
  })
})
